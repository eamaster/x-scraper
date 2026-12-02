import { respondInsights } from './worker-insights.js';
import { insightSettings } from './src/insights.js';
import { limits, origins, policy, routes, upstream } from './src/config.js';
import { retrySeconds } from './src/api/retry.js';

const allowed = new Map(Object.values(routes).map(route => [route.path, route]));
const numeric = new Set(['user','count','pid','listId','communityId','woeid','topicId']);

export default {
    async fetch(request, env, ctx) {
        const origin = request.headers.get('Origin');
        const cors = new Headers({
            Vary:'Origin', 'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers':'Content-Type',
            'Access-Control-Expose-Headers':'X-Cache, Retry-After'
        });
        if (origins.includes(origin)) cors.set('Access-Control-Allow-Origin', origin);
        function fail(status, code, error, retryAfter = null) {
            const headers = new Headers(cors);
            headers.set('Cache-Control','no-store');
            if (retryAfter !== null) headers.set('Retry-After',retryAfter);
            return Response.json({error,code,retryAfter}, {status,headers});
        }
        if (!origins.includes(origin)) return fail(403,'ORIGIN_DENIED','Origin is not allowed.');
        if (request.method === 'OPTIONS') return new Response(null,{status:204,headers:cors});
        if (new URL(request.url).pathname===insightSettings.endpoint) return respondInsights(request,env,cors);
        if (request.method !== 'GET') return fail(405,'METHOD_DENIED','Use GET.');
        const url = new URL(request.url);
        const route = allowed.get(url.searchParams.get('endpoint'));
        if (!route || url.searchParams.getAll('endpoint').length !== 1) return fail(400,'INVALID_ENDPOINT','Unknown endpoint.');
        const destination = new URL(route.path, 'https://' + upstream);
        const key = new URL(url.origin);
        key.searchParams.set('endpoint',route.path);
        for (const [name,value] of url.searchParams) {
            if (name === 'endpoint') continue;
            if (!route.keys.includes(name) || url.searchParams.getAll(name).length !== 1 || !value.trim() || value.length > 512 ||
                (numeric.has(name) && !/^\d{1,24}$/.test(value)) ||
                (name === 'count' && (Number(value) > limits.max || Number(value) < 1))) {
                return fail(400,'INVALID_PARAMETER','Invalid query parameter.');
            }
            destination.searchParams.set(name,value);
            key.searchParams.set(name,value);
        }
        key.searchParams.sort();
        function respond(response, cacheStatus) {
            const headers = new Headers(cors);
            headers.set('Content-Type','application/json');
            headers.set('X-Cache',cacheStatus);
            headers.set('Cache-Control','no-store');
            return new Response(response.body,{headers});
        }
        const edge = globalThis.caches?.default;
        const cached = await edge?.match(key.href).catch(() => null);
        if (cached) return respond(cached,'HIT');
        if (!env.RAPIDAPI_KEY) return fail(503,'NOT_CONFIGURED','Service is unavailable.');
        try {
            const response = await fetch(destination,{
                headers:{'X-RapidAPI-Key':env.RAPIDAPI_KEY,'X-RapidAPI-Host':upstream},
                redirect:'error', signal:AbortSignal.timeout(policy.timeout)
            });
            const retryAfter = retrySeconds(response.headers.get('Retry-After'));
            if (response.status === 429) return fail(429,'RATE_LIMIT','API quota reached.',retryAfter);
            if (!response.ok) return fail(response.status === 404 ? 404 : 502,'UPSTREAM_ERROR','Upstream request failed.',retryAfter);
            if (!response.headers.get('Content-Type')?.includes('json')) return fail(502,'INVALID_RESPONSE','Upstream response was not JSON.');
            const bytes = await response.arrayBuffer();
            const payload = JSON.parse(new TextDecoder().decode(bytes));
            if (payload.error || payload.errors?.length) return fail(502,'UPSTREAM_ERROR','Upstream request failed.');
            if (edge) ctx.waitUntil(edge.put(key.href,new Response(bytes,{
                headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=' + route.ttl}
            })).catch(() => {}));
            return respond(new Response(bytes),'MISS');
        } catch {
            return fail(502,'UPSTREAM_UNAVAILABLE','Upstream service is unavailable.');
        }
    }
};

import { policy, proxy, routes } from '../config.js';
import { retrySeconds } from './retry.js';

const cache = new Map();
let quotaUntil = 0;
export async function request(name, params, signal) {
    const route = routes[name];
    const url = new URL(globalThis.WORKER_URL_OVERRIDE || proxy);
    url.searchParams.set('endpoint', route.path);
    for (const key of route.keys) if (params[key] != null) url.searchParams.set(key, params[key]);
    const key = url.href;
    const saved = cache.get(key);
    if (saved && Date.now() < saved.expires) return {...saved, source:'session'};
    if (Date.now() < quotaUntil) throw new Error('API quota reached. Try again in ' +
        Math.ceil((quotaUntil-Date.now())/1000) + ' seconds.');
    for (let attempt = 0; ; attempt++) {
        signal.throwIfAborted();
        try {
            const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(policy.timeout)]), cache:'no-store' });
            const data = await response.json().catch(() => null);
            if (!response.ok || !data || data.error || data.errors?.length) {
                const retryAfter = data?.retryAfter ?? retrySeconds(response.headers.get('Retry-After'));
                if (response.status === 429) quotaUntil = Date.now() + (retryAfter ?? policy.quotaFallback)*1000;
                const message = response.status === 429
                    ? 'API quota reached. ' + (retryAfter == null ? 'Try again later.' : 'Try again in ' + retryAfter + ' seconds.')
                    : response.status >= 500 ? 'The upstream service is unavailable. Try again shortly.'
                    : response.status === 404 && name === 'lists'
                        ? 'List search is unavailable from the provider. Enter a List ID to try opening it directly.'
                        : 'The API could not return this result. Check your input and try again.';
                throw Object.assign(new Error(message), {status:response.status, retryAfter});
            }
            const received = Date.now();
            const result = {data, received, expires: received + route.ttl * 1000, source: ({HIT:'edge',MISS:'miss',OFFLINE:'offline'}[response.headers.get('X-Cache')] ?? 'live')};
            cache.delete(key);
            cache.set(key, result);
            if (cache.size > policy.maxCache) cache.delete(cache.keys().next().value);
            return result;
        } catch (error) {
            signal.throwIfAborted();
            if (attempt || (error.status && error.status < 500) || error.retryAfter != null) throw error;
            await new Promise(resolve => setTimeout(resolve, policy.retryDelay));
        }
    }
}

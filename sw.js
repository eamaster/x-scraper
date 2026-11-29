import { offlineCache, proxy, routes } from './src/config.js';
import { release, assets } from './pwa-assets.js';

const shell = offlineCache.prefix+'shell-'+release;
const api = offlineCache.prefix+'api-'+release;
const base = self.registration.scope;
const worker = new URL(proxy);
const endpoints = new Set(Object.values(routes).map(({path})=>path));

self.addEventListener('install',event=>{
    event.waitUntil(caches.open(shell).then(cache=>cache.addAll(
        assets.map(path=>new Request(new URL(path,base),{cache:'reload'}))
    )));
});
self.addEventListener('activate',event=>{
    event.waitUntil((async ()=>{
        for (const key of await caches.keys()) {
            if (key.startsWith(offlineCache.prefix) && key!==shell && key!==api) await caches.delete(key);
        }
        await self.clients.claim();
    })());
});
self.addEventListener('message',event=>{
    if (event.data==='activate') event.waitUntil(self.skipWaiting());
});

async function networkFirst(request) {
    try {
        const response = await fetch(request);
        if (response.ok && response.headers.get('Content-Type')?.includes('json')) {
            const copy = response.clone();
            try {
                const data = await copy.json();
                if (data && !data.error && !data.errors?.length) {
                    const cache = await caches.open(api);
                    const headers = new Headers();
                    headers.set('Content-Type','application/json');
                    headers.set('X-Cache','OFFLINE');
                    await cache.put(request,new Response(JSON.stringify(data),{headers}));
                    const keys=await cache.keys();
                    await Promise.all(keys.slice(0,Math.max(0,keys.length-offlineCache.maxEntries)).map(key=>cache.delete(key)));
                }
            } catch { /* Storage failures do not affect live requests. */ }
        }
        return response;
    } catch {
        return await (await caches.open(api)).match(request) ??
            Response.json({error:'Offline and this result has not been saved.',code:'OFFLINE'}, {status:503});
    }
}

self.addEventListener('fetch',event=>{
    const request=event.request;
    if (request.method!=='GET') return;
    const url=new URL(request.url);
    if (url.origin===worker.origin && url.pathname===worker.pathname && endpoints.has(url.searchParams.get('endpoint'))) {
        event.respondWith(networkFirst(request));
    } else if (url.href.startsWith(base)) {
        event.respondWith((async ()=>{
            const cache=await caches.open(shell);
            if (request.mode==='navigate') return await cache.match(new URL('index.html',base)) ?? fetch(request);
            return await cache.match(request,{ignoreSearch:true}) ?? fetch(request);
        })());
    }
});

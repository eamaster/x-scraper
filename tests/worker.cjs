const assert = require('node:assert/strict');
const { test } = require('node:test');

test('Worker validates requests, caches successful JSON and normalizes quota failures',async t=>{
    const {default:worker}=await import('../cloudflare-worker.js');
    const cache=new Map(), pending=[];
    t.mock.method(globalThis,'fetch',async (url,options)=>{
        assert.equal(url.hostname,'twitter241.p.rapidapi.com');
        assert.equal(options.redirect,'error');
        if (url.searchParams.get('query')==='quota') return new Response('private upstream error',{status:429,headers:{'Retry-After':'60'}});
        return Response.json({result:[]});
    });
    const saved=globalThis.caches;
    globalThis.caches={default:{match:async key=>cache.get(key)?.clone(),put:async(key,response)=>cache.set(key,response)}};
    t.after(()=>{globalThis.caches=saved;});
    const invoke=(query,origin='https://hesam.me',method='GET')=>worker.fetch(
        new Request('https://worker.test/?'+query,{method,headers:{Origin:origin}}),
        {RAPIDAPI_KEY:'fixture'},{waitUntil:p=>pending.push(p)});
    assert.equal((await invoke('endpoint=/search','https://other.test')).status,403);
    assert.equal((await invoke('endpoint=/search','https://hesam.me','OPTIONS')).status,204);
    assert.equal((await invoke('endpoint=/unapproved')).status,400);
    assert.equal((await invoke('endpoint=/search&count=200')).status,400);
    const first=await invoke('endpoint=/search&count=3&query=test');
    assert.equal(first.headers.get('X-Cache'),'MISS');
    await Promise.all(pending);
    const second=await invoke('query=test&endpoint=/search&count=3');
    assert.equal(second.headers.get('X-Cache'),'HIT');
    assert.equal(second.headers.get('Access-Control-Allow-Origin'),'https://hesam.me');
    const quota=await invoke('endpoint=/search&query=quota');
    assert.equal(quota.status,429);
    assert.deepEqual(await quota.json(),{error:'API quota reached.',code:'RATE_LIMIT',retryAfter:60});
    assert.equal(cache.size,1);
});

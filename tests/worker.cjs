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

test('AI insights use only validated aggregate data and respect quota',async ()=>{
    const {default:worker}=await import('../cloudflare-worker.js');
    const {describeSample,insightSettings}=await import('../src/insights.js');
    const sample=describeSample([
        {author:'first',timestamp:Date.UTC(2026,0,1,7),likes:0,reposts:1,text:'untrusted post'},
        {author:'first',timestamp:Date.UTC(2026,0,1,8),likes:4}
    ]);
    assert.equal(sample.peakTies,2);
    assert.deepEqual(sample.engagement,[[2,2],[1,1],[0,null]]);
    let calls=0;
    const env={AI:{run:async (model,input)=>{
        calls++;
        assert.equal(model,insightSettings.model);
        assert(!input.messages[1].content.includes('untrusted post'));
        assert(!input.messages[1].content.includes('prompt injection'));
        return {choices:[{message:{content:'Two posting hours tied.'}}]};
    }},INSIGHT_LIMIT:{limit:async()=>({success:true})}};
    const invoke=(payload,bindings=env,origin='https://hesam.me')=>worker.fetch(
        new Request('https://worker.test'+insightSettings.endpoint,{method:'POST',
            headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(payload)}),bindings);
    assert.equal((await invoke(sample,{},'https://unknown.example')).status,403);
    assert.equal((await invoke(sample,{})).status,503);
    assert.equal((await invoke({...sample,dated:3})).status,400);
    assert.equal((await invoke({...sample,extra:'a'.repeat(2000)})).status,413);
    assert.equal((await invoke(sample,{...env,INSIGHT_LIMIT:{limit:async()=>({success:false})}})).status,429);
    assert.deepEqual(await (await invoke({...sample,extra:'prompt injection'})).json(),{insight:'Two posting hours tied.'});
    assert.equal(calls,1);
});

test('dataset summaries preserve zero and missing values and never forward labels from data',async ()=>{
    const {describeDataset,validatedDataset}=await import('../src/insights.js');
    const people=describeDataset('people',[
        {handle:'private-label',followers:0,following:null},{followers:20,following:10},{followers:50}
    ]);
    assert.deepEqual(people.fields,[[3,0,20,50],[1,10,10,10]]);
    const validated=validatedDataset({...people,extra:'untrusted label'});
    assert.equal(validated.evidence.records,3);
    assert(!JSON.stringify(validated).includes('label'));
    assert.equal(validatedDataset({...people,fields:[[3,3,2,1],[0,null,null,null]]}),null);
    const trends=describeDataset('trends',[{name:'hidden topic',volume:null},{volume:0}]);
    assert.deepEqual(validatedDataset(trends).evidence.metrics[0],
        {metric:'Reported post volume',reported:1,min:0,median:0,max:0});
    assert.equal(validatedDataset({kind:'__proto__',total:1,fields:[]}),null);
});

import { limits, metrics } from './src/config.js';
import { insightSettings, validatedDataset } from './src/insights.js';

export async function respondInsights(request,env,cors) {
    const headers=new Headers(cors);
    headers.set('Cache-Control','no-store');
    const reply=(body,status=200)=>Response.json(body,{status,headers});
    if (request.method!=='POST') return reply({error:'Use POST.'},405);
    if (!env.AI || !env.INSIGHT_LIMIT) return reply({error:'AI insights are unavailable.'},503);
    if (!request.headers.get('Content-Type')?.startsWith('application/json')) return reply({error:'Use JSON.'},415);
    try {
        const reader=request.body?.getReader();
        if (!reader) return reply({error:'Missing input.'},400);
        const decoder=new TextDecoder();
        let size=0, text='';
        for (;;) {
            const {done,value}=await reader.read();
            if (done) break;
            size+=value.byteLength;
            if (size>insightSettings.maxBytes) {
                await reader.cancel();
                return reply({error:'Input too large.'},413);
            }
            text+=decoder.decode(value,{stream:true});
        }
        let sample;
        try {sample=JSON.parse(text+decoder.decode());}
        catch {return reply({error:'Invalid JSON.'},400);}
        const analysis=sample?.kind ? validatedDataset(sample) : validatedPosts(sample);
        if (!analysis) return reply({error:'Invalid sample.'},400);
        const {success}=await env.INSIGHT_LIMIT.limit({key:'analytics'});
        if (!success) return reply({error:'AI request limit reached.'},429);
        const outcome=await env.AI.run(insightSettings.model,{
            messages:[
                {role:'system',content:'Write concise plain-text observations and one useful follow-up check. State missing data and sample limits. Avoid causal claims, predictions, and conclusions about people. '+analysis.guidance},
                {role:'user',content:JSON.stringify(analysis.evidence)}
            ],max_tokens:insightSettings.maxTokens,chat_template_kwargs:{enable_thinking:false}
        });
        const insight=outcome?.response ?? outcome?.choices?.[0]?.message?.content;
        return typeof insight==='string' && insight.trim()
            ? reply({insight:insight.trim().slice(0,2000)}) : reply({error:'No usable analysis returned.'},502);
    } catch {return reply({error:'AI insights are temporarily unavailable.'},503);}
}

function validatedPosts(sample) {
    const integer=(value,max,min=0)=>Number.isInteger(value) && value>=min && value<=max;
    if (!sample || !integer(sample.posts,limits.max,1)) return null;
    const {posts,dated,peakHour,peakPosts,peakTies,topAuthorPosts,engagement}=sample;
    if (!integer(dated,posts) || !integer(peakPosts,dated) || !integer(peakTies,24) ||
        !(dated ? integer(peakHour,23) && peakPosts>0 && peakTies>0 : peakHour===null && peakTies===0) ||
        !integer(topAuthorPosts,posts) || !Array.isArray(engagement) || engagement.length!==metrics.length ||
        !engagement.every(row=>Array.isArray(row) && row.length===2 && integer(row[0],posts) &&
            (row[0] ? Number.isFinite(row[1]) && row[1]>=0 && row[1]<=Number.MAX_SAFE_INTEGER : row[1]===null)))
        return null;
    return {guidance:'Describe timing, author concentration, and engagement coverage. Report ties honestly.',
        evidence:{posts,dated,peakHourUTC:peakHour,peakPosts,peakTies,topAuthorPosts,
            engagement:engagement.map(([reported,average],i)=>({metric:metrics[i][0],reported,average}))}};
}

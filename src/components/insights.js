import { describeSample, describeDataset, insightDatasets } from '../insights.js';
import { requestInsights } from '../api/insights.js';

export function insights(rows, {button,el}, kind) {
    const sample=kind ? describeDataset(kind,rows) : describeSample(rows);
    const panel=el('section',null,{class:'insights'});
    const output=el('p',null,{role:'status',class:'insights-output'});
    const evidence=el('ul');
    if (!kind) evidence.append(
        el('li',sample.dated ? sample.peakPosts+' posts in the busiest UTC hour ('+
            String(sample.peakHour).padStart(2,'0')+':00'+(sample.peakTies>1?' · '+sample.peakTies+' tied hours':'')+
            '), across '+sample.dated+' dated posts.' : 'No posting times available.'),
        el('li',sample.topAuthorPosts ? 'The most active known author accounts for '+sample.topAuthorPosts+' of '+sample.posts+' posts.' : 'No known authors in this sample.')
    );
    else for (const [i,label] of Object.values(insightDatasets[kind].fields).entries()) {
        const [reported,,median]=sample.fields[i];
        evidence.append(el('li',label+': '+(reported ? 'median '+median.toLocaleString() : 'unavailable')+
            ' · '+reported+' of '+sample.total+' reported'));
    }
    let controller;
    const generate=button('Analyze with AI',async ()=>{
        controller=new AbortController();
        generate.disabled=true;
        output.textContent='Analyzing the filtered sample…';
        try {output.textContent=await requestInsights(sample,controller.signal);}
        catch(error) {
            if (!controller.signal.aborted) output.textContent=error.message==='Failed to fetch'
                ? 'AI could not connect. Try again when online.' : error.message;
        } finally {generate.disabled=false;}
    });
    panel.addEventListener('insightsdispose',()=>controller?.abort(),{once:true});
    panel.append(el('h3','Patterns in these results'),
        el('p','Based on '+(sample.total ?? sample.posts)+' returned '+(kind ? insightDatasets[kind].label : 'posts matching your filters')+'. AI receives numeric summaries only.'),
        evidence,generate,output);
    return panel;
}

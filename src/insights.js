import { metrics } from './config.js';

export const insightSettings = {
    endpoint:'/analytics-insights', model:'@cf/google/gemma-4-26b-a4b-it',
    maxTokens:360, maxBytes:1024, timeout:25000
};

export function describeSample(rows) {
    const dated = rows.filter(row=>Number.isFinite(row.timestamp));
    const hours = Array(24).fill(0);
    for (const row of dated) hours[new Date(row.timestamp).getUTCHours()]++;
    const peak = Math.max(...hours);
    const authors = new Map();
    for (const row of rows) if (row.author) {
        const key=row.author.toLowerCase();
        authors.set(key,(authors.get(key) ?? 0)+1);
    }
    return {
        posts:rows.length, dated:dated.length, peakHour:peak ? hours.indexOf(peak) : null,
        peakPosts:peak, peakTies:peak ? hours.filter(value=>value===peak).length : 0,
        topAuthorPosts:Math.max(0,...authors.values()),
        engagement:metrics.map(([key])=>{
            const values=rows.map(row=>row[key]).filter(Number.isSafeInteger);
            return [values.length,values.length ? values.reduce((a,b)=>a+b,0)/values.length : null];
        })
    };
}

export const insightDatasets = {
    people:{label:'accounts',fields:{followers:'Reported followers',following:'Accounts followed'},
        guidance:'Compare follower and following distributions only. Counts cannot establish credibility, influence, or audience quality.'},
    trends:{label:'trending topics',fields:{volume:'Reported post volume'},
        guidance:'Describe volume concentration and reporting coverage. A single snapshot cannot establish growth, direction, or topic causes.'},
    collections:{label:'communities or lists',fields:{count:'Reported member count'},
        guidance:'Compare reported membership sizes and coverage only. Membership does not establish activity or quality.'}
};
export const datasetLimit=1000;

export function describeDataset(kind,rows) {
    const sample=rows.slice(0,datasetLimit);
    const fields=Object.keys(insightDatasets[kind].fields);
    return {kind,total:sample.length,fields:fields.map(key=>{
        const values=sample.map(row=>row[key]).filter(value=>Number.isSafeInteger(value)&&value>=0).sort((a,b)=>a-b);
        const middle=Math.floor(values.length/2);
        return values.length ? [values.length,values[0],(values[middle]+values[Math.floor((values.length-1)/2)])/2,values.at(-1)]
            : [0,null,null,null];
    })};
}

export function validatedDataset(sample) {
    if (!sample || !Object.hasOwn(insightDatasets,sample.kind)) return null;
    const dataset=insightDatasets[sample.kind];
    if (!Number.isInteger(sample.total)||sample.total<1||sample.total>datasetLimit ||
        !Array.isArray(sample.fields)||sample.fields.length!==Object.keys(dataset.fields).length) return null;
    const entries=Object.entries(dataset.fields);
    const metrics=[];
    for (const [i,row] of sample.fields.entries()) {
        if (!Array.isArray(row)||row.length!==4) return null;
        const [reported,min,median,max]=row;
        if (!Number.isInteger(reported)||reported<0||reported>sample.total||
            !(reported ? [min,median,max].every(value=>Number.isFinite(value)&&value>=0&&value<=Number.MAX_SAFE_INTEGER)
            && min<=median&&median<=max : [min,median,max].every(value=>value===null))) return null;
        metrics.push({metric:entries[i][1],reported,min,median,max});
    }
    return {guidance:dataset.guidance,evidence:{dataset:dataset.label,records:sample.total,metrics}};
}

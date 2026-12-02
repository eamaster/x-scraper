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

import { proxy } from '../config.js';
import { insightSettings } from '../insights.js';

export async function requestInsights(sample, signal) {
    const response=await fetch(new URL(insightSettings.endpoint,globalThis.WORKER_URL_OVERRIDE || proxy),{
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(sample),
        signal:AbortSignal.any([signal,AbortSignal.timeout(insightSettings.timeout)])
    });
    if (response.status===429) throw new Error('AI request limit reached. Try again in a minute.');
    if (!response.ok) throw new Error('AI insights are unavailable. The measured patterns are still available.');
    const data=await response.json();
    if (typeof data.insight!=='string' || !data.insight.trim()) throw new Error('AI returned no usable insights.');
    return data.insight;
}

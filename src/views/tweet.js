import { limits, ranking } from '../config.js';
import { posts, users } from '../api/normalize.js';
import { controlBar, el, empty, exportMenu, limit, postCard, postWorkspace, userCard } from '../components/ui.js';
import { result, segments, textField } from './shared.js';

export function tweet(root, api, value) {
    const input = textField('Tweet ID or URL','Paste a numeric ID or x.com post URL');
    input.control.value = value ?? '';
    const max = limit(limits.interactions);
    const detail = el('div'), output = el('div');
    function id() {
        const raw = input.control.value.trim();
        if (/^\d+$/.test(raw)) return raw;
        const match = /^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/(?:[^/]+\/)*status\/(\d+)(?:[/?#]|$)/i.exec(raw);
        if (!match) throw new Error('Enter a tweet ID or a valid X post URL.');
        return match[1];
    }
    const load = () => api.run(detail,async get=>{
        const data = await get('tweet',{pid:id()});
        const row = posts(data)[0];
        if (!row) return empty('Tweet details are unavailable.');
        const box = el('div');
        box.append(postCard(row,api,false),exportMenu(()=>row));
        return box;
    });
    root.append(controlBar([input,max],'Get tweet',()=>{
        api.cancel(output);
        output.replaceChildren();
        load();
    }),detail,segments([['Comments','comments'],['Reposts','reposts'],['Quotes','quotes'],['Likes','likes']],
        (key,label,control)=>api.run(output,async get=>{
            const data = await get(key,{pid:id(),count:max.control.value,...(key==='comments'?ranking:{})});
            const isPeople = ['reposts','likes'].includes(key);
            const rows = (isPeople ? users(data) : posts(data)).slice(0,+max.control.value);
            control.textContent=label+' ('+rows.length+')';
            return isPeople ? result(label,rows,row=>userCard(row,api)) : rows.length ? postWorkspace(rows,api) : empty();
        })),output);
    if (value) load();
}

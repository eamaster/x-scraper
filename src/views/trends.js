import { locations } from '../config.js';
import { count, records } from '../api/normalize.js';
import { ranked } from '../charts/index.js';
import { button, controlBar, el, itemCard } from '../components/ui.js';
import { result, textField } from './shared.js';

export function trends(root,api) {
    const presets = new Map(locations);
    const input = textField('Location','Search by city, country or WOEID');
    input.control.setAttribute('list','trend-locations');
    const list = el('datalist',null,{id:'trend-locations'});
    const output = el('div'), status = el('div');
    function options() {
        list.replaceChildren(...[...presets].map(([name])=>el('option',null,{value:name})));
    }
    options();
    function load() {
        api.run(output,async get=>{
            const name = input.control.value.trim();
            const woeid = /^\d+$/.test(name) ? name : presets.get(name);
            if (!woeid) throw new Error('Choose a suggested location or enter a numeric WOEID.');
            const data = await get('trends',{woeid});
            const rows = [...records(data)].find(node=>Array.isArray(node.trends))?.trends ??
                (Array.isArray(data.result) && data.result.every(row=>row.name) ? data.result : []);
            const trends = rows.filter(row=>row.name).map(row=>({name:row.name,volume:count(row.tweet_volume)}));
            const volumes = trends.filter(row=>row.volume!=null).sort((a,b)=>b.volume-a.volume).map(row=>[row.name,row.volume]);
            const box = el('div');
            box.append(ranked('Trending topics by volume','Reported post volume',volumes),
                result('Trends',trends,row=>itemCard(row.name,row.volume == null ? 'Volume unavailable' : row.volume.toLocaleString()+' posts')));
            return box;
        });
    }
    const chips = el('div',null,{class:'segments','aria-label':'Quick locations'});
    for (const [name] of locations) chips.append(button(name,()=>{input.control.value=name;load();},{'data-network':''}));
    const loadLocations = () => api.run(status,async get=>{
        const data = await get('locations',{});
        for (const row of records(data)) if (row.name && row.woeid) {
            const label = [row.name,row.country].filter(Boolean).join(', ');
            presets.set(label,String(row.woeid));
        }
        options();
        return el('small',presets.size+' searchable locations');
    });
    root.append(controlBar([input],'Get trends',load),list,chips,button('Load available locations',loadLocations,{'data-network':''}),status,output);
    loadLocations();
}

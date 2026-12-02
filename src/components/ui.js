import { insights } from './insights.js';
import { limits, metrics } from '../config.js';
import { analytics, disposeCharts, summarize } from '../charts/index.js';

export function el(tag,text,attributes={}) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    for (const [key,value] of Object.entries(attributes)) node.setAttribute(key,value);
    return node;
}
export function button(label, action, attrs={}) {
    const control = el('button',label,{type:'button',...attrs});
    control.addEventListener('click',action);
    return control;
}
export function field(label, options={}) {
    const control = el(options.choices ? 'select' : 'input',null,options.attrs);
    for (const value of options.choices ?? []) control.append(el('option',value));
    if (options.value != null) control.value = options.value;
    const wrapper = el('label',label);
    wrapper.append(control);
    return {wrapper,control};
}
export function controlBar(fields,label,action) {
    const form = el('form',null,{class:'controls'});
    form.append(...fields.map(item=>item.wrapper),el('button',label,{class:'primary',type:'submit','data-network':''}));
    form.addEventListener('submit',event=>{event.preventDefault();action();});
    return form;
}
export function limit(value=limits.standard) {
    return field('Limit',{value,attrs:{type:'number',min:1,max:limits.max,required:''}});
}
export function empty(message='No results were returned.') {
    return el('p',message,{class:'notice'});
}
export function skeleton() {
    const node = el('div',null,{class:'skeleton',role:'status'});
    node.append(el('span','Loading results…'),el('i'),el('i'),el('i'));
    return node;
}
export function status(result) {
    const age = Math.floor((Date.now()-result.received)/60000);
    const label = result.source === 'session' ? 'Cached · '+(age ? age+'m ago' : 'just now')
        : result.source === 'edge' ? 'Cached · Cloudflare' : result.source === 'offline' ? 'Cached · Offline' : 'Live response';
    return el('small',label,{class:'status',role:'status'});
}

function exportValue(value) {
    const raw = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
    const safe = typeof value === 'string' && /^[\s]*[=+@\-\t\r\n]/.test(raw) ? "'" + raw : raw;
    return '"' + safe.replaceAll('"','""') + '"';
}

export function exportMenu(getRows, label='Export data') {
    const menu = el('details',null,{class:'export'});
    menu.append(el('summary',label));
    for (const format of ['CSV','JSON']) menu.append(button(format,()=>{
        const source = getRows();
        const rows = Array.isArray(source) ? source : [source];
        const keys = [...new Set(rows.flatMap(row=>Object.keys(row ?? {})))];
        const data = format === 'JSON' ? JSON.stringify(source,null,2) :
            [keys.map(exportValue).join(','),...rows.map(row=>keys.map(key=>exportValue(row?.[key])).join(','))].join('\r\n');
        const url = URL.createObjectURL(new Blob([data],{type:format === 'CSV' ? 'text/csv;charset=utf-8' : 'application/json'}));
        const link = el('a',null,{href:url,download:'x-scraper.'+format.toLowerCase()});
        link.click();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
        menu.open=false;
    }));
    return menu;
}
export function itemCard(title, description, action) {
    const card = el('article',null,{class:'item'});
    card.append(el('h3',title));
    if (description) card.append(el('p',description));
    if (action) card.append(button(action[0],action[1]));
    return card;
}
export function postCard(row, actions, includeInspect=true) {
    const title = row.author ? '@'+row.author : 'Unknown author';
    const card = itemCard(title,row.text,row.id && includeInspect ? ['Inspect Tweet',()=>actions.inspect(row.id)] : null);
    const meta = metrics.map(([key,label])=>label+' '+(row[key]?.toLocaleString() ?? 'unavailable')).join(' · ');
    card.append(el('small',meta+(row.timestamp == null ? '' : ' · '+new Date(row.timestamp).toLocaleString())));
    if (row.author) card.append(button('Open author',()=>actions.author(row.author)));
    return card;
}
export function userCard(row, actions) {
    return itemCard('@'+row.handle+' · '+row.name,
        [row.description,row.followers==null ? '' : row.followers.toLocaleString()+' followers'].filter(Boolean).join(' · '),
        ['Open profile',()=>actions.author(row.handle)]);
}

export function paged(container, rows, card, onChange) {
    let page = 0;
    function draw() {
        container.replaceChildren();
        if (!rows.length) {container.append(empty());return;}
        const pages = Math.ceil(rows.length/limits.page);
        for (const row of rows.slice(page*limits.page,(page+1)*limits.page)) container.append(card(row));
        if (pages > 1) {
            const controls = el('div',null,{class:'segments'});
            for (const [label,delta] of [['Previous',-1],['Next',1]]) {
                const b = button(label,()=>{page+=delta;draw();onChange?.();container.querySelector('button:not(:disabled)')?.focus();});
                b.disabled = page+delta<0 || page+delta>=pages;
                controls.append(b);
            }
            controls.append(el('span','Page '+(page+1)+' of '+pages,{role:'status'}));
            container.append(controls);
        }
    }
    draw();
}

export function postWorkspace(rows, actions) {
    const root = el('section',null,{class:'post-workspace','data-result-count':rows.length});
    const tools = el('div',null,{class:'controls'});
    const keyword = field('Keyword',{attrs:{type:'search'}});
    const author = field('Author',{attrs:{type:'search'}});
    const media = field('Media',{choices:['Any','With media','Without media']});
    const sort = field('Sort',{choices:['Returned order','Newest',...metrics.map(([,label])=>label)]});
    const tabs = el('div',null,{class:'segments','aria-label':'Result view'});
    const body = el('div');
    const feedback = el('small',null,{role:'status'});
    const chip=el('div',null,{class:'active-filter',hidden:''});
    let mode = 'Analytics', filtered = rows, chartFilter;
    const chipText=el('span');
    chip.append(chipText,button('Clear',()=>{
        chartFilter=undefined;
        draw();
        choices[1].focus();
    }));
    function select(label,match) {
        chartFilter={label,match};
        mode='Posts';
        draw();
        chip.querySelector('button').focus();
    }
    const choices = ['Analytics','Posts'].map(label=>button(label,()=>{mode=label;draw();}));
    tabs.append(...choices,exportMenu(()=>filtered),exportMenu(()=>summarize(filtered),'Export summary'));
    tools.append(keyword.wrapper,author.wrapper,media.wrapper,sort.wrapper);
    root.append(tabs,tools,chip,feedback,body);
    function draw() {
        const query = keyword.control.value.trim().toLowerCase();
        const handle = author.control.value.trim().toLowerCase().replace(/^@/,'');
        filtered = rows.filter(row=>(!chartFilter || chartFilter.match(row)) && row.text.toLowerCase().includes(query) &&
            (!handle || row.author?.toLowerCase().includes(handle)) &&
            (media.control.value==='Any' || row.media===(media.control.value==='With media')));
        actions.rememberFilters({keyword:query,author:handle,media:media.control.value,sort:sort.control.value});
        const sortKey = sort.control.value==='Newest' ? 'timestamp' : metrics.find(([,label])=>label===sort.control.value)?.[0];
        if (sortKey) filtered.sort((a,b)=>(b[sortKey] ?? -Infinity)-(a[sortKey] ?? -Infinity));
        chip.hidden=!chartFilter;
        chipText.textContent=chartFilter ? 'Active Filter · '+chartFilter.label : '';
        feedback.textContent = filtered.length+' of '+rows.length+' returned posts';
        choices.forEach((choice,i)=>choice.setAttribute('aria-pressed',String(mode===['Analytics','Posts'][i])));
        body.querySelector('.insights')?.dispatchEvent(new Event('insightsdispose'));
        disposeCharts(body);
        body.replaceChildren();
        if (!filtered.length) body.append(empty('No posts match these filters.'));
        else if (mode==='Analytics') body.append(insights(filtered,{button,el}),analytics(filtered,actions.inspect,select));
        else paged(body,filtered,row=>postCard(row,actions));
    }
    for (const item of [keyword,author,media,sort]) item.control.addEventListener('input',draw);
    draw();
    return root;
}

export function icon(path) {
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');
    for (const [key,value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',
        'stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'})) svg.setAttribute(key,value);
    const mark=document.createElementNS(ns,'path');
    mark.setAttribute('d',path);
    svg.append(mark);
    return svg;
}

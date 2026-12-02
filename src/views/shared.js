import { insights } from '../components/insights.js';
import { limits } from '../config.js';
import { posts } from '../api/normalize.js';
import { button, el, empty, exportMenu, field, paged, postWorkspace } from '../components/ui.js';

export function result(label, rows, build, kind) {
    const root = el('section',null,{'data-result-count':rows.length});
    const head = el('div',null,{class:'result-head'});
    head.append(el('h2',label+' · '+rows.length),exportMenu(()=>rows));
    const cards = el('div');
    paged(cards,rows,build);
    root.append(head);
    if (kind && rows.length) root.append(insights(rows,{button,el},kind));
    root.append(cards);
    return root;
}

export function textField(label,placeholder) {
    return field(label,{attrs:{required:'',placeholder}});
}

export function postResults(data, api, max=limits.max) {
    const rows = posts(data).slice(0,max);
    return rows.length ? postWorkspace(rows,api) : empty('No posts were returned.');
}

export function segments(values, selected) {
    const section = el('div',null,{class:'segments','aria-label':'Result category'});
    values.forEach(([label,key])=>section.append(button(label,event=>{
        for (const child of section.children) child.setAttribute('aria-pressed',String(child===event.currentTarget));
        selected(key,label,event.currentTarget);
    },{'aria-pressed':'false','data-network':''})));
    return section;
}

import { home, navigation, themeIcons } from './config.js';
import { setupPwa } from './pwa.js';
import { request } from './api/client.js';
import { disposeCharts } from './charts/index.js';
import { button, el, icon, skeleton, status } from './components/ui.js';
import { store } from './state/store.js';
import { views } from './views/index.js';

const nav = document.querySelector('#tabs');
const workspace = document.querySelector('#workspace');
const theme = document.querySelector('#theme');
const requests = new Map();
const panels = new Map();
const triggers = new Map();

const actions = {
    author: handle => navigate('user',handle),
    inspect: id => navigate('tweet',id),
    rememberFilters(filters) {
        const state = store.get();
        store.set({filters:{...state.filters,[state.active]:filters}});
    },
    cancel: target => requests.get(target)?.abort(),
    async run(target, operation) {
        if (!store.get().online) return;
        actions.cancel(target);
        const controller = new AbortController();
        requests.set(target,controller);
        disposeCharts(target);
        target.replaceChildren(skeleton());
        target.setAttribute('aria-busy','true');
        try {
            let latest;
            const node = await operation(async (name,params)=>{
                latest = await request(name,params,controller.signal);
                return latest.data;
            });
            controller.signal.throwIfAborted();
            target.replaceChildren(...(latest ? [status(latest),node] : [node]));
            if (latest) {
                const {datasets} = store.get();
                const key=target.closest('[data-panel]')?.dataset.panel;
                const count=node.querySelector?.('[data-result-count]')?.dataset.resultCount ?? node.dataset?.resultCount;
                store.set({datasets:{...datasets,[key]:{...latest,count}},source:latest.source});
            }
        } catch (error) {
            if (controller.signal.aborted) {
                if (requests.get(target)===controller) target.replaceChildren();
                return;
            }
            target.replaceChildren(el('p',error.message,{role:'alert',class:'notice error'}),
                button('Retry',()=>actions.run(target,operation),{'data-network':''}));
        } finally {
            if (requests.get(target)===controller) {
                requests.delete(target);
                target.removeAttribute('aria-busy');
            }
        }
    }
};

function navigate(key,value,{reset=false,writeHash=true}={}) {
    if (writeHash && location.hash!=='#'+key) history.pushState(null,'','#'+key);
    const previous = panels.get(store.get().active);
    if (previous?.dataset.panel !== key || value != null || reset) {
        for (const [target,controller] of requests) if (previous?.contains(target)) controller.abort();
    }
    let panel = panels.get(key);
    if (!panel || value != null || reset) {
        if (panel) {
            disposeCharts(panel);
            panel.remove();
        }
        const label = navigation.find(([id])=>id===key)[1];
        panel = el('section',null,{id:'panel-'+key,'data-panel':key,role:'tabpanel','aria-labelledby':'tab-'+key});
        panel.append(el('h2',label));
        panels.set(key,panel);
        workspace.append(panel);
        if (reset || value != null) {
            const {datasets,filters}=store.get();
            store.set({datasets:{...datasets,[key]:undefined},filters:{...filters,[key]:undefined}});
        }
        views[key](panel,actions,value);
    }
    store.set({active:key});
    if (value != null) panel.querySelector('input')?.focus();
}

for (const [key,label,shortcut,path] of navigation) {
    const control = button(label,()=>navigate(key),{role:'tab',id:'tab-'+key,'aria-controls':'panel-'+key,'data-tab':key,'aria-keyshortcuts':shortcut,'aria-label':label});
    const badge=el('small',null,{class:'tab-badge','aria-hidden':'true',hidden:''});
    control.prepend(icon(path));
    control.append(badge);
    control.addEventListener('keydown',event=>{
        const keys = [...triggers.keys()];
        const i = keys.indexOf(key);
        const next = {ArrowLeft:keys[(i+keys.length-1)%keys.length],ArrowRight:keys[(i+1)%keys.length],Home:keys[0],End:keys.at(-1)}[event.key];
        if (!next) return;
        event.preventDefault();
        navigate(next);
        triggers.get(next).focus();
    });
    nav.append(control);
    triggers.set(key,control);
}
nav.setAttribute('role','tablist');
store.subscribe(state=>{
    for (const [key,control] of triggers) {
        const active = key===state.active;
        control.setAttribute('aria-selected',String(active));
        control.tabIndex=active ? 0 : -1;
        const badge=control.lastElementChild;
        const dataset=state.datasets[key];
        badge.hidden=!dataset;
        badge.textContent=dataset?.count ?? '•';
        const panel = panels.get(key);
        if (panel) panel.hidden=!active;
    }
    document.documentElement.toggleAttribute('data-offline',!state.online);
    for (const control of workspace.querySelectorAll('[data-network]')) control.disabled=!state.online;
    document.querySelector('#offline').hidden=state.online;
    document.querySelector('#live-status').textContent=(state.online?'Online':'Offline')+
        (state.source ? ' · '+({live:'Live',miss:'Cache miss',edge:'Cache hit',session:'Session cache',offline:'Offline cache'}[state.source] ?? state.source) : '');
    if (document.documentElement.dataset.theme !== state.theme) {
        document.documentElement.dataset.theme=state.theme;
        theme.setAttribute('aria-pressed',String(state.theme==='dark'));
        const label=state.theme==='dark' ? 'Switch to Light theme' : 'Switch to Dark theme';
        theme.title=label;
        theme.setAttribute('aria-label',label);
        theme.replaceChildren(icon(themeIcons[state.theme]));
        document.querySelector('meta[name=theme-color]').content=getComputedStyle(document.documentElement).getPropertyValue('--app-theme').trim();
        document.dispatchEvent(new Event('themechange'));
    }
});
let saved;
try {saved=localStorage.getItem('x-scraper-theme');} catch {}
store.set({theme:['dark','light'].includes(saved) ? saved : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'});
theme.addEventListener('click',()=>{
    const next=store.get().theme==='dark' ? 'light' : 'dark';
    store.set({theme:next});
    try {localStorage.setItem('x-scraper-theme',next);} catch {}
});
function readRoute() {
    const key=location.hash.slice(1);
    navigate(navigation.some(([id])=>id===key)?key:home,undefined,{writeHash:false});
}
window.addEventListener('hashchange',readRoute);
document.querySelector('.brand-home').addEventListener('click',event=>{
    event.preventDefault();
    navigate(home,undefined,{reset:true});
    window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    triggers.get(home).focus({preventScroll:true});
});
document.addEventListener('keydown',event=>{
    if (event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
        event.target.closest('input, textarea, select, [contenteditable]')) return;
    const tab=navigation.find(([, ,shortcut])=>shortcut===event.key);
    if (!tab) return;
    navigate(tab[0]);
    triggers.get(tab[0]).focus();
});
for (const name of ['online','offline']) window.addEventListener(name,()=>store.set({online:navigator.onLine}));
setupPwa(document.querySelector('#install'),document.querySelector('#update'));
readRoute();

import { request } from './api/client.js';
import { disposeCharts } from './charts/index.js';
import { button, el, skeleton, status } from './components/ui.js';
import { store } from './state/store.js';
import { tabs, views } from './views/index.js';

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
                store.set({datasets:{...datasets,[target.closest('[data-panel]')?.dataset.panel]:latest}});
            }
        } catch (error) {
            if (controller.signal.aborted) {
                if (requests.get(target)===controller) target.replaceChildren();
                return;
            }
            target.replaceChildren(el('p',error.message,{role:'alert',class:'notice error'}),
                button('Retry',()=>actions.run(target,operation)));
        } finally {
            if (requests.get(target)===controller) {
                requests.delete(target);
                target.removeAttribute('aria-busy');
            }
        }
    }
};

function navigate(key,value) {
    const previous = panels.get(store.get().active);
    if (previous?.dataset.panel !== key || value != null) {
        for (const [target,controller] of requests) if (previous?.contains(target)) controller.abort();
    }
    let panel = panels.get(key);
    if (!panel || value != null) {
        if (panel) {
            disposeCharts(panel);
            panel.remove();
        }
        const label = tabs.find(([id])=>id===key)[1];
        panel = el('section',null,{id:'panel-'+key,'data-panel':key,role:'tabpanel','aria-labelledby':'tab-'+key});
        panel.append(el('h2',label));
        panels.set(key,panel);
        workspace.append(panel);
        views[key](panel,actions,value);
    }
    store.set({active:key});
    if (value != null) panel.querySelector('input')?.focus();
}

for (const [key,label] of tabs) {
    const control = button(label,()=>navigate(key),{role:'tab',id:'tab-'+key,'aria-controls':'panel-'+key,'data-tab':key});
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
        const panel = panels.get(key);
        if (panel) panel.hidden=!active;
    }
    if (document.documentElement.dataset.theme !== state.theme) {
        document.documentElement.dataset.theme=state.theme;
        theme.setAttribute('aria-pressed',String(state.theme==='dark'));
        theme.textContent=state.theme==='dark' ? 'Light theme' : 'Dark theme';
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
navigate('search');

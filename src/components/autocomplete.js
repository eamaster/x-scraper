import { request } from '../api/client.js';
import { typeahead } from '../config.js';
import { el } from './ui.js';

function values(payload, peopleOnly) {
    const root = payload?.result?.result ?? payload?.result ?? payload;
    const handles = Array.isArray(root?.users) ? root.users.map(user=>{
        const handle = user?.core?.screen_name ?? user?.legacy?.screen_name ?? user?.screen_name ?? user?.screenName;
        return typeof handle === 'string' ? '@'+handle.replace(/^@/,'').trim() : '';
    }) : [];
    const topics = Array.isArray(root?.topics) ? root.topics.map(item=>{
        const topic = item?.topic ?? item?.topic_data ?? item;
        return topic?.topic_name ?? topic?.name ?? topic?.display_name ?? item?.name;
    }) : [];
    const seen = new Set();
    return [...handles,...(peopleOnly ? [] : topics)].flatMap(value=>{
        if (typeof value !== 'string' || !value.trim() || value === '@') return [];
        const label = value.trim(), key = label.toLowerCase();
        if (seen.has(key)) return [];
        seen.add(key);
        return [label];
    }).slice(0,typeahead.limit);
}

let sequence=0;
export function autocomplete({wrapper,control}, {load, peopleOnly=false, minLength=typeahead.minLength, onSelect}={}) {
    const lookup=load ?? (async (term,signal)=>{
        const {data}=await request('autocomplete',{value:term},signal);
        return values(data,typeof peopleOnly==='function' ? peopleOnly() : peopleOnly);
    });
    const id = 'search-suggestions-'+(++sequence);
    const list = el('div',null,{id,role:'listbox','aria-label':'Search suggestions',class:'suggestion-list',hidden:''});
    const status = el('small',null,{role:'status',class:'suggestion-status'});
    wrapper.classList.add('autocomplete');
    wrapper.append(list,status);
    for (const [key,value] of Object.entries({
        role:'combobox','aria-label':wrapper.firstChild.textContent,'aria-autocomplete':'list','aria-controls':id,'aria-expanded':'false',autocomplete:'off'
    })) control.setAttribute(key,value);
    let timer, controller, active = -1;
    function close() {
        clearTimeout(timer);
        timer = undefined;

        controller?.abort();
        controller = undefined;
        active = -1;
        list.hidden = true;
        list.replaceChildren();
        status.textContent = '';
        control.setAttribute('aria-expanded','false');
        control.removeAttribute('aria-activedescendant');
    }
    function choose(item) {
        control.value = item.value;
        close();
        onSelect?.(item);
    }
    let choices=[];
    function schedule(event) {
        close();
        const term = control.value.trim();
        if (!navigator.onLine || event?.isComposing || term.length < minLength) return;
        timer = setTimeout(async ()=>{
            timer = undefined;
            const current = new AbortController();
            controller = current;
            try {
                const items = await lookup(term,current.signal);
                if (current.signal.aborted || document.activeElement !== control || control.value.trim() !== term) return;
                choices=items.slice(0,typeahead.limit).map(item=>typeof item==='string'?{label:item,value:item}:item);
                choices.forEach((item,i)=>{
                    const option = el('div',item.label,{role:'option',id:id+'-'+i,'aria-selected':'false'});
                    option.addEventListener('pointerdown',event=>event.preventDefault());
                    option.addEventListener('click',()=>choose(item));
                    list.append(option);
                });
                list.hidden = !list.childElementCount;
                control.setAttribute('aria-expanded',String(!list.hidden));
                status.textContent = list.hidden ? '' : list.childElementCount+' suggestions available';
            } catch {
                if (!current.signal.aborted) status.textContent = 'Suggestions unavailable. You can still search.';
            }
        },typeahead.delay);
    }
    control.addEventListener('input',schedule);
    control.addEventListener('compositionend',schedule);
    control.addEventListener('blur',close);
    control.addEventListener('keydown',event=>{
        if (event.isComposing) return;
        if (event.key === 'Escape' && (timer || controller || !list.hidden)) {
            event.preventDefault();
            close();
            return;
        }
        if (list.hidden) return;
        const options = [...list.children];
        if (event.key === 'Enter' && active >= 0) {
            event.preventDefault();
            choose(choices[active]);
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            active = active < 0 ? (event.key === 'ArrowDown' ? 0 : options.length-1)
                : (active+(event.key === 'ArrowDown' ? 1 : -1)+options.length)%options.length;
            options.forEach((option,i)=>option.setAttribute('aria-selected',String(i===active)));
            control.setAttribute('aria-activedescendant',options[active].id);
            options[active].scrollIntoView({block:'nearest'});
        }
    });
    return close;
}

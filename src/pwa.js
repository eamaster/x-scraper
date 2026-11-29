import { button, el } from './components/ui.js';

export function setupPwa(install, notice) {
    let prompt;
    window.addEventListener('beforeinstallprompt',event=>{
        event.preventDefault();
        prompt=event;
        install.hidden=false;
    });
    install.addEventListener('click',async ()=>{
        const available=prompt;
        prompt=null;
        install.hidden=true;
        if (available) await available.prompt().catch(()=>{});
    });
    window.addEventListener('appinstalled',()=>{prompt=null;install.hidden=true;});
    if (!('serviceWorker' in navigator)) return;
    const hadController=Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange',()=>{
        if (hadController) location.reload();
    },{once:true});
    navigator.serviceWorker.register(new URL('../sw.js',import.meta.url),{type:'module'}).then(registration=>{
        const show=()=>{
            if (!registration.waiting) return;
            notice.replaceChildren(el('span','Update available'),button('Refresh',()=>{
                registration.waiting?.postMessage('activate');
            }));
            notice.hidden=false;
        };
        show();
        registration.addEventListener('updatefound',()=>{
            registration.installing?.addEventListener('statechange',show);
        });
    }).catch(()=>{});
}

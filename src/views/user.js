import { insights } from '../components/insights.js';
import { autocomplete } from '../components/autocomplete.js';
import { posts, users } from '../api/normalize.js';
import { chart, timeline } from '../charts/index.js';
import { button, controlBar, el, empty, exportMenu, itemCard, limit, postWorkspace, userCard } from '../components/ui.js';
import { result, segments, textField } from './shared.js';

export function user(root, api, value) {
    const handle = textField('Username','Username or @handle');
    handle.control.value = value ?? '';
    const closeSuggestions=autocomplete(handle,{peopleOnly:true});
    const max = limit();
    const profile = el('div'), output = el('div');
    const getProfile = async get => {
        const data = await get('profile',{username:handle.control.value.trim().replace(/^@/,'')});
        const account = users(data)[0];
        if (!account) throw new Error('Profile not found. Check the username.');
        return account;
    };
    const load = () => api.run(profile,async get=>{
        closeSuggestions();
        const account = await getProfile(get);
        const section = el('section');
        section.append(itemCard('@'+account.handle+' · '+account.name,account.description),exportMenu(()=>account));
        const ratio = account.following>0 && account.followers!=null ? account.followers/account.following : null;
        section.append(chart('Follower-to-following ratio','Followers per account followed',ratio==null ? null : {
            series:[{type:'gauge',max:Math.max(1,Math.ceil(ratio)),progress:{show:true},detail:{formatter:value=>value.toFixed(2)+'×'},data:[{value:ratio}]}]
        },[['Followers',account.followers??'Unavailable'],['Following',account.following??'Unavailable']]));
        section.append(insights([account],{button,el},'people'));
        return section;
    });
    const categories = [['Tweets','userPosts'],['Replies','replies'],['Media','media'],['Likes','userLikes'],
        ['Followers','followers'],['Following','following'],['Verified followers','verified']];
    root.append(controlBar([handle,max],'Get profile',()=>{
        api.cancel(output);
        output.replaceChildren();
        load();
    }),profile,segments(categories,(key,label,control)=>api.run(output,async get=>{
        closeSuggestions();
        const account = await getProfile(get);
        if (!/^\d+$/.test(account.id)) throw new Error('The provider did not return a usable account ID.');
        const data = await get(key,{user:account.id,count:max.control.value});
        if (['followers','following','verified'].includes(key)) {
            const rows = users(data);
            control.textContent=label+' ('+rows.length+')';
            return result(label,rows,row=>userCard(row,api),'people');
        }
        const rows = posts(data).slice(0,+max.control.value);
        control.textContent=label+' ('+rows.length+')';
        if (!rows.length) return empty();
        const section = el('div');
        if (key === 'userPosts') section.append(timeline(rows,true));
        section.append(postWorkspace(rows,api));
        return section;
    })),output);
    if (value) load();
}

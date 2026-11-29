import { ranking } from '../config.js';
import { named, posts, records, users } from '../api/normalize.js';
import { button, controlBar, el, empty, exportMenu, itemCard, limit, postWorkspace, userCard } from '../components/ui.js';
import { postResults, result, segments, textField } from './shared.js';

const collectionConfig = {
    list:{label:'List', title:'Lists', search:'lists', id:'listId', tabs:[['Timeline','timeline','posts'],
        ['Members','listMembers','users'],['Followers','listFollowers','users']]},
    community:{label:'Community', title:'Communities', search:'communities',id:'communityId',
        tabs:[['Tweets','communityPosts','posts'],['Members','communityMembers','users'],
            ['Moderators','moderators','users'],['About','about','details']]}
};

export function collection(root,api,kind) {
    const spec = collectionConfig[kind];
    const query = textField('Search '+spec.title.toLowerCase(),'Keyword');
    const id = textField(spec.label+' ID','Paste an ID or select a result');
    const max = limit();
    const matches = el('div'), details = el('div');
    const value = () => {
        const selected = id.control.value.trim();
        if (!/^\d+$/.test(selected)) throw new Error('Select a result or enter a numeric ID.');
        return selected;
    };
    function showDetails(data) {
        const rows = named(data,kind);
        if (rows.length) return result(spec.label+' details',rows,row=>itemCard(row.name,row.description));
        const text = el('pre',JSON.stringify(data,null,2));
        const section = el('details');
        section.append(el('summary','View response details'),text,exportMenu(()=>data));
        return section;
    }
    const load = () => api.run(details,async get=>showDetails(await get(kind,{[spec.id]:value()})));
    root.append(controlBar([query],'Search',()=>api.run(matches,async get=>{
        const data = await get(spec.search,{query:query.control.value.trim(),count:max.control.value});
        return result(spec.title,named(data,kind),row=>itemCard(row.name,row.description,['Select '+spec.label.toLowerCase(),()=>{
            id.control.value=row.id;
            load();
        }]));
    })),matches,controlBar([id,max],'Get details',load),segments(spec.tabs,(key,label,control)=>{
        const format = spec.tabs.find(item=>item[1]===key)[2];
        api.run(details,async get=>{
            const data = await get(key,{[spec.id]:value(),count:max.control.value,
                ...(key==='communityPosts'?{...ranking,searchType:'Default'}:{})});
            if (format==='details') return showDetails(data);
            const rows = (format==='users' ? users(data) : posts(data)).slice(0,+max.control.value);
            control.textContent=label+' ('+rows.length+')';
            return format==='users' ? result(label,rows,row=>userCard(row,api)) : rows.length ? postWorkspace(rows,api) : empty();
        });
    }),details);
    if (kind==='community') {
        root.append(button('Browse topics',()=>api.run(matches,async get=>{
            const data = await get('topics',{});
            const topics = [...new Map([...records(data)].flatMap(node=>{
                const id = node.topic_id ?? node.topicId;
                const name = node.topic_name ?? node.name;
                return id && name ? [[String(id),{id:String(id),name}]] : [];
            })).values()];
            return result('Community topics',topics,row=>itemCard(row.name,'',['Explore timeline',()=>{
                api.run(details,async get=>postResults(await get('explore',{topicId:row.id}),api));
            }]));
        }),{'data-network':''}));
    }
}

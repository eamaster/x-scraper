import { searchTypes } from '../config.js';
import { posts, records, users } from '../api/normalize.js';
import { controlBar, el, empty, field, itemCard, limit, postWorkspace, userCard } from '../components/ui.js';
import { result, textField } from './shared.js';

export function search(root, api) {
    const query = textField('Query','Keyword, #hashtag, or @handle');
    const type = field('Result type',{choices:searchTypes});
    const max = limit();
    const output = el('div');
    const submit = () => api.run(output,async get=>{
        const params = {query:query.control.value.trim(),type:type.control.value,count:max.control.value};
        const extract = params.type === 'People' ? users : posts;
        let rows = extract(await get('search',params));
        if (!rows.length) rows = extract(await get('legacySearch',params));
        rows = rows.slice(0,+params.count);
        return params.type === 'People' ? result('People',rows,row=>userCard(row,api))
            : rows.length ? postWorkspace(rows,api) : empty('No posts were returned.');
    });
    const suggestions = el('details');
    suggestions.append(el('summary','Find search suggestions'));
    const term = textField('Name or topic','Start typing a name or topic');
    const matches = el('div');
    suggestions.append(controlBar([term],'Get suggestions',()=>api.run(matches,async get=>{
        const data = await get('autocomplete',{value:term.control.value.trim()});
        const options = [...new Set([...records(data)].flatMap(node=>[
            node.screen_name && '@'+node.screen_name,node.topic_name,node.screenName && '@'+node.screenName
        ].filter(Boolean)))];
        return result('Suggestions',options.map(name=>({name})),({name})=>itemCard(name,'',['Search',()=>{
            query.control.value=name;submit();
        }]));
    })),matches);
    root.append(controlBar([query,type,max],'Search',submit),suggestions,output);
}

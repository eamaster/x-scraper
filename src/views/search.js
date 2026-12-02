import { searchTypes } from '../config.js';
import { posts, users } from '../api/normalize.js';
import { controlBar, el, empty, field, limit, postWorkspace, userCard } from '../components/ui.js';
import { autocomplete } from '../components/autocomplete.js';
import { result, textField } from './shared.js';

export function search(root, api) {
    const query = textField('Query','Keyword, #hashtag, or @handle');
    const type = field('Result type',{choices:searchTypes});
    const max = limit();
    const output = el('div');
    const closeSuggestions = autocomplete(query,{peopleOnly:()=>type.control.value==='People'});
    const submit = () => {
        closeSuggestions();
        return api.run(output,async get=>{
            const params = {query:query.control.value.trim(),type:type.control.value,count:max.control.value};
            if (!params.query) return empty('Enter a search query.');
            const extract = params.type === 'People' ? users : posts;
            let rows = extract(await get('search',params));
            if (!rows.length) rows = extract(await get('legacySearch',params));
            rows = rows.slice(0,+params.count);
            return params.type === 'People' ? result('People',rows,row=>userCard(row,api),'people')
                : rows.length ? postWorkspace(rows,api) : empty('No posts were returned.');
        });
    };
    root.append(controlBar([query,type,max],'Search',submit),output);
}

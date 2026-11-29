export function count(value) {
    if (value == null || !['string','number'].includes(typeof value) || !String(value).trim()) return null;
    const n = Number(value);
    return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

export function* records(data) {
    const queue = [data];
    for (let i = 0; i < queue.length; i++) {
        const node = queue[i];
        if (!node || typeof node !== 'object') continue;
        if (!Array.isArray(node)) yield node;
        for (const [key,value] of Object.entries(node)) {
            if (value && typeof value === 'object' && !/quoted_status|retweeted_status|^instructions_metadata/.test(key)) queue.push(value);
        }
    }
}

function unique(items, key) {
    return [...new Map(items.map(item => [item[key],item]).reverse()).values()].reverse();
}

export function user(node) {
    const legacy = node?.legacy ?? node;
    const handle = node?.core?.screen_name ?? legacy?.screen_name ?? legacy?.username;
    if (!handle) return null;
    return {
        id:String(node.rest_id ?? legacy.id_str ?? legacy.id ?? handle), handle,
        name:node.core?.name ?? legacy.name ?? handle, description:legacy.description ?? '',
        followers:count(legacy.followers_count), following:count(legacy.friends_count)
    };
}

export function users(data) {
    const all = [...records(data)];
    const matches = all.filter(node => node.__typename === 'User' || node.core?.screen_name ||
        node.legacy?.screen_name || node.screen_name || node.username).map(user).filter(Boolean);
    return unique(matches,'handle');
}

export function posts(data) {
    const all = [...records(data)];
    const authors = new Map();
    for (const node of all) {
        const owner = user(node);
        if (owner) authors.set(owner.id,owner.handle);
    }
    const out = [];
    for (const node of all) {
        const legacy = node.legacy ?? node;
        const id = node.rest_id ?? legacy.id_str ?? legacy.id;
        const body = node.note_tweet?.note_tweet_results?.result?.text ?? legacy.full_text ?? legacy.text;
        if (!id || typeof body !== 'string') continue;
        const timestamp = Date.parse(legacy.created_at ?? node.created_at);
        out.push({id:String(id),text:body,
            author:user(node.core?.user_results?.result ?? node.user ?? legacy.user)?.handle ??
                authors.get(String(legacy.user_id_str ?? legacy.user_id)) ?? null,
            timestamp:Number.isFinite(timestamp) ? timestamp : null,
            likes:count(legacy.favorite_count ?? legacy.favourites_count), reposts:count(legacy.retweet_count),
            replies:count(legacy.reply_count), views:count(node.views?.count ?? legacy.view_count),
            media:Boolean(legacy.extended_entities?.media?.length || legacy.entities?.media?.length)
        });
    }
    return unique(out,'id');
}

export function named(data, kind) {
    const fields = kind === 'list' ? ['member_count','subscriber_count','mode'] : ['member_count','moderator_count','join_policy'];
    return unique([...records(data)].flatMap(node => {
        const id = node.rest_id ?? node.id_str ?? node.id ?? node.list_id ?? node.community_id;
        if (!id || !(node.name || node.community_name) ||
            !(String(node.__typename ?? '').toLowerCase().includes(kind) || fields.some(key => key in node))) return [];
        return [{id:String(id),name:node.name ?? node.community_name, description:node.description ?? '', count:count(node.member_count)}];
    }),'id');
}

export const proxy = 'https://twitter-api-proxy.smah0085.workers.dev/';
export const upstream = 'twitter241.p.rapidapi.com';
export const origins = ['https://hesam.me'];
export const limits = { standard: 20, interactions: 40, max: 100, page: 12, chart: 12 };
export const policy = { defaultTTL: 240, trendsTTL: 600, locationsTTL: 86400, timeout: 12000, retryDelay: 400, maxCache: 64, quotaFallback: 30 };
export const locations = [['Worldwide', '1'], ['United States', '23424977'], ['United Kingdom', '23424975'], ['Qatar', '2424766'], ['Paris', '615702']];
export const searchTypes = ['Top', 'Latest', 'People', 'Photos', 'Videos'];
export const palette = ['#6366f1','#059669','#c07812','#df4674','#0891b2','#9856dc'];
export const emptyChartColor = '#dce5f4';
export const chartLibrary = new URL("../vendor/echarts.js", import.meta.url).href;
export const ranking = { rankingMode: 'Relevance' };
const route = (path, keys = '', ttl = policy.defaultTTL) => ({path: '/' + path, keys: keys.split(' ').filter(Boolean), ttl});
export const routes = {
    search: route('search-v2','query type count'), legacySearch: route('search','query type count'),
    autocomplete: route('autocomplete','value'), profile: route('user','username'),
    userPosts: route('user-tweets','user count'), replies: route('user-replies-v2','user count'),
    media: route('user-media','user count'), userLikes: route('user-likes','user count'),
    followers: route('followers','user count'), following: route('followings','user count'),
    verified: route('verified-followers','user count'), tweet: route('tweet-v2','pid'),
    comments: route('comments-v2','pid count rankingMode'), reposts: route('retweets','pid count'),
    quotes: route('quotes','pid count'), likes: route('likes','pid count'),
    communities: route('search-community','query count'), topics: route('community-topics'),
    explore: route('explore-community-timeline','topicId'), community: route('community-details','communityId'),
    communityPosts: route('community-tweets','communityId count searchType rankingMode'),
    communityMembers: route('community-members','communityId'), moderators: route('community-moderators','communityId'),
    about: route('community-about','communityId'), lists: route('search-lists','query'),
    list: route('list-details','listId'), timeline: route('list-timeline','listId'),
    listMembers: route('list-members','listId count'), listFollowers: route('list-followers','listId count'),
    locations: route('trends-locations','',policy.locationsTTL), trends: route('trends-by-location','woeid',policy.trendsTTL)
};
export const metrics = [['likes','Likes',3,'♡'],['reposts','Reposts',1,'↻'],['replies','Replies',2,'↩']];
export const typeahead = { minLength: 2, delay: 275, limit: 8 };

export const navigation = [
    ['search','Search','1','M21 21l-5-5m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z'],
    ['user','User Info','2','M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z'],
    ['tweet','Tweet Details','3','M5 3h14v14H9l-4 4V3Zm4 5h6m-6 4h6'],
    ['community','Communities','4','M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m3-6a4 4 0 0 1 3 4v2M12 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm4-3a3 3 0 0 1 0 6'],
    ['lists','Lists','5','M8 6h13M8 12h13M8 18h13M3 6h1m-1 6h1m-1 6h1'],
    ['trends','Trends','6','M3 19h18M5 15l5-5 4 3 6-7m-5 0h5v5']
];
export const home = navigation[0][0];
export const themeIcons = {
    light:'M20.9 13.2A9 9 0 0 1 10.8 3.1 9 9 0 1 0 20.9 13.2Z',
    dark:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5m-2 7a5 5 0 1 1-10 0 5 5 0 1 1 10 0Z'
};
export const pwa = {
    name:'X Scraper', short_name:'X Scraper', description:'Search and analyze public posts',
    start_url:'./', scope:'./', display:'standalone',
    icons:[
        {src:'favicon.svg',sizes:'any',type:'image/svg+xml',purpose:'any'},
        {src:'icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},
        {src:'icon-512.png',sizes:'512x512',type:'image/png',purpose:'any maskable'}
    ]
};
export const offlineCache = {prefix:'x-scraper-', maxEntries:48};

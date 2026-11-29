export const proxy = 'https://twitter-api-proxy.smah0085.workers.dev/';
export const upstream = 'twitter241.p.rapidapi.com';
export const origins = ['https://hesam.me'];
export const limits = { standard: 20, interactions: 40, max: 100, page: 12, chart: 12 };
export const policy = { defaultTTL: 240, trendsTTL: 600, locationsTTL: 86400, timeout: 12000, retryDelay: 400, maxCache: 64, quotaFallback: 30 };
export const locations = [['Worldwide', '1'], ['United States', '23424977'], ['United Kingdom', '23424975'], ['Qatar', '2424766'], ['Paris', '615702']];
export const searchTypes = ['Top', 'Latest', 'People', 'Photos', 'Videos'];
export const palette = ['#6366f1','#059669','#c07812','#df4674','#0891b2','#9856dc'];
export const emptyChartColor = '#dce5f4';
export const chartLibrary = 'https://cdn.jsdelivr.net/npm/echarts@5.6.0/dist/echarts.esm.min.js';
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

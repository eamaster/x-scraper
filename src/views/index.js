import { search } from './search.js';
import { user } from './user.js';
import { tweet } from './tweet.js';
import { trends } from './trends.js';
import { collection } from './collections.js';

export const views = { search, user, tweet, trends,
    community:(root,api)=>collection(root,api,'community'),
    lists:(root,api)=>collection(root,api,'list')
};

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium } = require('playwright');

const user = {rest_id:'10',__typename:'User',legacy:{screen_name:'northsky',name:'North Sky',followers_count:42,friends_count:7}};
const posts = [
    {id:'1',date:'2026-11-28T23:00:00Z',likes:0,reposts:'3'},
    {id:'2',date:'2026-11-29T01:00:00Z',likes:12,reposts:4,replies:0},
    {id:'3',date:'invalid',likes:'8',reposts:'broken'}
].map(post=>({__typename:'Tweet',rest_id:post.id,core:{user_results:{result:user}},
    views:{count:'100'},legacy:{full_text:'Sample post '+post.id+(post.id==='2'?' #Aurora @skywatch':''),created_at:post.date,favorite_count:post.likes,
        retweet_count:post.reposts,reply_count:post.replies}}));
const timeline = rows => ({result:{timeline:{instructions:[{entries:rows.map(result=>({
    content:{itemContent:{tweet_results:{result}}}
}))}]}}});
const community = {id_str:'25',name:'Aurora club',member_count:20};
const list = {id_str:'34',name:'Aurora watch',subscriber_count:4};
const fixture = {
    '/user':{result:{data:{user:{result:user}}}},
    '/tweet-v2':{result:{tweetResult:{result:posts[0]}}},
    '/search-community':{result:[community]}, '/community-details':{result:community},
    '/search-lists':{result:[list]}, '/list-details':{result:list}, '/followers':{result:[user]},
    '/trends-locations':{result:[{name:'Manchester',country:'UK',woeid:555}]},
    '/trends-by-location':{result:[{trends:[{name:'Aurora',tweet_volume:17},{name:'Unknown'}]}]}
};

test('six views, real chart library, cross-tab handoffs, theme, exports and failures', async t=>{
    const browser = await chromium.launch({executablePath:process.env.X_SCRAPER_CHROMIUM_PATH});
    t.after(()=>browser.close());
    const page = await browser.newPage({serviceWorkers:'block',viewport:{width:1240,height:900}});
    page.setDefaultTimeout(8000);
    const pageErrors = [];
    const calls = [];
    let releaseOld;
    const oldResponse = new Promise(resolve=>{ releaseOld=resolve; });
    page.on('pageerror',error=>pageErrors.push(error.message));
    await page.addInitScript(()=>{
        window.WORKER_URL_OVERRIDE='http://scraper.test/worker';
        window.CHART_LIBRARY_OVERRIDE='/echarts.js';
    });
    await page.route('http://scraper.test/**',async route=>{
        const url = new URL(route.request().url());
        if (url.pathname==='/analytics-insights') {
            assert.equal(route.request().method(),'POST');
            assert.equal(route.request().postDataJSON().posts,3);
            return route.fulfill({json:{insight:'Reviewed three posts.'}});
        }
        if (url.pathname==='/echarts.js') return route.fulfill({path:'node_modules/echarts/dist/echarts.esm.min.js'});
        if (url.pathname!=='/worker') return route.fulfill({path:url.pathname==='/' ? 'index.html' : url.pathname.slice(1)});
        const key=url.searchParams.get('endpoint'), query=url.searchParams.get('query');
        calls.push(key);
        if (key === '/autocomplete') {
            const value=url.searchParams.get('value');
            if (value==='aur') {
                await oldResponse;
                return route.fulfill({json:{result:{topics:[{name:'Stale suggestion'}]}}}).catch(()=>{});
            }
            return route.fulfill({json:{result:{users:[user],topics:[{topic:{name:'Aurora watch'}}]}}});
        }
        if (query==='quota') return route.fulfill({status:429,json:{error:'Quota',code:'RATE_LIMIT',retryAfter:60}});
        if (query==='empty') return route.fulfill({json:timeline([])});
        return route.fulfill({json:fixture[key] ?? timeline(posts),headers:{'X-Cache':'HIT'}});
    });
    await page.goto('http://scraper.test/');
    const active=()=>page.locator('[role=tabpanel]:visible');
    const tab=name=>page.getByRole('tab',{name,exact:true}).click();
    const trigger=name=>active().getByRole('button',{name,exact:true}).click();
    await active().getByLabel('Query').fill('fixture');
    await trigger('Search');
    await active().getByText('3 of 3 returned posts').waitFor();
    await active().locator('.chart').first().evaluate(node=>node.scrollIntoView({block:'center'}));
    await active().locator('canvas').first().waitFor();
    assert.equal(await page.locator('link[rel=icon]').getAttribute('href'),
        await page.locator('.brand-home img').getAttribute('src'));
    await trigger('Analyze with AI');
    await active().getByText('Reviewed three posts.',{exact:true}).waitFor();
    assert.equal(await active().locator('.chart-card').count(),6);
    await active().getByText('Top hashtags and mentions',{exact:true}).waitFor();
    await active().locator('.chart-card').filter({hasText:'Top hashtags and mentions'}).getByText('View chart data').click();
    await active().getByRole('button',{name:'Open #aurora',exact:true}).click();
    await active().getByText('Active Filter · #aurora').waitFor();
    assert.equal(await active().locator('.item').count(),1);
    await trigger('Clear');
    assert.equal(await active().locator('.item').count(),3);
    await trigger('Analytics');
    assert.match(await active().innerText(),/Replies · 0.0% · 0 avg · 1\/3 posts/);
    await trigger('Show local hours');
    await active().getByText('Local time',{exact:true}).waitFor();
    const theme=page.locator('#theme');
    const themeColor=page.locator('meta[name=theme-color]');
    const before=await themeColor.getAttribute('content');
    await theme.click();
    assert.notEqual(await themeColor.getAttribute('content'),before);
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    await trigger('Posts');
    await active().getByLabel('Sort').selectOption('Likes');
    assert.match(await active().locator('.item').first().innerText(),/Sample post 2/);
    await active().getByLabel('Keyword').fill('post 1');
    assert.equal(await active().locator('.item').count(),1);
    await active().getByText('Export data',{exact:true}).click();
    const download=page.waitForEvent('download');
    await trigger('CSV');
    assert.equal((await download).suggestedFilename(),'x-scraper.csv');
    await trigger('Inspect Tweet');
    await active().getByText('Sample post 1',{exact:true}).waitFor();
    assert.equal(await active().getByLabel('Tweet ID or URL').inputValue(),'1');
    await trigger('Open author');
    await active().getByText('Follower-to-following ratio').waitFor();
    await trigger('Tweets');
    await active().getByText('3 of 3 returned posts').waitFor();
    await trigger('Followers');
    await active().getByText('Followers · 1').waitFor();
    assert.equal(calls.filter(path=>path==='/user').length,1);

    await tab('Communities');
    await active().getByLabel('Search communities').fill('aurora');
    await trigger('Search');
    await trigger('Select community');
    await active().getByText('Community details · 1').waitFor();
    await trigger('Tweets');
    await active().getByText('3 of 3 returned posts').waitFor();

    await tab('Lists');
    await active().getByLabel('Search lists').fill('aurora');
    await trigger('Search');
    await trigger('Select list');
    await active().getByText('List details · 1').waitFor();
    await trigger('Timeline');
    await active().getByText('3 of 3 returned posts').waitFor();

    await tab('Trends');
    await active().getByText('6 searchable locations').waitFor();
    const location=active().getByRole('combobox',{name:'Location',exact:true});
    await location.fill('Manch');
    await active().getByRole('option',{name:'Manchester, UK',exact:true}).click();
    assert.equal(await location.inputValue(),'Manchester, UK');
    await trigger('Get trends');
    await active().getByText('Trending topics by volume').waitFor();
    await active().getByText('Volume unavailable',{exact:true}).waitFor();

    for (const width of [1240,390,320]) {
        await page.setViewportSize({width,height:900});
        for (const label of ['Search','User Info','Tweet Details','Communities','Lists','Trends']) {
            await tab(label);
            assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label+' at '+width);
        }
    }
    await tab('Search');
    await page.setViewportSize({width:390,height:900});
    const query=active().getByRole('combobox',{name:/Query/});
    const oldRequest=page.waitForRequest(r=>r.url().includes('value=aur&') || r.url().endsWith('value=aur'));
    await query.fill('aur');
    await oldRequest;
    await query.fill('aurora');
    await active().getByRole('option',{name:'Aurora watch'}).waitFor();
    releaseOld();
    await query.press('ArrowDown');
    await query.press('Enter');
    assert.equal(await query.inputValue(),'@northsky');
    assert.equal(await query.getAttribute('aria-expanded'),'false');
    assert.equal(calls.filter(path=>path==='/search-v2').length,1);
    await query.fill('aurora');
    await active().getByRole('option',{name:'Aurora watch'}).click();
    assert.equal(await query.inputValue(),'Aurora watch');
    assert.equal(calls.filter(path=>path==='/autocomplete').length,2);
    await query.fill('aurora');
    await active().getByRole('option',{name:'Aurora watch'}).waitFor();
    await query.press('Escape');
    assert.equal(await query.getAttribute('aria-expanded'),'false');
    for (const [query,message] of [['empty','No posts were returned.'],['quota','Try again in 60 seconds.']]) {
        await active().getByLabel('Query').fill(query);
        await trigger('Search');
        await active().getByText(message,{exact:false}).waitFor();
    }
    await tab('Trends');
    await page.getByRole('link',{name:'X Scraper Home'}).click();
    assert.equal(new URL(page.url()).hash,'#search');
    assert.equal(await tabIsSelected(page,'Search'),true);
    await page.keyboard.press('2');
    assert.equal(await tabIsSelected(page,'User Info'),true);
    assert.deepEqual(pageErrors,[]);
});

async function tabIsSelected(page,name) {
    return (await page.getByRole('tab',{name,exact:true}).getAttribute('aria-selected'))==='true';
}

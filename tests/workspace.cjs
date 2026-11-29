const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium } = require('playwright');

const posts = [
    { id: '1', date: '2026-11-28T23:00:00Z', likes: 0, reposts: '3', author: 'NorthSky' },
    { id: '2', date: '2026-11-29T01:00:00Z', likes: 12, reposts: 4, author: 'northsky', replies: 0 },
    { id: '3', date: 'invalid', likes: '8', reposts: 'broken', author: 'fieldnotes' }
].map(post => ({
    __typename: 'Tweet',
    rest_id: post.id,
    core: { user_results: { result: { legacy: { screen_name: post.author } } } },
    legacy: {
        full_text: 'Sample post ' + post.id,
        created_at: post.date,
        favorite_count: post.likes,
        retweet_count: post.reposts,
        reply_count: post.replies
    }
}));

function resultFor(items) {
    const entries = items.map(result => ({ content: { itemContent: { tweet_results: { result } } } }));
    return { result: { timeline: { instructions: [{ entries }] } } };
}

test('search analytics, responsive layouts, result sorting and post details', async t => {
    const browser = await chromium.launch({ executablePath: process.env.X_SCRAPER_CHROMIUM_PATH });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1240, height: 900 } });
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => { window.WORKER_URL_OVERRIDE = 'http://scraper.test/worker'; });
    await page.route('http://scraper.test/**', async route => {
        const url = new URL(route.request().url());
        if (url.pathname !== '/worker') {
            const assets = { '/': 'index.html', '/script.js': 'script.js', '/style.css': 'style.css', '/favicon.svg': 'favicon.svg' };
            const path = assets[url.pathname];
            await (path ? route.fulfill({ path }) : route.fulfill({ status: 404 }));
            return;
        }
        const endpoint = url.searchParams.get('endpoint');
        const query = url.searchParams.get('query');
        if (query === 'error') {
            await route.fulfill({ status: 503 });
        } else if (endpoint === '/tweet-v2') {
            const post = posts.find(item => item.rest_id === url.searchParams.get('pid'));
            await route.fulfill({ json: { result: { tweetResult: { result: post } } } });
        } else if (endpoint === '/autocomplete') {
            await route.fulfill({ json: {} });
        } else {
            await route.fulfill({ json: resultFor(query === 'empty' ? [] : posts) });
        }
    });
    await page.goto('http://scraper.test/');
    const query = page.locator('#search-query');
    const results = page.locator('#search-results');
    await query.fill('<b>fixture</b>');
    await query.press('Enter');
    const panels = results.locator('.analytics-panel');
    await panels.first().waitFor();
    assert.equal(await panels.count(), 4);
    assert.match(await panels.nth(0).innerText(), /2\/3 posts dated[\s\S]*2026-11-28[\s\S]*2026-11-29/);
    assert.match(await panels.nth(1).innerText(), /Likes\s+20\s+3\/3 posts[\s\S]*Reposts\s+7\s+2\/3 posts[\s\S]*Replies\s+0\s+1\/3 posts/);
    assert.match(await panels.nth(2).innerText(), /@northsky\s+2/);
    assert.match(await panels.nth(3).innerText(), /01:00\s+1[\s\S]*23:00\s+1/);
    assert.equal(await results.locator('.results-heading b').count(), 0);

    for (const width of [1240, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 900 });
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        const first = await panels.first().boundingBox();
        const second = await panels.nth(1).boundingBox();
        assert(width <= 768 ? second.y > first.y : second.x > first.x);
    }
    await results.getByRole('button', { name: 'Posts', exact: true }).focus();
    await page.keyboard.press('Enter');
    const sort = results.getByLabel('Sort posts');
    await sort.selectOption('likes');
    assert.match(await results.locator('.tweet-card').first().innerText(), /Sample post 2/);
    await sort.selectOption('newest');
    assert.match(await results.locator('.tweet-card').last().innerText(), /Sample post 3/);
    await results.getByRole('button', { name: 'Analytics' }).click();
    await page.locator('.search-suggestions summary').click();
    await page.locator('#autocomplete-input').fill('fixture');
    await page.locator('#autocomplete-btn').click();
    await page.locator('#suggestion-results h3').waitFor();
    assert.equal(await panels.count(), 4);

    await page.locator('[data-tab=tweet]').click();
    await page.locator('#tweet-search-input').fill('fixture');
    await page.locator('#search-tweets-btn').click();
    const tweetResults = page.locator('#tweet-search-results');
    await tweetResults.getByRole('button', { name: 'Posts', exact: true }).click();
    await tweetResults.getByRole('button', { name: 'View post details' }).first().click();
    await page.locator('#tweet-details').getByText('Sample post 1', { exact: false }).waitFor();
    assert.equal(await page.locator('#tweet-id-input').inputValue(), '1');

    await page.locator('[data-tab=search]').click();
    for (const [value, message] of [['empty', 'No results found for this query.'], ['error', 'Search failed. Try another query.']]) {
        await query.fill(value);
        await query.press('Enter');
        await results.getByText(message).waitFor();
        assert.equal(await panels.count(), 0);
    }
    assert.deepEqual(errors, []);
});

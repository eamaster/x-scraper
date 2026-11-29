const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const {execFileSync} = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const {test} = require('node:test');
const {chromium} = require('playwright');

test('staged PWA has a valid manifest and reloads its shell offline under a project path',async t=>{
    const directory=await fs.mkdtemp(path.join(os.tmpdir(),'x-scraper-pwa-'));
    t.after(()=>fs.rm(directory,{recursive:true,force:true}));
    execFileSync(process.execPath,['scripts/stage.mjs',directory]);
    const manifest=JSON.parse(await fs.readFile(path.join(directory,'manifest.webmanifest'),'utf8'));
    assert.equal(manifest.start_url,'./');
    assert.equal(manifest.display,'standalone');
    for (const key of ['name','short_name','description','background_color','theme_color']) assert(manifest[key]);
    assert(manifest.icons.some(icon=>icon.purpose.includes('maskable')));
    assert.match(await fs.readFile('style.css','utf8'),/\.analytics-grid\s*>\s*:last-child:nth-child\(odd\)\s*\{grid-column:1 \/ -1;/);
    let fail = false, disconnected = false;
    const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png'};
    const server=http.createServer(async (req,res)=>{
        try {
            const parsed=new URL(req.url,'http://localhost');
            if (parsed.pathname==='/proxy') {
                if (disconnected) return req.socket.destroy();
                res.writeHead(fail ? 429 : 200,{'Content-Type':'application/json'});
                return res.end(JSON.stringify(fail ? {error:'quota'} : {result:[]}));
            }
            const archive=parsed.pathname.slice('/x-scraper/'.length) || 'index.html';
            const filename=path.join(directory,archive);
            const contents=await fs.readFile(filename);
            res.writeHead(200,{'Content-Type':types[path.extname(filename)] ?? 'application/octet-stream'});
            res.end(contents);
        } catch {
            res.writeHead(404).end();
        }
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>server.close());
    const origin='http://127.0.0.1:'+server.address().port;
    const config=path.join(directory,'src/config.js');
    await fs.writeFile(config,(await fs.readFile(config,'utf8')).replace(
        /^export const proxy = .*$/m,'export const proxy = '+JSON.stringify(origin+'/proxy')+';'));

    const browser=await chromium.launch({executablePath:process.env.X_SCRAPER_CHROMIUM_PATH});
    t.after(()=>browser.close());
    const context=await browser.newContext();
    const page=await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(origin+'/x-scraper/');
    await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
    const urls=await page.evaluate(async()=>{
        const key=(await caches.keys()).find(name=>name.includes('shell'));
        return (await (await caches.open(key)).keys()).map(request=>new URL(request.url).pathname);
    });
    assert(urls.includes('/x-scraper/vendor/echarts.js'));
    assert(urls.includes('/x-scraper/src/main.js'));
    const api=origin+'/proxy?endpoint=%2Fsearch&query=aurora';
    const fetchResult=url=>page.evaluate(async url=>{
        const response=await fetch(url);
        return [response.status,response.headers.get('X-Cache'),await response.json()];
    },url);
    assert.deepEqual(await fetchResult(api),[200,null,{result:[]}]);
    fail=true;
    assert.deepEqual(await fetchResult(api),[429,null,{error:'quota'}]);
    disconnected=true;
    await context.setOffline(true);
    assert.deepEqual(await fetchResult(api),[200,'OFFLINE',{result:[]}]);
    assert.equal((await fetchResult(api+'&different=1'))[0],503);
    await page.reload();
    await page.getByText('Offline · You can still explore loaded results and export data.').waitFor();
    assert.equal(await page.getByRole('button',{name:'Search',exact:true}).isDisabled(),true);
    await context.setOffline(false);
    await page.waitForFunction(()=>!document.querySelector('button[data-network]').disabled);
    await context.close();
});

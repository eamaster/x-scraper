import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pwa } from '../src/config.js';

const root=process.argv[2] ?? '_site';
const files=['index.html','style.css','favicon.svg','sw.js',...pwa.icons.map(icon=>icon.src)];
await mkdir(root,{recursive:true});
for (const file of new Set(files)) await cp(file,root+'/'+file);
await cp('src',root+'/src',{recursive:true});
await mkdir(root+'/vendor',{recursive:true});
await cp('node_modules/echarts/dist/echarts.esm.min.js',root+'/vendor/echarts.js');
await cp('node_modules/echarts/LICENSE',root+'/vendor/ECharts-LICENSE.txt');
await cp('node_modules/echarts/NOTICE',root+'/vendor/ECharts-NOTICE.txt');
const css=await readFile('style.css','utf8');
const theme=css.match(/--app-theme:\s*(#[\da-f]{6})/i)?.[1];
if (!theme) throw new Error('Missing light theme color');
const manifest=JSON.stringify({...pwa,background_color:theme,theme_color:theme},null,2)+'\n';
await writeFile('manifest.webmanifest',manifest);
await writeFile(root+'/manifest.webmanifest',manifest);
const assets=[...new Set([...files,'manifest.webmanifest','vendor/echarts.js',
    ...(await readdir('src',{recursive:true})).filter(file=>file.endsWith('.js')).map(file=>'src/'+file)])].sort();
const hash=createHash('sha256');
for (const path of assets) hash.update(await readFile(root+'/'+path));
await writeFile(root+'/pwa-assets.js','export const release = '+JSON.stringify(hash.digest('hex').slice(0,16))+
    ';\nexport const assets = '+JSON.stringify(assets)+';\n');

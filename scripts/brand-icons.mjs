import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pwa } from '../src/config.js';

const source=pwa.icons.find(icon=>icon.type==='image/svg+xml').src;
const svg=readFileSync(source,'utf8');
const background=svg.match(/<rect[^>]+fill="(#[0-9a-f]{6})"/i)?.[1];
if (!background) throw new Error('Logo background is missing.');
const directory=mkdtempSync(join(tmpdir(),'x-scraper-icons-'));
try {
    const maskable=join(directory,'maskable.svg');
    writeFileSync(maskable, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">'+
        '<rect width="100" height="100" fill="'+background+'"/>'+
        svg.replace('<svg ','<svg x="11.5" y="11.5" width="77" height="77" ')+'</svg>');
    for (const icon of pwa.icons.filter(icon=>icon.type==='image/png')) {
        execFileSync('inkscape',['--export-type=png','--export-filename='+icon.src,
            '--export-width='+icon.sizes.split('x')[0],icon.purpose.includes('maskable')?maskable:source]);
    }
} finally {rmSync(directory,{recursive:true,force:true});}

// node render.mjs entrada.svg salida.png escala
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path'; import os from 'node:os';
const R = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const { chromium } = createRequire(R + '/package.json')('playwright');
const [,, ent, sal, esc='2'] = process.argv;
const cache = path.join(os.homedir(), '.cache/ms-playwright');
const d = readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).sort().reverse()[0];
const exe = path.join(cache, d, 'chrome-headless-shell-linux64/chrome-headless-shell');
const svg = readFileSync(ent, 'utf8').replace(/^<\?xml[^>]*>/, '');
const fuentes = `
@font-face{font-family:'Microgramma D Extended';font-weight:bold;src:url(file://${R}/src/assets/fonts/MicrogrammaDBoldExtended.woff2)}
@font-face{font-family:'Microgramma D Extended';font-weight:500;src:url(file://${R}/src/assets/fonts/MicrogrammaDMediumExtended.woff2)}
@font-face{font-family:'Microgramma Extended';font-weight:bold;src:url(file://${R}/src/assets/fonts/MicrogrammaDBoldExtended.woff2)}
@font-face{font-family:'Microgramma Extended';font-weight:500;src:url(file://${R}/src/assets/fonts/MicrogrammaDMediumExtended.woff2)}
body{margin:0;background:#e8e4e0} svg{display:block;width:760px;height:760px}`;
const b = await chromium.launch({ executablePath: exe });
const p = await b.newPage({ viewport: { width: 760, height: 760 }, deviceScaleFactor: Number(esc) });
const tmp = path.join(path.dirname(path.resolve(sal)), '_render.html');
writeFileSync(tmp, `<html><head><style>${fuentes}</style></head><body>${svg}</body></html>`);
await p.goto('file://' + tmp);
await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
await p.screenshot({ path: sal });
await b.close();

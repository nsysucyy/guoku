// 分享預覽圖，改了 tools/og.html 再跑。
// 分頁圖示跟官網同一套，不在這裡做：在 on4g-site 跑 node tools/favicons.js stamp <這裡的 src/static>，再把 index.html 的 ?v= 加一。
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright'); const root = new URL('..', import.meta.url).pathname;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.goto('file://' + root + 'tools/og.html'); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: root + 'src/static/og.jpg', type: 'jpeg', quality: 88 });
await b.close();

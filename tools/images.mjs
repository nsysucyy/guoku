// 分享預覽圖和手機桌面圖示。改了 tools/og.html 或 src/icon.svg 再跑。
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire('/')('playwright'); const root = new URL('..', import.meta.url).pathname;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.goto('file://' + root + 'tools/og.html'); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: root + 'src/static/og.jpg', type: 'jpeg', quality: 88 });
await p.setViewportSize({ width: 180, height: 180 }); await p.setContent(`<body style="margin:0;background:#1c5542">${fs.readFileSync(root + 'src/icon.svg', 'utf8').replace('<svg ', '<svg width="180" height="180" ')}`); await p.screenshot({ path: root + 'src/static/icon-180.png' }); await b.close();

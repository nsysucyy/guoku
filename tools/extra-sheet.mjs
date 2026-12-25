// 把 12 種結局的「國庫日報」號外全部畫出來看：node tools/extra-sheet.mjs → tests/shots/extra-*.png 和 extra-sheet.png
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs';
const { chromium } = createRequire('/')('playwright'); const root = new URL('..', import.meta.url).pathname; fs.mkdirSync(root + 'tests/shots', { recursive: true });
const T = { js: 'text/javascript', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const p = q.url.split('?')[0]; if (p === '/') { r.setHeader('content-type', 'text/html; charset=utf-8'); return r.end('<!DOCTYPE html><style>@font-face{font-family:Kai;src:url(/fonts/kai.woff2)}</style><body>'); } try { const b = fs.readFileSync(root + 'src' + p); r.setHeader('content-type', T[p.split('.').pop()] || 'text/plain'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(8416);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1660, height: 1400 } }); p.on('pageerror', (e) => { console.log('錯誤', e); process.exitCode = 1; });
await p.goto('http://127.0.0.1:8416/');
const out = await p.evaluate(async () => {
  const { drawExtra } = await import('/extra.js'); const { ENDINGS } = await import('/endings.js'); const res = {}; const t = performance.now();
  for (const [i, end] of ENDINGS.entries()) {
    const cv = await drawExtra({ end, date: i % 2 ? '第 2 年冬' : '第 4 年冬', lead: ['小明院長做了 2 年 2 季', '這任院長做了 1 季', 'ABCDEFGH院長做了 3 年 3 季'][i % 3], rows: [{ name: '國庫', from: '3,200', to: i % 2 ? '−1,226 億' : '12,226 億', good: !(i % 2) }, { name: '物價', from: '2.4%', to: '6.3%', good: false }, { name: '失業', from: '3.6%', to: '3.4%', good: true }, { name: '台幣', from: '31.5', to: '31.5' }, { name: '民調', from: '50%', to: '41%', good: false }, { name: '立院', from: '56', to: '49 席', good: false }] });
    res[end.id] = cv.toDataURL('image/png'); const im = new Image(); im.src = res[end.id]; im.width = 400; im.style.margin = '5px'; document.body.append(im); await im.decode();
  }
  return { res, ms: Math.round((performance.now() - t) / ENDINGS.length) };
});
for (const [k, v] of Object.entries(out.res)) fs.writeFileSync(`${root}tests/shots/extra-${k}.png`, Buffer.from(v.split(',')[1], 'base64'));
console.log(`每張 ${out.ms} 毫秒，檔案 ${Object.values(out.res).map((v) => Math.round(v.length * 0.75 / 1024)).join(' ')} KB`);
await p.screenshot({ path: root + 'tests/shots/extra-sheet.png', fullPage: true }); await b.close(); srv.close();

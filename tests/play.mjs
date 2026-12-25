// 用真的瀏覽器玩：手機、小手機、電腦各玩完一局，並檢查連點、重新整理、壞存檔、版面。
// node tests/play.mjs [--shots]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { chromium, devices } = createRequire('/')('playwright');
const SHOTS = process.argv.includes('--shots'); const PORT = 8415; const URL_ = `http://127.0.0.1:${PORT}/`;
const root = new URL('..', import.meta.url).pathname;
const srv = spawn('python3', [root + 'server.py'], { env: { ...process.env, GUOKU_PORT: PORT }, stdio: 'ignore' });
fs.mkdirSync(root + 'tests/shots', { recursive: true });
for (let i = 0; i < 50; i++) { try { if ((await fetch(URL_ + 'healthz')).ok) break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
const browser = await chromium.launch({ env: { ...process.env, LC_ALL: 'C.UTF-8' } }); // 沒有設語系時，中文檔名會變成 download
let failed = 0;
const it = async (name, fn) => { const t = Date.now(); try { await fn(); console.log(`ok   ${name}（${((Date.now() - t) / 1000).toFixed(1)}s）`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${String(e.stack || e).split('\n').slice(0, 6).join('\n     ')}`); } };
async function open(o, extra = {}) {
  const ctx = await browser.newContext({ ...o, ...extra }); const page = await ctx.newPage(); page.errors = [];
  page.on('console', (m) => m.type() === 'error' && page.errors.push(m.text())); page.on('pageerror', (e) => page.errors.push(String(e)));
  page.on('request', (r) => { if (!r.url().startsWith(URL_) && !r.url().startsWith('data:')) page.errors.push('連到外面：' + r.url()); });
  await page.goto(URL_); return page;
}
const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('guoku_game')));
async function layoutOk(p, where) {
  const bad = await p.evaluate(() => {
    const out = []; const w = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > w) out.push('水平捲動 ' + document.documentElement.scrollWidth);
    for (const b of document.querySelectorAll('button:not([disabled])')) { const r = b.getBoundingClientRect(); if (r.width && (r.left < -1 || r.right > w + 1)) out.push('按鈕超出 ' + b.textContent); if (r.width && r.height < 34) out.push('按鈕太小 ' + b.textContent + r.height); }
    for (const e of document.querySelectorAll('.face,.chip,.stat .v,.stat .k,.vert,h1,h2,.note p,.body')) if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline') out.push('字被切 ' + e.textContent.slice(0, 20));
    const f = [...document.querySelectorAll('.cols .stamp')]; for (const s of f) { const r = s.getBoundingClientRect(); for (const c of s.querySelectorAll('.face,.chip')) { const q = c.getBoundingClientRect(); if (q.left < r.left - 1 || q.right > r.right + 1) out.push('印章字超出 ' + c.textContent); } }
    return out;
  });
  assert.deepEqual(bad, [], where);
}
async function playThrough(p, tag, choose = (n) => Math.floor(Math.random() * n)) {
  const shot = async (n) => { if (SHOTS) await p.screenshot({ path: `${root}tests/shots/${tag}-${n}.png` }); };
  const seen = new Set(); const once = async (n) => { if (!seen.has(n)) { seen.add(n); await shot(n); } };
  for (let i = 0; i < 500; i++) {
    const cls = await p.evaluate(() => document.getElementById('app').className);
    if (cls === 'ending') { await layoutOk(p, 'ending'); await shot('ending'); return; }
    if (i % 3 === 0 || !seen.has(cls)) await layoutOk(p, cls);
    if (cls.includes('opening')) { const q = (await state(p)).q; await p.waitForTimeout(q <= 2 ? 550 : 0); await once('opening' + (q === 1 ? 1 : 'n')); await p.click('.dock .btn'); }
    else if (cls.includes('docs')) {
      const n = await p.locator('.stamp:not([disabled])').count();
      if (n) { const rows = await p.locator('.stamps.rows').count(); await once(rows ? 'doc-rows' : 'doc-cols'); await p.locator('.stamp:not([disabled])').nth(choose(n)).click(); await p.waitForSelector('.note'); if (!seen.has('stamped')) { await p.waitForTimeout(500); await once('stamped'); } await layoutOk(p, 'stamped'); }
      await p.click('.dock .btn');
    } else if (cls.includes('yuan')) {
      await once('yuan'); const c = p.locator('.bill-head'); await c.nth(i % (await c.count())).click();
      if (await p.locator('.deal').count()) { await p.locator('.deal').nth(1).click(); await layoutOk(p, 'deals'); if (!seen.has('deals')) { await p.locator('.bill.open').scrollIntoViewIfNeeded(); await once('deals'); } }
      await p.click('.dock .btn');
    } else if (cls.includes('vote')) {
      const b = p.locator('.dock .btn'); if ((await b.textContent()) === '直接看結果') { if (!seen.has('vote-mid')) { await p.waitForTimeout(1100); await once('vote-mid'); } if (await b.textContent() === '直接看結果') await b.click(); }
      await p.waitForSelector('.dock .btn:has-text("看這季的結果")'); if (!seen.has('vote')) { await p.waitForTimeout(300); await once('vote'); } await p.click('.dock .btn');
    } else if (cls.includes('report')) { await once('report'); await p.click('.dock .btn'); } else throw new Error('不知道在哪：' + cls);
  }
  throw new Error('玩不完');
}

const phone = devices['iPhone 13'];
await Promise.all([
  it('iPhone：從上任玩到結局', async () => {
    const p = await open(phone); if (SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: root + 'tests/shots/phone-home.png' }); }
    await layoutOk(p, 'home'); await p.fill('#name', '小明'); await p.click('text=上任 >> nth=-1'); await playThrough(p, 'phone', () => 0);
    assert.match(await p.textContent('.lead'), /小明當了/); await p.click('text=/看過的結局/'); assert.equal(await p.locator('.ends .got').count(), 1); assert.deepEqual(p.errors, []);
  }),
  it('320px 小手機：玩完一局', async () => { const p = await open({ ...phone, viewport: { width: 320, height: 568 } }, { reducedMotion: 'reduce' }); await layoutOk(p, 'home'); await p.click('.go .btn'); await playThrough(p, 'small'); assert.deepEqual(p.errors, []); }),
  it('電腦：用鍵盤蓋章，玩完一局', async () => {
    const p = await open({ viewport: { width: 1280, height: 860 } }, { reducedMotion: 'reduce' }); if (SHOTS) await p.screenshot({ path: root + 'tests/shots/desk-home.png', fullPage: true });
    await p.click('.go .btn'); await p.click('.dock .btn'); await p.keyboard.press('1'); await p.waitForSelector('.note'); await p.keyboard.press('Enter'); await p.waitForSelector('.stamp'); await playThrough(p, 'desk'); assert.deepEqual(p.errors, []);
  }),
  ...[['能分享檔案的手機', true, phone], ['不能分享檔案的瀏覽器', false, { ...phone, viewport: { width: 320, height: 568 } }]].map(([who, can, dev]) => it(`號外圖片：${who}`, async () => {
    const p = await open(dev, { reducedMotion: 'reduce' });
    await p.evaluate((ok) => { navigator.canShare = () => ok; navigator.share = (d) => { window.shared = d.files; return Promise.resolve(); }; }, can);
    await p.fill('#name', '龘WWWWWWW'); await p.click('.go .btn'); await playThrough(p, 'extra-' + can, () => 0); await p.click('text=存成號外圖片'); await p.waitForSelector('.extra-box img'); await layoutOk(p, 'extra');
    const r = await p.evaluate(async () => { const i = document.querySelector('.extra-box img'); await i.decode(); const b = i.getBoundingClientRect(); return [i.naturalWidth, i.naturalHeight, i.src.startsWith('data:image/png'), Math.abs(b.width / b.height - 0.8) < 0.01, i.alt.length > 40]; }); assert.deepEqual(r, [1080, 1350, true, true, true]);
    if (SHOTS) await p.screenshot({ path: `${root}tests/shots/extra-box-${can}.png` });
    if (can) { await p.click('text=儲存或傳給朋友'); assert.deepEqual(await p.evaluate(() => window.shared.map((f) => [f.type, f.size > 1e5, /^國庫日報號外-.+\.png$/.test(f.name)])), [['image/png', true, true]]); }
    else { const [d] = await Promise.all([p.waitForEvent('download'), p.click('text=下載圖片')]); assert.match(d.suggestedFilename(), /^國庫日報號外-.+\.png$/); assert.ok(fs.statSync(await d.path()).size > 1e5); }
    await p.click('dialog .close'); await p.waitForSelector('dialog', { state: 'detached' }); assert.deepEqual(p.errors, []);
  })),
  it('今日急件：一天一次、跟四年那局分開、隔天換新的', async () => {
    const ctx = await browser.newContext({ ...phone, reducedMotion: 'reduce' }); const at = (d) => ctx.addInitScript((t) => { Date.now = () => t; }, Date.parse(d + 'T09:00:00+08:00')); await at('2026-12-26');
    const p = await ctx.newPage(); const err = []; p.on('console', (m) => m.type() === 'error' && err.push(m.text())); p.on('pageerror', (e) => err.push(String(e))); await p.goto(URL_);
    await p.fill('#name', '小明'); await p.click('text=上任 >> nth=-1'); await p.click('.dock .btn'); await p.click('.stamp'); const main = await state(p); await p.click('.menu'); await p.click('dialog >> text=/回首頁/');
    assert.match(await p.textContent('.rush'), /12\/26　第 2 號/); await layoutOk(p, 'home'); if (SHOTS) await p.screenshot({ path: root + 'tests/shots/daily-home.png', fullPage: true });
    await p.click('text=接手'); assert.ok(await p.locator('.mess').isVisible()); await layoutOk(p, 'mess'); if (SHOTS) await p.screenshot({ path: root + 'tests/shots/daily-open.png', fullPage: true });
    await p.click('.dock .btn'); await p.click('.stamp'); await p.click('.menu'); assert.equal(await p.locator('dialog >> text=/辭職/').count(), 0); await p.click('dialog >> text=/回首頁/');
    assert.match(await p.textContent('.rush'), /你做到第 3 年春/); await p.click('text=繼續收拾'); await playThrough(p, 'daily', () => 0);
    assert.match(await p.textContent('.lead'), /小明接手當了/); assert.equal(await p.locator('.rush .strip i').count(), 8); await layoutOk(p, 'daily-end'); if (SHOTS) await p.screenshot({ path: root + 'tests/shots/daily-end.png', fullPage: true });
    await p.evaluate(() => { navigator.share = (d) => { window.said = d.text; return Promise.resolve(); }; }); await p.click('text=傳成績給朋友'); const said = await p.evaluate(() => window.said); assert.match(said, /國庫見底 今日急件 12\/26\n前任留下：.+\n我撐了 \d 季.*\n[🟩🟨🟥⬜]{8}\n民調/u); if (SHOTS) console.log(said);
    await p.click('text=存成號外圖片'); await p.waitForSelector('.extra-box img'); if (SHOTS) await p.screenshot({ path: root + 'tests/shots/daily-extra.png' }); await p.click('dialog .close');
    await p.click('text=回首頁'); assert.match(await p.textContent('.rush'), /你撐了 \d 季/); assert.equal(await p.locator('text=接手').count(), 0); await p.reload(); assert.equal(await p.locator('text=接手').count(), 0); if (SHOTS) await p.screenshot({ path: root + 'tests/shots/daily-done.png', fullPage: true });
    assert.deepEqual(await state(p), main, '四年那一局不能被動到'); await p.click('text=我的紀錄'); assert.equal(await p.locator('.days li').count(), 1); await layoutOk(p, 'days'); if (SHOTS) await p.screenshot({ path: root + 'tests/shots/daily-days.png' });
    await at('2026-12-27'); await p.reload(); assert.match(await p.textContent('.rush'), /12\/27　第 3 號/); await p.click('text=接手'); await p.click('.dock .btn'); await p.click('.stamp');
    await at('2026-12-28'); await p.reload(); assert.match(await p.textContent('.rush'), /這件是 12\/27 的/); await layoutOk(p, 'late'); await p.click('text=改接今天的'); assert.ok(await p.locator('.mess').isVisible()); await p.reload(); assert.match(await p.textContent('.rush'), /12\/28　第 4 號/); assert.deepEqual(err, []);
  }),
  it('印章連點兩下只算一次', async () => {
    const p = await open(phone); await p.click('.go .btn'); await p.click('.dock .btn');
    await p.evaluate(() => { const b = document.querySelectorAll('.stamp'); b[0].click(); b[0].click(); b[1].click(); }); const g = await state(p); assert.equal(g.log.length, 1); assert.equal(await p.locator('.mark').count(), 1);
  }),
  it('批到一半重新整理，還是同一份公文', async () => {
    const p = await open(phone); await p.click('.go .btn'); await p.click('.dock .btn'); await p.click('.stamp'); await p.click('.dock .btn'); const t = await p.textContent('.paper h1'); const a = await state(p);
    await p.reload(); await p.click('text=/繼續/'); assert.equal(await p.textContent('.paper h1'), t); assert.deepEqual(await state(p), a);
    await p.click('.stamp'); const b = await state(p); await p.reload(); await p.click('text=/繼續/'); assert.ok(await p.locator('.note').isVisible()); assert.deepEqual(await state(p), b);
  }),
  it('存檔壞掉不會當機', async () => {
    for (const bad of ['{', 'null', '{"v":1,"q":3}', '{"v":0}', '[]']) { const p = await open(phone); await p.evaluate((x) => { localStorage.setItem('guoku_game', x); localStorage.setItem('guoku_ends', x); localStorage.setItem('guoku_opts', x); localStorage.setItem('guoku_daily', x); localStorage.setItem('guoku_days', x); }, bad); await p.reload(); assert.ok(await p.locator('.go .btn').first().isVisible()); await p.click('.go .btn'); assert.ok(await p.locator('.calendar').isVisible()); assert.deepEqual(p.errors, []); await p.context().close(); }
  }),
  it('不能用儲存空間（無痕）時也能玩', async () => {
    const ctx = await browser.newContext(phone); await ctx.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('不給用'); } }); }); const p = await ctx.newPage(); const err = []; p.on('pageerror', (e) => err.push(String(e)));
    await p.goto(URL_); await p.click('.go .btn'); await p.click('.dock .btn'); await p.click('.stamp'); assert.ok(await p.locator('.note').isVisible()); assert.deepEqual(err, []);
  }),
  it('名字寫 HTML 也只會是文字', async () => { const p = await open(phone); await p.fill('#name', '<b>x</b>'); await p.click('.go .btn'); await p.click('.dock .btn'); await p.click('.stamp'); assert.equal(await p.locator('.mark b').count(), 0); assert.match(await p.textContent('.mark small'), /<b>x/); }),
  it('數字說明、選單打得開也關得掉', async () => {
    const p = await open(phone); await p.click('.go .btn'); await p.click('.dock .btn');
    for (let i = 0; i < 6; i++) { await p.locator('.stat').nth(i).click(); await layoutOk(p, 'stat' + i); if (SHOTS && i === 5) await p.screenshot({ path: root + 'tests/shots/phone-stat.png' }); await p.click('dialog .close'); await p.waitForSelector('dialog', { state: 'detached' }); }
    await p.click('.menu'); await p.click('text=關掉聲音'); assert.ok(await p.locator('text=打開聲音').isVisible()); await p.click('dialog >> text=/回首頁/'); assert.ok(await p.locator('text=/繼續/').isVisible()); assert.deepEqual(p.errors, []);
  }),
  it('伺服器：查無網址 404、檔名帶雜湊的存一年、走不出資料夾', async () => {
    assert.equal((await fetch(URL_ + 'nope')).status, 404); assert.equal((await fetch(URL_ + '..%2fserver.py')).status, 404); const r = await fetch(URL_); assert.equal(r.headers.get('cache-control'), 'no-cache'); const a = (await r.text()).match(/\/a\/app\.\w+\.js/)[0]; assert.match((await fetch(URL_ + a.slice(1))).headers.get('cache-control'), /immutable/);
  }),
]);
await browser.close(); srv.kill(); process.exit(failed ? 1 : 0);

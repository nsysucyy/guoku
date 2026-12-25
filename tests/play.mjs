// 用真的瀏覽器玩：手機、小手機、電腦各玩完一局，並檢查連點、重新整理、壞存檔、版面。
// node tests/play.mjs [--shots] [--only 名字的一部分]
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
const ONLY = process.argv.includes('--only') && process.argv[process.argv.indexOf('--only') + 1];
const it = async (name, fn) => { if (ONLY && !name.includes(ONLY)) return; const t = Date.now(); try { await fn(); console.log(`ok   ${name}（${((Date.now() - t) / 1000).toFixed(1)}s）`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${String(e.stack || e).split('\n').slice(0, 6).join('\n     ')}`); } };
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
    if (cls.includes('opening')) { const q = (await state(p))?.q ?? 9; /* 只玩今日急件的人沒有四年局的存檔 */ await p.waitForTimeout(q <= 2 ? 550 : 0); await once('opening' + (q === 1 ? 1 : 'n')); await p.click('.dock .btn'); }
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
    await p.evaluate(() => { navigator.share = (d) => { window.said = d.text; window.url = d.url; return Promise.resolve(); }; }); await p.click('text=傳成績給朋友'); const said = await p.evaluate(() => window.said); assert.match(said, /國庫見底 今日急件 12\/26\n前任留下：.+\n我撐了 \d 季.*\n[🟩🟨🟥⬜]{8}\n點開連結/u); if (SHOTS) console.log(said);
    await p.click('text=存成號外圖片'); await p.waitForSelector('.extra-box img'); if (SHOTS) await p.screenshot({ path: root + 'tests/shots/daily-extra.png' }); await p.click('dialog .close');
    await p.click('text=回首頁'); assert.match(await p.textContent('.rush'), /你撐了 \d 季/); assert.equal(await p.locator('text=接手').count(), 0); await p.reload(); assert.equal(await p.locator('text=接手').count(), 0); if (SHOTS) await p.screenshot({ path: root + 'tests/shots/daily-done.png', fullPage: true });
    assert.deepEqual(await state(p), main, '四年那一局不能被動到'); await p.click('text=我的紀錄'); assert.equal(await p.locator('.days li').count(), 1); await layoutOk(p, 'days'); if (SHOTS) await p.screenshot({ path: root + 'tests/shots/daily-days.png' });
    await at('2026-12-27'); await p.reload(); assert.match(await p.textContent('.rush'), /12\/27　第 3 號/); await p.click('text=接手'); await p.click('.dock .btn'); await p.click('.stamp');
    await at('2026-12-28'); await p.reload(); assert.match(await p.textContent('.rush'), /這件是 12\/27 的/); await layoutOk(p, 'late'); await p.click('text=改接今天的'); assert.ok(await p.locator('.mess').isVisible()); await p.reload(); assert.match(await p.textContent('.rush'), /12\/28　第 4 號/); assert.deepEqual(err, []);
  }),
  it('跟朋友比：互傳連結、隔天才點開、自己的連結、壞掉的連結', async () => {
    const err = []; const person = async (day, dev = phone) => { const c = await browser.newContext({ ...dev, reducedMotion: 'reduce' }); await c.addInitScript((t) => { Date.now = () => t; navigator.share = (d) => { window.url = d.url; return Promise.resolve(); }; }, Date.parse(day + 'T09:00:00+08:00')); const p = await c.newPage(); p.on('console', (m) => m.type() === 'error' && err.push(m.text())); p.on('pageerror', (e) => err.push(String(e))); return p; };
    const shot = async (p, n, fullPage = false) => { if (SHOTS) await p.screenshot({ path: `${root}tests/shots/${n}.png`, fullPage }); }; const local = (u) => u.replace('https://treasury.onlte.com/', URL_);
    const a = await person('2026-12-26'), b = await person('2026-12-26', { ...phone, viewport: { width: 320, height: 640 } }), c = await person('2026-12-27');
    await a.goto(URL_); await a.fill('#name', '<b>小明'); await a.click('text=接手'); await playThrough(a, 'duel-a', (n) => n - 1); await a.click('text=傳成績給朋友'); const link = await a.evaluate(() => window.url); assert.match(link, /^https:\/\/treasury\.onlte\.com\/#vs=[\w-]+$/);
    // 朋友第一次來：戰帖在最上面，做完就能比
    await b.goto(local(link)); assert.equal(await b.evaluate(() => location.hash), ''); assert.match(await b.textContent('.cover > .rush:first-child'), /<b>小明撐了 \d 季/); assert.equal(await b.locator('.rush').count(), 1); await layoutOk(b, 'dare'); await shot(b, 'duel-dare', true);
    await b.fill('.alias input', '阿華'); await b.click('text=接手'); await playThrough(b, 'duel-b', () => 0); await layoutOk(b, 'duel-end'); await b.click('text=/^跟<b>小明比$/'); await layoutOk(b, 'duel'); const said = await b.textContent('.duel-say'); await shot(b, 'duel-small');
    assert.equal(await b.locator('.duel b >> text=小明').count(), 0); await b.click('text=/^把我的成績傳給/'); const back = await b.evaluate(() => window.url);
    // 傳回去：已經做完的人點開，直接看到比較，輸贏相反
    await a.goto('about:blank'); await a.goto(local(back)); await a.waitForSelector('.duel'); const mine = await a.textContent('.duel-say'); await layoutOk(a, 'duel-back'); await shot(a, 'duel-back'); assert.match(await a.textContent('.duel thead'), /你阿華/);
    if (!/平手/.test(said)) assert.notEqual(/你多撐|你的民調/.test(said), /你多撐|你的民調/.test(mine), `${said}／${mine}`);
    await a.click('dialog .close'); await a.goto('about:blank'); await a.goto(local(link)); assert.match(await a.textContent('dialog h2'), /這是你自己的成績/); await a.click('dialog .close'); await a.click('text=我的紀錄'); assert.equal(await a.locator('.days >> text=跟阿華比').count(), 1);
    // 隔天才點開：補做昨天那件，今天的還在
    await c.goto(local(link)); assert.match(await c.textContent('.cover > .rush:first-child'), /12\/26　第 2 號/); assert.equal(await c.locator('.rush').count(), 2); await c.click('.rush:first-child >> text=接手'); await playThrough(c, 'duel-c', () => 1); await c.click('text=回首頁'); assert.equal(await c.locator('.rush').count(), 1); assert.match(await c.textContent('.rush'), /12\/27　第 3 號/);
    await c.click('.rush >> text=接手'); await c.click('.dock .btn'); await c.click('.stamp'); await c.goto('about:blank'); await c.goto(URL_ + '#vs=壞掉的'); assert.match(await c.textContent('dialog h2'), /連結打不開/); await c.click('dialog .close'); assert.match(await c.textContent('.rush'), /你做到第 3 年春/);
    assert.deepEqual(err, []);
  }),
  it('跟朋友比：沒存每季民調的舊紀錄只比總結果；電腦版、撐滿的人', async () => {
    const D = await import('../src/daily.js'); const c = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }); const p = await c.newPage(); const err = []; p.on('pageerror', (e) => err.push(String(e)));
    const T = Date.parse('2026-12-27T09:00:00+08:00'); await p.addInitScript((t) => { Date.now = () => t; if (location.protocol === 'http:' && !localStorage.getItem('guoku_days')) localStorage.setItem('guoku_days', JSON.stringify([{ date: '2026-12-25', n: 8, id: 'reelect', mood: 57, sq: ['up', 'up', 'down', 'flat', 'up', 'up', 'down', 'up'] }, { date: '2026-12-26', n: 8, id: 'reelect', mood: 57, fund: 300, m: [50, 52, 48, 47, 55, 60, 56, 57], sq: ['up', 'up', 'down', 'flat', 'up', 'up', 'down', 'up'] }])); }, T);
    const full = (date) => URL_ + '#vs=' + D.pack({ date, n: 8, id: 'handover', m: [41, 52, 55, 38, 44, 47, 51, 49], mood: 49, fund: -1240 }, 'Alexande');
    await p.goto(full('2026-12-25')); assert.equal(await p.textContent('.duel-say'), '一樣久，你的民調高 8%'); assert.equal(await p.locator('.duel .bar').count(), 0); assert.match(await p.textContent('.duel'), /舊紀錄/); assert.equal(await p.locator('.duel .btn').count(), 0); await layoutOk(p, 'duel-old');
    await p.goto('about:blank'); await p.goto(full('2026-12-26')); assert.equal(await p.locator('.duel .bar').count(), 16); assert.equal(await p.locator('.duel .out').count(), 0); await layoutOk(p, 'duel-desk'); if (SHOTS) await p.screenshot({ path: root + 'tests/shots/duel-desk.png' });
    assert.deepEqual(err, []);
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
    for (const bad of ['{', 'null', '{"v":1,"q":3}', '{"v":0}', '[]']) { const p = await open(phone); await p.evaluate((x) => { localStorage.setItem('guoku_game', x); localStorage.setItem('guoku_ends', x); localStorage.setItem('guoku_opts', x); localStorage.setItem('guoku_daily', x); localStorage.setItem('guoku_days', x); localStorage.setItem('guoku_vs', x); }, bad); await p.reload(); assert.ok(await p.locator('.go .btn').first().isVisible()); await p.click('.go .btn'); assert.ok(await p.locator('.calendar').isVisible()); assert.deepEqual(p.errors, []); await p.context().close(); }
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

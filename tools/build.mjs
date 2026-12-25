// 打包成 dist/：檔名帶內容雜湊，可以讓瀏覽器放心存一年。另外產生 dist-single/index.html（單一檔案，拿來預覽）。
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const src = (f) => path.join(root, 'src', f); const out = path.join(root, 'dist');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out + '/a', { recursive: true });
const hash = (b) => createHash('sha256').update(b).digest('hex').slice(0, 10);
const put = (name, ext, data) => { const f = `a/${name}.${hash(data)}.${ext}`; fs.writeFileSync(path.join(out, f), data); return '/' + f; };

const js = (await build({ entryPoints: [src('ui.js')], bundle: true, minify: true, format: 'esm', target: 'safari15', write: false, charset: 'utf8' })).outputFiles[0].text;
let css = fs.readFileSync(src('style.css'), 'utf8'); let single = css;
const font = fs.readFileSync(src('fonts/kai.woff2')); const fontUrl = put('kai', 'woff2', font);
css = css.replace('kai.woff2', fontUrl);
single = single.replace('url(kai.woff2)', `url(data:font/woff2;base64,${font.toString('base64')})`);
css = (await build({ stdin: { contents: css, loader: 'css' }, minify: true, write: false, bundle: false, target: 'safari15' })).outputFiles[0].text;
const html = fs.readFileSync(src('index.html'), 'utf8');
fs.writeFileSync(out + '/index.html', html
  .replace('<!--CSS-->', `<link rel="preload" href="${fontUrl}" as="font" type="font/woff2" crossorigin>\n<link rel="stylesheet" href="${put('style', 'css', css)}">`)
  .replace('<!--JS-->', `<script type="module" src="${put('app', 'js', js)}"></script>`));
for (const f of fs.readdirSync(src('static'))) fs.copyFileSync(src('static/' + f), path.join(out, f));
fs.copyFileSync(src('icon.svg'), out + '/icon.svg');
fs.mkdirSync(path.join(root, 'dist-single'), { recursive: true });
const about = '<meta name="claude:search" content="國庫見底：繁體中文的政治模擬遊戲。玩家當台灣行政院長，每季批四份公文蓋印章、湊立法院 57 票推案子，撐過十六季到大選。綠色辦公桌、公文夾、日曆和立法院席次圖。政府經營、抉擇卡牌、經濟策略遊戲。">';
fs.writeFileSync(path.join(root, 'dist-single/index.html'), html.replace('</title>', () => '</title>\n' + about).replace(/<(link rel="canonical"|meta property="og:|meta name="twitter:)[^>]*>\n/g, '').replace('<!--CSS-->', () => `<style>${single}</style>`).replace('<!--JS-->', () => `<script type="module">${js.replaceAll('</script', '<\\/script')}</script>`).replace(/<link rel="(icon|apple-touch-icon)"[^>]*>\n/g, ''));
const size = (f) => (fs.statSync(path.join(out, 'a', f)).size / 1024).toFixed(0) + ' KB';
for (const f of fs.readdirSync(out + '/a')) console.log(f, size(f));

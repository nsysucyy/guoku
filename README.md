# 國庫見底

`treasury.onlte.com`：當四年台灣行政院長的網頁遊戲。每季批 4 份公文、推 1 個案子、喬到立法院 57 票，撐過 16 季到大選。
手機為主，不用登入，進度存在玩家自己的瀏覽器。

靈感來自市售遊戲《Boom and Bust: A Minister's Dilemma》的題材。**名稱、國家、文字、圖、數值都是自己做的，不要搬原作的東西進來。**

## 檔案
| 檔案 | 做什麼 |
|---|---|
| `src/engine.js` | 規則：經濟、立院票數、央行、結局。不碰畫面、不用時間和亂數函式，同一個種子＋同樣選擇＝同樣結果 |
| `src/docs/*.js` | 公文（錢、民生、政治、後來找上門的），寫法看 `src/docs/h.js` |
| `src/bills.js`、`news.js`、`endings.js` | 法案、外來新聞、結局 |
| `src/ui.js`、`style.css` | 畫面。`seats.js` 席次圖、`chart.js` 折線、`sound.js` 音效、`store.js` 存檔 |
| `src/extra.js`、`photo.js` | 結局存成「國庫日報」號外圖片（1080×1350）：版面、新聞照片。圖在玩家手機上畫，不傳出去 |
| `src/daily.js`、`messes.js` | 今日急件：每天一局（台灣時間換日），從第 3 年春天接手前任的爛攤子做 8 季。開局和籤都由日期算出來，不用伺服器 |
| `server.py` | 靜態伺服器（開機時讀進記憶體，不記錄訪客） |

## 改內容
- 加公文：照樣寫一份就會被抽到。`season` 0 春 1 夏 2 秋 3 冬、`from` 第幾季以後、`at` 固定第幾季、`when` 看數字、`follow` 只由別的公文帶出來。
- 公文上寫的金額要跟 `fx.fund` 一致（單位億元）。
- 加了字要重跑 `python3 tools/font.py`（要先下載原始字型，網址在檔頭），部署時會檢查缺字。
- **不寫真實人名、政黨、民間公司**（測試有黑名單）；每個選項都要有好有壞；不碰統獨、死刑這類題目。
- 加結局：`endings.js` 除了畫面文字，還要有 `cut`（標題分兩行）、`news`、`photo`，並在 `photo.js` 畫一張照片。畫完跑 `node tools/extra-sheet.mjs`，12 張一起看。
- 號外圖片用 data 網址給人長按儲存（通訊軟體裡的瀏覽器只吃這種），下載用 blob 網址；CSP 不准 `fetch`，不要用它轉檔。
- 改了數值跑 `node tools/bots.mjs`，看試玩機器人的過關率。門檻在 `tests/balance.test.mjs`：
  全准／全駁回過不了關、亂按約 5%、新手約四成、認真玩約八成做滿，六成連任。
- 加爛攤子：寫在 `messes.js`，跑 `node tools/bots.mjs 400 daily` 看難度，門檻在 `tests/daily.test.mjs`。加了之後，以後每天輪到哪一種會跟著變（已經玩完的紀錄不受影響），**當天已經有人在玩，晚上換日後再部署比較公平**。
- 抽籤用 `roll(g, 事情的名字)`，由種子＋季＋名字算，不是一條亂數接一條。不要改回共用的亂數：那樣兩個人選得不一樣，後面的公文就全部不同，沒辦法比。
- 存檔格式不相容時把 `engine.js` 的 `VERSION` 加一，舊存檔會自動清掉。

## 測試和部署
```
npm test                       # 規則、內容、平衡
node tools/build.mjs           # 打包到 dist/（另外產生單一檔案 dist-single/）
node tests/play.mjs --shots    # 用瀏覽器玩完整局，截圖在 tests/shots/
./deploy.sh                    # 測試 → 打包 → 上 NUC，起不來自動換回
```
NUC：`/opt/guoku/current` → `releases/<時間>`（留 5 版），`guoku.service`，port 8015，只收路由器連線。沒有資料要備份。

## 以後要做
- 雙人版（使用者 2026-12-25 指定往後排）：兩邊給同一個種子就會抽到大多相同的公文（實測約九成），可以一人執政、一人在野。
- 排行榜、換手機接著玩（要登入）。

## 授權
程式碼和內容是 MIT（`LICENSE`）。字型芫荽 Iansui 是 SIL OFL 1.1（`src/static/font-license.txt`）。

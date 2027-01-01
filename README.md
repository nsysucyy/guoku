# 國庫見底

當四年台灣行政院長：每季批四份公文、推一個案子，喬到立法院過半的 57 票。國庫不能空、物價不能飛，撐過 16 季到大選。

**[treasury.onlte.com](https://treasury.onlte.com)**：免費，不用登入，手機和電腦都能玩。

<p>
  <img src="docs/img/home.webp" width="32%" alt="首頁：一份最速件，任命你當行政院長">
  <img src="docs/img/doc.webp" width="32%" alt="一份公文：台鐵說連假不加班，下面三個章可以蓋">
  <img src="docs/img/vote.webp" width="32%" alt="立法院表決：席次圖和三讀通過的章">
</p>

## 特色

- **每個選項都有好有壞**，代價直接寫在章旁邊。
- **12 種結局**，可以存成一張「國庫日報」號外圖片。
- **今日急件**：每天一局，大家抽到一樣的公文，可以傳連結跟朋友並排比。
- 進度只存在玩家自己的瀏覽器，網站不記錄訪客。

人物、政黨和公司都是虛構的。題材的靈感來自《Boom and Bust: A Minister's Dilemma》；名稱、文字、圖、數值都是自己做的，跟原作沒有關係。

## 自己跑一份

需要 Node 18 以上和 Python 3：

```bash
npm ci
node tools/build.mjs
python3 server.py
```

打開 <http://127.0.0.1:8015>。打包好的 `dist/` 是純靜態網頁，放到任何網頁空間都能跑。

## 測試

```bash
npm test                       # 規則、內容、平衡
node tests/play.mjs            # 用瀏覽器玩完整局（需要 Playwright，先打包）
python3 tools/font.py --check  # 字型有沒有缺字（需要 fonttools、brotli）
```

## 想改東西

加公文、加結局、調難度怎麼做，還有檔案分工：[`docs/development.md`](docs/development.md)

## 授權

程式碼和內容是 MIT（`LICENSE`）。字型芫荽 Iansui 是 SIL OFL 1.1（`src/static/font-license.txt`）。

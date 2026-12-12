# My Museo

把看過的展覽變成一座可以走進去的個人 3D 博物館。拍照收藏作品、自動辨識，自己蓋展廳、布展，再進館漫遊、坐下、做手帳；支援 WebXR 頭盔，可以伸手把畫從牆上拿下來看。

## 功能

- **收藏**：拍照即收藏，存檔後在伺服器背景辨識作品。先用本機圖像比對大都會館藏（CLIP 與 DINOv2，不花費），比不中才交給 Gemini；答案再經 Wikidata 與館藏圖比對核對。介紹由免費模型撰寫並標示為 AI 草稿。
- **布展**：每個展廳由平面圖（牆、地板、家具、掛畫點）加上物件組成，七種模板是附帶預設物件的起點。3D／2D 編輯、從收藏拖畫上牆、復原與重做、配樂。
- **參觀**：花瓣拱廳大廳通往各獨立展廳，鍵盤或觸控行走、上樓、坐長椅、導覽，作品可問 AI。
- **手帳**：在館內手帳亭把作品排成一頁，貼紙膠帶、蓋章、匯出，跨裝置同步。
- **VR**：同一座館進入 WebXR，搖桿行走、定點傳送、雙手拿取作品。

## 執行

需要 Node.js 22.13 以上與支援 WebGL 2 的瀏覽器。

```
npm ci
npm run dev          # 開發
npm run build && npm start   # 正式模式
npm test             # 單元測試
```

資料存在 `.data/museo.sqlite`（可用 `MUSEO_DATA_DIR` 指向其他目錄），第一次啟動會自動建立。AI 金鑰放在 `.env.local`，都只在伺服器使用：

| 變數 | 用途 |
| --- | --- |
| `GEMINI_API_KEY` | 作品辨識（付費） |
| `GROQ_API_KEY`、`OPENROUTER_API_KEY` | 介紹、作者介紹與問答（免費模型） |
| `TRIPO_API_KEY` | 選用：照片產生立體模型 |
| `MUSEO_PAID_AI_EMAILS` | 選用：只讓這些帳號使用付費 AI，其他帳號只用免費功能 |

本機圖像比對需要先建立大都會館藏索引：`scripts/met/index.mjs`。沒有索引時，辨識直接交給 AI。

`scripts/serve-public.sh` 以正式模式在 3300 埠啟動網站，並透過 ngrok（`.public-domain` 寫入固定網域）或 Cloudflare 臨時通道提供 HTTPS 網址；`scripts/backup-db.sh` 備份資料庫。

## VIVERSE 參觀版

`scripts/viverse/build.sh` 產生可上傳 [VIVERSE](https://www.viverse.com/) 的純前端參觀版：把目前的展覽與作品打包成檔案（不含原始照片與個人筆記），以 `MUSEO_VIVERSE=1` 靜態建置（只有 `*.viverse.tsx` 是路由），所有路徑改成相對路徑，最後壓成 zip。參觀版沒有登入、新增作品、布展與 AI 問答。在 VIVERSE Studio 上傳後需開啟 `xr-spatial-tracking` 權限才能進入 VR。

照片支援 iPhone 的 HEIC：瀏覽器先轉成 JPEG（heic-to，LGPL-3.0），再走一般的上傳與辨識流程。

## 結構

| 位置 | 內容 |
| --- | --- |
| `src/app` | Next.js 頁面與 API 路由 |
| `src/museum` | 3D 場景、布展、參觀、手帳、VR（React Three Fiber） |
| `src/server` | 資料庫、帳號、辨識流程、AI 串接 |
| `public` | 場景模型、材質、配樂、字型與授權聲明 |
| `scripts` | 瀏覽器驗收、VR 模擬器測試、館藏索引、啟動與備份 |

## 素材與授權

- 中文手繪字使用《字言字型免費中文字體１—手繪體》（[Fancy-FreeFont1](https://cjkfonts.io/blog/FancyFreeFont1)），原始字型檔未經修改，授權書見 [public/licenses/fancy-freefont1.txt](public/licenses/fancy-freefont1.txt)。
- 牆段與碰撞改寫自 [Museum Engine](https://github.com/gecapistrano/museum-engine)，見 [MIT 聲明](public/licenses/museum-engine.txt)。
- 材質與天空來自 [Poly Haven](https://polyhaven.com)，CC0。
- 配樂來源與授權見 [public/audio/credits.txt](public/audio/credits.txt)。
- 示範畫作為芝加哥藝術博物館等館藏的公共領域圖像；館方照片使用大都會 CC0 開放資料與維基共享資源，來源標示隨作品保存。

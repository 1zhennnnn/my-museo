# My Museo｜光與形之間

單人使用的 3D 博物館。入口以即時場景呈現，中央大廳連接兩層展區、連拱畫廊、繪畫與雕塑收藏。展廳與工作室共用同一組作品、展位及相機設定。

## 啟動

使用 Node.js 22.13 或以上，執行 `npm ci`、`npm run dev`，開啟終端機顯示的網址。正式模式使用 `npm run build`、`npm start`。瀏覽器需支援 WebGL 2 才能渲染 3D 展廳。

- `/` 可自由參觀。↑ 前進、↓ 後退、← 左轉、→ 右轉，觸控方向鈕採相同操作。點展品可讀說明，導覽結束後會回到原位。
- `/curate` 可從收藏庫選件，在 3D 預覽或展位選單指定位置，再調整比例、角度、畫框及本展說明。勾選「列入導覽」，使用導覽清單的上下鍵排序。按「儲存配置」後再進場。
- SQLite 將配置與導覽一起保存在 `.data/museo.sqlite`，部署時此目錄需要持久磁碟。可用 `MUSEO_DATA_DIR` 指向其他資料目錄。首次啟動會建立示範配置，既有的空展廳與空導覽也會保留。另一個視窗先行儲存時，舊版本寫入會收到衝突提示。
- 初始展覽使用隨專案保存的示範圖檔與程序化雕塑。資料服務供本機單人使用。

## 結構及素材

`src/museum/room.ts` 管理幾何尺寸及碰撞，`collection.ts` 保存收藏資料，`exhibition.ts` 定義展位、配置和導覽資料，`src/server/exhibition.ts` 負責 SQLite 讀寫。桌面相機以地面為移動原點，眼高設在子相機；各樓層使用公尺尺度，樓梯可雙向通行。WebXR 頭戴裝置與控制器串接留待後續。展示圖片存於 `public/art/`。

中文字體使用《字言字型免費中文字體１—手繪體》（[Fancy-FreeFont1](https://cjkfonts.io/blog/FancyFreeFont1)，版本 001.100），原始 TTF 未經修改存於 `public/fonts/`，於 `style.css` 以 `@font-face` 載入，僅套用於中日韓字元範圍，拉丁字母與數字維持原本的 Georgia 與系統字體。授權允許安裝於網路伺服器，但禁止修改、改作或重製字型檔，因此不做子集化或 WOFF2 轉檔；授權書依規定與字型檔一併保存於 [授權聲明](public/licenses/fancy-freefont1.txt)。

幾何牆段與碰撞改寫自 [Museum Engine](https://github.com/gecapistrano/museum-engine/tree/9efa95a9b3f1c3f9ca61585fc6e1bac645f002ee)，見 [MIT 聲明](public/licenses/museum-engine.txt)。兩件公共領域畫作圖像來自芝加哥藝術博物館：[秀拉](https://www.artic.edu/artworks/27992)、[雷諾瓦](https://www.artic.edu/artworks/14655)。雕塑《迴環》與展廳幾何、材質均以程式建立。

## 擴館與新增收藏

中央大廳設有通往 2F 的 28 級樓梯。每層西側的研究室可以接續擴建。在布展工作室使用「增設展廳」，指定名稱與樓層，新展位便會出現在選單中。「儲存配置」會一併保存房間、展品及導覽。樓梯、樓板、欄杆和通行區域以公尺為單位。

「新增作品」可永久保存平面作品或雕塑的照片。原圖與經方向校正、縮放的展示圖分開保存在 SQLite；新增收藏後選展位並儲存即可公開在本機參觀。雕塑照片以台座上的影像呈現。備份資料時請備份整個資料庫。

展館形式依據 Shapespark 的 [Tesouros da América 參觀示範](https://www.youtube.com/watch?v=EgQ5eqDir8s)。木地板色彩及法線貼圖使用 Poly Haven 的 [Wood Floor](https://polyhaven.com/a/wood_floor)，遵循 [CC0](https://polyhaven.com/license)。新增示範圖像同樣為芝加哥藝術博物館公共領域館藏，各作品的近看面板附原始館藏連結。

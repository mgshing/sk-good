# SK_GOOD — XLSX 店鋪庫存查閱與修改

在瀏覽器直接讀取、修改及匯出 Excel 出庫表的單頁應用。所有處理都在本機完成，檔案不會上傳到任何伺服器。

**線上版本：** https://sk-good.mgshing0228.workers.dev

## 功能

- **直接讀寫 XLSX**：解壓、解析工作表、保留原有公式與樣式，匯出後 Excel 不會出現 #VALUE!
- **雙檔案對照**：同時載入兩份檔案（① / ②），可隨時切換編輯中檔案、各自獨立匯出
- **店鋪切換**：自動偵測各店鋪的「早貨 / 午貨 / 加/減 / Total」欄位；黑色填色代表缺貨，自動略過
- **加/減編輯**：按一次＝一個倍數、上下限自動夾住；Total 即時預估
- **對照與套用**：顯示另一份檔案的數值與差異，可一鍵「套用」
- **自訂貨品群組**：把任意貨品（貨號）組成群組（例：火鍋組、茶飲組），可改名、排序、刪除；開啟「依群組顯示」後群組列在列表前方，未歸組貨品保留原順序
- **篩選**：搜尋（貨號 / 日文名 / 中文名）、空白貨品、隱藏列、只看有差異
- **自動暫存**：修改會按檔案與槽位暫存在瀏覽器，重新開啟可恢復
- **手機版**：底部固定檔案切換與匯出列，卡片式排版

## 技術

- React 18 + TypeScript + Vite（`vite-plugin-singlefile` 打包為單一 HTML）
- `fflate` 處理 XLSX（zip）解壓與重新打包
- `@xmldom/xmldom` 解析 XML
- 部署：Cloudflare Workers（靜態資源）
- 測試：Vitest（171 個測試）

## 開發

```bash
npm install
npm run dev        # 本機開發 http://localhost:5173
npm run test       # 執行測試
npm run typecheck  # TypeScript 檢查
npm run build      # 產出 dist/index.html
```

## 部署

```bash
npm run deploy
```

需要已登入的 Wrangler（`npx wrangler login`）或設定 `CLOUDFLARE_API_TOKEN`。

## 專案結構

```
src/
  App.tsx            主畫面與狀態
  components/        Toolbar、ItemTable、ItemCards、FileBar、BottomBar、GroupModal 等
  hooks/             useWorkbook（載入/草稿/匯出）、useMediaQuery
  lib/
    parse.ts         XLSX 解析（欄位偵測、樣式、黑色填色）
    export.ts        匯出（保留公式/樣式）
    select.ts        店鋪選列規則
    groups.ts        自訂群組與分區
    calc.ts          加/減計算與 Total
    compare.ts       檔案對照
    storage.ts       localStorage 草稿、群組、顯示模式
tests/               Vitest 測試與樣本檔
```

## 注意

- 出庫表屬業務資料，請勿提交到版本庫（`.gitignore` 已排除根目錄的 `*.xlsx` / `*.csv`）。
- 瀏覽器資料（草稿、群組）只存在使用者的 localStorage。

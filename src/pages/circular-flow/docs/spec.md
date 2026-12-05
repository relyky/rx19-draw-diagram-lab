# Circular Flow 規格

> 狀態:已實作(commit `fb3fcc8`),來源 issue #4、#5、#6、#7 皆已關閉。
> 詞彙見 [`../GLOSSARY.md`](../GLOSSARY.md)。視覺與行為參考稿為使用者提供的單檔網頁 `circular-flow-model.html`(不在 repo 內)。
> 最初參考文章:[經濟循環模型(painpoint.tw)](https://painpoint.tw/map/circular-flow-model)。

## 1. 頁面與路由(#4)

- 導覽列 `Circular Flow` 連結,路由 `/circular-flow`(hash router,直接開啟網址也能顯示)。
- 與 Transfer Line 頁並列,兩模型互不相通。
- 頁首副標為使用者導向的一句說明,不提開發者筆記。
- 樣式沿用參考稿淺色系,所有選擇器以 `.cf-` 限定於本頁,不影響 Home、Diagram。

## 2. 靜態圖(#4)

- **經濟單位**:家戶、企業(經濟主體);商品與服務市場、生產要素市場(市場)。
- **8 條路徑**:4 條實體流(金色實線)、4 條貨幣流(朱紅虛線,虛線持續流動)。
- **8 個流向標籤**、圖例、底部漏出/注入靜態註記(文字說明,不參與模擬)。
- 每個經濟單位徽章顯示 `goods <實體量> · currency <貨幣量>`。

### 稟賦

| 經濟單位 | 角色 | goods_count | currency |
|---|---|---|---|
| 家戶 | 經濟主體 | 10 | 10 |
| 企業 | 經濟主體 | 0 | 30 |
| 商品與服務市場 | 市場 | 0 | 0 |
| 生產要素市場 | 市場 | 0 | 0 |

基準總量:Σ goods_count = 10,Σ currency = 40。

### 交易表

每筆交易 = 一條實體流 + 一條反向貨幣流,兩端各引用自己的一個 flow(goods_delta / currency_delta)。

| # | 交易 | 實體流(付出 → 收到) | 貨幣流(付出 → 收到) | 兩端 flow |
|---|---|---|---|---|
| 0 | 勞動與土地 | `path-goods-1` 家戶 → 生產要素市場 | `path-money-4` 生產要素市場 → 家戶 | 家戶 `to_factor_market`、生產要素市場 `from_household` |
| 1 | 生產要素 | `path-goods-2` 生產要素市場 → 企業 | `path-money-3` 企業 → 生產要素市場 | 生產要素市場 `to_firm`、企業 `from_factor_market` |
| 2 | 產出商品 | `path-goods-3` 企業 → 商品與服務市場 | `path-money-2` 商品與服務市場 → 企業 | 企業 `to_goods_market`、商品與服務市場 `from_firm` |
| 3 | 買回商品 | `path-goods-4` 商品與服務市場 → 家戶 | `path-money-1` 家戶 → 商品與服務市場 | 商品與服務市場 `to_household`、家戶 `from_goods_market` |

## 3. 交易動畫與結算(#5)

- **時序**:第 i 筆交易於 `i × 0.75` 秒啟動,每 3 秒一週期;每筆一顆圓點沿實體流、一顆沿貨幣流同步移動。
- **結算**:圓點抵達終點(每個週期結束)時,依交易表同時更新兩端的實體量與貨幣量。多筆同時抵達時依抵達時間先後結算。
- **負值**:市場可暫時為負(例:約第 3 秒生產要素市場 currency = −1),徽章與卡片以紅色標示。
- **守恆檢查列**:顯示 Σ goods_count、Σ currency 與基準,標示通過/不守恆。
- **最近交易**:最新在上,保留 8 筆,每筆列出交易名稱與兩端增減;無交易時顯示「尚無交易」。
- **工具列**:暫停/繼續(暫停時圓點與虛線流動皆停止)、重設(模擬時間歸零、回到稟賦、清空紀錄);狀態列顯示「運行中/已暫停 ・ 模擬時間 N 秒」。
- **不持久化**:離開頁面再回來從稟賦重新開始。
- **效能**:圓點動畫不造成每幀整頁 React re-render;只有交易抵達時才更新 React state。

## 4. 經濟單位卡片與選取(#6)

- 每個經濟單位一張卡片:名稱、角色、目前持有量、稟賦、flows 清單(每個 flow 的 goods_delta / currency_delta,正數帶 `+`)。
- 點卡片或點圖面上的經濟單位:雙方同步以藍框高亮;再點同一個取消;點另一個切換。
- 目前持有量與徽章來自同一份模擬狀態。

## 5. 模型檢查(#7)

側欄逐項以 ✓/✗ 顯示(共 22 項):

1. 每個經濟單位欄位齊全(name / role / goods_count / currency / flows)。
2. 每筆交易引用的 flow 鍵都存在。
3. 每筆交易兩端 goods 與 currency 增減各自相加為 0。
4. 每筆交易的實體流、貨幣流箭頭方向(付出 → 收到)與交易表一致。
5. 8 條路徑各自恰好對應一筆交易。
6. 路徑皆存在於圖面。

任一項未通過:動畫不啟動,暫停/重設停用,狀態列顯示「模型檢查未通過，動畫未啟動」。

已知限制見 [`architecture-review.md`](architecture-review.md) 的「已知問題」。

## 6. 程式對照

| 檔案 | 負責 | 測試 |
|---|---|---|
| `circularFlowModel.ts` | 型別、`CIRCULAR_FLOW_MODEL` 資料(經濟單位、路徑、交易表)、時序常數;純函式 `initialSim`、`advance`(結算與紀錄)、`totals`、`endowments`、`dotProgress` | `circularFlowModel.test.ts` |
| `circularFlowValidation.ts` | 純函式 `validateModel(model, diagramPathIds)` 回傳 `CheckResult[]` | `circularFlowValidation.test.ts` |
| `index.tsx` | context 進入點(`App.tsx` import 資料夾即取得);`CircularFlowView`(圖面幾何、rAF 迴圈、暫停/重設、選取、側欄)與路由用的 `CircularFlowPage` | `index.test.tsx`;路由在 `src/App.test.tsx` |
| `index.css` | 本頁樣式(`.cf-` 前綴、`cf-dash-flow` 動畫) | — |

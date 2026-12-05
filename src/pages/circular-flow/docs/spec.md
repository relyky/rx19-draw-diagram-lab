# Circular Flow 規格

> 狀態:已實作(commit `fb3fcc8`),來源 issue #4、#5、#6、#7 皆已關閉。
> 詞彙見 [`../GLOSSARY.md`](../GLOSSARY.md)。視覺與行為參考稿為使用者提供的單檔網頁 `circular-flow-model.html`(不在 repo 內)。
> §7「生產要素與商品分離」已實作(issue #8、#9、#10);§2–§5 中與 §7 衝突之處(`goods_count`、徽章、守恆檢查、模型檢查項目)以 §7 為準。需求來源 [`archive/circular-flow-srs.md`](archive/circular-flow-srs.md),關鍵決策見 [ADR 0001](adr/0001-consumption-restores-factor.md)。
> 最初參考文章:[經濟循環模型(painpoint.tw)](https://painpoint.tw/map/circular-flow-model)。

## 1. 頁面與路由(#4)

- 導覽列 `Circular Flow` 連結,路由 `/circular-flow`(hash router,直接開啟網址也能顯示)。
- 與 Transfer Line 頁並列,兩模型互不相通。
- 頁首副標為使用者導向的一句說明,不提開發者筆記。
- 樣式沿用參考稿淺色系,所有選擇器以 `.cf-` 限定於本頁,不影響 Home、Diagram。

### 版面配置

```
┌──────────── 導覽列:Home | Transfer Line | Circular Flow ────────────┐
│ header:h1「經濟循環流量模型」+ 一句副標                              │
├───────────────────────────────────┬─────────────────────────────────┤
│ 左欄 .cf-main                      │ 右欄 aside.cf-side(側欄)        │
│ ┌ 圖面卡 ───────────────────────┐ │ ┌ 轉化比率(§7.7)────────────┐ │
│ │ 工具列:暫停/重設 + 狀態列      │ │ │ 生產、消費數字輸入           │ │
│ │ SVG 圖(viewBox 820×560)     │ │ └─────────────────────────────┘ │
│ │ 守恆檢查列                     │ │ ┌ 經濟單位(§4)──────────────┐ │
│ └───────────────────────────────┘ │ │ 4 張經濟單位卡片             │ │
│ ┌ 最近交易(§3)────────────────┐ │ └─────────────────────────────┘ │
│ │ 交易紀錄                       │ │ ┌ 模型檢查(§5)──────────────┐ │
│ └───────────────────────────────┘ │ │ ✓/✗ 清單                     │ │
│                                   │ └─────────────────────────────┘ │
└───────────────────────────────────┴─────────────────────────────────┘
```

- `main.cf-layout` 為兩欄 grid:左欄 `minmax(0, 1.6fr)`、右欄 `minmax(280px, 1fr)`,欄距 16px,兩欄頂端對齊。
- 左欄 `.cf-main`、右欄 `.cf-side` 內的卡片(`.cf-card`)皆垂直堆疊,間距 16px。
- SVG 圖內四個經濟單位呈菱形:商品與服務市場在上、家戶在左、企業在右、生產要素市場在下。
- 視窗寬度 ≤ 900px 時改為單欄,依序為:圖面卡 → 最近交易 → 轉化比率 → 經濟單位 → 模型檢查。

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
| `circularFlowModel.ts` | 型別、`CIRCULAR_FLOW_MODEL` 資料(經濟單位、路徑、交易表)、時序常數;轉化比率常數;純函式 `initialSim`、`advance`(交易與轉化結算、累計值、紀錄)、`checkConservation`(currency 不變量與 factor / goods 帳務式)、`totals`、`endowments`、`dotProgress` | `circularFlowModel.test.ts` |
| `circularFlowValidation.ts` | 純函式 `validateModel(model, diagramPathIds, ratios)` 回傳 `CheckResult[]` | `circularFlowValidation.test.ts` |
| `index.tsx` | context 進入點(`App.tsx` import 資料夾即取得);`CircularFlowView`(圖面幾何、rAF 迴圈、暫停/重設、選取、轉化比率、側欄)與路由用的 `CircularFlowPage` | `index.test.tsx`;路由在 `src/App.test.tsx` |
| `index.css` | 本頁樣式(`.cf-` 前綴、`cf-dash-flow` 動畫) | — |

## 7. 生產要素與商品分離(#8、#9、#10)

把單一 `goods_count` 拆成**生產要素量** `factor` 與**商品量** `goods`,並加入**轉化**(生產、消費)。詞彙見 GLOSSARY;為何由消費補回生產要素量見 ADR 0001。圖面、8 條路徑、雙色視覺、工具列、漏出/注入註記都不變。

### 7.1 稟賦

| 經濟單位 | 角色 | factor | goods | currency |
|---|---|---|---|---|
| 家戶 | 經濟主體 | 10 | 0 | 10 |
| 企業 | 經濟主體 | 0 | 0 | 30 |
| 商品與服務市場 | 市場 | 0 | 0 | 0 |
| 生產要素市場 | 市場 | 0 | 0 | 0 |

### 7.2 交易表(路徑與時序不變)

| # | 交易 | 搬運的實體量 | 結算後接著的轉化 |
|---|---|---|---|
| 0 | 勞動與土地 | factor 1(家戶 → 生產要素市場) | — |
| 1 | 生產要素 | factor 1(生產要素市場 → 企業) | 企業「生產」 |
| 2 | 產出商品 | goods 1(企業 → 商品與服務市場) | — |
| 3 | 買回商品 | goods 1(商品與服務市場 → 家戶) | 家戶「消費」 |

貨幣流不變,每筆 currency 1。

### 7.3 轉化

| 轉化 | 屬於 | 投入 | 產出 | 比率預設 |
|---|---|---|---|---|
| 生產 | 企業 | factor 1 | goods n | 1 |
| 消費 | 家戶 | goods 1 | factor n | 1 |

- 轉化緊跟在指定交易之後、同一時刻結算;沒有路徑、沒有圓點,但在「最近交易」各記一筆(例:「生產　企業 factor −1 goods +1」)。
- **轉化比率**:投入固定 1,產出 n 為 1–5 的整數,生產與消費各自設定。
- 因投入固定 1 且每週期恰送達 1 單位,經濟主體永不為負。家戶買到商品即刻消費,家戶 goods 通常為 0。n > 1 時實體量會成長(企業 goods 或家戶 factor 累積),屬預期現象。

### 7.4 資料結構

- `Flow` = `{ factor_delta, goods_delta, currency_delta }`;`Holdings` = `{ factor, goods, currency }`。
- 經濟單位新增 `transformations`(例:企業 `produce`、家戶 `consume`),投入 −1、產出 +n。
- `Transaction` 新增選填 `then: [UnitName, transformationKey]`。
- `FlowKind` 的 `'goods'` 改名 `'real'`;路徑 id `path-goods-*` 不變。
- `SimState` 新增四個累計值:生產投入 factor、生產產出 goods、消費投入 goods、消費產出 factor(記實際量,比率中途改變仍正確)。

### 7.5 守恆檢查列

1. Σ currency = 40(不變量)。
2. factor 帳務:Σ factor − Σ factor 稟賦 = 累計消費產出 factor − 累計生產投入 factor。
3. goods 帳務:Σ goods − Σ goods 稟賦 = 累計生產產出 goods − 累計消費投入 goods。
4. 顯示 Σ 實體量(factor + goods)與分項,僅供參考,不判通過與否。

### 7.6 模型檢查(新增/改寫)

- 欄位齊全改為 name / role / factor / goods / currency / flows / transformations。
- 每筆交易 factor、goods、currency 兩端增減各自相加為 0。
- 每筆交易的實體流恰好搬一種實體量。
- 每個 `then` 引用的轉化鍵存在。
- 生產只屬於企業(factor → goods)、消費只屬於家戶(goods → factor),投入為 −1、產出為 +n。
- 轉化比率為 1–5 的整數。

### 7.7 介面

- 徽章:`factor <n> · goods <n> · currency <n>`;經濟單位卡片的持有量、稟賦、flows 改為三欄,並列出 transformations。
- 側欄新增「轉化比率」卡片(位置在側欄第一塊,經濟單位之上):生產、消費各一個數字輸入(1–5)。改變立即生效,下一次轉化就用新比率。
- 重設:持有量回稟賦、累計值歸零、清空紀錄,**保留**目前比率。不持久化,重新進頁面回到預設 1。

### 7.8 不做

- 不引入 RxJS(見 architecture-review.md E)。
- 不支援投入 > 1 或小數比率。

# Circular Flow 架構審查

> 日期:2026-12-05(審查時的 commit `fb3fcc8`)。範圍:`CircularFlowPage` 與其模型、驗證 module。
> 架構用詞依 codebase-design:module、interface、implementation、depth(deep/shallow)、seam、adapter、leverage、locality。領域用詞依 [`../GLOSSARY.md`](../GLOSSARY.md)。
> 這是候選清單,還沒決定要做。採用或否決時記成 ADR,放在 `docs/adr/`。

## 總覽

| 候選 | 推薦度 | 相依類型 |
|---|---|---|
| [A. 把模擬時鐘收進一個 deep module](#a-把模擬時鐘收進一個-deep-module) | **Strong**(首推) | local-substitutable |
| [B. 圖面路徑:一條路徑的事實只寫一次](#b-圖面路徑一條路徑的事實只寫一次) | Worth exploring | in-process |
| [C. 驗證過的交易:檢查是唯一入口](#c-驗證過的交易檢查是唯一入口) | Worth exploring | in-process |
| [D. 圓點軌跡 adapter](#d-圓點軌跡-adapter) | Speculative | ports & adapters |
| [E. 以 RxJS 改寫訊息傳遞](#e-以-rxjs-改寫訊息傳遞) | 暫不採用(2026-12-05) | 新增相依套件 |

## A. 把模擬時鐘收進一個 deep module

- **涉及檔案**:
  - `index.tsx`(頁面):rAF 迴圈、`simRef`/`pausedRef`、`togglePause`、`reset`、`MAX_FRAME_MS`。
  - `circularFlowModel.ts`:`arrivals`、`dotProgress`。
- **問題**:
  - 這些規則散在頁面的 rAF closure 裡,而且都沒有測試:
    - 暫停會凍結時間。
    - 重設回到稟賦。
    - 每幀 dt 有上限,首幀 dt = 0。
    - 圓點繞回起點就等於交易抵達。
  - 狀態存了兩份(`sim`/`simRef`、`paused`/`pausedRef`),只在 `loggedCount` 改變時同步。
  - 已測的純函式 `advance` 沒有 locality,bug 會藏在呼叫它的地方。
- **解法**:
  - 由一個模擬時鐘 module 擁有時間、暫停、重設、結算與每筆交易的圓點進度。
  - 頁面只訂閱「交易抵達」(更新 React state)與每幀進度(直接改 DOM)。
  - 排程透過 seam 注入,有兩個 adapter:正式環境用 `requestAnimationFrame`,測試用手動推進的時鐘。
- **收益**:
  - locality:時序規則集中在一個 module。
  - 暫停、重設、dt 上限第一次有測試,#5 的時序驗收條件可以被直接覆蓋。
  - seam 是真的:兩個 adapter。
  - 頁面刪掉雙份 state。

## B. 圖面路徑:一條路徑的事實只寫一次

- **涉及檔案**:
  - `index.tsx`(頁面):`DIAGRAM_PATHS`(id、kind、`d`)、`UNIT_LAYOUT`、`FLOW_LABELS`(只靠座標對應路徑)。
  - `circularFlowModel.ts`:`paths`(kind、from/to)。
  - `circularFlowValidation.ts`:只收 id 清單。
  - `circularFlowValidation.test.ts`:第四份 id 清單。
- **問題**:
  - 同一條實體流/貨幣流的 kind 寫了兩次,方向只在模型裡,幾何只在頁面裡。
  - `validateModel` 只拿到 id 字串,所以模型檢查抓不到圖面畫反:把 `d` 反向、改 kind 或移動標籤,檢查仍全部 ✓。
- **解法**:
  - 由一個圖面配置 module 擁有每條路徑的全部事實:kind、起點經濟單位、終點經濟單位、幾何、標籤。
  - 方向由幾何端點落在哪個經濟單位框內推得。
  - 模型檢查改為比對交易表與這個推得的方向。
- **收益**:
  - locality:改一條路徑只動一處。
  - #7 的方向檢查會真正比對圖面。
  - 刪掉重複的 kind。

## C. 驗證過的交易:檢查是唯一入口

- **涉及檔案**:
  - `circularFlowModel.ts`:`pairs: [UnitName, string][]`、`flows: Record<string, Flow>`,以及 `advance` 裡的 `flowsOf` 與非空斷言 `!`。
  - `circularFlowValidation.ts`:重新 join、`directionMatches`。
  - `index.tsx`(頁面):頁面自己算守恆。
- **問題**:
  - 一筆交易要從三處用字串鍵拼起來:經濟單位的 flows、paths、transactions。
  - `advance` 與 `validateModel` 各拼一次。
  - `advance` 的 `!` 靠「已先驗證」這個沒寫進 interface 的前提。
  - 詞彙表的規則「貨幣流方向必與實體流相反」沒有直接被檢查。
- **解法**:
  - 模型檢查通過才產出「可執行模型」:每筆交易已解析出付出者、收到者、增減與路徑。
  - `advance` 與頁面只收可執行模型。
- **收益**:
  - 「先驗證」由型別保證。
  - leverage:一次解析,處處用。
  - 刪掉第二份 join。

## D. 圓點軌跡 adapter

- **涉及檔案**:`index.tsx`(頁面) 的 `lengthOf`、`placeDot`,以及 `dotRefs` 的字串鍵 `` `${i}-goods` ``。
- **問題**:
  - 圓點定位依賴 SVG 的 `getTotalLength`/`getPointAtLength`。jsdom 沒有這兩個 API,目前只能靜默降級(長度回 0、圓點隱藏)。
  - 路徑 id 寫錯時,正式環境也一樣靜默。
- **解法**:在「路徑上某比例的座標」放一個 seam(`pointAt(路徑, p)`),SVG 與測試各一個 adapter。
- **收益**:
  - 圓點位置可以測。
  - 錯誤 id 不再靜默。
- **注意**:第二個 adapter 只服務測試。如果 A 落地,這個 seam 可以先做成 A 的內部 seam,不必獨立成 module。

## E. 以 RxJS 改寫訊息傳遞

- **提議**:用 RxJS stream 表達交易、暫停、重設與轉化比率變更,提高彈性與可讀性。
- **評估**:
  - 模型沒有真正的「訊息傳遞」:交易是兩端同一刻原子結算,轉化緊跟其後。若讓經濟單位彼此以 stream 傳遞,一筆交易會變成兩次結算,破壞同步結算與守恆。
  - 核心是以模擬時間推進的純函式 `advance`;RxJS 的 `timer`/`interval` 走牆鐘時間,要可暫停仍需 `animationFrames()` + `scan(advance)`,`advance` 一行都省不掉。
  - 能改善的只有頁面外殼的 rAF 迴圈(約 50 行),代價是新增相依、React 19 訂閱接合(`useSyncExternalStore`)、以及 marble test。淨收益小。
- **結論**:要素與商品分離重構時不引入。若日後出現真正多來源的非同步事件(跨頁共用時鐘、外部資料流、需節流/合併的使用者事件),再與 A 一起評估,且只用在外殼,不進核心。
- **重新評估(2026-12-07,§8 勞動上限與以銷定產)**:維持不採用。新規則(以銷定產、只買需要的、閒置耗盡)的交易量都要在結算當下讀其他經濟單位的狀態,屬同步計算而非訊息;唯一像事件流的「停擺 → 自動暫停」在外殼只需一個條件判斷。適用度:核心 1/10、外殼 3/10。外殼 wiring 增加後,A 的回報更高。

## 首推

**A**。頁面裡唯一完全沒有測試、又最容易出 bug 的,就是 rAF、暫停、重設這段 wiring。把它收進一個有兩個 adapter 的模擬時鐘 module,locality 與可測性的回報最大。B、C 可以在 A 之後依需求再評估。

## 已知問題

| 問題 | 影響 | 備註 |
|---|---|---|
| 重設不會解除暫停 | 暫停中按重設,仍停在 0 秒 | 與參考稿行為相同 |
| `model` prop 改變時,`simRef` 仍是舊的持有量 | `useState` 初始值只取一次;effect 會用新 model 但沿用舊狀態 | 正式環境 model 固定,目前不會觸發;A 會一併處理 |
| #7「路徑存在於圖面」比對的是常數 | 比的是繪圖用的路徑表,不是實際 DOM;效果等價,但不會失敗 | 見 B |
| #7 方向只比對模型的 from/to 標記 | SVG 幾何畫反時抓不到 | 與參考稿相同;見 B |
| 動畫迴圈沒有測試 | 暫停、重設、dt 上限只靠人工在瀏覽器驗證 | 見 A |
| 金色/朱紅色碼在 TSX 與 CSS 各寫一份 | 改色要改兩處 | 小問題 |
| 圓點數量 `pendingQuantities` 每次重繪都重算 | 選取卡片、改參數等與模擬無關的重繪也會重算四筆交易的數量 | 只有四筆、計算便宜,目前不影響效能;A 落地時可與交易抵達一起計算 |
| 停擺後調回參數無法恢復,只能重設 | 企業留著凍結的存貨與現金,P、U 調回 1 後四筆交易仍為 0 | 規則使然(見 ADR 0002、spec §8.4);介面只提示重設 |

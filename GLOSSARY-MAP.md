# GLOSSARY MAP

Diagram Lab 的領域詞彙索引。本 repo 有三個互不相通的模型,各自是一個 context,詞彙表放在該 context 的資料夾內。

| Context | 詞彙表 | 範圍 |
|---|---|---|
| 移轉線模型 | [`src/pages/transfer-line/GLOSSARY.md`](src/pages/transfer-line/GLOSSARY.md) | Transfer Line 頁(`/transfer-line`):使用者自由建立節點與移轉線,數值沿移轉線每秒移動。 |
| 循環流量模型 | [`src/pages/circular-flow/GLOSSARY.md`](src/pages/circular-flow/GLOSSARY.md) | Circular Flow 頁:四個固定的經濟單位以成對的實體流與貨幣流循環往來。 |
| 簡化模型 | [`src/pages/simple-economy/GLOSSARY.md`](src/pages/simple-economy/GLOSSARY.md) | Simple Economy 頁(`/simple-economy`):四個固定的節點以八條流線(商品流、勞動力流、貨幣流)循環往來,節點屬性可計數,隨交易週期變動。 |

## 共用規則

- 模型之間互不相通,各 context 的詞彙表完全獨立:同名詞彙各自定義,不可互相引用。例如「節點」在移轉線模型與簡化模型各有定義;循環流量模型用「經濟單位」「實體量/貨幣量」。
- 每個 context 的規格、架構審查與 ADR 放在該 context 的 `docs/` 下;跨 context 的決策放在根目錄 `docs/adr/`(需要時才建立)。

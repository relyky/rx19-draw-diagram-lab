# GLOSSARY MAP

Diagram Lab 的領域詞彙索引。本 repo 有兩個互不相通的模型,各自是一個 context,詞彙表放在該 context 的資料夾內。

| Context | 詞彙表 | 範圍 |
|---|---|---|
| 移轉線模型 | [`src/pages/transfer-line/GLOSSARY.md`](src/pages/transfer-line/GLOSSARY.md) | Transfer Line 頁(`/transfer-line`):使用者自由建立節點與移轉線,數值沿移轉線每秒移動。 |
| 循環流量模型 | [`src/pages/circular-flow/GLOSSARY.md`](src/pages/circular-flow/GLOSSARY.md) | Circular Flow 頁:四個固定的經濟單位以成對的實體流與貨幣流循環往來。 |

## 共用規則

- 兩個模型互不相通,詞彙不可混用。例如「節點」「數值」只屬於移轉線模型;循環流量模型用「經濟單位」「實體量/貨幣量」。
- 每個 context 的規格、架構審查與 ADR 放在該 context 的 `docs/` 下;跨 context 的決策放在根目錄 `docs/adr/`(需要時才建立)。

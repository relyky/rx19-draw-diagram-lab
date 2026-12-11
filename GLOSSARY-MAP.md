# GLOSSARY MAP

Diagram Lab 的領域詞彙索引。本 repo 有三個互不相通的模型,各自是一個 context,詞彙表放在該 context 的資料夾內。

| Context | 詞彙表 | 範圍 |
|---|---|---|
| 移轉線模型 | [`src/pages/transfer-line/GLOSSARY.md`](src/pages/transfer-line/GLOSSARY.md) | Transfer Line 頁(`/transfer-line`):使用者自由建立節點與移轉線,數值沿移轉線每秒移動。 |
| 循環流量模型 | [`src/pages/circular-flow/GLOSSARY.md`](src/pages/circular-flow/GLOSSARY.md) | Circular Flow 頁:四個固定的經濟單位以成對的實體流與貨幣流循環往來。 |
| 開放經濟模型 | [`src/pages/open-economy/GLOSSARY.md`](src/pages/open-economy/GLOSSARY.md) | Open Economy 頁(`/open-economy`):七個固定的經濟單位只以貨幣量往來,金融市場的借款到期還本付息。 |

## 共用規則

- 模型之間互不相通,詞彙不可混用。例如「節點」「數值」只屬於移轉線模型;循環流量模型用「經濟單位」「實體量/貨幣量」。
- 開放經濟模型沿用循環流量模型的經濟單位名稱(家戶、企業、商品與服務市場、生產要素市場),但兩邊定義各自獨立,不可互相引用。
- 每個 context 的規格、架構審查與 ADR 放在該 context 的 `docs/` 下;跨 context 的決策放在根目錄 `docs/adr/`(需要時才建立)。

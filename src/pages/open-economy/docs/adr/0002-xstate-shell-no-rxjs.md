# 模擬控制層用 XState,不引入 RxJS

開放經濟頁的模擬控制層(模型檢查未通過、運行中、已暫停,與 TICK、PAUSE、RESUME、RESET、SET_PARAM、SET_SPEED 事件)用一個 XState actor 實作;支付、借貸、利息、逾期的結算規則維持純函式,由 actor 的 action 呼叫。這個 actor 就是循環流量模型架構審查候選 A 的「模擬時鐘」:測試直接送 TICK 推進時間,`requestAnimationFrame` 只是正式環境的轉接層,暫停、重設、倍速因此能測。RxJS 不引入:XState 本身不相依 RxJS,而暫停、倍速、重設已是 XState 的事件,RxJS 能額外做的只剩產生畫格(約 20 行 rAF 迴圈),不值得多維護一套訊息系統。

## Considered Options

- **XState 加 RxJS(RxJS 只產生畫格)**:兩套事件系統做同一件事;TestScheduler 的 `animate` 能測畫格,但測試直接送 TICK 就不需要測畫格。RxJS 9 正在 beta,現在導入 7.x 之後還要再遷移。
- **兩者都不用(照循環流量模型的 rAF 迴圈)**:暫停、重設、倍速仍散在頁面的 rAF closure 裡,沒有測試,就是審查 A 指出的問題。
- **經濟單位與借款都做成 actor,以訊息互傳**:一筆支付或借貸會變成兩端各結算一次,破壞「同一刻結算、貨幣量守恆」;利息與逾期要讀其他單位的當下狀態,本質是同步計算。理由同循環流量模型架構審查 E。

## Consequences

- 時間只由 TICK(dt × 倍速)推進,不用 XState 的 `after` 延遲轉換,因為 `after` 照實際時間排程,配不上暫停與倍速。
- 週期內的階段(① 借貸、支付、② 還款)由週期內時間推得,不做成 state;借款的狀態(未清、逾期)是資料,不是 actor。
- 只用在開放經濟頁;循環流量模型不變,它的審查 E 結論不受影響。

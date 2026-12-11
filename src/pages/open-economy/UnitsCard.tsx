import { UNITS, type Money, type UnitName } from './openEconomyModel'

/**
 * 卡片上顯示的一筆存款或借款(spec §8)。
 * 由借貸狀態轉成此形狀後傳入;沒有借貸狀態時不傳,卡片就不顯示明細。
 */
export interface LendingView {
  kind: 'deposit' | 'loan'
  principal: number
  /** 每週期 %。 */
  rate: number
  remainingCycles: number
  balance: number
  overdue: boolean
}

export type LendingViews = Partial<Record<UnitName, readonly LendingView[]>>

/** 一個單位目前的存款或借款明細;沒有時不顯示。 */
export function LendingDetail({ items }: { items?: readonly LendingView[] }) {
  if (!items || items.length === 0) return null
  return (
    <ul className="oe-lending">
      {items.map((v) => (
        <li key={v.kind} className={v.overdue ? 'overdue' : undefined}>
          {`${v.kind === 'deposit' ? '存款' : '借款'}:本金 ${v.principal}、利率 ${v.rate}%、` +
            `剩餘 ${v.remainingCycles} 週期、餘額 ${v.balance}${v.overdue ? '、逾期' : ''}`}
        </li>
      ))}
    </ul>
  )
}

/** 經濟單位卡片(spec §8):名稱、角色、貨幣量、稟賦,以及目前的存款或借款。 */
export function UnitsCard({ money, lending }: { money: Money; lending?: LendingViews }) {
  return (
    <section className="oe-card" aria-labelledby="oe-units-heading">
      <h2 id="oe-units-heading">經濟單位</h2>
      <div className="oe-units">
        {UNITS.map((u) => (
          <article key={u.name} className="oe-unit-card" aria-label={u.name}>
            <h3>
              {u.name}
              <small>{u.role}</small>
            </h3>
            <div className="oe-unit-money">{`貨幣量 ${money[u.name]}`}</div>
            <div className="oe-muted">{`稟賦 ${u.endowment}`}</div>
            <LendingDetail items={lending?.[u.name]} />
          </article>
        ))}
      </div>
    </section>
  )
}

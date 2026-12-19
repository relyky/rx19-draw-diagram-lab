import { useEffect, useMemo, useState } from 'react'
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from 'react'
import { useMachine } from '@xstate/react'
import { SPEEDS, pageMachine } from './pageMachine'
import type { PageEvent } from './pageMachine'
import { countDeal, countOnReturn, countStamina } from './counting'
import type { Counted } from './counting'
import { SELECTED_BOOST, flowStroke, flowWidths } from './flowWidth'
import { MoneyDistributionCard } from './MoneyDistributionCard'
import { PriceTrendCard } from './PriceTrendCard'
import {
  DEFAULT_PARAMS,
  currentCycleIndex,
  dealPriceOf,
  foodSufficiency,
  formatTime,
  moneySupply,
  postedPrice,
  stepCycle,
  timeOf,
} from './simulation'
import type { SimParams, SimState } from './simulation'
import {
  DETAILS,
  FLOWS,
  FLOW_KIND_NAME,
  NODES,
  VIEWBOX,
  pathD,
  tokensAt,
} from './simpleEconomyDiagram'
import type { FlowKind, ItemId, NodeId, Token } from './simpleEconomyDiagram'
import './index.css'

const FOOTNOTE = '圓點＝貨幣　方塊＝商品　菱形＝勞動力　｜　點選空白處或按 Esc 關閉說明'

/** 分頁切回來時,單一畫格最多推進的毫秒數。 */
const MAX_FRAME_MS = 100

/** 以 requestAnimationFrame 送出 TICK;暫停與死亡由狀態機忽略。 */
function useClock(send: (e: PageEvent) => void) {
  useEffect(() => {
    let last: number | null = null
    let raf = requestAnimationFrame(function step(ts: number) {
      if (last !== null) send({ type: 'TICK', dt: Math.min(ts - last, MAX_FRAME_MS) })
      last = ts
      raf = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(raf)
  }, [send])
}

/** 與上一週期比較:上升綠、下降紅、不變原色。 */
function trend(now: number, before: number): string {
  if (now > before) return 'se-up'
  if (now < before) return 'se-down'
  return ''
}

/** 計數中依方向著色;不在計數時與上一週期比較。 */
function colorOf(counted: Counted, now: number, before: number): string {
  if (counted.dir > 0) return 'se-up'
  if (counted.dir < 0) return 'se-down'
  return trend(now, before)
}

function formatPercent(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`
}

/** 本週期的計數時間軸:已結算(sim)、上一次結算(prev)、本週期結束時(pending)。 */
interface Timeline {
  sim: SimState
  prev: SimState
  pending: SimState
  /** 本週期已過的模擬毫秒數;死亡時不計數。 */
  elapsed: number
  dead: boolean
}

function priceOf(money: number, stock: number): number {
  return stock > 0 ? Number(postedPrice(money, stock).toFixed(4)) : NaN
}

/** 家戶每人平均商品:商品 ÷ 人口;人口為 0 時無意義(NaN,顯示「—」)。 */
function goodsPerCapita(s: SimState): number {
  return s.hh.population > 0 ? Number((s.hh.goods / s.hh.population).toFixed(4)) : NaN
}

function formatDecimal(p: number): string {
  return Number.isFinite(p) ? p.toFixed(4) : '—'
}

/** 週期索引 → 「第 Y 年第 W 週」(不含季)。 */
function formatYearWeek(cycleIndex: number): string {
  const { year, week } = timeOf(cycleIndex)
  return `第 ${year} 年第 ${week} 週`
}

interface Reading {
  label: string
  /** 已結算的值。 */
  now: number
  /** 上一次結算的值。 */
  before: number
  /** 本週期結束時的值:返階段從 now 數到 next。 */
  next: number
  /** 自訂計數方式(體力)。 */
  counted?: Counted
  format?: (v: number) => string
  /** 數值下一列的補充內容(最後一次成交)。 */
  below?: ReactNode
}

/** 返的階段從已結算值數到本週期結束時的值;死亡後停在已結算值。 */
function countShown(tl: Timeline, now: number, next: number): Counted {
  return tl.dead ? { value: now, dir: 0 } : countOnReturn(now, next, tl.elapsed)
}

function Readings({ items, tl }: { items: readonly Reading[]; tl: Timeline }) {
  return (
    <>
      {items.map((r) => {
        const counted: Counted = (!tl.dead && r.counted) || countShown(tl, r.now, r.next)
        const format = r.format ?? ((v: number) => String(Math.round(v)))
        return (
          <div key={r.label}>
            <dt>{r.label}</dt>
            <dd className={colorOf(counted, r.now, r.before)}>{format(counted.value)}</dd>
            {r.below}
          </div>
        )
      })}
    </>
  )
}

/** 由三個時點的狀態取同一個數值,組成 Reading。 */
function reading(label: string, tl: Timeline, pick: (s: SimState) => number, extra?: Partial<Reading>): Reading {
  return { label, now: pick(tl.sim), before: pick(tl.prev), next: pick(tl.pending), ...extra }
}

type DealMarket = 'goodsMarket' | 'laborMarket'

/** 牌價下一列:最後一次成交的 [成交價] | [成交量],返階段依序計數到賣出、買入。 */
function DealRow({ tl, market, name, integerPrice }: { tl: Timeline; market: DealMarket; name: string; integerPrice: boolean }) {
  const shown = countDeal(tl.sim.deals[market], tl.pending.deals[market], tl.dead ? 0 : tl.elapsed)
  const label = `${name}最後一次成交`
  if (!shown) {
    return (
      <dd className="se-deal" aria-label={label}>
        —
      </dd>
    )
  }
  const { price, qty, prior } = shown
  const priorPrice = prior ? dealPriceOf(prior) : price.value
  const priorQty = prior ? prior.qty : qty.value
  const formatPrice = integerPrice ? (v: number) => String(Math.round(v)) : formatDecimal
  return (
    <dd className="se-deal" aria-label={label}>
      <span className={`se-deal-price ${colorOf(price, price.value, priorPrice)}`}>{formatPrice(price.value)}</span>
      <span aria-hidden="true"> | </span>
      <span className={`se-deal-qty ${colorOf(qty, qty.value, priorQty)}`}>{Math.round(qty.value)}</span>
    </dd>
  )
}

function StatusBar({ tl, integerPrice }: { tl: Timeline; integerPrice: boolean }) {
  const { sim } = tl
  const goodsPrice = (s: SimState) => priceOf(s.goodsMarket.money, s.goodsMarket.goods)
  const laborPrice = (s: SimState) => priceOf(s.laborMarket.money, s.laborMarket.labor)
  const deal = (market: DealMarket, name: string) => (
    <DealRow tl={tl} market={market} name={name} integerPrice={integerPrice} />
  )
  return (
    <section className="se-status" aria-label="即時狀態">
      <dl>
        <div>
          <dt>時間</dt>
          <dd>{formatTime(currentCycleIndex(sim))}</dd>
        </div>
        <Readings
          tl={tl}
          items={[
            reading('商品牌價', tl, goodsPrice, { format: formatDecimal, below: deal('goodsMarket', '商品') }),
            reading('勞動力牌價', tl, laborPrice, { format: formatDecimal, below: deal('laborMarket', '勞動力') }),
            reading('貨幣總量', tl, moneySupply),
            reading('家戶平均商品', tl, goodsPerCapita, { format: formatDecimal }),
          ]}
        />
        <div>
          <dt>今年糧食充足率</dt>
          <dd>{formatPercent(foodSufficiency(sim.stats.current))}</dd>
        </div>
      </dl>
    </section>
  )
}

/** 家戶體力的計數值:四段(消耗、補充、送出、退回)。 */
function staminaShown(tl: Timeline): Counted {
  if (tl.dead) return { value: tl.sim.hh.stamina, dir: 0 }
  return countStamina(tl.sim.hh.stamina, tl.pending.staminaSteps, tl.elapsed)
}

function NodeStates({ tl }: { tl: Timeline }) {
  const nodes: { title: string; items: Reading[] }[] = [
    {
      title: '家戶',
      items: [
        reading('人口', tl, (s) => s.hh.population),
        reading('體力', tl, (s) => s.hh.stamina, { counted: staminaShown(tl) }),
        reading('商品', tl, (s) => s.hh.goods),
        reading('貨幣', tl, (s) => s.hh.money),
      ],
    },
    {
      title: '企業',
      items: [
        reading('貨幣', tl, (s) => s.firm.money),
        reading('勞動力', tl, (s) => s.firm.labor),
        reading('商品', tl, (s) => s.firm.goods),
      ],
    },
    {
      title: '商品市場',
      items: [
        reading('商品', tl, (s) => s.goodsMarket.goods),
        reading('貨幣', tl, (s) => s.goodsMarket.money),
      ],
    },
    {
      title: '勞動力市場',
      items: [
        reading('勞動力', tl, (s) => s.laborMarket.labor),
        reading('貨幣', tl, (s) => s.laborMarket.money),
      ],
    },
  ]
  return (
    <div className="se-nodes">
      {nodes.map((n) => (
        <div key={n.title} role="group" aria-label={`${n.title}狀態`} className="se-node-state">
          <h3>{n.title}</h3>
          <dl>
            <Readings items={n.items} tl={tl} />
          </dl>
        </div>
      ))}
    </div>
  )
}

function StatsTable({ sim }: { sim: SimState }) {
  const thisYear = timeOf(currentCycleIndex(sim)).year
  return (
    <table className="se-table" aria-label="GDP 與 GTV">
      <thead>
        <tr>
          <th scope="col">年度</th>
          <th scope="col">GDP</th>
          <th scope="col">GTV</th>
          <th scope="col">年末人口</th>
          <th scope="col">糧食充足率</th>
        </tr>
      </thead>
      <tbody>
        {sim.stats.years.map((y) => (
          <tr key={y.year}>
            <th scope="row">第 {y.year} 年</th>
            <td>{y.gdp}</td>
            <td>{y.gtv}</td>
            <td>{y.population}</td>
            <td>{formatPercent(y.sufficiency)}</td>
          </tr>
        ))}
        <tr className="se-table-current">
          <th scope="row">第 {thisYear} 年(今年累計)</th>
          <td>{sim.stats.current.gdp}</td>
          <td>{sim.stats.current.gtv}</td>
          <td>{sim.hh.population}</td>
          <td>{formatPercent(foodSufficiency(sim.stats.current))}</td>
        </tr>
      </tbody>
    </table>
  )
}

/** 初始值:只決定第 0 週的狀態;規則:整場模擬每週套用;永續規則:可選的穩定人口機制。 */
type ParamGroup = 'initial' | 'rule' | 'sustain'

const PARAM_GROUPS: readonly { id: ParamGroup; title: string; note: string }[] = [
  { id: 'initial', title: '初始值', note: '只決定開局狀態,開始後隨交易與年度結算變動。' },
  { id: 'rule', title: '規則', note: '整場模擬每週套用,過程中不變。開局時家戶體力為最大體力。' },
  {
    id: 'sustain',
    title: '永續規則',
    note: '填 0 為關閉,與原規則相同。建議值:恆定乘積市場 1、土地承載 150、饑荒減少人口 10、固定工時 8、存貨腐壞 10。',
  },
]

const PARAM_FIELDS: readonly { key: keyof SimParams; label: string; min: number; max?: number; group: ParamGroup }[] = [
  { key: 'initialPopulation', label: '初始人口', min: 1, group: 'initial' },
  { key: 'firmGoods', label: '企業初始商品', min: 0, group: 'initial' },
  { key: 'goodsMarketGoods', label: '商品市場初始商品', min: 0, group: 'initial' },
  { key: 'goodsMarketMoney', label: '商品市場初始貨幣', min: 0, group: 'initial' },
  { key: 'laborMarketLabor', label: '勞動力市場初始勞動力', min: 0, group: 'initial' },
  { key: 'laborMarketMoney', label: '勞動力市場初始貨幣', min: 0, group: 'initial' },
  { key: 'maxStamina', label: '最大體力', min: 1, group: 'rule' },
  { key: 'sellThreshold', label: '賣體力門檻', min: 0, group: 'rule' },
  { key: 'goodsPerStamina', label: '商品消耗比', min: 1, group: 'rule' },
  { key: 'goodsPerLabor', label: '勞動力產出比', min: 0, group: 'rule' },
  { key: 'constantProductMarket', label: '恆定乘積市場(0 關 / 1 開)', min: 0, max: 1, group: 'sustain' },
  { key: 'landCapacity', label: '土地承載 K', min: 0, group: 'sustain' },
  { key: 'famineDieOffPercent', label: '饑荒每週減少人口 %', min: 0, max: 100, group: 'sustain' },
  { key: 'fixedWorkStamina', label: '固定工時(每週出售體力)', min: 0, group: 'sustain' },
  { key: 'spoilagePercent', label: '存貨每週腐壞 %', min: 0, max: 100, group: 'sustain' },
]

type Draft = Record<keyof SimParams, string>

function toDraft(p: SimParams): Draft {
  return Object.fromEntries(Object.entries(p).map(([k, v]) => [k, String(v)])) as Draft
}

/** 草稿 → 參數:取整數並套用下限。 */
function fromDraft(d: Draft): SimParams {
  const out = { ...DEFAULT_PARAMS }
  for (const f of PARAM_FIELDS) {
    const n = Math.floor(Number(d[f.key]))
    out[f.key] = Number.isFinite(n) ? Math.min(f.max ?? Infinity, Math.max(f.min, n)) : DEFAULT_PARAMS[f.key]
  }
  return out
}

function ParamsForm({ draft, onChange }: { draft: Draft; onChange: (d: Draft) => void }) {
  return (
    <>
      {PARAM_GROUPS.map((g) => (
        <fieldset key={g.id} className="se-param-group">
          <legend>{g.title}</legend>
          <p className="se-sub">{g.note}</p>
          <div className="se-params">
            {PARAM_FIELDS.filter((f) => f.group === g.id).map((f) => (
              <label key={f.key}>
                <span>{f.label}</span>
                <input
                  type="number"
                  min={f.min}
                  max={f.max}
                  step={1}
                  value={draft[f.key]}
                  onChange={(e) => onChange({ ...draft, [f.key]: e.target.value })}
                />
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </>
  )
}

function TokenMark({ token }: { token: Token }) {
  const transform = `translate(${token.at[0].toFixed(1)},${token.at[1].toFixed(1)})`
  const shape: Record<FlowKind, ReactNode> = {
    money: <circle r={5.5} />,
    goods: <rect x={-5} y={-5} width={10} height={10} />,
    labor: <polygon points="0,-7 6,0 0,7 -6,0" />,
  }
  return (
    <g className={`se-token se-${token.kind}`} transform={transform} data-flow={token.flow}>
      {shape[token.kind]}
    </g>
  )
}

/** 節點一行的片段:文字,或一個與上一週比較著色的數字。 */
type LinePart = string | { value: number; className: string }

/**
 * 節點上的每週數值:家戶商品消耗數、企業商品生產數;市場以市場角度顯示市場買入、市場賣出。
 * 這些是交易週期的量,不計數:返抵達入帳時直接跳到新值,各自與上一週期比較著色。
 * 第 1 週前 sim 與 prev 相同、不著色;死亡後兩者停住,值與顏色都不再變動。
 */
function nodeLines(id: NodeId, tl: Timeline): LinePart[][] {
  const num = (of: (s: SimState) => number): LinePart => {
    const value = Math.round(of(tl.sim))
    return { value, className: trend(value, Math.round(of(tl.prev))) }
  }
  // 方向和交易名稱相反:主體的賣出(sale)是市場買入,主體的買入(buy)是市場賣出
  const market = (m: DealMarket) => [
    ['買 ', num((s) => s.deals[m].sale.qty), '｜付 ', num((s) => s.deals[m].sale.amount)],
    ['賣 ', num((s) => s.deals[m].buy.qty), '｜收 ', num((s) => s.deals[m].buy.amount)],
  ]
  switch (id) {
    case 'hh':
      return [['消耗 ', num((s) => s.weekly.goodsConsumed)]]
    case 'firm':
      return [['生產 ', num((s) => s.weekly.goodsProduced)]]
    case 'goods':
      return market('goodsMarket')
    case 'factor':
      return market('laborMarket')
  }
}

/** 家戶節點上的體力條:體力 ÷ 最大體力,跟著計數值伸縮。 */
function StaminaBar({ x, y, width, counted, max }: { x: number; y: number; width: number; counted: Counted; max: number }) {
  const ratio = Math.min(1, Math.max(0, counted.value / max))
  const dir = counted.dir > 0 ? ' se-bar-up' : counted.dir < 0 ? ' se-bar-down' : ''
  return (
    <g className="se-stamina-bar" aria-hidden="true" data-ratio={ratio.toFixed(3)}>
      <rect x={x} y={y} width={width} height={5} rx={2.5} className="se-bar-track" />
      <rect x={x} y={y} width={width * ratio} height={5} rx={2.5} className={`se-bar-fill${dir}`} />
    </g>
  )
}

/** 主欄最下方的模型說明卡片:一直顯示。 */
function ModelCard() {
  return (
    <section className="se-card se-card-gap se-model" aria-label="模型說明">
      <div className="se-kicker">模型說明</div>
      <h2>簡化經濟循環模型</h2>
      <p className="se-desc">家戶與企業透過商品市場、勞動力市場交換，形成商品流、勞動力流與貨幣流。</p>

      <div className="se-stats">
        <div><b>4</b><span>節點</span></div>
        <div><b>8</b><span>流線（商品 2、勞動力 2、貨幣 4）</span></div>
        <div><b>4</b><span>同時進行的交易</span></div>
        <div><b>3</b><span>流動類型</span></div>
      </div>

      <section className="se-section">
        <h3>四筆交易（先往後返）</h3>
        <p><span className="se-sub">消費</span>{'\u3000'}貨幣往（家戶→商品市場），商品返（商品市場→家戶）</p>
        <p><span className="se-sub">銷售</span>{'\u3000'}商品往（企業→商品市場），貨幣返（商品市場→企業）</p>
        <p><span className="se-sub">勞動力出售</span>{'\u3000'}勞動力往（家戶→勞動力市場），所得返（勞動力市場→家戶）</p>
        <p><span className="se-sub">勞動力雇用</span>{'\u3000'}工資往（企業→勞動力市場），勞動力返（勞動力市場→企業）</p>
      </section>

      <section className="se-section">
        <h3>節點屬性</h3>
        <p><span className="se-sub">家戶</span>{'\u3000'}人口、體力、商品、貨幣</p>
        <p><span className="se-sub">企業</span>{'\u3000'}貨幣、勞動力、商品</p>
        <p><span className="se-sub">勞動力市場</span>{'\u3000'}勞動力、貨幣</p>
        <p><span className="se-sub">商品市場</span>{'\u3000'}商品、貨幣</p>
      </section>
    </section>
  )
}

/** 點選節點或流線時從右側滑出的說明;非 modal,不擋圖與控制項。 */
function DetailDrawer({ id, onClose }: { id: ItemId; onClose: () => void }) {
  const d = DETAILS[id]
  return (
    <aside className="se-drawer" aria-label="詳細說明">
      <div className="se-drawer-head">
        <div className="se-kicker">{d.kind}</div>
        <button type="button" className="se-btn se-btn-close" aria-label="關閉說明" onClick={onClose}>
          ✕
        </button>
      </div>
      <h2 className="se-detail-title">{d.title}</h2>
      <div className="se-sub">{d.sub}</div>
      <p className="se-desc se-desc-gap">{d.desc}</p>
      <dl className="se-kv se-kv-lined">
        {d.rows.map((row) => (
          <div key={row.k}>
            <dt>{row.k}</dt>
            <dd>{row.v}</dd>
          </div>
        ))}
      </dl>
    </aside>
  )
}

function SimpleEconomyPage() {
  const [selected, setSelected] = useState<ItemId | null>(null)
  const [draft, setDraft] = useState<Draft>(() => toDraft(DEFAULT_PARAMS))
  const [snapshot, send] = useMachine(pageMachine)
  useClock(send)

  const { sim, prev, params, elapsed, speed, moneyHistory, priceHistory } = snapshot.context
  const playing = snapshot.matches('running')
  const dead = snapshot.matches('dead')
  // 動畫只畫本週期將發起的交易;帳目仍由狀態機在週期結束時結算
  const pending = useMemo(() => stepCycle(sim, params), [sim, params])
  const tokens = dead ? [] : tokensAt(elapsed, pending.trades)
  const tl: Timeline = { sim, prev, pending, elapsed, dead }
  const stamina = staminaShown(tl)
  // 流線粗細依已結算那週的成交:返抵達入帳時更新,死亡後停住
  const widths = useMemo(() => flowWidths(sim.deals), [sim])

  const pick = (id: ItemId) => ({
    onClick: (e: MouseEvent) => {
      e.stopPropagation()
      setSelected(id)
    },
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      e.stopPropagation()
      setSelected(id)
    },
  })
  const clear = () => setSelected(null)
  const drawerOpen = selected !== null
  useEffect(() => {
    if (!drawerOpen) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawerOpen])
  const dimmed = (id: ItemId) => drawerOpen && selected !== id

  return (
    <div className="se-page">
      <header className="se-header">
        <div>
          <h1>經濟循環模擬｜簡化模型</h1>
          <div className="se-sub">四個節點、八條流線（商品流、勞動力流、貨幣流）；四筆交易同時進行</div>
        </div>
        <div className="se-hint">點選節點或流線查看說明</div>
      </header>

      <div className="se-body">
        <main className="se-main">
          <div className="se-card">
            <div className="se-toolbar">
              <div className="se-toolbar-group">
                <button
                  type="button"
                  className="se-btn se-btn-primary"
                  disabled={dead}
                  onClick={() => send({ type: 'TOGGLE' })}
                >
                  {playing ? '暫停' : '播放'}
                </button>
                <button
                  type="button"
                  className="se-btn"
                  disabled={!snapshot.matches('paused')}
                  onClick={() => send({ type: 'STEP' })}
                >
                  步進
                </button>
                <button
                  type="button"
                  className="se-btn"
                  onClick={() => send({ type: 'RESTART', params: fromDraft(draft) })}
                >
                  重新開始
                </button>
                <span className="se-sub">{playing ? '模擬進行中' : dead ? '家戶已死亡' : '已暫停'}</span>
              </div>
              <div className="se-toolbar-group se-speed">
                <span className="se-sub">速度</span>
                {SPEEDS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    className="se-btn se-btn-speed"
                    aria-pressed={speed === v}
                    onClick={() => send({ type: 'SET_SPEED', speed: v })}
                  >
                    {v}×
                  </button>
                ))}
              </div>
            </div>

            {dead && (
              <div role="alert" className="se-alert">
                家戶於{formatYearWeek(sim.cycle - 1)}死亡,模擬已暫停。調整參數後按「重新開始」。
              </div>
            )}

            {/* 原規則的成交價必為整數;恆定乘積市場帶小數 */}
            <StatusBar tl={tl} integerPrice={params.constantProductMarket === 0} />

            <svg viewBox={VIEWBOX} role="img" aria-label="簡化經濟循環流量模型圖" className="se-diagram" onClick={clear}>
              <g className="se-legend" aria-hidden="true">
                <line x1={20} y1={11} x2={50} y2={11} className="se-stroke-goods" />
                <text x={56} y={15}>商品流</text>
                <line x1={110} y1={11} x2={140} y2={11} className="se-stroke-labor" />
                <text x={146} y={15}>勞動力流</text>
                <line x1={230} y1={11} x2={260} y2={11} className="se-stroke-money" />
                <text x={266} y={15}>貨幣流：錢的方向</text>
              </g>

              {FLOWS.map((f) => {
                const d = pathD(f.curve)
                // 選取時在當下粗細上加粗,箭頭跟著線寬等比放大
                const width = widths[f.id] + (selected === f.id ? SELECTED_BOOST : 0)
                const stroke = flowStroke(f, width)
                return (
                  <g
                    key={f.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${f.label.text}：${FLOW_KIND_NAME[f.kind]}，${f.from}到${f.to}`}
                    aria-pressed={selected === f.id}
                    className={`se-flow se-${f.kind}${selected === f.id ? ' is-selected' : ''}${dimmed(f.id) ? ' is-dimmed' : ''}`}
                    data-flow={f.id}
                    style={{ '--se-flow-w': width } as CSSProperties}
                    {...pick(f.id)}
                  >
                    <path d={d} className="se-hit" />
                    <path d={pathD(stroke.curve)} className={`se-line se-stroke-${f.kind}`} />
                    <polygon points={f.arrow} transform={stroke.arrowTransform} className="se-arrow" />
                    <text x={f.label.x} y={f.label.y} textAnchor="middle" className="se-flow-label">
                      {f.label.text}
                    </text>
                  </g>
                )
              })}

              {tokens.map((t) => (
                <TokenMark key={t.flow} token={t} />
              ))}

              {NODES.map((n) => {
                const cx = n.x + n.width / 2
                const lines = nodeLines(n.id, tl)
                const single = lines.length === 1
                return (
                  <g
                    key={n.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${n.title}：節點`}
                    aria-pressed={selected === n.id}
                    className={`se-node${selected === n.id ? ' is-selected' : ''}`}
                    {...pick(n.id)}
                  >
                    <rect x={n.x} y={n.y} width={n.width} height={n.height} rx={10} />
                    <text x={cx} y={n.y + (single ? 27 : 22)} textAnchor="middle" className="se-node-title" fontSize={n.titleSize}>
                      {n.title}
                    </text>
                    {lines.map((line, i) => (
                      <text key={i} x={cx} y={n.y + (single ? 46 : 41 + i * 15)} textAnchor="middle" className="se-node-sub">
                        {line.map((part, j) =>
                          typeof part === 'string' ? (
                            part
                          ) : (
                            <tspan key={j} className={`se-node-num ${part.className}`.trim()}>
                              {part.value}
                            </tspan>
                          ),
                        )}
                      </text>
                    ))}
                    {n.id === 'hh' && (
                      <StaminaBar x={n.x + 14} y={n.y + n.height - 11} width={n.width - 28} counted={stamina} max={params.maxStamina} />
                    )}
                  </g>
                )
              })}
            </svg>
            <div className="se-sub se-footnote">{FOOTNOTE}</div>

            <NodeStates tl={tl} />
          </div>

          <PriceTrendCard history={priceHistory} constantProduct={params.constantProductMarket > 0} />

          <MoneyDistributionCard history={moneyHistory} />

          <div className="se-card se-card-gap">
            <h2 className="se-card-title">GDP 與 GTV</h2>
            <p className="se-sub">GDP=一年內消費金額總和;GTV=一年內四種交易金額總和。保留最近 5 年。</p>
            <StatsTable sim={sim} />
          </div>

          <section className="se-card se-card-gap" aria-label="模擬參數">
            <h2 className="se-card-title">模擬參數</h2>
            <p className="se-sub">按「重新開始」才生效,執行中不更新。</p>
            <ParamsForm draft={draft} onChange={setDraft} />
          </section>

          <ModelCard />
        </main>
      </div>

      {selected !== null && <DetailDrawer id={selected} onClose={clear} />}
    </div>
  )
}

export default SimpleEconomyPage

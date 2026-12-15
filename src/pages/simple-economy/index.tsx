import { useEffect, useMemo, useState } from 'react'
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react'
import { useMachine } from '@xstate/react'
import { SPEEDS, pageMachine } from './pageMachine'
import type { PageEvent } from './pageMachine'
import {
  DEFAULT_PARAMS,
  currentCycleIndex,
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
import type { FlowKind, ItemId, Token } from './simpleEconomyDiagram'
import './index.css'

const FOOTNOTE = '圓點＝貨幣　方塊＝商品　菱形＝勞動力　｜　點選空白處可回到全圖資訊'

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

function priceOf(money: number, stock: number): number {
  return stock > 0 ? Number(postedPrice(money, stock).toFixed(4)) : NaN
}

function formatPrice(p: number): string {
  return Number.isFinite(p) ? p.toFixed(4) : '—'
}

/** 週期索引 → 「第 Y 年第 W 週」(不含季)。 */
function formatYearWeek(cycleIndex: number): string {
  const { year, week } = timeOf(cycleIndex)
  return `第 ${year} 年第 ${week} 週`
}

interface Reading {
  label: string
  now: number
  before: number
  text?: string
}

function Readings({ items }: { items: readonly Reading[] }) {
  return (
    <>
      {items.map((r) => (
        <div key={r.label}>
          <dt>{r.label}</dt>
          <dd className={trend(r.now, r.before)}>{r.text ?? r.now}</dd>
        </div>
      ))}
    </>
  )
}

function StatusBar({ sim, prev }: { sim: SimState; prev: SimState }) {
  const gp = priceOf(sim.goodsMarket.money, sim.goodsMarket.goods)
  const gpPrev = priceOf(prev.goodsMarket.money, prev.goodsMarket.goods)
  const lp = priceOf(sim.laborMarket.money, sim.laborMarket.labor)
  const lpPrev = priceOf(prev.laborMarket.money, prev.laborMarket.labor)
  return (
    <section className="se-status" aria-label="即時狀態">
      <dl>
        <div>
          <dt>時間</dt>
          <dd>{formatTime(currentCycleIndex(sim))}</dd>
        </div>
        <Readings
          items={[
            { label: '商品牌價', now: gp, before: gpPrev, text: formatPrice(gp) },
            { label: '勞動力牌價', now: lp, before: lpPrev, text: formatPrice(lp) },
            { label: '貨幣總量', now: moneySupply(sim), before: moneySupply(prev) },
          ]}
        />
      </dl>
    </section>
  )
}

function NodeStates({ sim, prev }: { sim: SimState; prev: SimState }) {
  const nodes: { title: string; items: Reading[] }[] = [
    {
      title: '家戶',
      items: [
        { label: '人口', now: sim.hh.population, before: prev.hh.population },
        { label: '體力', now: sim.hh.stamina, before: prev.hh.stamina },
        { label: '商品', now: sim.hh.goods, before: prev.hh.goods },
        { label: '貨幣', now: sim.hh.money, before: prev.hh.money },
      ],
    },
    {
      title: '企業',
      items: [
        { label: '貨幣', now: sim.firm.money, before: prev.firm.money },
        { label: '勞動力', now: sim.firm.labor, before: prev.firm.labor },
        { label: '商品', now: sim.firm.goods, before: prev.firm.goods },
      ],
    },
    {
      title: '商品市場',
      items: [
        { label: '商品', now: sim.goodsMarket.goods, before: prev.goodsMarket.goods },
        { label: '貨幣', now: sim.goodsMarket.money, before: prev.goodsMarket.money },
      ],
    },
    {
      title: '勞動力市場',
      items: [
        { label: '勞動力', now: sim.laborMarket.labor, before: prev.laborMarket.labor },
        { label: '貨幣', now: sim.laborMarket.money, before: prev.laborMarket.money },
      ],
    },
  ]
  return (
    <div className="se-nodes">
      {nodes.map((n) => (
        <div key={n.title} role="group" aria-label={`${n.title}狀態`} className="se-node-state">
          <h3>{n.title}</h3>
          <dl>
            <Readings items={n.items} />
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
        </tr>
      </thead>
      <tbody>
        {sim.stats.years.map((y) => (
          <tr key={y.year}>
            <th scope="row">第 {y.year} 年</th>
            <td>{y.gdp}</td>
            <td>{y.gtv}</td>
          </tr>
        ))}
        <tr className="se-table-current">
          <th scope="row">第 {thisYear} 年(今年累計)</th>
          <td>{sim.stats.current.gdp}</td>
          <td>{sim.stats.current.gtv}</td>
        </tr>
      </tbody>
    </table>
  )
}

const PARAM_FIELDS: readonly { key: keyof SimParams; label: string; min: number }[] = [
  { key: 'population', label: '人口', min: 1 },
  { key: 'maxStamina', label: '最大體力', min: 1 },
  { key: 'sellThreshold', label: '賣體力門檻', min: 0 },
  { key: 'goodsPerStamina', label: '商品消耗比', min: 1 },
  { key: 'goodsPerLabor', label: '勞動力產出比', min: 0 },
  { key: 'firmGoods', label: '企業初始商品', min: 0 },
  { key: 'goodsMarketGoods', label: '商品市場初始商品', min: 0 },
  { key: 'goodsMarketMoney', label: '商品市場初始貨幣', min: 0 },
  { key: 'laborMarketLabor', label: '勞動力市場初始勞動力', min: 0 },
  { key: 'laborMarketMoney', label: '勞動力市場初始貨幣', min: 0 },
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
    out[f.key] = Number.isFinite(n) ? Math.max(f.min, n) : DEFAULT_PARAMS[f.key]
  }
  return out
}

function ParamsForm({ draft, onChange }: { draft: Draft; onChange: (d: Draft) => void }) {
  return (
    <div className="se-params">
      {PARAM_FIELDS.map((f) => (
        <label key={f.key}>
          <span>{f.label}</span>
          <input
            type="number"
            min={f.min}
            step={1}
            value={draft[f.key]}
            onChange={(e) => onChange({ ...draft, [f.key]: e.target.value })}
          />
        </label>
      ))}
    </div>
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

function Overview() {
  return (
    <>
      <div className="se-kicker">全圖資訊</div>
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
        <dl className="se-kv">
          <div><dt>家戶</dt><dd>人口、體力、商品、貨幣</dd></div>
          <div><dt>企業</dt><dd>貨幣、勞動力、商品</dd></div>
          <div><dt>勞動力市場</dt><dd>勞動力、貨幣</dd></div>
          <div><dt>商品市場</dt><dd>商品、貨幣</dd></div>
        </dl>
      </section>
    </>
  )
}

function DetailPanel({ id, onBack }: { id: ItemId; onBack: () => void }) {
  const d = DETAILS[id]
  return (
    <>
      <button type="button" className="se-btn" onClick={onBack}>
        ← 返回全圖資訊
      </button>
      <div className="se-kicker se-kicker-gap">{d.kind}</div>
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
    </>
  )
}

function SimpleEconomyPage() {
  const [selected, setSelected] = useState<ItemId | null>(null)
  const [draft, setDraft] = useState<Draft>(() => toDraft(DEFAULT_PARAMS))
  const [snapshot, send] = useMachine(pageMachine)
  useClock(send)

  const { sim, prev, params, elapsed, speed } = snapshot.context
  const playing = snapshot.matches('running')
  const dead = snapshot.matches('dead')
  // 動畫只畫本週期將發起的交易;帳目仍由狀態機在週期結束時結算
  const pending = useMemo(() => stepCycle(sim, params), [sim, params])
  const tokens = dead ? [] : tokensAt(elapsed, pending.trades)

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
  const dimmed = (id: ItemId) => selected !== null && selected !== id

  return (
    <div className="se-page">
      <header className="se-header">
        <div>
          <h1>經濟循環模擬｜簡化模型</h1>
          <div className="se-sub">四個節點、八條流線（商品流、勞動力流、貨幣流）；四筆交易同時進行</div>
        </div>
        <div className="se-hint">點選圖中的節點或流線，右側查看詳細資訊</div>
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

            <StatusBar sim={sim} prev={prev} />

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
                return (
                  <g
                    key={f.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${f.label.text}：${FLOW_KIND_NAME[f.kind]}，${f.from}到${f.to}`}
                    aria-pressed={selected === f.id}
                    className={`se-flow se-${f.kind}${selected === f.id ? ' is-selected' : ''}${dimmed(f.id) ? ' is-dimmed' : ''}`}
                    data-flow={f.id}
                    {...pick(f.id)}
                  >
                    <path d={d} className="se-hit" />
                    <path d={d} className={`se-line se-stroke-${f.kind}`} />
                    <polygon points={f.arrow} className="se-arrow" />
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
                const tall = n.height === 64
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
                    <text x={cx} y={n.y + (tall ? 27 : 24)} textAnchor="middle" className="se-node-title" fontSize={n.titleSize}>
                      {n.title}
                    </text>
                    <text x={cx} y={n.y + (tall ? 46 : 42)} textAnchor="middle" className="se-node-sub">
                      {n.sub}
                    </text>
                  </g>
                )
              })}
            </svg>
            <div className="se-sub se-footnote">{FOOTNOTE}</div>

            <NodeStates sim={sim} prev={prev} />
          </div>

          <div className="se-card se-card-gap">
            <h2 className="se-card-title">GDP 與 GTV</h2>
            <p className="se-sub">GDP=一年內消費金額總和;GTV=一年內四種交易金額總和。保留最近 5 年。</p>
            <StatsTable sim={sim} />
          </div>

          <div className="se-card se-card-gap">
            <h2 className="se-card-title">模擬參數</h2>
            <p className="se-sub">按「重新開始」才生效,執行中不更新。</p>
            <ParamsForm draft={draft} onChange={setDraft} />
          </div>
        </main>

        <aside className="se-aside" aria-label="資訊面板">
          {selected === null ? <Overview /> : <DetailPanel id={selected} onBack={clear} />}
        </aside>
      </div>
    </div>
  )
}

export default SimpleEconomyPage

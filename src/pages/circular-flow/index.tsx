import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import {
  CIRCULAR_FLOW_MODEL,
  DEFAULT_PARAMS,
  HOUSEHOLD,
  PARAM_SPECS,
  TRANSFORMATION_NAMES,
  advance,
  checkConservation,
  isValidParam,
  dotProgress,
  initialSim,
  pendingQuantities,
} from './circularFlowModel'
import type {
  CircularFlowModel,
  FlowKind,
  Flow,
  Holdings,
  LogEntry,
  SimParamKey,
  SimParams,
  SimState,
  TransformationKey,
  UnitName,
} from './circularFlowModel'
import { validateModel } from './circularFlowValidation'
import './index.css'

/** 圖面上繪出的 8 條路徑。 */
const DIAGRAM_PATHS: { id: string; kind: FlowKind; d: string }[] = [
  { id: 'path-goods-1', kind: 'real', d: 'M 150 325 Q 150 465 305 465' },
  { id: 'path-goods-2', kind: 'real', d: 'M 515 465 Q 670 465 670 325' },
  { id: 'path-goods-3', kind: 'real', d: 'M 670 235 Q 670 95 515 95' },
  { id: 'path-goods-4', kind: 'real', d: 'M 305 95 Q 150 95 150 235' },
  { id: 'path-money-1', kind: 'money', d: 'M 190 235 Q 190 135 305 135' },
  { id: 'path-money-2', kind: 'money', d: 'M 515 135 Q 630 135 630 235' },
  { id: 'path-money-3', kind: 'money', d: 'M 630 325 Q 630 425 515 425' },
  { id: 'path-money-4', kind: 'money', d: 'M 305 425 Q 190 425 190 325' },
]
const DIAGRAM_PATH_IDS = DIAGRAM_PATHS.map((p) => p.id)

const UNIT_LAYOUT: Record<UnitName, { x: number; y: number; width: number; sub: string }> = {
  商品與服務市場: { x: 310, y: 72, width: 200, sub: '你買單的地方' },
  生產要素市場: { x: 310, y: 402, width: 200, sub: '你上班的地方' },
  家戶: { x: 60, y: 237, width: 200, sub: '你和你的鄰居' },
  企業: { x: 560, y: 237, width: 200, sub: '你和你的對手' },
}

const FLOW_LABELS: { x: number; y: number; kind: FlowKind; text: string }[] = [
  { x: 205, y: 82, kind: 'real', text: '買回家的商品' },
  { x: 268, y: 168, kind: 'money', text: '消費支出' },
  { x: 615, y: 82, kind: 'real', text: '產出的商品服務' },
  { x: 552, y: 168, kind: 'money', text: '銷貨收入' },
  { x: 615, y: 490, kind: 'real', text: '投入的生產要素' },
  { x: 545, y: 400, kind: 'money', text: '工資、租金、利潤' },
  { x: 205, y: 490, kind: 'real', text: '提供勞動與土地' },
  { x: 268, y: 400, kind: 'money', text: '家戶的所得' },
]

const MAX_FRAME_MS = 100

/** 每筆交易的兩顆圓點:實體流、貨幣流。 */
const DOT_STYLES: { kind: FlowKind; r: number; flowName: string }[] = [
  { kind: 'real', r: 5.5, flowName: '實體流' },
  { kind: 'money', r: 5, flowName: '貨幣流' },
]

const signed = (n: number) => (n > 0 ? `+${n}` : String(n))
const isNegative = (h: Holdings) => h.factor < 0 || h.goods < 0 || h.currency < 0
const formatHoldings = (h: Holdings) =>
  `factor ${h.factor} ｜ goods ${h.goods} ｜ currency ${h.currency}`

/** 只列出有變動的量,例:「[生產] 企業 factor -1 · goods +1」。 */
function formatLogEntry(entry: LogEntry): string {
  const parts = entry.changes.map((c) => {
    const deltas = (
      [
        ['factor', c.factor_delta],
        ['goods', c.goods_delta],
        ['currency', c.currency_delta],
      ] as const
    )
      .filter(([, d]) => d !== 0)
      .map(([k, d]) => `${k} ${signed(d)}`)
    return `${c.unit} ${deltas.join(' · ')}`
  })
  return `[${entry.name}] ${parts.join('；')}`
}

/** 例:「付出 factor，收到 currency」。 */
function formatFlow(f: Flow): string {
  const kinds = [
    ['factor', f.factor_dir],
    ['goods', f.goods_dir],
    ['currency', f.currency_dir],
  ] as const
  const list = (dir: number) =>
    kinds
      .filter(([, d]) => d === dir)
      .map(([k]) => k)
      .join('、')
  return `付出 ${list(-1)}，收到 ${list(1)}`
}

/** 例:「1 factor → P goods」「U goods → 1 factor」。 */
const TRANSFORMATION_FORMULAS: Record<TransformationKey, string> = {
  produce: '1 factor → P goods',
  consume: 'U goods → 1 factor',
}

const PARAM_FIELDS: { key: SimParamKey; hint: string }[] = [
  { key: 'productivity', hint: TRANSFORMATION_FORMULAS.produce },
  { key: 'upkeep', hint: TRANSFORMATION_FORMULAS.consume },
  { key: 'laborCap', hint: '家戶 factor 上限' },
  { key: 'goodsPerCurrency', hint: '1 元買 N goods' },
]

function parseParam(key: SimParamKey, text: string): number | null {
  const n = Number(text)
  return text.trim() !== '' && isValidParam(key, n) ? n : null
}

/** 模擬參數輸入:只採用範圍內的整數,離開欄位時回到目前的值。 */
function ParamInput({
  paramKey,
  label,
  value,
  onChange,
}: {
  paramKey: SimParamKey
  label: string
  value: number
  onChange: (n: number) => void
}) {
  const [draft, setDraft] = useState(String(value))
  const { min, max } = PARAM_SPECS[paramKey]
  return (
    <label className="cf-param">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={1}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value)
          const n = parseParam(paramKey, e.target.value)
          if (n !== null) onChange(n)
        }}
        onBlur={() => setDraft(String(value))}
      />
    </label>
  )
}

/** 模擬狀態除 timeMs 外是否有任何欄位改變(淺比較)。 */
function changedBesidesTime(prev: SimState, next: SimState): boolean {
  return (Object.keys(next) as (keyof SimState)[]).some(
    (k) => k !== 'timeMs' && next[k] !== prev[k],
  )
}

function activateOnKey(e: KeyboardEvent, action: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    action()
  }
}

export function CircularFlowView({ model }: { model: CircularFlowModel }) {
  // 模擬參數不屬於模擬狀態:重設時保留,改變後下一次用到的計算即採用。
  const [params, setParams] = useState<SimParams>(DEFAULT_PARAMS)
  const paramsRef = useRef(params)
  const checks = useMemo(() => validateModel(model, DIAGRAM_PATH_IDS, params), [model, params])
  const valid = checks.every((c) => c.ok)

  // 模擬狀態每幀推進於 ref;只有交易抵達時才寫回 React state 觸發重繪。
  const [sim, setSim] = useState(() => initialSim(model, DEFAULT_PARAMS))
  const simRef = useRef(sim)
  const [paused, setPaused] = useState(false)
  const pausedRef = useRef(false)
  const [selected, setSelected] = useState<UnitName | null>(null)

  const pathRefs = useRef<Record<string, SVGPathElement | null>>({})
  const dotRefs = useRef<Record<string, SVGGElement | null>>({})
  const timeRef = useRef<HTMLSpanElement | null>(null)

  useEffect(() => {
    if (!valid) return

    const lengthOf = (id: string) => {
      const el = pathRefs.current[id]
      return el && typeof el.getTotalLength === 'function' ? el.getTotalLength() : 0
    }
    const tracks = model.transactions.map((tx) => ({
      real: { el: pathRefs.current[tx.realPath], len: lengthOf(tx.realPath) },
      money: { el: pathRefs.current[tx.moneyPath], len: lengthOf(tx.moneyPath) },
    }))

    const placeDot = (
      dot: SVGGElement | null | undefined,
      track: { el: SVGPathElement | null | undefined; len: number },
      p: number | null,
    ) => {
      if (!dot) return
      if (p === null || !track.el || track.len === 0) {
        dot.setAttribute('opacity', '0')
        return
      }
      const pt = track.el.getPointAtLength(track.len * p)
      dot.setAttribute('transform', `translate(${pt.x.toFixed(2)}, ${pt.y.toFixed(2)})`)
      dot.setAttribute('opacity', '1')
    }

    let rafId = 0
    let lastTs: number | null = null
    const frame = (ts: number) => {
      const dt = lastTs === null ? 0 : Math.min(ts - lastTs, MAX_FRAME_MS)
      lastTs = ts
      if (!pausedRef.current) {
        const prev = simRef.current
        const next = advance(model, prev, dt, paramsRef.current)
        simRef.current = next
        // 每多一個零交易週期就自動暫停一次(循環停擺)
        if (next.stallCount !== prev.stallCount) {
          pausedRef.current = true
          setPaused(true)
        }
        // 除時間外有任何改變(含 0 量交易改變的上期銷量)就重繪,圓點數量才不會過時
        if (changedBesidesTime(prev, next)) setSim(next)
      }
      const { timeMs } = simRef.current
      tracks.forEach((track, i) => {
        const p = dotProgress(i, timeMs)
        placeDot(dotRefs.current[`${i}-real`], track.real, p)
        placeDot(dotRefs.current[`${i}-money`], track.money, p)
      })
      if (timeRef.current) timeRef.current.textContent = (timeMs / 1000).toFixed(1)
      rafId = requestAnimationFrame(frame)
    }
    rafId = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(rafId)
  }, [model, valid])

  const togglePause = () => {
    pausedRef.current = !pausedRef.current
    setPaused(pausedRef.current)
  }

  const reset = () => {
    const fresh = initialSim(model, paramsRef.current)
    simRef.current = fresh
    setSim(fresh)
  }

  const setParam = (key: SimParamKey, n: number) => {
    const next = { ...paramsRef.current, [key]: n }
    paramsRef.current = next
    setParams(next)
  }

  const toggleSelect = (name: UnitName) => setSelected((cur) => (cur === name ? null : name))

  const conservation = checkConservation(sim)
  const { base, current } = conservation
  const { produce, consume } = sim.transformed
  const quantities = pendingQuantities(model, sim, params)

  return (
    <div className="cf-page">
      <header>
        <h1>經濟循環流量模型</h1>
        <p>
          家戶與企業透過兩個市場交換：金色是生產要素與商品的流向，朱紅是錢的流向；每筆交易兩端同時結算，企業取得生產要素即生產、家戶買到商品即消費，貨幣總量始終守恆。
        </p>
      </header>

      <main className="cf-layout">
        <div className="cf-main">
          <section className="cf-card">
            <div className="cf-toolbar">
              <button type="button" onClick={togglePause} disabled={!valid}>
                {paused ? '繼續' : '暫停'}
              </button>
              <button type="button" onClick={reset} disabled={!valid}>
                重設
              </button>
              <span role="status" className="cf-status">
                {valid ? (
                  <>
                    {sim.stalled && <strong className="cf-stall">循環停擺，請重設 ・</strong>}
                    {paused ? '已暫停' : '運行中'} ・ 模擬時間 <span ref={timeRef} /> 秒
                  </>
                ) : (
                  '模型檢查未通過，動畫未啟動'
                )}
              </span>
            </div>

            <svg
              className={`cf-diagram${paused ? ' paused' : ''}`}
              viewBox="0 0 820 560"
              role="img"
              aria-label="經濟循環流量圖"
            >
              <defs>
                <marker
                  id="cf-arrow-real"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#9a8c18" />
                </marker>
                <marker
                  id="cf-arrow-money"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#8f2d22" />
                </marker>
                <filter id="cf-card-shadow" x="-10%" y="-10%" width="120%" height="120%">
                  <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#000000" floodOpacity="0.06" />
                </filter>
              </defs>

              {/* 圖例 */}
              <g transform="translate(170, 28)">
                <line x1="0" y1="0" x2="36" y2="0" stroke="#9a8c18" strokeWidth="3.5" strokeLinecap="round" />
                <circle cx="18" cy="0" r="4" fill="#9a8c18" />
                <text x="46" y="5" className="cf-legend">
                  實體流 (factor / goods)：生產要素與商品
                </text>
                <line x1="320" y1="0" x2="356" y2="0" stroke="#8f2d22" strokeWidth="3" strokeDasharray="6 5" />
                <circle cx="338" cy="0" r="4" fill="#8f2d22" />
                <text x="366" y="5" className="cf-legend">
                  貨幣流 (currency)：錢的方向
                </text>
              </g>

              {DIAGRAM_PATHS.map(({ id, kind, d }) => (
                <path
                  key={id}
                  ref={(el) => {
                    pathRefs.current[id] = el
                  }}
                  data-path={id}
                  className={`cf-flow-${kind}`}
                  d={d}
                  markerEnd={`url(#cf-arrow-${kind})`}
                />
              ))}

              {FLOW_LABELS.map((l) => (
                <text key={l.text} x={l.x} y={l.y} className={`cf-label-${l.kind}`}>
                  {l.text}
                </text>
              ))}

              {model.units.map((u) => {
                const layout = UNIT_LAYOUT[u.name]
                const h = sim.holdings[u.name]
                const cx = layout.width / 2
                return (
                  <g
                    key={u.name}
                    className={`cf-diagram-unit${selected === u.name ? ' selected' : ''}`}
                    transform={`translate(${layout.x}, ${layout.y})`}
                    role="button"
                    tabIndex={0}
                    aria-label={u.name}
                    aria-pressed={selected === u.name}
                    onClick={() => toggleSelect(u.name)}
                    onKeyDown={(e) => activateOnKey(e, () => toggleSelect(u.name))}
                  >
                    <rect width={layout.width} height="86" rx="10" className="cf-diagram-unit-box" />
                    <text x={cx} y="28" className="cf-title">
                      {u.name}
                    </text>
                    <text x={cx} y="48" className="cf-sub">
                      {layout.sub}
                    </text>
                    <text x={cx} y="70" className={`cf-badge${isNegative(h) ? ' neg' : ''}`}>
                      {`factor ${h.factor} · goods ${h.goods} · currency ${h.currency}`}
                    </text>
                  </g>
                )
              })}

              {/* 底部註記:文字說明,不參與模擬 */}
              <text x="410" y="530" className="cf-footnote">
                <tspan fontWeight="700" fill="#8f2d22">
                  漏出：
                </tspan>
                儲蓄、稅、進口（把錢抽離迴圈） ｜{' '}
                <tspan fontWeight="700" fill="#2b6cb0">
                  注入：
                </tspan>
                投資、政府支出、出口（把錢補回迴圈）
              </text>

              {/* 數量大於 0 的交易才有圓點,實體流標實體數量、貨幣流標金額;位置由動畫迴圈設定 */}
              <g>
                {model.transactions.map((tx, i) =>
                  quantities[i].real > 0 ? (
                    <g key={tx.name}>
                      {DOT_STYLES.map(({ kind, r, flowName }) => (
                        <g
                          key={kind}
                          ref={(el) => {
                            dotRefs.current[`${i}-${kind}`] = el
                          }}
                          role="group"
                          aria-label={`${tx.name} ${flowName}`}
                          opacity="0"
                        >
                          <circle r={r} className={`cf-dot-${kind}`} />
                          <text x="8" y="-6" className={`cf-dot-qty cf-dot-qty-${kind}`}>
                            {quantities[i][kind]}
                          </text>
                        </g>
                      ))}
                    </g>
                  ) : null,
                )}
              </g>
            </svg>

            <p className={`cf-note ${conservation.ok ? 'ok' : 'bad'}`}>
              守恆檢查：Σ currency {current.currency}（基準 {base.currency}）｜ factor：Σ{' '}
              {current.factor} − 稟賦 {base.factor} = 消費恢復 {consume.output} − 生產投入{' '}
              {produce.input} − 閒置耗盡 {sim.idleDepleted} ｜ goods：Σ {current.goods} − 稟賦 {base.goods} = 生產產出{' '}
              {produce.output} − 消費投入 {consume.input} ｜ {conservation.ok ? '通過 ✓' : '不守恆 ✗'}
              <br />
              <span className="cf-note-ref">
                Σ 實體量 {current.factor + current.goods}（factor {current.factor} + goods{' '}
                {current.goods}，僅供參考）
              </span>
            </p>
          </section>

          <section className="cf-card" aria-labelledby="cf-log-heading">
            <h2 id="cf-log-heading">最近交易</h2>
            <ol className="cf-log">
              {sim.log.length === 0 ? (
                <li className="muted">尚無交易</li>
              ) : (
                sim.log.map((entry) => <li key={entry.id}>{formatLogEntry(entry)}</li>)
              )}
            </ol>
          </section>
        </div>

        <aside className="cf-side">
          <section className="cf-card" aria-labelledby="cf-params-heading">
            <h2 id="cf-params-heading">模擬參數</h2>
            <div className="cf-params">
              {PARAM_FIELDS.map(({ key, hint }) => {
                const { name, symbol, min, max } = PARAM_SPECS[key]
                return (
                  <ParamInput
                    key={key}
                    paramKey={key}
                    label={`${name} ${symbol}（${hint}，${min}–${max}）`}
                    value={params[key]}
                    onChange={(n) => setParam(key, n)}
                  />
                )
              })}
            </div>
          </section>

          <section className="cf-card" aria-labelledby="cf-units-heading">
            <h2 id="cf-units-heading">經濟單位</h2>
            {model.units.map((u) => {
              const h = sim.holdings[u.name]
              return (
                <article
                  key={u.name}
                  className={`cf-unit${selected === u.name ? ' selected' : ''}`}
                  role="button"
                  tabIndex={0}
                  aria-label={u.name}
                  aria-pressed={selected === u.name}
                  onClick={() => toggleSelect(u.name)}
                  onKeyDown={(e) => activateOnKey(e, () => toggleSelect(u.name))}
                >
                  <h3>
                    {u.name}
                    <small>{u.role}</small>
                  </h3>
                  <div className={`cf-live${isNegative(h) ? ' neg' : ''}`}>
                    目前：{formatHoldings(h)}
                  </div>
                  <div className="cf-meta">稟賦：{formatHoldings(sim.endowment[u.name])}</div>
                  {u.name === HOUSEHOLD && <div className="cf-meta">上限 L：{params.laborCap}</div>}
                  <ul className="cf-flows">
                    {Object.entries(u.flows).map(([key, f]) => (
                      <li key={key}>
                        <code>{key}</code>：{formatFlow(f)}
                      </li>
                    ))}
                    {(Object.keys(u.transformations) as TransformationKey[]).map((key) => (
                      <li key={key} className="cf-transformation">
                        <code>{key}</code>（{TRANSFORMATION_NAMES[key]}）：{TRANSFORMATION_FORMULAS[key]}
                      </li>
                    ))}
                  </ul>
                </article>
              )
            })}
          </section>

          <section className="cf-card" aria-labelledby="cf-checks-heading">
            <h2 id="cf-checks-heading">模型檢查</h2>
            <ul className="cf-checks">
              {checks.map((c) => (
                <li key={c.label} className={c.ok ? 'ok' : 'bad'}>
                  {`${c.ok ? '✓' : '✗'} ${c.label}`}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </main>
    </div>
  )
}

function CircularFlowPage() {
  return <CircularFlowView model={CIRCULAR_FLOW_MODEL} />
}

export default CircularFlowPage

import { useActorRef, useSelector } from '@xstate/react'
import { Fragment, useEffect, useRef, useState } from 'react'
import {
  CAPTION,
  FOOTNOTE,
  LEGEND_ORIGIN,
  LINE_LABELS,
  LINE_PATHS,
  PHASE_MARKS,
  UNIT_BOXES,
  VIEWBOX,
} from './openEconomyLayout'
import { openEconomyMachine, type SimContext } from './openEconomyMachine'
import {
  LINES,
  PHYSICAL_FLOW,
  UNITS,
  activeFlow,
  conservation,
  cycleOf,
  isValidSpeed,
  lendingOverdue,
  lendingTotals,
  lineById,
  phaseOf,
  type LendingKind,
  type CheckResult,
  type LineId,
  type LogEntry,
  type LogKind,
  type Phase,
  type Lendings,
  type UnitName,
} from './openEconomyModel'
import { ParamsCard } from './ParamsCard'
import { UnitsCard, type LendingViews } from './UnitsCard'
import './index.css'

/** 圖面上繪出的線:版面有路徑的線;以同一份清單交給模型檢查。 */
const DIAGRAM_LINES = LINES.filter((l) => l.id in LINE_PATHS)
const DIAGRAM_LINE_IDS = DIAGRAM_LINES.map((l) => l.id)

const mark = (ok: boolean) => (ok ? '✓' : '✗')

function ConservationBar({ results }: { results: readonly CheckResult[] }) {
  return (
    <ul className="oe-conservation" aria-label="守恆檢查">
      {results.map((r) => (
        <li key={r.label} className={r.ok ? 'ok' : 'ng'}>
          {`${mark(r.ok)} ${r.label}:${r.detail} ${r.ok ? '通過' : '不守恆'}`}
        </li>
      ))}
    </ul>
  )
}

function ChecksCard({ checks }: { checks: readonly CheckResult[] }) {
  return (
    <section className="oe-card" aria-labelledby="oe-checks-heading">
      <h2 id="oe-checks-heading">模型檢查</h2>
      <ul className="oe-checks">
        {checks.map((c) => (
          <li key={c.label} className={c.ok ? 'ok' : 'ng'}>
            {`${mark(c.ok)} ${c.label}`}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** 說明文字依階段切換。 */
const PHASE_CAPTIONS: Record<Phase, string> = {
  lend: '① 借貸:存款人把錢存進金融市場,金融市場再把錢借給政府、企業與世界其他地區。',
  pay: '支付:工資、稅收、轉移支付、消費支出、政府採購、投資支出、出口、進口、GDP 依序結算。',
  repay: '② 還款:借款人付利息、到期還本金,金融市場再付存款人,錢沿虛線反向流回。',
}

const LOG_KIND_TEXT: Record<Exclude<LogKind, 'payment'>, string> = {
  deposit: '存款',
  loan: '借款',
  interest: '付息',
  principal: '還本',
  overdue: '逾期',
}

function logText(e: LogEntry): string {
  const what = e.kind === 'payment' ? lineById(e.line).name : LOG_KIND_TEXT[e.kind]
  return `第 ${e.cycle + 1} 週期 ${what} ${e.amount}(${e.from} → ${e.to})`
}

/** 借貸徽章的項目:借款人「負債 n」、存款人「存款 n」、金融市場「放款 n · 存款 n」。 */
const LENDING_BADGE: Partial<Record<UnitName, readonly (readonly [LendingKind, string])[]>> = {
  政府: [['loan', '負債']],
  企業: [['loan', '負債']],
  家戶: [['deposit', '存款']],
  世界其他地區: [
    ['loan', '負債'],
    ['deposit', '存款'],
  ],
  金融市場: [
    ['loan', '放款'],
    ['deposit', '存款'],
  ],
}

/** 借貸狀態轉成經濟單位卡片的明細(依存款人或借款人分組)。 */
function lendingViews(lendings: Lendings): LendingViews {
  const views: LendingViews = {}
  for (const l of Object.values(lendings)) {
    const { kind, principal, rate, remainingCycles, balance, overdue } = l
    views[l.holder] = [
      ...(views[l.holder] ?? []),
      { kind, principal, rate, remainingCycles, balance, overdue },
    ]
  }
  return views
}

/** 借貸徽章的內容;逾期的項目加 overdue(紅字)。 */
function LendingBadge({ lendings, unit }: { lendings: Lendings; unit: UnitName }) {
  const items = LENDING_BADGE[unit] ?? []
  const totals = lendingTotals(lendings, unit)
  const overdue = lendingOverdue(lendings, unit)
  return items.map(([kind, label], i) => (
    <Fragment key={kind}>
      {i > 0 && ' · '}
      <tspan className={overdue[kind] ? 'overdue' : undefined}>{`${label} ${totals[kind]}`}</tspan>
    </Fragment>
  ))
}

const lendingLines = new Set(LINES.filter((l) => l.kind === 'lending').map((l) => l.id))

/** 一條線上的圓點:金錢圓點(含標示)與反向的實體圓點;位置每幀直接改 DOM。 */
function FlowDots({ line }: { line: LineId }) {
  const physical = PHYSICAL_FLOW[line]
  return (
    <>
      <g className="oe-dot" data-dot={line} data-dot-kind="money" opacity="0">
        <circle r="7" className="oe-dot-money" />
        <text x="12" y="-10" className="oe-dot-label" />
      </g>
      {lendingLines.has(line) && (
        <g className="oe-dot" data-dot={line} data-dot-kind="coin" opacity="0">
          <circle r="7" className="oe-dot-coin" />
          <text x="12" y="12" className="oe-dot-label" />
        </g>
      )}
      {physical && (
        <g className="oe-dot" data-dot={line} data-dot-kind="physical" opacity="0">
          {physical === 'goods' ? (
            <rect x="-6" y="-6" width="12" height="12" rx="2" className="oe-dot-goods" />
          ) : (
            <path d="M -7 6 L 0 -8 L 7 6 Z" className="oe-dot-factor" />
          )}
        </g>
      )}
    </>
  )
}

/** 依目前模擬狀態擺放圓點:只有進行中、金額大於 0 的那一筆顯示。 */
function drawDots(svg: SVGSVGElement, context: SimContext) {
  const flow = activeFlow(context.sim, context.params)
  svg.querySelectorAll<SVGGElement>('g[data-dot]').forEach((dot) => {
    const line = dot.dataset.dot as LineId
    const path = svg.querySelector<SVGPathElement>(`path[data-line="${line}"]`)
    if (!flow || flow.line !== line || !path || typeof path.getTotalLength !== 'function') {
      dot.setAttribute('opacity', '0')
      return
    }
    const kind = dot.dataset.dotKind
    // ② 還款:金錢圓點標本金、金色硬幣標利息;標示為 null 的不顯示
    const text = kind === 'coin' ? flow.coinLabel : kind === 'money' ? flow.label : ''
    if (text === null) {
      dot.setAttribute('opacity', '0')
      return
    }
    const physical = kind === 'physical'
    const p = physical ? 1 - flow.progress : flow.progress
    const len = path.getTotalLength()
    const pt = path.getPointAtLength(len * p)
    dot.setAttribute('transform', `translate(${pt.x.toFixed(2)}, ${pt.y.toFixed(2)})`)
    dot.setAttribute('opacity', '1')
    const label = dot.querySelector('text')
    if (label && label.textContent !== text) label.textContent = text
  })
}

function Legend() {
  const { x, y } = LEGEND_ORIGIN
  return (
    <g className="oe-legend" transform={`translate(${x}, ${y})`}>
      <line x1="0" y1="0" x2="40" y2="0" className="oe-line-payment" />
      <text x="50" y="5">支付(錢的方向)</text>
      <line x1="200" y1="0" x2="240" y2="0" className="oe-line-lending" />
      <text x="250" y="5">借貸(① 借款方向,② 反向還款)</text>

      <circle cx="10" cy="36" r="6" className="oe-dot-money" />
      <text x="24" y="41">金錢</text>
      <circle cx="90" cy="36" r="7" className="oe-dot-coin" />
      <text x="104" y="41">利息</text>
      <rect x="164" y="30" width="12" height="12" rx="2" className="oe-dot-goods" />
      <text x="184" y="41">商品</text>
      <path d="M 250 43 L 257 29 L 264 43 Z" className="oe-dot-factor" />
      <text x="272" y="41">要素</text>
    </g>
  )
}

function SpeedInput({ speed, onChange }: { speed: number; onChange: (n: number) => void }) {
  const [draft, setDraft] = useState(String(speed))
  return (
    <label className="oe-speed">
      <span>倍速</span>
      <input
        type="number"
        min={0.5}
        max={2}
        step={0.1}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value)
          const n = Number(e.target.value)
          if (e.target.value !== '' && isValidSpeed(n)) onChange(n)
        }}
        onBlur={() => setDraft(String(speed))}
      />
    </label>
  )
}

function OpenEconomyPage() {
  const actor = useActorRef(openEconomyMachine, { input: { diagramLineIds: DIAGRAM_LINE_IDS } })
  // 只在結算(貨幣量、紀錄改變)、換階段、換週期時重繪
  const money = useSelector(actor, (s) => s.context.sim.money)
  const log = useSelector(actor, (s) => s.context.sim.log)
  const lendings = useSelector(actor, (s) => s.context.sim.lendings)
  const phase = useSelector(actor, (s) => phaseOf(s.context.sim.timeMs))
  const cycle = useSelector(actor, (s) => cycleOf(s.context.sim.timeMs))
  const speed = useSelector(actor, (s) => s.context.speed)
  const params = useSelector(actor, (s) => s.context.params)
  const running = useSelector(actor, (s) => s.matches('running'))
  const checkFailed = useSelector(actor, (s) => s.matches('checkFailed'))
  const checks = useSelector(actor, (s) => s.context.checks)
  const financialMarket = useSelector(actor, (s) => s.context.sim.financialMarket)
  const svgRef = useRef<SVGSVGElement | null>(null)

  // requestAnimationFrame 是送 TICK 的轉接層
  useEffect(() => {
    let rafId = 0
    let lastTs: number | null = null
    const frame = (ts: number) => {
      const dt = lastTs === null ? 0 : ts - lastTs
      lastTs = ts
      actor.send({ type: 'TICK', dt })
      rafId = requestAnimationFrame(frame)
    }
    rafId = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(rafId)
  }, [actor])

  // 圓點位置:訂閱 actor 後直接改 DOM,不經 React 重繪
  useEffect(() => {
    const draw = () => {
      if (svgRef.current) drawDots(svgRef.current, actor.getSnapshot().context)
    }
    draw()
    const sub = actor.subscribe(draw)
    return () => sub.unsubscribe()
  }, [actor])

  return (
    <div className="oe-page">
      <section className="oe-card oe-figure">
        <header className="oe-header">
          <h1>循環流程圖:借款與還款</h1>
          <div className="oe-toolbar">
            <button
              type="button"
              disabled={checkFailed}
              onClick={() => actor.send({ type: running ? 'PAUSE' : 'RESUME' })}
            >
              {running ? '暫停' : '播放'}
            </button>
            <button
              type="button"
              disabled={checkFailed}
              onClick={() => actor.send({ type: 'RESET' })}
            >
              重設
            </button>
            <SpeedInput speed={speed} onChange={(n) => actor.send({ type: 'SET_SPEED', speed: n })} />
          </div>
        </header>

        <svg
          ref={svgRef}
          className="oe-diagram"
          viewBox={`0 0 ${VIEWBOX.width} ${VIEWBOX.height}`}
          role="img"
          aria-label="開放經濟循環流程圖"
        >
          <defs>
            <marker
              id="oe-arrow-payment"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" className="oe-arrow-payment" />
            </marker>
            <marker
              id="oe-arrow-lending"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" className="oe-arrow-lending" />
            </marker>
          </defs>

          <Legend />

          {PHASE_MARKS.map((m) => (
            <g
              key={m.key}
              className={`oe-phase${m.key === phase ? ' active' : ''}`}
              transform={`translate(${m.x}, ${m.y})`}>
              <rect x="0" y="-18" width={m.key === 'lend' ? 100 : 150} height="32" rx="16" />
              <text x={m.key === 'lend' ? 50 : 75} y="4">
                {m.text}
              </text>
            </g>
          ))}

          {DIAGRAM_LINES.map((l) => (
            <path
              key={l.id}
              id={l.id}
              data-line={l.id}
              className={`oe-line-${l.kind}`}
              d={LINE_PATHS[l.id]}
              markerEnd={`url(#oe-arrow-${l.kind})`}
            />
          ))}

          {LINE_LABELS.map((l) => (
            <text
              key={l.line}
              x={l.x}
              y={l.y}
              textAnchor={l.anchor}
              className={`oe-label oe-label-${LINES.find((line) => line.id === l.line)?.kind}`}
            >
              {l.text}
            </text>
          ))}

          {UNITS.map((u) => {
            const box = UNIT_BOXES[u.name]
            const cx = box.width / 2
            return (
              <g
                key={u.name}
                role="group"
                aria-label={u.name}
                className={`oe-unit oe-unit-${u.role === '市場' ? 'market' : 'agent'}`}
                transform={`translate(${box.x}, ${box.y})`}
              >
                <rect width={box.width} height={box.height} rx="10" className="oe-unit-box" />
                <text x={cx} y="30" className="oe-unit-name">
                  {u.name}
                </text>
                <text x={cx} y="50" className="oe-unit-role">
                  {u.role}
                </text>
                <text x={cx} y="76" className="oe-badge">{`貨幣量 ${money[u.name]}`}</text>
                {LENDING_BADGE[u.name] && (
                  <text x={cx} y={box.height + 20} className="oe-badge oe-badge-lending">
                    <LendingBadge lendings={lendings} unit={u.name} />
                  </text>
                )}
              </g>
            )
          })}

          <g className="oe-dots">
            {LINES.map((l) => (
              <FlowDots key={l.id} line={l.id} />
            ))}
          </g>

          <text x={CAPTION.x} y={CAPTION.y} className="oe-caption">
            {PHASE_CAPTIONS[phase]}
          </text>
          <text x={FOOTNOTE.x} y={FOOTNOTE.y} className="oe-footnote">
            註:本模擬把股票發行一併當借貸處理,股息以利息表示。
          </text>
        </svg>
        <p role="status" className="oe-status">
          {checkFailed
            ? '模型檢查未通過,動畫未啟動'
            : `${running ? '運行中' : '已暫停'} ・ 第 ${cycle + 1} 週期`}
        </p>
        <ConservationBar results={conservation({ money, lendings, financialMarket })} />
      </section>

      <div className="oe-cards">
        <ParamsCard
          params={params}
          onChange={(key, value) => actor.send({ type: 'SET_PARAM', key, value })}
        />
        <UnitsCard money={money} lending={lendingViews(lendings)} />
        <section className="oe-card" aria-labelledby="oe-log-heading">
          <h2 id="oe-log-heading">最近紀錄</h2>
          {log.length === 0 ? (
            <p className="oe-muted">尚無紀錄</p>
          ) : (
            <ul className="oe-log">
              {log.map((e) => (
                <li key={e.id}>{logText(e)}</li>
              ))}
            </ul>
          )}
        </section>
        <ChecksCard checks={checks} />
      </div>
    </div>
  )
}

export default OpenEconomyPage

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
import { LINES, UNITS } from './openEconomyModel'
import './index.css'

const CARDS = [
  { id: 'params', title: '模擬參數' },
  { id: 'units', title: '經濟單位' },
  { id: 'log', title: '最近紀錄' },
  { id: 'checks', title: '模型檢查' },
] as const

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

function OpenEconomyPage() {
  return (
    <div className="oe-page">
      <section className="oe-card oe-figure">
        <header className="oe-header">
          <h1>循環流程圖:借款與還款</h1>
          {/* 工具列先畫出,模擬 actor 接上後啟用 */}
          <div className="oe-toolbar">
            <button type="button" disabled>
              播放
            </button>
            <button type="button" disabled>
              重設
            </button>
            <label className="oe-speed">
              <span>倍速</span>
              <input type="number" min={0.5} max={2} step={0.1} defaultValue={1} disabled />
            </label>
          </div>
        </header>

        <svg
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
            <g key={m.key} className="oe-phase" transform={`translate(${m.x}, ${m.y})`}>
              <rect x="0" y="-18" width={m.key === 'lend' ? 100 : 150} height="32" rx="16" />
              <text x={m.key === 'lend' ? 50 : 75} y="4">
                {m.text}
              </text>
            </g>
          ))}

          {LINES.map((l) => (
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
                <text x={cx} y="76" className="oe-badge">{`貨幣量 ${u.endowment}`}</text>
              </g>
            )
          })}

          <text x={CAPTION.x} y={CAPTION.y} className="oe-caption">
            每個週期先 ① 借貸、再依序支付、最後 ② 到期還款:利息每週期支付,到期時本金連同利息沿虛線反向流回。
          </text>
          <text x={FOOTNOTE.x} y={FOOTNOTE.y} className="oe-footnote">
            註:本模擬把股票發行一併當借貸處理,股息以利息表示。
          </text>
        </svg>
      </section>

      <div className="oe-cards">
        {CARDS.map((c) => (
          <section key={c.id} className="oe-card" aria-labelledby={`oe-${c.id}-heading`}>
            <h2 id={`oe-${c.id}-heading`}>{c.title}</h2>
            <p className="oe-muted">尚未啟用</p>
          </section>
        ))}
      </div>
    </div>
  )
}

export default OpenEconomyPage

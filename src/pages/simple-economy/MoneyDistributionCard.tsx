import { useMemo, useState } from 'react'
import type { MouseEvent } from 'react'
import {
  MONEY_CHART,
  MONEY_NODES,
  formatShare,
  moneyChart,
  moneyShares,
  moneySummary,
  pointAtX,
  pointLabel,
} from './moneyDistribution'
import type { MoneyPoint } from './moneyDistribution'

const Y_TICKS = [0, 0.5, 1] as const

function formatAmount(n: number): string {
  return n.toLocaleString('en-US')
}

/** 某一週四個節點的金額與占比;放在參考線(viewBox x)靠圖中央的一側,不超出卡片。 */
function Tooltip({ point, x }: { point: MoneyPoint; x: number }) {
  const shares = moneyShares(point)
  const ratio = x / MONEY_CHART.width
  const side = ratio < 0.5 ? { left: `${ratio * 100}%` } : { right: `${(1 - ratio) * 100}%` }
  return (
    <div role="tooltip" className={`se-money-tip ${ratio < 0.5 ? 'se-money-tip-r' : 'se-money-tip-l'}`} style={side}>
      <div className="se-money-tip-title">{pointLabel(point)}</div>
      {MONEY_NODES.map((n) => (
        <div key={n.key}>
          <i className={`se-money-swatch se-money-${n.key}`} aria-hidden="true" />
          {n.name} {formatAmount(point[n.key])}({formatShare(shares[n.key])})
        </div>
      ))}
    </div>
  )
}

/** 貨幣分布卡片:四個節點的貨幣占比堆疊面積圖,hover 查看任一週。 */
export function MoneyDistributionCard({ history }: { history: readonly MoneyPoint[] }) {
  // 只記游標的 x;週次每次重算,圖捲動時提示跟著換成游標下的那一週
  const [hoverX, setHoverX] = useState<number | null>(null)
  const chart = useMemo(() => moneyChart(history), [history])
  const latest = history.at(-1)
  const hovered = hoverX === null ? undefined : pointAtX(history, hoverX)
  const shares = latest ? moneyShares(latest) : undefined
  const { width, height, top, left, right, bottom } = MONEY_CHART

  const onMove = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width > 0) setHoverX(((e.clientX - rect.left) / rect.width) * width)
  }

  return (
    <section className="se-card se-card-gap" aria-label="貨幣分布">
      <h2 className="se-card-title">貨幣分布</h2>
      <p className="se-sub">各節點持有的貨幣占貨幣總量的比例,每週記一點,保留最近 5 年。</p>
      <ul className="se-money-legend" aria-label="圖例">
        {MONEY_NODES.map((n) => (
          <li key={n.key}>
            <i className={`se-money-swatch se-money-${n.key}`} aria-hidden="true" />
            {n.name} {shares ? formatShare(shares[n.key]) : '—'}
          </li>
        ))}
      </ul>
      <div className="se-money-plot">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`貨幣分布:${latest ? moneySummary(latest) : '無資料'}`}
          className="se-money-chart"
          onMouseMove={onMove}
          onMouseLeave={() => setHoverX(null)}
        >
          {Y_TICKS.map((t) => (
            <g key={t} className="se-money-axis">
              <line x1={left} x2={width - right} y1={chart.y(t)} y2={chart.y(t)} />
              <text x={left - 6} y={chart.y(t) + 4} textAnchor="end">
                {t * 100}%
              </text>
            </g>
          ))}
          {chart.layers.map((l) => (
            <path key={l.key} d={l.d} className={`se-money-area se-money-${l.key}`} />
          ))}
          {chart.yearTicks.map((t) => (
            <g key={t.label} className="se-money-axis">
              <line x1={t.x} x2={t.x} y1={height - bottom} y2={height - bottom + 4} />
              <text x={t.x} y={height - bottom + 16} textAnchor="start">
                {t.label}
              </text>
            </g>
          ))}
          {hovered && (
            <line
              className="se-money-cursor"
              x1={chart.x(hovered.cycle)}
              x2={chart.x(hovered.cycle)}
              y1={top}
              y2={height - bottom}
            />
          )}
        </svg>
        {hovered && <Tooltip point={hovered} x={chart.x(hovered.cycle)} />}
      </div>
    </section>
  )
}

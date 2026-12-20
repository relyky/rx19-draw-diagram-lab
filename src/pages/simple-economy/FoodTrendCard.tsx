import { useMemo, useState } from 'react'
import type { MouseEvent } from 'react'
import { FOOD_CHART, foodChart, foodLegend, foodPointAtX, foodSummary, foodTooltipRows } from './foodTrend'
import type { FoodPoint } from './foodTrend'
import { pointLabel } from './weeklyAxis'

const Y_TICK_COUNT = 4
const SUFFICIENCY_TICKS = [0, 0.25, 0.5, 0.75, 1]

/** 某一週的累計充足率與人口;放在參考線(viewBox x)靠圖中央的一側,不超出卡片。 */
function Tooltip({ point, x }: { point: FoodPoint; x: number }) {
  const ratio = x / FOOD_CHART.width
  const side = ratio < 0.5 ? { left: `${ratio * 100}%` } : { right: `${(1 - ratio) * 100}%` }
  return (
    <div role="tooltip" className={`se-money-tip ${ratio < 0.5 ? 'se-money-tip-r' : 'se-money-tip-l'}`} style={side}>
      <div className="se-money-tip-title">{pointLabel(point)}</div>
      {foodTooltipRows(point).map((row) => (
        <div key={row}>{row}</div>
      ))}
    </div>
  )
}

/**
 * 糧食與人口走勢卡片:本期與今年累計的糧食充足率(左軸)與人口(右軸),
 * 標出結算週、人口增減量與死亡那週,hover 查看任一週的 Σ實得/Σ需求。
 */
export function FoodTrendCard({ history }: { history: readonly FoodPoint[] }) {
  // 只記游標的 x;週次每次重算,圖捲動時提示跟著換成游標下的那一週
  const [hoverX, setHoverX] = useState<number | null>(null)
  const chart = useMemo(() => foodChart(history), [history])
  const latest = history.at(-1)
  const hovered = hoverX === null ? undefined : foodPointAtX(history, hoverX)
  const { width, height, top, left, right, bottom } = FOOD_CHART

  const onMove = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width > 0) setHoverX(((e.clientX - rect.left) / rect.width) * width)
  }

  return (
    <section className="se-card se-card-gap" aria-label="糧食與人口走勢">
      <h2 className="se-card-title">糧食與人口走勢</h2>
      <p className="se-sub">
        本期(虛線,每 4 週重新起算)與今年(點線,每 52 週重新起算)累計的糧食充足率(左軸),與人口(右軸)。本期低於 60%
        於結算週人口減少,今年高於 70% 年末人口增加;每週記一點,保留最近 5 年。
      </p>
      <ul className="se-money-legend" aria-label="圖例">
        {foodLegend(latest).map((i) => (
          <li key={i.key}>
            <i className={`se-food-key se-food-${i.key}`} aria-hidden="true" />
            {i.name} {i.value}
          </li>
        ))}
      </ul>
      <div className="se-money-plot">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`糧食與人口走勢:${foodSummary(latest)}`}
          className="se-money-chart"
          onMouseMove={onMove}
          onMouseLeave={() => setHoverX(null)}
        >
          {SUFFICIENCY_TICKS.map((t) => (
            <g key={`l${t}`} className="se-money-axis">
              <line x1={left} x2={width - right} y1={chart.ySufficiency(t)} y2={chart.ySufficiency(t)} />
              <text x={left - 6} y={chart.ySufficiency(t) + 4} textAnchor="end">
                {`${t * 100}%`}
              </text>
            </g>
          ))}
          {chart.yPopulation.ticks(Y_TICK_COUNT).map((t) => (
            <g key={`r${t}`} className="se-money-axis">
              <text className="se-food-population" x={width - right + 6} y={chart.yPopulation(t) + 4} textAnchor="start">
                {t}
              </text>
            </g>
          ))}
          {chart.settlements.map((x) => (
            <line key={`s${x}`} className="se-food-settle" x1={x} x2={x} y1={top} y2={height - bottom} />
          ))}
          {chart.references.map((r) => (
            <g key={r.label} className="se-food-ref">
              <line x1={left} x2={width - right} y1={r.y} y2={r.y} />
              <text x={width - right - 4} y={r.y - 3} textAnchor="end">
                {r.label}
              </text>
            </g>
          ))}
          <path d={chart.lines.period} className="se-food-line se-food-period" />
          <path d={chart.lines.year} className="se-food-line se-food-year" />
          <path d={chart.lines.population} className="se-food-line se-food-population" />
          {chart.changes.map((c) => (
            <text key={`c${c.x}`} className="se-food-change" x={c.x + 3} y={c.y - 4} textAnchor="start">
              {c.label}
            </text>
          ))}
          {chart.death !== undefined && (
            <line className="se-food-death" x1={chart.death} x2={chart.death} y1={top} y2={height - bottom} />
          )}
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
              className="se-money-cursor se-food-cursor"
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

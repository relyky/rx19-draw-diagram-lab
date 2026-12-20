import { useMemo, useState } from 'react'
import type { MouseEvent } from 'react'
import { GOODS_CHART, GOODS_LINES, goodsChart, goodsLegend, goodsPointAtX, goodsSummary, goodsTooltipRow } from './goodsTrend'
import type { GoodsPoint } from './goodsTrend'
import { pointLabel } from './weeklyAxis'

const Y_TICK_COUNT = 4

/** 某一週的生產與消耗;放在參考線(viewBox x)靠圖中央的一側,不超出卡片。 */
function Tooltip({ point, x }: { point: GoodsPoint; x: number }) {
  const ratio = x / GOODS_CHART.width
  const side = ratio < 0.5 ? { left: `${ratio * 100}%` } : { right: `${(1 - ratio) * 100}%` }
  return (
    <div role="tooltip" className={`se-money-tip ${ratio < 0.5 ? 'se-money-tip-r' : 'se-money-tip-l'}`} style={side}>
      <div className="se-money-tip-title">{pointLabel(point)}</div>
      {GOODS_LINES.map((key) => (
        <div key={key}>
          <i className={`se-goods-swatch se-goods-${key}`} aria-hidden="true" />
          {goodsTooltipRow(point, key)}
        </div>
      ))}
    </div>
  )
}

/** 商品生產與消耗走勢卡片:企業生產與家戶消耗(含腐壞)兩條實線,共用從 0 開始的左軸,hover 查看任一週。 */
export function GoodsTrendCard({ history }: { history: readonly GoodsPoint[] }) {
  // 只記游標的 x;週次每次重算,圖捲動時提示跟著換成游標下的那一週
  const [hoverX, setHoverX] = useState<number | null>(null)
  const chart = useMemo(() => goodsChart(history), [history])
  const latest = history.at(-1)
  const hovered = hoverX === null ? undefined : goodsPointAtX(history, hoverX)
  const { width, height, top, left, right, bottom } = GOODS_CHART

  const onMove = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width > 0) setHoverX(((e.clientX - rect.left) / rect.width) * width)
  }

  return (
    <section className="se-card se-card-gap" aria-label="商品生產與消耗走勢">
      <h2 className="se-card-title">商品生產與消耗走勢</h2>
      <p className="se-sub">
        企業每週新生產的商品與家戶每週耗掉的商品(補體力 + 腐壞),同一軸從 0 開始;每週記一點,保留最近 5 年。
      </p>
      <ul className="se-money-legend" aria-label="圖例">
        {goodsLegend(latest).map((i) => (
          <li key={i.key}>
            <i className={`se-goods-key se-goods-${i.key}`} aria-hidden="true" />
            {i.name} {i.value}
          </li>
        ))}
      </ul>
      <div className="se-money-plot">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`商品生產與消耗走勢:${goodsSummary(latest)}`}
          className="se-money-chart"
          onMouseMove={onMove}
          onMouseLeave={() => setHoverX(null)}
        >
          {chart.y.ticks(Y_TICK_COUNT).map((t) => (
            <g key={t} className="se-money-axis">
              <line x1={left} x2={width - right} y1={chart.y(t)} y2={chart.y(t)} />
              <text x={left - 6} y={chart.y(t) + 4} textAnchor="end">
                {t}
              </text>
            </g>
          ))}
          {GOODS_LINES.map((key) => (
            <path key={key} d={chart.lines[key]} className={`se-goods-line se-goods-${key}`} />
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
              className="se-money-cursor se-goods-cursor"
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

import { useMemo, useState } from 'react'
import type { MouseEvent } from 'react'
import { PRICE_CHART, PRICE_MARKETS, marketTooltipRow, priceChart, priceLegend, pricePointAtX, priceSummary } from './priceTrend'
import type { PricePoint } from './priceTrend'
import { pointLabel } from './weeklyAxis'

const Y_TICK_COUNT = 4

/** 某一週兩個市場的牌價與成交價;放在參考線(viewBox x)靠圖中央的一側,不超出卡片。 */
function Tooltip({ point, x, constantProduct }: { point: PricePoint; x: number; constantProduct: boolean }) {
  const ratio = x / PRICE_CHART.width
  const side = ratio < 0.5 ? { left: `${ratio * 100}%` } : { right: `${(1 - ratio) * 100}%` }
  return (
    <div role="tooltip" className={`se-money-tip ${ratio < 0.5 ? 'se-money-tip-r' : 'se-money-tip-l'}`} style={side}>
      <div className="se-money-tip-title">{pointLabel(point)}</div>
      {PRICE_MARKETS.map((m) => (
        <div key={m}>
          <i className={`se-price-swatch se-price-${m}`} aria-hidden="true" />
          {marketTooltipRow(point, m, constantProduct)}
        </div>
      ))}
    </div>
  )
}

/** 價格走勢卡片:兩個市場的牌價(實線)與成交價(虛線),雙 Y 軸折線圖,hover 查看任一週。 */
export function PriceTrendCard({ history, constantProduct }: { history: readonly PricePoint[]; constantProduct: boolean }) {
  // 只記游標的 x;週次每次重算,圖捲動時提示跟著換成游標下的那一週
  const [hoverX, setHoverX] = useState<number | null>(null)
  const chart = useMemo(() => priceChart(history), [history])
  const latest = history.at(-1)
  const hovered = hoverX === null ? undefined : pricePointAtX(history, hoverX)
  const { width, height, top, left, right, bottom } = PRICE_CHART

  const onMove = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width > 0) setHoverX(((e.clientX - rect.left) / rect.width) * width)
  }

  return (
    <section className="se-card se-card-gap" aria-label="價格走勢">
      <h2 className="se-card-title">價格走勢</h2>
      <p className="se-sub">
        商品市場(左軸)與勞動力市場(右軸)的牌價(實線)與當週成交價(虛線),每週記一點,保留最近 5 年。
      </p>
      <ul className="se-money-legend" aria-label="圖例">
        {priceLegend(latest, constantProduct).map((i) => (
          <li key={`${i.market}-${i.kind}`}>
            <i className={`se-price-key se-price-${i.market} se-price-${i.kind}`} aria-hidden="true" />
            {i.name} {i.value}
          </li>
        ))}
      </ul>
      <div className="se-money-plot">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`價格走勢:${priceSummary(latest, constantProduct)}`}
          className="se-money-chart"
          onMouseMove={onMove}
          onMouseLeave={() => setHoverX(null)}
        >
          {chart.y.goodsMarket.ticks(Y_TICK_COUNT).map((t) => (
            <g key={`l${t}`} className="se-money-axis">
              <line x1={left} x2={width - right} y1={chart.y.goodsMarket(t)} y2={chart.y.goodsMarket(t)} />
              <text className="se-price-goodsMarket" x={left - 6} y={chart.y.goodsMarket(t) + 4} textAnchor="end">
                {t}
              </text>
            </g>
          ))}
          {chart.y.laborMarket.ticks(Y_TICK_COUNT).map((t) => (
            <g key={`r${t}`} className="se-money-axis">
              <text className="se-price-laborMarket" x={width - right + 6} y={chart.y.laborMarket(t) + 4} textAnchor="start">
                {t}
              </text>
            </g>
          ))}
          {chart.lines.map((l) => (
            <path key={`${l.market}-${l.kind}`} d={l.d} className={`se-price-line se-price-${l.market} se-price-${l.kind}`} />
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
              className="se-money-cursor se-price-cursor"
              x1={chart.x(hovered.cycle)}
              x2={chart.x(hovered.cycle)}
              y1={top}
              y2={height - bottom}
            />
          )}
        </svg>
        {hovered && <Tooltip point={hovered} x={chart.x(hovered.cycle)} constantProduct={constantProduct} />}
      </div>
    </section>
  )
}

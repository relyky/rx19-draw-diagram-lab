/**
 * 價格走勢:兩個市場的牌價與成交價,逐交易週期記錄。
 * 純函式;座標與折線以 d3-shape、d3-scale 計算,畫面由 React 輸出 SVG。
 * 規格見 docs/spec.md §7.1;詞彙見 GLOSSARY.md「價格走勢」。
 */
import { scaleLinear } from 'd3-scale'
import type { ScaleLinear } from 'd3-scale'
import { line } from 'd3-shape'
import { HISTORY_WEEKS, appendWeek, pointAtX, weekScale, yearTicks } from './weeklyAxis'
import type { WeeklyPoint, YearTick } from './weeklyAxis'
import type { MarketDeals, SimState } from './simulation'

/** 保留的週數:最近 5 年。 */
export const PRICE_HISTORY_WEEKS = HISTORY_WEEKS

export type PriceMarket = 'goodsMarket' | 'laborMarket'

/** 某市場某一週的價格。 */
export interface MarketPrice {
  /** 牌價;市場貨物為 0 時無意義,為 null。 */
  posted: number | null
  /** 當週成交價(成交金額總和 ÷ 成交量總和);當週沒有成交為 null。 */
  deal: number | null
  /** 當週成交量總和。 */
  qty: number
}

/** 某一週結算後兩個市場的價格。 */
export type PricePoint = WeeklyPoint & Record<PriceMarket, MarketPrice>

function marketPrice(stock: number, money: number, deals: MarketDeals): MarketPrice {
  const qty = deals.sale.qty + deals.buy.qty
  return {
    posted: stock > 0 ? money / stock : null,
    deal: qty > 0 ? (deals.sale.amount + deals.buy.amount) / qty : null,
    qty,
  }
}

export function pricePoint(s: SimState): PricePoint {
  return {
    cycle: s.cycle,
    goodsMarket: marketPrice(s.goodsMarket.goods, s.goodsMarket.money, s.deals.goodsMarket),
    laborMarket: marketPrice(s.laborMarket.labor, s.laborMarket.money, s.deals.laborMarket),
  }
}

/** 記下一週,只保留最近 5 年。 */
export function recordPrices(history: readonly PricePoint[], s: SimState): PricePoint[] {
  return appendWeek(history, pricePoint(s))
}

/** 圖的 viewBox 尺寸與繪圖區邊界;左右都留刻度的位置。 */
export const PRICE_CHART = { width: 720, height: 240, top: 10, right: 52, bottom: 26, left: 52 } as const

export const PRICE_MARKETS: readonly PriceMarket[] = ['goodsMarket', 'laborMarket']

export type PriceKind = 'posted' | 'deal'

export const PRICE_KINDS: readonly PriceKind[] = ['posted', 'deal']

export interface PriceLine {
  market: PriceMarket
  kind: PriceKind
  /** SVG 折線路徑;沒有值的週斷開。 */
  d: string
}

export interface PriceChart {
  /** 週次(已完成的交易週期數)→ X 座標。 */
  x: (cycle: number) => number
  /** 各市場的 Y 軸:商品市場在左、勞動力市場在右。 */
  y: Record<PriceMarket, ScaleLinear<number, number>>
  lines: PriceLine[]
  yearTicks: YearTick[]
}

/** Y 軸範圍:視窗內該市場牌價與成交價的最小～最大值再取整到好讀的刻度;只有單一值時上下各留 10%。 */
function yScale(history: readonly PricePoint[], market: PriceMarket) {
  const { height, top, bottom } = PRICE_CHART
  const values = history.flatMap((p) => [p[market].posted, p[market].deal]).filter((v): v is number => v !== null)
  let lo = values.length > 0 ? Math.min(...values) : 0
  let hi = values.length > 0 ? Math.max(...values) : 1
  if (lo === hi) {
    const pad = Math.abs(lo) * 0.1 || 1
    lo -= pad
    hi += pad
  }
  return scaleLinear().domain([lo, hi]).range([height - bottom, top]).nice(4)
}

export function priceChart(history: readonly PricePoint[]): PriceChart {
  const x = weekScale(history, PRICE_CHART)
  const y = { goodsMarket: yScale(history, 'goodsMarket'), laborMarket: yScale(history, 'laborMarket') }

  const lines = PRICE_MARKETS.flatMap((market) =>
    PRICE_KINDS.map((kind): PriceLine => {
      const path = line<PricePoint>()
        .defined((p) => p[market][kind] !== null)
        .x((p) => x(p.cycle))
        .y((p) => y[market](p[market][kind] ?? 0))
      return { market, kind, d: path(history as PricePoint[]) ?? '' }
    }),
  )

  return { x, y, lines, yearTicks: yearTicks(x) }
}

/** 游標 x(viewBox 座標)→ 最近的一週;超出資料範圍時貼齊兩端。 */
export function pricePointAtX(history: readonly PricePoint[], px: number): PricePoint | undefined {
  return pointAtX(history, px, PRICE_CHART)
}

const MARKET_NAMES: Record<PriceMarket, string> = { goodsMarket: '商品', laborMarket: '勞動力' }
const KIND_NAMES: Record<PriceKind, string> = { posted: '牌價', deal: '成交價' }
const NONE = '—'

/** 牌價到小數點後 4 位;無意義時為「—」。 */
export function formatPostedPrice(v: number | null): string {
  return v === null ? NONE : v.toFixed(4)
}

/** 成交價:原規則剛好為整數時顯示整數,否則到小數點後 4 位;恆定乘積市場一律 4 位。 */
export function formatDealPrice(v: number | null, constantProduct: boolean): string {
  if (v === null) return NONE
  return !constantProduct && Number.isInteger(v) ? String(v) : v.toFixed(4)
}

function formatPrice(p: MarketPrice, kind: PriceKind, constantProduct: boolean): string {
  return kind === 'posted' ? formatPostedPrice(p.posted) : formatDealPrice(p.deal, constantProduct)
}

/** 提示框中一個市場的一列,例如「商品 牌價 10.0401|成交 10|12000」。 */
export function marketTooltipRow(point: PricePoint, market: PriceMarket, constantProduct: boolean): string {
  const p = point[market]
  const deal = p.deal === null ? NONE : `${formatDealPrice(p.deal, constantProduct)}|${p.qty}`
  return `${MARKET_NAMES[market]} 牌價 ${formatPostedPrice(p.posted)}|成交 ${deal}`
}

export interface PriceLegendItem {
  market: PriceMarket
  kind: PriceKind
  name: string
  value: string
}

/** 圖例四項(商品牌價、商品成交價、勞動力牌價、勞動力成交價)與目前值。 */
export function priceLegend(point: PricePoint | undefined, constantProduct: boolean): PriceLegendItem[] {
  return PRICE_MARKETS.flatMap((market) =>
    PRICE_KINDS.map((kind) => ({
      market,
      kind,
      name: `${MARKET_NAMES[market]}${KIND_NAMES[kind]}`,
      value: point ? formatPrice(point[market], kind, constantProduct) : NONE,
    })),
  )
}

/** 依圖例順序列出目前值,例如「商品牌價 10.0000、商品成交價 —、…」。 */
export function priceSummary(point: PricePoint | undefined, constantProduct: boolean): string {
  return priceLegend(point, constantProduct)
    .map((i) => `${i.name} ${i.value}`)
    .join('、')
}

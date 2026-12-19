/**
 * 貨幣分布:各節點持有的貨幣占貨幣總量的比例,逐交易週期記錄。
 * 純函式;座標與面積以 d3-shape、d3-scale 計算,畫面由 React 輸出 SVG。
 * 詞彙見 GLOSSARY.md「貨幣分布」。
 */
import { scaleLinear } from 'd3-scale'
import { area, stack, stackOffsetExpand, stackOrderNone } from 'd3-shape'
import type { SeriesPoint } from 'd3-shape'
import { HISTORY_WEEKS, appendWeek, pointAtX as weeklyPointAtX, weekScale, yearTicks } from './weeklyAxis'
import type { YearTick } from './weeklyAxis'
import type { SimState } from './simulation'

/** 保留的週數:最近 5 年。 */
export const MONEY_HISTORY_WEEKS = HISTORY_WEEKS

export type MoneyNode = 'hh' | 'firm' | 'laborMarket' | 'goodsMarket'

/** 某一週結算後各節點持有的貨幣。cycle 為已完成的交易週期數:0 = 開局,n = 第 n 週結算後。 */
export type MoneyPoint = { cycle: number } & Record<MoneyNode, number>

export function moneyPoint(s: SimState): MoneyPoint {
  return {
    cycle: s.cycle,
    hh: s.hh.money,
    firm: s.firm.money,
    laborMarket: s.laborMarket.money,
    goodsMarket: s.goodsMarket.money,
  }
}

/** 記下一週,只保留最近 5 年。 */
export function recordMoney(history: readonly MoneyPoint[], s: SimState): MoneyPoint[] {
  return appendWeek(history, moneyPoint(s))
}

/** 堆疊順序,由下到上。 */
export const MONEY_NODES: readonly { key: MoneyNode; name: string }[] = [
  { key: 'hh', name: '家戶' },
  { key: 'firm', name: '企業' },
  { key: 'laborMarket', name: '勞動力市場' },
  { key: 'goodsMarket', name: '商品市場' },
]

/** 各節點貨幣 ÷ 貨幣總量;總量為 0 時皆為 0。 */
export function moneyShares(p: MoneyPoint): Record<MoneyNode, number> {
  const total = MONEY_NODES.reduce((sum, n) => sum + p[n.key], 0)
  return Object.fromEntries(MONEY_NODES.map((n) => [n.key, total > 0 ? p[n.key] / total : 0])) as Record<
    MoneyNode,
    number
  >
}

export { pointLabel } from './weeklyAxis'

export function formatShare(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`
}

/** 依堆疊順序列出占比,例如「家戶 2.1%、企業 …」。 */
export function moneySummary(p: MoneyPoint): string {
  const shares = moneyShares(p)
  return MONEY_NODES.map((n) => `${n.name} ${formatShare(shares[n.key])}`).join('、')
}

/** 圖的 viewBox 尺寸與繪圖區邊界。 */
export const MONEY_CHART = { width: 720, height: 220, top: 10, right: 12, bottom: 26, left: 44 } as const

export interface MoneyLayer {
  key: MoneyNode
  name: string
  /** 每週的 [下緣, 上緣] 占比(0–1)。 */
  bands: [number, number][]
  /** SVG 面積路徑。 */
  d: string
}

export interface MoneyChart {
  /** 週次(已完成的交易週期數)→ X 座標。 */
  x: (cycle: number) => number
  /** 占比 → Y 座標。 */
  y: (ratio: number) => number
  layers: MoneyLayer[]
  yearTicks: YearTick[]
}

export function moneyChart(history: readonly MoneyPoint[]): MoneyChart {
  const { height, top, bottom } = MONEY_CHART
  const x = weekScale(history, MONEY_CHART)
  const y = scaleLinear().domain([0, 1]).range([height - bottom, top])

  const series = stack<MoneyPoint, MoneyNode>()
    .keys(MONEY_NODES.map((n) => n.key))
    .order(stackOrderNone)
    .offset(stackOffsetExpand)(history as MoneyPoint[])
  const shape = area<SeriesPoint<MoneyPoint>>()
    .x((p) => x(p.data.cycle))
    .y0((p) => y(p[0]))
    .y1((p) => y(p[1]))
  const layers = series.map((s, i) => ({
    key: s.key,
    name: MONEY_NODES[i].name,
    bands: s.map((p): [number, number] => [p[0], p[1]]),
    d: shape(s) ?? '',
  }))

  return { x, y, layers, yearTicks: yearTicks(x) }
}

/** 游標 x(viewBox 座標)→ 最近的一週;超出資料範圍時貼齊兩端。 */
export function pointAtX(history: readonly MoneyPoint[], px: number): MoneyPoint | undefined {
  return weeklyPointAtX(history, px, MONEY_CHART)
}

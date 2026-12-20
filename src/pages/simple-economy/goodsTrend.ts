/**
 * 商品生產與消耗走勢:企業的商品生產數與家戶的商品消耗數,逐交易週期記錄。
 * 純函式;座標與折線以 d3-shape、d3-scale 計算,畫面由 React 輸出 SVG。
 * 規格見 docs/spec.md §7.4;詞彙見 GLOSSARY.md「商品生產與消耗走勢」。
 */
import { scaleLinear } from 'd3-scale'
import type { ScaleLinear } from 'd3-scale'
import { line } from 'd3-shape'
import { appendWeek, pointAtX, weekScale, yearTicks } from './weeklyAxis'
import type { WeeklyPoint, YearTick } from './weeklyAxis'
import type { SimState } from './simulation'

/** 某一週結算後企業節點的「生產」與家戶節點的「消耗」。 */
export interface GoodsPoint extends WeeklyPoint {
  /** 商品生產數。 */
  produced: number
  /** 商品消耗數(補體力 + 腐壞)。 */
  consumed: number
  /** 商品腐壞數,是 consumed 的一部分。 */
  spoiled: number
}

export function goodsPoint(s: SimState): GoodsPoint {
  return {
    cycle: s.cycle,
    produced: s.weekly.goodsProduced,
    consumed: s.weekly.goodsConsumed,
    spoiled: s.weekly.goodsSpoiled,
  }
}

/** 記下一週,只保留最近 5 年。 */
export function recordGoods(history: readonly GoodsPoint[], s: SimState): GoodsPoint[] {
  return appendWeek(history, goodsPoint(s))
}

/** 圖的 viewBox 尺寸與繪圖區邊界;同其他走勢圖,左右留同樣的邊界讓 X 軸對齊。 */
export const GOODS_CHART = { width: 720, height: 240, top: 10, right: 52, bottom: 26, left: 52 } as const

export type GoodsLineKey = 'produced' | 'consumed'

/** 兩條線,依圖例順序。 */
export const GOODS_LINES: readonly GoodsLineKey[] = ['produced', 'consumed']

export interface GoodsChart {
  /** 週次(已完成的交易週期數)→ X 座標。 */
  x: (cycle: number) => number
  /** 共用的左軸:商品數,從 0 開始。 */
  y: ScaleLinear<number, number>
  /** 兩條線的 SVG 路徑。 */
  lines: Record<GoodsLineKey, string>
  yearTicks: YearTick[]
}

/** Y 軸:0 到視窗內兩條線的最大值,再取整到好讀的刻度;全為 0 時為 0–1。 */
function goodsScale(history: readonly GoodsPoint[]) {
  const { height, top, bottom } = GOODS_CHART
  const hi = Math.max(0, ...history.flatMap((p) => [p.produced, p.consumed]))
  return scaleLinear().domain([0, hi || 1]).range([height - bottom, top]).nice(4)
}

export function goodsChart(history: readonly GoodsPoint[]): GoodsChart {
  const x = weekScale(history, GOODS_CHART)
  const y = goodsScale(history)
  const path = (key: GoodsLineKey) =>
    line<GoodsPoint>()
      .x((p) => x(p.cycle))
      .y((p) => y(p[key]))(history as GoodsPoint[]) ?? ''
  return { x, y, lines: { produced: path('produced'), consumed: path('consumed') }, yearTicks: yearTicks(x) }
}

/** 游標 x(viewBox 座標)→ 最近的一週;超出資料範圍時貼齊兩端。 */
export function goodsPointAtX(history: readonly GoodsPoint[], px: number): GoodsPoint | undefined {
  return pointAtX(history, px, GOODS_CHART)
}

const NONE = '—'

/** 提示框中一條線的一列:「生產 640」;消耗有腐壞時附註,例如「消耗 1050(腐壞 50)」。不列差額。 */
export function goodsTooltipRow(p: GoodsPoint, key: GoodsLineKey): string {
  if (key === 'produced') return `生產 ${p.produced}`
  return p.spoiled > 0 ? `消耗 ${p.consumed}(腐壞 ${p.spoiled})` : `消耗 ${p.consumed}`
}

export interface GoodsLegendItem {
  key: GoodsLineKey
  name: string
  value: string
}

const LINE_NAMES: Record<GoodsLineKey, string> = { produced: '企業生產', consumed: '家戶消耗' }

/** 圖例兩項(企業生產、家戶消耗)與最新一週的值。 */
export function goodsLegend(point: GoodsPoint | undefined): GoodsLegendItem[] {
  return GOODS_LINES.map((key) => ({ key, name: LINE_NAMES[key], value: point ? `${point[key]}` : NONE }))
}

/** 依圖例順序列出目前值,例如「企業生產 640、家戶消耗 1050」。 */
export function goodsSummary(point: GoodsPoint | undefined): string {
  return goodsLegend(point)
    .map((i) => `${i.name} ${i.value}`)
    .join('、')
}

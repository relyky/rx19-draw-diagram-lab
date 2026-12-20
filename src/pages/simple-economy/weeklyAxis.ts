/**
 * 逐週歷史圖共用的時間軸:X 軸固定 5 年寬、年度刻度、游標對應的週、每一點的週次標示。
 * 價格走勢(§7.1)、貨幣分布(§7.2)、糧食與人口走勢(§7.3)、商品生產與消耗走勢(§7.4)共用。
 */
import { scaleLinear } from 'd3-scale'
import { CYCLES_PER_YEAR, KEPT_YEARS, timeOf } from './simulation'

/** 保留的週數:最近 5 年。 */
export const HISTORY_WEEKS = KEPT_YEARS * CYCLES_PER_YEAR

/** 圖的 viewBox 寬度與左右邊界。 */
export interface ChartFrame {
  width: number
  left: number
  right: number
}

/** cycle 為已完成的交易週期數:0 = 開局,n = 第 n 週結算後。 */
export interface WeeklyPoint {
  cycle: number
}

/** 年度刻度:每年起點的 X 座標與「第 Y 年」。 */
export interface YearTick {
  x: number
  label: string
}

/** 記下一週,只保留最近 5 年。 */
export function appendWeek<T>(history: readonly T[], point: T): T[] {
  return [...history, point].slice(-HISTORY_WEEKS)
}

/** X 軸:固定 5 年寬,從最舊一筆起算;未滿 5 年時資料只佔左側。 */
export function weekScale(history: readonly WeeklyPoint[], frame: ChartFrame) {
  const first = history[0]?.cycle ?? 0
  return scaleLinear()
    .domain([first, first + HISTORY_WEEKS - 1])
    .range([frame.left, frame.width - frame.right])
}

/** 年度刻度只標在每年起點,寫「第 Y 年」。 */
export function yearTicks(x: ReturnType<typeof weekScale>): YearTick[] {
  const [x0, x1] = x.domain()
  const ticks: YearTick[] = []
  for (let c = Math.ceil(x0 / CYCLES_PER_YEAR) * CYCLES_PER_YEAR; c <= x1; c += CYCLES_PER_YEAR) {
    ticks.push({ x: x(c), label: `第 ${timeOf(c).year} 年` })
  }
  return ticks
}

/** 游標 x(viewBox 座標)→ 最近的一週;超出資料範圍時貼齊兩端。 */
export function pointAtX<T extends WeeklyPoint>(history: readonly T[], px: number, frame: ChartFrame): T | undefined {
  if (history.length === 0) return undefined
  const offset = Math.round(weekScale(history, frame).invert(px)) - history[0].cycle
  return history[Math.min(history.length - 1, Math.max(0, offset))]
}

/** 這一點結算的那一週,例如「第 1 年第 1 週」;第 0 點為「開局」。死亡那一點即死亡那一週。 */
export function pointLabel<T extends WeeklyPoint>(p: T): string {
  if (p.cycle === 0) return '開局'
  const { year, week } = timeOf(p.cycle - 1)
  return `第 ${year} 年第 ${week} 週`
}

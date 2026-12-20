/**
 * 糧食與人口走勢:本期、今年累計的糧食充足率與人口,逐交易週期記錄,用來查驗家戶死亡原因。
 * 充足率由每週的補充實得、補充需求自行累加,不讀引擎的 stats,以便兩套算法互相驗算。
 * 規格見 docs/spec.md §7.3;詞彙見 GLOSSARY.md「糧食與人口走勢」。
 */
import { scaleLinear } from 'd3-scale'
import type { ScaleLinear } from 'd3-scale'
import { curveStepAfter, line } from 'd3-shape'
import { appendWeek, pointAtX, weekScale, yearTicks } from './weeklyAxis'
import type { WeeklyPoint, YearTick } from './weeklyAxis'
import { CYCLES_PER_PERIOD, CYCLES_PER_YEAR, foodSufficiency } from './simulation'
import type { RefillTally, SimState } from './simulation'

/** 某一週結算後的累計充足率與人口。 */
export interface FoodPoint extends WeeklyPoint {
  /** 本期(4 週)累計到這一週的 Σ補充實得/Σ補充需求;每期第 1 週重新起算。 */
  period: RefillTally
  /** 今年(52 週)累計到這一週的 Σ補充實得/Σ補充需求;每年第 1 週重新起算。 */
  year: RefillTally
  /** 這一週結算後的人口。 */
  population: number
  /** 與上一週相比的人口增減量(含體力歸零死亡);只有結算週與體力歸零那週不為 0。 */
  populationChange: number
  /** 這一週因體力歸零死亡的人數。 */
  famineDeaths: number
  /** 家戶在這一週死亡。 */
  dead: boolean
}

const EMPTY: RefillTally = { refillGot: 0, refillNeed: 0 }

/** 累加這一週;cycle 為這一週所屬期間(長 span 週)的第 1 週時重新起算。死亡那週沿用上一週,不重新起算。 */
function accumulate(prev: RefillTally, s: SimState, span: number): RefillTally {
  if (s.dead && s.weekly.refillNeed === 0) return prev
  const base = (s.cycle - 1) % span === 0 ? EMPTY : prev
  return { refillGot: base.refillGot + s.weekly.refillGot, refillNeed: base.refillNeed + s.weekly.refillNeed }
}

function foodPoint(prev: FoodPoint | undefined, s: SimState): FoodPoint {
  if (prev === undefined || s.cycle === 0) {
    return {
      cycle: s.cycle,
      period: EMPTY,
      year: EMPTY,
      population: s.hh.population,
      populationChange: 0,
      famineDeaths: 0,
      dead: s.dead,
    }
  }
  return {
    cycle: s.cycle,
    period: accumulate(prev.period, s, CYCLES_PER_PERIOD),
    year: accumulate(prev.year, s, CYCLES_PER_YEAR),
    population: s.hh.population,
    populationChange: s.hh.population - prev.population,
    famineDeaths: s.weekly.famineDeaths,
    dead: s.dead,
  }
}

/** 記下一週,只保留最近 5 年;歷史為空時記開局一點。 */
export function recordFood(history: readonly FoodPoint[], s: SimState): FoodPoint[] {
  return appendWeek(history, foodPoint(history[history.length - 1], s))
}

/** 本期累計充足率(1 = 100%);需求為 0 時視為 100%。 */
export function periodSufficiency(p: FoodPoint): number {
  return foodSufficiency(p.period)
}

/** 今年累計充足率(1 = 100%);需求為 0 時視為 100%。 */
export function yearSufficiency(p: FoodPoint): number {
  return foodSufficiency(p.year)
}

/** 圖的 viewBox 尺寸與繪圖區邊界;同價格走勢,左右都留刻度的位置。 */
export const FOOD_CHART = { width: 720, height: 240, top: 10, right: 52, bottom: 26, left: 52 } as const

/** 參考線:本期低於 60% 人口減少;今年高於 70% 年末人口增加。 */
const REFERENCE_LEVELS = [0.6, 0.7] as const

export type FoodLineKey = 'period' | 'year' | 'population'

/** 三條線,依圖例順序。 */
export const FOOD_LINES: readonly FoodLineKey[] = ['period', 'year', 'population']

export interface FoodReference {
  label: string
  y: number
}

/** 人口變動那週的增減量標記。 */
export interface FoodChange {
  x: number
  y: number
  label: string
}

export interface FoodChart {
  /** 週次(已完成的交易週期數)→ X 座標。 */
  x: (cycle: number) => number
  /** 左軸:充足率 0–100%。 */
  ySufficiency: ScaleLinear<number, number>
  /** 右軸:人口。 */
  yPopulation: ScaleLinear<number, number>
  /** 三條線的 SVG 路徑。 */
  lines: Record<FoodLineKey, string>
  references: FoodReference[]
  /** 每 4 週結算週的 X 座標(不含開局)。 */
  settlements: number[]
  changes: FoodChange[]
  /** 死亡那週的 X 座標;未死亡為 undefined。 */
  death: number | undefined
  yearTicks: YearTick[]
}

/** 人口軸:視窗內最小～最大再取整到好讀的刻度;只有單一值時上下各留 10%。 */
function populationScale(history: readonly FoodPoint[]) {
  const { height, top, bottom } = FOOD_CHART
  const values = history.map((p) => p.population)
  let lo = values.length > 0 ? Math.min(...values) : 0
  let hi = values.length > 0 ? Math.max(...values) : 1
  if (lo === hi) {
    const pad = Math.abs(lo) * 0.1 || 1
    lo -= pad
    hi += pad
  }
  return scaleLinear().domain([lo, hi]).range([height - bottom, top]).nice(4)
}

export function foodChart(history: readonly FoodPoint[]): FoodChart {
  const { height, top, bottom } = FOOD_CHART
  const x = weekScale(history, FOOD_CHART)
  const ySufficiency = scaleLinear().domain([0, 1]).range([height - bottom, top])
  const yPopulation = populationScale(history)
  const points = history as FoodPoint[]
  const dead = history.find((p) => p.dead)

  const sufficiencyPath = (value: (p: FoodPoint) => number) =>
    line<FoodPoint>()
      .x((p) => x(p.cycle))
      .y((p) => ySufficiency(Math.min(1, value(p))))(points) ?? ''
  const populationPath =
    line<FoodPoint>()
      .curve(curveStepAfter)
      .x((p) => x(p.cycle))
      .y((p) => yPopulation(p.population))(points) ?? ''

  return {
    x,
    ySufficiency,
    yPopulation,
    lines: { period: sufficiencyPath(periodSufficiency), year: sufficiencyPath(yearSufficiency), population: populationPath },
    references: REFERENCE_LEVELS.map((v) => ({ label: `${Math.round(v * 100)}%`, y: ySufficiency(v) })),
    settlements: history.filter((p) => p.cycle > 0 && p.cycle % CYCLES_PER_PERIOD === 0).map((p) => x(p.cycle)),
    changes: history
      .filter((p) => p.populationChange !== 0)
      .map((p) => ({ x: x(p.cycle), y: yPopulation(p.population), label: formatChange(p.populationChange) })),
    death: dead && x(dead.cycle),
    yearTicks: yearTicks(x),
  }
}

/** 游標 x(viewBox 座標)→ 最近的一週;超出資料範圍時貼齊兩端。 */
export function foodPointAtX(history: readonly FoodPoint[], px: number): FoodPoint | undefined {
  return pointAtX(history, px, FOOD_CHART)
}

const NONE = '—'

/** 充足率到小數點後 1 位,例如「15.0%」。 */
function formatPercent(v: number): string {
  return `${(v * 100).toFixed(1)}%`
}

/** 人口增減量,例如「+5」「−4」。 */
export function formatChange(n: number): string {
  return n > 0 ? `+${n}` : `\u2212${-n}`
}

function tallyRow(name: string, t: RefillTally): string {
  return `${name} Σ${t.refillGot}/${t.refillNeed} = ${formatPercent(foodSufficiency(t))}`
}

/** 提示框內容:本期、今年的 Σ實得/Σ需求與充足率,人口與該週的體力歸零死亡、結算增減。 */
export function foodTooltipRows(p: FoodPoint): string[] {
  const settled = p.populationChange + p.famineDeaths
  const notes = [
    ...(p.famineDeaths > 0 ? [`體力歸零 ${formatChange(-p.famineDeaths)}`] : []),
    ...(settled !== 0 ? [`${p.cycle % CYCLES_PER_YEAR === 0 ? '年末結算' : '本期結算'} ${formatChange(settled)}`] : []),
  ]
  const population = notes.length === 0 ? `人口 ${p.population}` : `人口 ${p.population}(${notes.join('、')})`
  return [tallyRow('本期', p.period), tallyRow('今年', p.year), population]
}

export interface FoodLegendItem {
  key: FoodLineKey
  name: string
  value: string
}

const LINE_NAMES: Record<FoodLineKey, string> = { period: '本期累計充足率', year: '今年累計充足率', population: '人口' }

/** 圖例三項(本期累計充足率、今年累計充足率、人口)與目前值。 */
export function foodLegend(point: FoodPoint | undefined): FoodLegendItem[] {
  const values: Record<FoodLineKey, string> = point
    ? { period: formatPercent(periodSufficiency(point)), year: formatPercent(yearSufficiency(point)), population: `${point.population}` }
    : { period: NONE, year: NONE, population: NONE }
  return FOOD_LINES.map((key) => ({ key, name: LINE_NAMES[key], value: values[key] }))
}

/** 依圖例順序列出目前值,例如「本期累計充足率 15.0%、今年累計充足率 11.3%、人口 77」。 */
export function foodSummary(point: FoodPoint | undefined): string {
  return foodLegend(point)
    .map((i) => `${i.name} ${i.value}`)
    .join('、')
}

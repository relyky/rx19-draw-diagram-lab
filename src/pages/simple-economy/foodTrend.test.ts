import { describe, expect, it } from 'vitest'
import { FOOD_CHART, foodChart, foodLegend, foodSummary, foodTooltipRows, periodSufficiency, recordFood, yearSufficiency } from './foodTrend'
import type { FoodPoint } from './foodTrend'
import {
  CYCLES_PER_PERIOD,
  CYCLES_PER_YEAR,
  DEFAULT_PARAMS,
  annualGrowth,
  initialState,
  periodDecline,
  stepCycle,
} from './simulation'
import type { SimParams, SimState } from './simulation'

interface Week {
  point: FoodPoint
  prev: SimState
  sim: SimState
}

/** 以引擎從開局跑到死亡(或指定週數),逐週記下走勢點與前後狀態。 */
function run(params: SimParams = DEFAULT_PARAMS, maxCycles = 5000) {
  let sim = initialState(params)
  let history = recordFood([], sim)
  const weeks: Week[] = []
  while (!sim.dead && sim.cycle < maxCycles) {
    const prev = sim
    sim = stepCycle(sim, params)
    history = recordFood(history, sim)
    weeks.push({ point: history[history.length - 1], prev, sim })
  }
  return { sim, history, weeks }
}

const isPeriodEnd = (c: number) => c % CYCLES_PER_PERIOD === 0
const isYearEnd = (c: number) => c % CYCLES_PER_YEAR === 0

/** 每週都體力歸零的參數:人口每週減少 25%,第 17 週死光。 */
const FAMINE: SimParams = { ...DEFAULT_PARAMS, maxStamina: 1 }

/** 依規則重算這一週的人口變動:體力歸零死亡 + 本期減少 + 年度增加。 */
function expectedChange({ point, prev, sim: s }: Week): number {
  const famine = prev.hh.stamina === 1 ? Math.min(prev.hh.population, Math.max(1, Math.floor(prev.hh.population / 4))) : 0
  const afterFamine = prev.hh.population - famine
  if (!isPeriodEnd(point.cycle) || afterFamine === 0) return 0 - famine
  const { decline } = periodDecline(afterFamine, prev.pendingDecline, periodSufficiency(point))
  const afterDecline = afterFamine - decline
  const growth = isYearEnd(point.cycle) && afterDecline > 0 ? annualGrowth(afterDecline, yearSufficiency(point)) : 0
  expect(s.hh.population).toBe(afterDecline + growth)
  return growth - decline - famine
}

describe('recordFood 與引擎互相驗算(預設參數 30 年)', () => {
  const { sim, history, weeks } = run(DEFAULT_PARAMS, 30 * CYCLES_PER_YEAR)

  it('預設參數 30 年內存活;開局一點的累計皆為 0', () => {
    expect(sim.dead).toBe(false)
    expect(run(DEFAULT_PARAMS, 0).history).toEqual([
      {
        cycle: 0,
        period: { refillGot: 0, refillNeed: 0 },
        year: { refillGot: 0, refillNeed: 0 },
        population: 100,
        populationChange: 0,
        famineDeaths: 0,
        dead: false,
      },
    ])
  })

  it('非結算週:累加出的本期、今年 Σ實得/Σ需求 = 引擎累計中的數', () => {
    for (const { point, sim: s } of weeks) {
      if (!isPeriodEnd(point.cycle)) expect(point.period).toEqual(s.stats.period)
      if (!isYearEnd(point.cycle)) expect(point.year).toEqual({ refillGot: s.stats.current.refillGot, refillNeed: s.stats.current.refillNeed })
    }
  })

  it('每個 4 週結算週:累加出的本期充足率 = 引擎結算當期用的充足率(扣掉的人數與待減人數吻合)', () => {
    const settled = weeks.filter(({ point }) => isPeriodEnd(point.cycle))
    expect(settled).toHaveLength(390)
    expect(settled.some(({ point }) => periodSufficiency(point) < 0.6)).toBe(true)
    for (const { point, prev, sim: s } of settled) {
      expect(point.period).toEqual({
        refillGot: prev.stats.period.refillGot + s.weekly.refillGot,
        refillNeed: prev.stats.period.refillNeed + s.weekly.refillNeed,
      })
      const r = periodDecline(prev.hh.population, prev.pendingDecline, periodSufficiency(point))
      expect(s.pendingDecline).toBeCloseTo(r.pending, 9)
    }
  })

  it('每個年末週:累加出的今年充足率 = 年度表格的糧食充足率', () => {
    const yearEnds = weeks.filter(({ point }) => isYearEnd(point.cycle))
    expect(yearEnds).toHaveLength(30)
    for (const { point, sim: s } of yearEnds) {
      expect(yearSufficiency(point)).toBe(s.stats.years[s.stats.years.length - 1].sufficiency)
    }
  })

  it('人口只在結算週變動,且變動量 = 以同週充足率套用人口減少/增加規則的結果', () => {
    for (const w of weeks) {
      expect(w.point.population).toBe(w.prev.hh.population + w.point.populationChange)
      expect(w.point.populationChange).toBe(expectedChange(w))
    }
    expect(weeks.some(({ point }) => point.populationChange > 0)).toBe(true)
    expect(weeks.some(({ point }) => point.populationChange < 0)).toBe(true)
  })

  it('最多保留最近 260 週', () => {
    expect(history).toHaveLength(260)
    expect(history[0].cycle).toBe(1301)
  })
})

describe('recordFood 體力歸零與死亡', () => {
  const { sim, history, weeks } = run(FAMINE)

  it('每週體力歸零:記下死亡人數,人口變動 = 依規則重算的結果', () => {
    for (const w of weeks) {
      expect(w.point.famineDeaths).toBe(w.sim.weekly.famineDeaths)
      expect(w.point.populationChange).toBe(expectedChange(w))
    }
    // 100 → 75 → 57 → 43 …
    expect(history.slice(0, 4).map((p) => p.population)).toEqual([100, 75, 57, 43])
  })

  it('人口死光那週標記死亡,圖停在那一週並有死亡標記', () => {
    expect(sim.cycle).toBe(17)
    const last = history[history.length - 1]
    expect(history.filter((p) => p.dead).map((p) => p.cycle)).toEqual([17])
    expect(last.population).toBe(0)
    expect(foodChart(history).death).toBe(foodChart(history).x(17))
  })

  it('死亡落在一期的第 1 週時不重新起算,沿用上一週的累計', () => {
    const s0 = initialState(DEFAULT_PARAMS)
    const week = (cycle: number, refillGot: number, refillNeed: number, dead = false): SimState => ({
      ...s0,
      cycle,
      dead,
      weekly: { ...s0.weekly, refillGot, refillNeed },
    })
    let h = recordFood([], s0)
    for (let c = 1; c <= 4; c++) h = recordFood(h, week(c, 1, 4))
    h = recordFood(h, week(5, 0, 0, true))
    expect(h[h.length - 1].period).toEqual({ refillGot: 4, refillNeed: 16 })
    expect(periodSufficiency(h[h.length - 1])).toBe(0.25)
  })
})

/** 只指定累計與人口的一週。 */
function fp(cycle: number, o: Partial<Omit<FoodPoint, 'cycle'>> = {}): FoodPoint {
  return {
    cycle,
    period: { refillGot: 0, refillNeed: 0 },
    year: { refillGot: 0, refillNeed: 0 },
    population: 100,
    populationChange: 0,
    famineDeaths: 0,
    dead: false,
    ...o,
  }
}

const { width, left, right, top, height, bottom } = FOOD_CHART

describe('foodChart', () => {
  it('X 軸同價格走勢:固定 5 年寬,第 0 週在左緣', () => {
    const c = foodChart([fp(0)])
    expect(c.x(0)).toBe(left)
    expect(c.x(259)).toBe(width - right)
    expect(c.yearTicks.map((t) => t.label)).toEqual(['第 1 年', '第 2 年', '第 3 年', '第 4 年', '第 5 年'])
  })

  it('左軸固定 0–100%;參考線 60% 與 70%', () => {
    const c = foodChart([fp(0)])
    expect(c.ySufficiency(0)).toBe(height - bottom)
    expect(c.ySufficiency(1)).toBe(top)
    expect(c.references.map((r) => [r.label, r.y])).toEqual([
      ['60%', c.ySufficiency(0.6)],
      ['70%', c.ySufficiency(0.7)],
    ])
  })

  it('右軸人口取視窗內最小～最大再取整到好讀的刻度', () => {
    const c = foodChart([fp(0, { population: 100 }), fp(4, { population: 96 }), fp(52, { population: 103 })])
    expect(c.yPopulation.domain()).toEqual([96, 104])
  })

  it('人口只有單一值時仍有高度', () => {
    const [lo, hi] = foodChart([fp(0)]).yPopulation.domain()
    expect(lo).toBeLessThan(100)
    expect(hi).toBeGreaterThan(100)
  })

  it('人口畫階梯線:只在變動那週垂直跳動', () => {
    const c = foodChart([fp(0, { population: 100 }), fp(1, { population: 100 }), fp(2, { population: 96, populationChange: -4 })])
    // 階梯線:水平到第 2 週再垂直,共 M + 4 段 H/V 形式的 L
    expect(c.lines.population).toMatch(/^M/)
    expect(c.lines.population.match(/L/g)?.length).toBe(4)
  })

  it('結算週標記:視窗內每個第 4n 週(不含開局)', () => {
    const c = foodChart(Array.from({ length: 10 }, (_, i) => fp(i)))
    expect(c.settlements).toEqual([c.x(4), c.x(8)])
  })

  it('人口變動那週標出增減量;死亡那週一條紅線', () => {
    const c = foodChart([
      fp(0),
      fp(4, { population: 96, populationChange: -4 }),
      fp(52, { population: 101, populationChange: 5 }),
      fp(53, { population: 101, dead: true }),
    ])
    expect(c.changes).toEqual([
      { x: c.x(4), y: c.yPopulation(96), label: '−4' },
      { x: c.x(52), y: c.yPopulation(101), label: '+5' },
    ])
    expect(c.death).toBe(c.x(53))
    expect(foodChart([fp(0)]).death).toBeUndefined()
  })
})

describe('foodTooltipRows', () => {
  it('本期、今年 Σ實得/Σ需求與充足率;人口與本期結算增減', () => {
    const p = fp(8, {
      period: { refillGot: 12, refillNeed: 80 },
      year: { refillGot: 34, refillNeed: 300 },
      population: 77,
      populationChange: -4,
    })
    expect(foodTooltipRows(p)).toEqual(['本期 Σ12/80 = 15.0%', '今年 Σ34/300 = 11.3%', '人口 77(本期結算 −4)'])
  })

  it('年末結算寫「年末結算」;沒有變動只寫人口;需求為 0 時為 100%', () => {
    expect(foodTooltipRows(fp(52, { population: 105, populationChange: 5 }))[2]).toBe('人口 105(年末結算 +5)')
    expect(foodTooltipRows(fp(0))).toEqual(['本期 Σ0/0 = 100.0%', '今年 Σ0/0 = 100.0%', '人口 100'])
  })

  it('體力歸零那週列出死亡人數;同週也結算時兩者都列', () => {
    expect(foodTooltipRows(fp(5, { population: 75, populationChange: -25, famineDeaths: 25 }))[2]).toBe('人口 75(體力歸零 −25)')
    expect(foodTooltipRows(fp(8, { population: 70, populationChange: -30, famineDeaths: 25 }))[2]).toBe(
      '人口 70(體力歸零 −25、本期結算 −5)',
    )
  })
})

describe('foodLegend / foodSummary', () => {
  const p = fp(8, { period: { refillGot: 12, refillNeed: 80 }, year: { refillGot: 34, refillNeed: 300 }, population: 77 })

  it('圖例三項:名稱與目前值', () => {
    expect(foodLegend(p).map((i) => `${i.key} ${i.name} ${i.value}`)).toEqual([
      'period 本期累計充足率 15.0%',
      'year 今年累計充足率 11.3%',
      'population 人口 77',
    ])
    expect(foodLegend(undefined).map((i) => i.value)).toEqual(['—', '—', '—'])
  })

  it('摘要依圖例順序列出', () => {
    expect(foodSummary(p)).toBe('本期累計充足率 15.0%、今年累計充足率 11.3%、人口 77')
  })
})

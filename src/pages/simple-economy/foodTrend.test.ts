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

describe('recordFood 與引擎互相驗算', () => {
  const { sim, history, weeks } = run()

  it('預設參數第 534 週死亡;開局一點的累計皆為 0', () => {
    expect(sim.cycle).toBe(534)
    expect(run(DEFAULT_PARAMS, 0).history).toEqual([
      { cycle: 0, period: { refillGot: 0, refillNeed: 0 }, year: { refillGot: 0, refillNeed: 0 }, population: 100, populationChange: 0, dead: false },
    ])
  })

  it('非結算週:累加出的本期、今年 Σ實得/Σ需求 = 引擎累計中的數', () => {
    for (const { point, sim: s } of weeks) {
      if (!isPeriodEnd(point.cycle)) expect(point.period).toEqual(s.stats.period)
      if (!isYearEnd(point.cycle)) expect(point.year).toEqual({ refillGot: s.stats.current.refillGot, refillNeed: s.stats.current.refillNeed })
    }
  })

  it('每個 4 週結算週:累加出的本期充足率 = 引擎結算當期用的充足率(扣掉的人數與待減人數吻合)', () => {
    const settled = weeks.filter(({ point }) => isPeriodEnd(point.cycle) && !point.dead)
    expect(settled.length).toBeGreaterThan(100)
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
    expect(yearEnds).toHaveLength(10)
    for (const { point, sim: s } of yearEnds) {
      expect(yearSufficiency(point)).toBe(s.stats.years[s.stats.years.length - 1].sufficiency)
    }
  })

  it('人口只在結算週變動,且變動量 = 以同週充足率套用人口減少/增加規則的結果', () => {
    for (const { point, prev, sim: s } of weeks) {
      expect(point.population).toBe(prev.hh.population + point.populationChange)
      // 體力歸零死亡的那週不結算;人口減少到 0 的那週照常結算
      const staminaDeath = s.dead && s.hh.population > 0 && s.hh.stamina <= 0
      if (!isPeriodEnd(point.cycle) || staminaDeath) {
        expect(point.populationChange).toBe(0)
        continue
      }
      const { decline } = periodDecline(prev.hh.population, prev.pendingDecline, periodSufficiency(point))
      const afterDecline = prev.hh.population - decline
      const growth = isYearEnd(point.cycle) && afterDecline > 0 ? annualGrowth(afterDecline, yearSufficiency(point)) : 0
      expect(point.populationChange).toBe(growth - decline)
    }
    expect(weeks.some(({ point }) => point.populationChange > 0)).toBe(true)
    expect(weeks.some(({ point }) => point.populationChange < 0)).toBe(true)
  })

  it('只有死亡那週標記死亡,且累計與人口不變', () => {
    const last = history[history.length - 1]
    expect(history.filter((p) => p.dead).map((p) => p.cycle)).toEqual([534])
    expect(last.populationChange).toBe(0)
    expect(last.period).toEqual(history[history.length - 2].period)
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

  it('最多保留最近 260 週', () => {
    expect(history).toHaveLength(260)
    expect(history[0].cycle).toBe(275)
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

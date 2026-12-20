import { describe, expect, it } from 'vitest'
import { createActor } from 'xstate'
import { CYCLE_MS, pageMachine } from './pageMachine'
import { foodChart } from './foodTrend'
import { DEFAULT_PARAMS } from './simulation'

function start() {
  const actor = createActor(pageMachine)
  actor.start()
  return actor
}

describe('pageMachine', () => {
  it('一開始執行中,模擬為初始值', () => {
    const a = start()
    expect(a.getSnapshot().value).toBe('running')
    expect(a.getSnapshot().context.sim.cycle).toBe(0)
  })

  it('1× 下滿 2 秒才結算一個週期,並記下上一週期', () => {
    const a = start()
    a.send({ type: 'TICK', dt: CYCLE_MS - 1 })
    expect(a.getSnapshot().context.sim.cycle).toBe(0)
    a.send({ type: 'TICK', dt: 1 })
    const ctx = a.getSnapshot().context
    expect(ctx.sim.cycle).toBe(1)
    expect(ctx.elapsed).toBe(0)
    expect(ctx.prev.cycle).toBe(0)
  })

  it('2× 下 1 秒結算一個週期', () => {
    const a = start()
    a.send({ type: 'SET_SPEED', speed: 2 })
    a.send({ type: 'TICK', dt: CYCLE_MS / 2 })
    expect(a.getSnapshot().context.sim.cycle).toBe(1)
  })

  it('暫停時時間不前進,再按繼續', () => {
    const a = start()
    a.send({ type: 'TOGGLE' })
    expect(a.getSnapshot().value).toBe('paused')
    a.send({ type: 'TICK', dt: CYCLE_MS * 3 })
    expect(a.getSnapshot().context.sim.cycle).toBe(0)
    a.send({ type: 'TOGGLE' })
    expect(a.getSnapshot().value).toBe('running')
  })

  it('暫停時步進立即結算一週,仍維持暫停', () => {
    const a = start()
    a.send({ type: 'TOGGLE' })
    a.send({ type: 'STEP' })
    const ctx = a.getSnapshot().context
    expect(a.getSnapshot().value).toBe('paused')
    expect(ctx.sim.cycle).toBe(1)
    expect(ctx.prev.cycle).toBe(0)
    expect(ctx.elapsed).toBe(0)
  })

  it('暫停在週期中途時,步進把這一週結算完,下一週從頭開始', () => {
    const a = start()
    a.send({ type: 'TICK', dt: CYCLE_MS / 2 })
    a.send({ type: 'TOGGLE' })
    a.send({ type: 'STEP' })
    expect(a.getSnapshot().context.sim.cycle).toBe(1)
    expect(a.getSnapshot().context.elapsed).toBe(0)
  })

  it('執行中不接受步進', () => {
    const a = start()
    a.send({ type: 'STEP' })
    expect(a.getSnapshot().context.sim.cycle).toBe(0)
  })

  it('步進導致家戶死亡時進入 dead', () => {
    const a = start()
    a.send({ type: 'RESTART', params: { ...DEFAULT_PARAMS, maxStamina: 1, initialPopulation: 1 } })
    a.send({ type: 'TOGGLE' })
    a.send({ type: 'STEP' })
    expect(a.getSnapshot().value).toBe('dead')
    a.send({ type: 'STEP' })
    expect(a.getSnapshot().context.sim.cycle).toBe(1)
  })

  it('家戶死亡時自動停在 dead,重新開始套用新參數', () => {
    const a = start()
    a.send({ type: 'RESTART', params: { ...DEFAULT_PARAMS, maxStamina: 1, initialPopulation: 1 } })
    a.send({ type: 'TICK', dt: CYCLE_MS })
    expect(a.getSnapshot().value).toBe('dead')
    expect(a.getSnapshot().context.sim.dead).toBe(true)

    a.send({ type: 'TOGGLE' })
    a.send({ type: 'TICK', dt: CYCLE_MS })
    expect(a.getSnapshot().value).toBe('dead')
    expect(a.getSnapshot().context.sim.cycle).toBe(1)

    a.send({ type: 'RESTART', params: { ...DEFAULT_PARAMS, maxStamina: 30 } })
    expect(a.getSnapshot().value).toBe('running')
    expect(a.getSnapshot().context.sim.hh.stamina).toBe(30)
    expect(a.getSnapshot().context.sim.cycle).toBe(0)
  })
})

describe('pageMachine 貨幣分布歷史', () => {
  const cycles = (a: ReturnType<typeof start>) => a.getSnapshot().context.moneyHistory.map((p) => p.cycle)

  it('開局只有第 0 週一點', () => {
    expect(cycles(start())).toEqual([0])
  })

  it('2× 下一個畫格跨多個週期時,每週都記到', () => {
    const a = start()
    a.send({ type: 'SET_SPEED', speed: 2 })
    a.send({ type: 'TICK', dt: CYCLE_MS * 1.5 })
    expect(cycles(a)).toEqual([0, 1, 2, 3])
  })

  it('步進記一週', () => {
    const a = start()
    a.send({ type: 'TOGGLE' })
    a.send({ type: 'STEP' })
    expect(cycles(a)).toEqual([0, 1])
  })

  it('重新開始清空歷史,只剩第 0 週', () => {
    const a = start()
    a.send({ type: 'TICK', dt: CYCLE_MS * 2 })
    a.send({ type: 'RESTART', params: DEFAULT_PARAMS })
    expect(cycles(a)).toEqual([0])
  })

  it('家戶死亡時停在死亡那一週,之後不再新增', () => {
    const a = start()
    a.send({ type: 'RESTART', params: { ...DEFAULT_PARAMS, maxStamina: 1, initialPopulation: 1 } })
    a.send({ type: 'TICK', dt: CYCLE_MS * 3 })
    expect(cycles(a)).toEqual([0, 1])
    a.send({ type: 'TICK', dt: CYCLE_MS * 3 })
    expect(cycles(a)).toEqual([0, 1])
  })
})

describe('pageMachine 糧食與人口走勢歷史', () => {
  const history = (a: ReturnType<typeof start>) => a.getSnapshot().context.foodHistory

  it('開局一點;2× 下每週都記到', () => {
    const a = start()
    expect(history(a).map((p) => p.cycle)).toEqual([0])
    a.send({ type: 'SET_SPEED', speed: 2 })
    a.send({ type: 'TICK', dt: CYCLE_MS * 1.5 })
    expect(history(a).map((p) => p.cycle)).toEqual([0, 1, 2, 3])
  })

  it('步進記一週;重新開始清空歷史', () => {
    const a = start()
    a.send({ type: 'TOGGLE' })
    a.send({ type: 'STEP' })
    expect(history(a).map((p) => p.cycle)).toEqual([0, 1])
    a.send({ type: 'RESTART', params: DEFAULT_PARAMS })
    expect(history(a).map((p) => p.cycle)).toEqual([0])
  })

  it('每週體力歸零跑到死光:停在死亡那週並有死亡標記', () => {
    const a = start()
    a.send({ type: 'RESTART', params: { ...DEFAULT_PARAMS, maxStamina: 1 } })
    a.send({ type: 'TICK', dt: CYCLE_MS * 30 })
    expect(a.getSnapshot().value).toBe('dead')
    const h = history(a)
    expect(h[h.length - 1]).toMatchObject({ cycle: 17, dead: true, population: 0 })
    expect(foodChart(h).death).toBe(foodChart(h).x(17))
    a.send({ type: 'TICK', dt: CYCLE_MS * 3 })
    expect(history(a)).toBe(h)
  })
})

describe('pageMachine 商品生產與消耗走勢歷史', () => {
  const history = (a: ReturnType<typeof start>) => a.getSnapshot().context.goodsHistory

  it('開局一點且兩值皆為 0;2× 下每週都記到', () => {
    const a = start()
    expect(history(a)).toEqual([{ cycle: 0, produced: 0, consumed: 0, spoiled: 0 }])
    a.send({ type: 'SET_SPEED', speed: 2 })
    a.send({ type: 'TICK', dt: CYCLE_MS * 1.5 })
    expect(history(a).map((p) => p.cycle)).toEqual([0, 1, 2, 3])
  })

  it('每週值與節點的「生產」「消耗」一致', () => {
    const a = start()
    a.send({ type: 'RESTART', params: { ...DEFAULT_PARAMS, spoilagePercent: 10 } })
    a.send({ type: 'TICK', dt: CYCLE_MS * 3 })
    const { sim } = a.getSnapshot().context
    expect(history(a).at(-1)).toEqual({
      cycle: sim.cycle,
      produced: sim.weekly.goodsProduced,
      consumed: sim.weekly.goodsConsumed,
      spoiled: sim.weekly.goodsSpoiled,
    })
  })

  it('步進記一週;重新開始清空歷史', () => {
    const a = start()
    a.send({ type: 'TOGGLE' })
    a.send({ type: 'STEP' })
    expect(history(a).map((p) => p.cycle)).toEqual([0, 1])
    a.send({ type: 'RESTART', params: DEFAULT_PARAMS })
    expect(history(a).map((p) => p.cycle)).toEqual([0])
  })

  it('家戶死亡時停在死亡那一週,之後不再新增', () => {
    const a = start()
    a.send({ type: 'RESTART', params: { ...DEFAULT_PARAMS, maxStamina: 1, initialPopulation: 1 } })
    a.send({ type: 'TICK', dt: CYCLE_MS * 3 })
    expect(history(a).map((p) => p.cycle)).toEqual([0, 1])
    const h = history(a)
    a.send({ type: 'TICK', dt: CYCLE_MS * 3 })
    expect(history(a)).toBe(h)
  })
})

import { describe, expect, it } from 'vitest'
import { createActor } from 'xstate'
import { CYCLE_MS, pageMachine } from './pageMachine'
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

  it('家戶死亡時自動停在 dead,重新開始套用新參數', () => {
    const a = start()
    a.send({ type: 'RESTART', params: { ...DEFAULT_PARAMS, maxStamina: 1 } })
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

import { describe, expect, it } from 'vitest'
import { countOnReturn, countStamina, easeOut } from './counting'
import { LEG_MS } from './simpleEconomyDiagram'

describe('countOnReturn', () => {
  it('往的階段停在舊值,不算計數', () => {
    expect(countOnReturn(10, 20, LEG_MS * 0.5)).toEqual({ value: 10, dir: 0 })
  })

  it('返的階段以 easeOut 從舊值數到新值,依方向標示', () => {
    expect(countOnReturn(10, 20, LEG_MS * 1.5)).toEqual({ value: 10 + 10 * easeOut(0.5), dir: 1 })
    expect(countOnReturn(20, 10, LEG_MS * 1.5).dir).toBe(-1)
  })

  it('沒有變化時不算計數', () => {
    expect(countOnReturn(5, 5, LEG_MS * 1.5)).toEqual({ value: 5, dir: 0 })
  })

  it('數值無意義(牌價 NaN)時不計數', () => {
    expect(countOnReturn(NaN, 3, LEG_MS * 1.5).dir).toBe(0)
  })
})

describe('countStamina', () => {
  const steps = { decay: 1, refill: 5, sent: 10, returned: 2 }
  const q = LEG_MS / 4

  it.each([
    [0, 20, 0], // 週期開始
    [q, 19, 0], // 消耗完、補充剛開始
    [2 * q, 24, 0], // 補滿、送出剛開始
    [LEG_MS, 14, 0], // 送出完、退回剛開始
    [2 * LEG_MS, 16, 0], // 退回完
  ])('%i 毫秒時體力為 %i', (ms, value) => {
    expect(countStamina(20, steps, ms).value).toBeCloseTo(value, 10)
  })

  it('四段的方向:消耗下數、補充上數、送出下數、退回上數', () => {
    expect(countStamina(20, steps, q * 0.5).dir).toBe(-1)
    expect(countStamina(20, steps, q * 1.5).dir).toBe(1)
    expect(countStamina(20, steps, q * 3).dir).toBe(-1)
    expect(countStamina(20, steps, LEG_MS * 1.5).dir).toBe(1)
  })

  it('沒有補充時那段不算計數', () => {
    expect(countStamina(20, { ...steps, refill: 0 }, q * 1.5)).toEqual({ value: 19, dir: 0 })
  })
})

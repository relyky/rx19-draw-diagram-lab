import { describe, expect, it } from 'vitest'
import { countDeal, countOnReturn, countStamina, easeOut } from './counting'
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

describe('countDeal', () => {
  const none = { amount: 0, qty: 0 }
  const first = { amount: 1000, qty: 10 } // 成交價 100
  const sold = { amount: 395, qty: 5 } // 79
  const hired = { amount: 432, qty: 6 } // 72
  const settled = { sale: none, buy: none, last: first, prior: null }
  const pending = { sale: sold, buy: hired, last: hired, prior: sold }

  it('往的階段停在已結算的最後一次成交', () => {
    expect(countDeal(settled, pending, LEG_MS / 2)).toEqual({
      price: { value: 100, dir: 0 },
      qty: { value: 10, dir: 0 },
      prior: null,
    })
  })

  it('返的前半段從上一次成交數到賣出', () => {
    // t = 0.5,easeOut = 0.875
    const shown = countDeal(settled, pending, LEG_MS * 1.25)
    expect(shown?.price.value).toBeCloseTo(100 - 21 * 0.875)
    expect(shown?.price.dir).toBe(-1)
    expect(shown?.qty.value).toBeCloseTo(10 - 5 * 0.875)
    expect(shown?.qty.dir).toBe(-1)
    expect(shown?.prior).toEqual(first)
  })

  it('返的後半段從賣出數到買入,前一次成交為賣出', () => {
    // t = 0.2,easeOut = 0.488
    const shown = countDeal(settled, pending, LEG_MS * 1.6)
    expect(shown?.price.value).toBeCloseTo(79 - 7 * 0.488)
    expect(shown?.price.dir).toBe(-1)
    expect(shown?.qty.value).toBeCloseTo(5 + 0.488)
    expect(shown?.qty.dir).toBe(1)
    expect(shown?.prior).toEqual(sold)
  })

  it('週期結束時停在買入', () => {
    expect(countDeal(settled, pending, LEG_MS * 2)).toEqual({
      price: { value: 72, dir: 0 },
      qty: { value: 6, dir: 0 },
      prior: sold,
    })
  })

  it('未成交的賣出跳過,前半段停在上一次成交', () => {
    const onlyBuy = { sale: none, buy: hired, last: hired, prior: first }
    expect(countDeal(settled, onlyBuy, LEG_MS * 1.25)).toEqual({
      price: { value: 100, dir: 0 },
      qty: { value: 10, dir: 0 },
      prior: null,
    })
    expect(countDeal(settled, onlyBuy, LEG_MS * 1.75)?.price.dir).toBe(-1)
  })

  it('尚無任何成交時為 null;第一次成交直接顯示,不計數', () => {
    const empty = { sale: none, buy: none, last: null, prior: null }
    const onlySale = { sale: first, buy: none, last: first, prior: null }
    expect(countDeal(empty, onlySale, LEG_MS / 2)).toBeNull()
    expect(countDeal(empty, onlySale, LEG_MS * 1.25)).toEqual({
      price: { value: 100, dir: 0 },
      qty: { value: 10, dir: 0 },
      prior: null,
    })
  })
})

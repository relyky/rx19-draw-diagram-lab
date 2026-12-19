import { describe, expect, it } from 'vitest'
import { arrowScale, flowStroke, flowWidths } from './flowWidth'
import { FLOWS } from './simpleEconomyDiagram'
import type { Deal, MarketDeals, SimState } from './simulation'

function market(sale: Deal, buy: Deal): MarketDeals {
  return { sale, buy, last: null, prior: null }
}
const none: Deal = { amount: 0, qty: 0 }

/** 商品市場:sale = 銷售、buy = 消費;勞動力市場:sale = 勞動力出售、buy = 勞動力雇用。 */
function deals(goods: [Deal, Deal], labor: [Deal, Deal]): SimState['deals'] {
  return { goodsMarket: market(...goods), laborMarket: market(...labor) }
}

describe('flowWidths 流線粗細', () => {
  it('沒有任何成交時全部最細', () => {
    const w = flowWidths(deals([none, none], [none, none]))
    for (const id of ['r1', 'r2', 'r3', 'r4', 'm1', 'm2', 'm3', 'm4'] as const) expect(w[id]).toBe(1.2)
  })

  it('同類中最大者最粗,其他依比例縮放', () => {
    // 商品流:銷售 10000(r2)、消費 5000(r1)
    const w = flowWidths(deals([{ amount: 0, qty: 10000 }, { amount: 0, qty: 5000 }], [none, none]))
    expect(w.r2).toBe(5)
    expect(w.r1).toBeCloseTo(3.1)
  })

  it('當週沒有成交的流線最細', () => {
    const w = flowWidths(deals([{ amount: 50000, qty: 10000 }, none], [none, none]))
    expect(w.r1).toBe(1.2)
    expect(w.m1).toBe(1.2)
  })

  it('貨幣流依成交金額、商品流與勞動力流依成交量', () => {
    const w = flowWidths(
      deals(
        [
          { amount: 50000, qty: 10000 }, // 銷售:r2 / m2
          { amount: 25000, qty: 2500 }, // 消費:r1 / m1
        ],
        [
          { amount: 100000, qty: 1200 }, // 勞動力出售:r3 / m4
          { amount: 12500, qty: 300 }, // 勞動力雇用:r4 / m3
        ],
      ),
    )
    expect(w.r2).toBe(5)
    expect(w.r1).toBeCloseTo(2.15)
    expect(w.r3).toBe(5)
    expect(w.r4).toBeCloseTo(2.15)
    // 貨幣流的最大值是勞動力出售的 100000
    expect(w.m4).toBe(5)
    expect(w.m2).toBeCloseTo(3.1)
    expect(w.m1).toBeCloseTo(2.15)
    expect(w.m3).toBeCloseTo(1.675)
  })

  it('不跨類比較:一類的量再大也不影響另一類', () => {
    const small = flowWidths(deals([{ amount: 1, qty: 1 }, none], [{ amount: 1, qty: 2 }, none]))
    const huge = flowWidths(deals([{ amount: 1e9, qty: 1 }, none], [{ amount: 1, qty: 2 }, none]))
    expect(small.r2).toBe(5)
    expect(huge.r2).toBe(5)
    expect(huge.r3).toBe(small.r3)
  })
})

describe('箭頭隨線寬等比放大', () => {
  const m2 = FLOWS.find((f) => f.id === 'm2')!

  it('線寬 3.4 以下維持原大小,以上依線寬等比放大', () => {
    expect(arrowScale(1.2)).toBe(1)
    expect(arrowScale(3.4)).toBe(1)
    expect(arrowScale(6.8)).toBe(2)
  })

  it('箭頭以箭尖為中心縮放,箭尖位置不變', () => {
    // m2 的箭尖在 (490, 164)
    expect(flowStroke(m2, 6.8).arrowTransform).toBe('translate(490 164) scale(2) translate(-490 -164)')
  })

  it('線尾縮到箭頭中段,粗線不會從箭尖兩側露出', () => {
    // m2 終點 (490, 163),控制點在正上方:箭頭長 9 × 2 倍,縮回一半 = 9
    const [, , end] = flowStroke(m2, 6.8).curve
    expect(end[0]).toBeCloseTo(490)
    expect(end[1]).toBeCloseTo(154)
    // 原大小:縮回 4.5
    expect(flowStroke(m2, 1.2).curve[2][1]).toBeCloseTo(158.5)
  })
})

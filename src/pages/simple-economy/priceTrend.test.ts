import { describe, expect, it } from 'vitest'
import {
  PRICE_CHART,
  PRICE_HISTORY_WEEKS,
  formatDealPrice,
  marketTooltipRow,
  priceChart,
  priceLegend,
  pricePoint,
  priceSummary,
  recordPrices,
} from './priceTrend'
import type { MarketPrice, PricePoint } from './priceTrend'
import { DEFAULT_PARAMS, initialState } from './simulation'
import type { Deal, SimState } from './simulation'

const none: Deal = { amount: 0, qty: 0 }

/** 以預設初始值為底,指定某週兩個市場的庫存與本週成交。 */
function simAt(
  cycle: number,
  m: {
    goods?: { stock?: number; money?: number; sale?: Deal; buy?: Deal }
    labor?: { stock?: number; money?: number; sale?: Deal; buy?: Deal }
  } = {},
): SimState {
  const s = initialState(DEFAULT_PARAMS)
  const deals = (d?: { sale?: Deal; buy?: Deal }) => ({ sale: d?.sale ?? none, buy: d?.buy ?? none, last: null, prior: null })
  return {
    ...s,
    cycle,
    goodsMarket: { goods: m.goods?.stock ?? 1000, money: m.goods?.money ?? 10000 },
    laborMarket: { labor: m.labor?.stock ?? 100, money: m.labor?.money ?? 10000 },
    deals: { goodsMarket: deals(m.goods), laborMarket: deals(m.labor) },
  }
}

describe('pricePoint', () => {
  it('牌價 = 市場貨幣 ÷ 市場貨物;成交價 = 當週成交金額總和 ÷ 成交量總和', () => {
    const p = pricePoint(
      simAt(3, {
        goods: { stock: 800, money: 10050, sale: { amount: 50000, qty: 5000 }, buy: { amount: 77000, qty: 7000 } },
        labor: { stock: 400, money: 1000, sale: { amount: 900, qty: 9 } },
      }),
    )
    expect(p.cycle).toBe(3)
    expect(p.goodsMarket.posted).toBeCloseTo(12.5625, 10)
    // (50000 + 77000) ÷ (5000 + 7000) = 10.5833…
    expect(p.goodsMarket.deal).toBeCloseTo(10.583333, 5)
    expect(p.goodsMarket.qty).toBe(12000)
    expect(p.laborMarket).toEqual({ posted: 2.5, deal: 100, qty: 9 })
  })

  it('當週沒有成交時沒有成交價', () => {
    expect(pricePoint(simAt(0)).goodsMarket).toEqual({ posted: 10, deal: null, qty: 0 })
  })

  it('市場貨物為 0 時沒有牌價', () => {
    expect(pricePoint(simAt(5, { labor: { stock: 0, money: 300 } })).laborMarket.posted).toBeNull()
  })
})

describe('recordPrices', () => {
  it('最多保留最近 260 週', () => {
    expect(PRICE_HISTORY_WEEKS).toBe(260)
    let h = [pricePoint(simAt(0))]
    for (let c = 1; c <= 300; c++) h = recordPrices(h, simAt(c))
    expect(h).toHaveLength(260)
    expect(h[0].cycle).toBe(41)
    expect(h.at(-1)?.cycle).toBe(300)
  })
})

/** 只指定牌價與成交價的一週。 */
function pt(cycle: number, goods: [number | null, number | null], labor: [number | null, number | null] = [100, null]): PricePoint {
  const mp = ([posted, deal]: [number | null, number | null]): MarketPrice => ({ posted, deal, qty: deal === null ? 0 : 1 })
  return { cycle, goodsMarket: mp(goods), laborMarket: mp(labor) }
}

const { width, left, right, top, height, bottom } = PRICE_CHART

describe('priceChart', () => {
  it('X 軸一開始就固定 5 年寬:第 0 週在左緣,第 259 週在右緣', () => {
    const c = priceChart([pt(0, [10, null])])
    expect(c.x(0)).toBe(left)
    expect(c.x(259)).toBe(width - right)
  })

  it('滿 5 年後往左捲動:最舊一週在左緣', () => {
    const h = Array.from({ length: 260 }, (_, i) => pt(i + 41, [10, null]))
    expect(priceChart(h).x(41)).toBe(left)
    expect(priceChart(h).x(300)).toBe(width - right)
  })

  it('兩軸各自依視窗內該市場的牌價與成交價縮放,不從 0 開始', () => {
    const c = priceChart([pt(0, [10, null], [100, null]), pt(1, [12, 9.5], [90, 110]), pt(2, [11, 10], [95, null])])
    expect(c.y.goodsMarket.domain()).toEqual([9.5, 12])
    expect(c.y.laborMarket.domain()).toEqual([90, 110])
    expect(c.y.goodsMarket(9.5)).toBe(height - bottom)
    expect(c.y.goodsMarket(12)).toBe(top)
  })

  it('沒有值的週不計入 Y 軸範圍', () => {
    const c = priceChart([pt(0, [10, null]), pt(1, [null, null]), pt(2, [12, 11])])
    expect(c.y.goodsMarket.domain()).toEqual([10, 12])
  })

  it('只有單一值時仍有高度,值落在範圍內', () => {
    const [lo, hi] = priceChart([pt(0, [10, null])]).y.goodsMarket.domain()
    expect(lo).toBeLessThan(10)
    expect(hi).toBeGreaterThan(10)
  })

  it('四條線:兩個市場各有牌價與成交價', () => {
    const lines = priceChart([pt(0, [10, null]), pt(1, [11, 10])]).lines
    expect(lines.map((l) => `${l.market}-${l.kind}`)).toEqual([
      'goodsMarket-posted',
      'goodsMarket-deal',
      'laborMarket-posted',
      'laborMarket-deal',
    ])
  })

  it('沒有值的週讓線斷開', () => {
    const h = [pt(0, [10, null]), pt(1, [11, 10]), pt(2, [12, null]), pt(3, [11, 11]), pt(4, [null, 12])]
    const line = (kind: string) => priceChart(h).lines.find((l) => l.market === 'goodsMarket' && l.kind === kind)?.d ?? ''
    // 成交價:第 1 週一段、第 3–4 週一段
    expect(line('deal').match(/M/g)).toHaveLength(2)
    // 牌價:第 0–3 週一段,第 4 週沒有牌價
    expect(line('posted').match(/M/g)).toHaveLength(1)
  })

  it('年度刻度只標在每年起點,寫「第 Y 年」', () => {
    expect(priceChart([pt(0, [10, null])]).yearTicks.map((t) => t.label)).toEqual(['第 1 年', '第 2 年', '第 3 年', '第 4 年', '第 5 年'])
  })
})

describe('formatDealPrice', () => {
  it('原規則:剛好為整數顯示整數,否則到小數點後 4 位', () => {
    expect(formatDealPrice(10, false)).toBe('10')
    expect(formatDealPrice(127000 / 12000, false)).toBe('10.5833')
  })

  it('恆定乘積市場一律到小數點後 4 位', () => {
    expect(formatDealPrice(10, true)).toBe('10.0000')
    expect(formatDealPrice(9.90099, true)).toBe('9.9010')
  })

  it('沒有成交價顯示「—」', () => {
    expect(formatDealPrice(null, false)).toBe('—')
  })
})

describe('marketTooltipRow', () => {
  const p: PricePoint = {
    cycle: 1,
    goodsMarket: { posted: 10.04012, deal: 10, qty: 12000 },
    laborMarket: { posted: null, deal: null, qty: 0 },
  }

  it('每個市場一列:牌價|成交價|成交量', () => {
    expect(marketTooltipRow(p, 'goodsMarket', false)).toBe('商品 牌價 10.0401|成交 10|12000')
  })

  it('沒有成交寫「成交 —」,牌價無意義寫「牌價 —」', () => {
    expect(marketTooltipRow(p, 'laborMarket', false)).toBe('勞動力 牌價 —|成交 —')
  })
})

describe('priceLegend / priceSummary', () => {
  const p: PricePoint = {
    cycle: 1,
    goodsMarket: { posted: 10, deal: 127000 / 12000, qty: 12000 },
    laborMarket: { posted: 97.65241, deal: null, qty: 0 },
  }

  it('圖例四項:名稱與目前值', () => {
    expect(priceLegend(p, false).map((i) => `${i.market}-${i.kind} ${i.name} ${i.value}`)).toEqual([
      'goodsMarket-posted 商品牌價 10.0000',
      'goodsMarket-deal 商品成交價 10.5833',
      'laborMarket-posted 勞動力牌價 97.6524',
      'laborMarket-deal 勞動力成交價 —',
    ])
  })

  it('沒有資料時各項為「—」', () => {
    expect(priceLegend(undefined, false).map((i) => i.value)).toEqual(['—', '—', '—', '—'])
  })

  it('摘要依圖例順序列出', () => {
    expect(priceSummary(p, false)).toBe('商品牌價 10.0000、商品成交價 10.5833、勞動力牌價 97.6524、勞動力成交價 —')
  })
})

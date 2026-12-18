import { describe, expect, it } from 'vitest'
import {
  MONEY_CHART,
  MONEY_HISTORY_WEEKS,
  MONEY_NODES,
  moneyChart,
  moneyPoint,
  moneyShares,
  moneySummary,
  pointAtX,
  pointLabel,
  recordMoney,
} from './moneyDistribution'
import type { MoneyPoint } from './moneyDistribution'
import { DEFAULT_PARAMS, initialState } from './simulation'
import type { SimState } from './simulation'

function simAt(cycle: number, money: { hh?: number; firm?: number; labor?: number; goods?: number } = {}): SimState {
  const s = initialState(DEFAULT_PARAMS)
  return {
    ...s,
    cycle,
    hh: { ...s.hh, money: money.hh ?? 0 },
    firm: { ...s.firm, money: money.firm ?? 0 },
    laborMarket: { ...s.laborMarket, money: money.labor ?? 0 },
    goodsMarket: { ...s.goodsMarket, money: money.goods ?? 0 },
  }
}

describe('recordMoney', () => {
  it('記下該週四個節點的貨幣', () => {
    const h = recordMoney([], simAt(0, { hh: 1, firm: 2, labor: 3, goods: 4 }))
    expect(h).toEqual([{ cycle: 0, hh: 1, firm: 2, laborMarket: 3, goodsMarket: 4 }])
  })

  it('最多保留最近 260 週', () => {
    expect(MONEY_HISTORY_WEEKS).toBe(260)
    let h = [moneyPoint(simAt(0))]
    for (let c = 1; c <= 300; c++) h = recordMoney(h, simAt(c))
    expect(h).toHaveLength(260)
    expect(h[0].cycle).toBe(41)
    expect(h.at(-1)?.cycle).toBe(300)
  })
})

describe('moneyShares', () => {
  const p = { cycle: 3, hh: 1, firm: 1, laborMarket: 2, goodsMarket: 0 }

  it('各節點貨幣 ÷ 貨幣總量,加總為 1', () => {
    expect(moneyShares(p)).toEqual({ hh: 0.25, firm: 0.25, laborMarket: 0.5, goodsMarket: 0 })
  })

  it('貨幣總量為 0 時各占比為 0', () => {
    expect(moneyShares({ cycle: 0, hh: 0, firm: 0, laborMarket: 0, goodsMarket: 0 })).toEqual({
      hh: 0,
      firm: 0,
      laborMarket: 0,
      goodsMarket: 0,
    })
  })

  it('堆疊由下到上:家戶、企業、勞動力市場、商品市場', () => {
    expect(MONEY_NODES.map((n) => n.name)).toEqual(['家戶', '企業', '勞動力市場', '商品市場'])
  })

  it('文字摘要依堆疊順序列出占比到小數點後 1 位', () => {
    expect(moneySummary({ cycle: 0, hh: 1, firm: 2, laborMarket: 3, goodsMarket: 0 })).toBe(
      '家戶 16.7%、企業 33.3%、勞動力市場 50.0%、商品市場 0.0%',
    )
  })
})

/** 從第 0 週記到第 last 週的歷史(只保留最近 260 週)。 */
function historyTo(last: number, money: (c: number) => Omit<MoneyPoint, 'cycle'> = () => ({ hh: 1, firm: 1, laborMarket: 1, goodsMarket: 1 })) {
  const h: MoneyPoint[] = []
  for (let c = 0; c <= last; c++) h.push({ cycle: c, ...money(c) })
  return h.slice(-MONEY_HISTORY_WEEKS)
}

const { left, right, width, top, height, bottom } = MONEY_CHART
const plotWidth = width - left - right
const plotBottom = height - bottom

describe('moneyChart', () => {
  it('X 軸一開始就固定 5 年寬:第 0 週在左緣,第 259 週在右緣,未滿 5 年只佔左側', () => {
    const c = moneyChart(historyTo(52))
    expect(c.x(0)).toBe(left)
    expect(c.x(259)).toBe(width - right)
    expect(c.x(52)).toBeCloseTo(left + (plotWidth * 52) / 259)
  })

  it('滿 5 年後往左捲動:最近 260 週鋪滿 X 軸', () => {
    const c = moneyChart(historyTo(300))
    expect(c.x(41)).toBe(left)
    expect(c.x(300)).toBe(width - right)
  })

  it('四層由下到上堆疊,每週加總為 100%', () => {
    const c = moneyChart([{ cycle: 0, hh: 1, firm: 1, laborMarket: 2, goodsMarket: 0 }])
    expect(c.layers.map((l) => [l.key, l.bands[0]])).toEqual([
      ['hh', [0, 0.25]],
      ['firm', [0.25, 0.5]],
      ['laborMarket', [0.5, 1]],
      ['goodsMarket', [1, 1]],
    ])
  })

  it('面積路徑沿底線回到左下角收合', () => {
    const c = moneyChart(historyTo(10))
    expect(c.layers[0].d.endsWith(`L${left},${plotBottom}Z`)).toBe(true)
  })

  it('Y 軸 0% 在底、100% 在頂', () => {
    const c = moneyChart(historyTo(0))
    expect(c.y(0)).toBe(plotBottom)
    expect(c.y(1)).toBe(top)
  })

  it('年度刻度只標在每年起點,寫「第 Y 年」', () => {
    expect(moneyChart(historyTo(10)).yearTicks.map((t) => t.label)).toEqual([
      '第 1 年',
      '第 2 年',
      '第 3 年',
      '第 4 年',
      '第 5 年',
    ])
    const scrolled = moneyChart(historyTo(300)).yearTicks
    expect(scrolled.map((t) => t.label)).toEqual(['第 2 年', '第 3 年', '第 4 年', '第 5 年', '第 6 年'])
    expect(scrolled[0].x).toBeCloseTo(left + (plotWidth * (52 - 41)) / 259)
  })
})

describe('pointAtX', () => {
  const xOf = (cycle: number, first = 0) => left + (plotWidth * (cycle - first)) / 259

  it('游標 x 對應到最近的一週', () => {
    const h = historyTo(100)
    expect(pointAtX(h, xOf(52))?.cycle).toBe(52)
    expect(pointAtX(h, xOf(52) + (plotWidth / 259) * 0.4)?.cycle).toBe(52)
    expect(pointAtX(h, xOf(52) + (plotWidth / 259) * 0.6)?.cycle).toBe(53)
  })

  it('超出資料範圍時貼齊最舊或最新的一週', () => {
    const h = historyTo(100)
    expect(pointAtX(h, 0)?.cycle).toBe(0)
    expect(pointAtX(h, xOf(200))?.cycle).toBe(100)
  })

  it('圖往左捲動後,同一個 x 對應到新的那一週', () => {
    expect(pointAtX(historyTo(300), xOf(100, 41))?.cycle).toBe(100)
    expect(pointAtX(historyTo(310), xOf(100, 41))?.cycle).toBe(110)
  })

  it('沒有歷史時沒有對應的週', () => {
    expect(pointAtX([], left)).toBeUndefined()
  })
})

describe('pointLabel', () => {
  it('每一點標示它結算的那一週;第 0 點為開局', () => {
    expect(pointLabel({ cycle: 0, hh: 0, firm: 0, laborMarket: 0, goodsMarket: 0 })).toBe('開局')
    expect(pointLabel({ cycle: 1, hh: 0, firm: 0, laborMarket: 0, goodsMarket: 0 })).toBe('第 1 年第 1 週')
    expect(pointLabel({ cycle: 52, hh: 0, firm: 0, laborMarket: 0, goodsMarket: 0 })).toBe('第 1 年第 52 週')
    expect(pointLabel({ cycle: 53, hh: 0, firm: 0, laborMarket: 0, goodsMarket: 0 })).toBe('第 2 年第 1 週')
  })
})

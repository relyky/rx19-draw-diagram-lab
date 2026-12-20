import { describe, expect, it } from 'vitest'
import {
  GOODS_CHART,
  goodsChart,
  goodsLegend,
  goodsPoint,
  goodsPointAtX,
  goodsSummary,
  goodsTooltipRow,
  recordGoods,
} from './goodsTrend'
import type { GoodsPoint } from './goodsTrend'
import { DEFAULT_PARAMS, initialState } from './simulation'
import type { SimState, WeeklyValues } from './simulation'

/** 以預設初始值為底,指定某週的每週數值。 */
function simAt(cycle: number, weekly: Partial<WeeklyValues> = {}): SimState {
  const s = initialState(DEFAULT_PARAMS)
  return { ...s, cycle, weekly: { ...s.weekly, ...weekly } }
}

describe('goodsPoint', () => {
  it('取企業節點的「生產」與家戶節點的「消耗」(含腐壞)', () => {
    const p = goodsPoint(simAt(3, { goodsProduced: 640, goodsConsumed: 1050, goodsSpoiled: 50 }))
    expect(p).toEqual({ cycle: 3, produced: 640, consumed: 1050, spoiled: 50 })
  })

  it('開局兩值皆為 0', () => {
    expect(goodsPoint(initialState(DEFAULT_PARAMS))).toEqual({ cycle: 0, produced: 0, consumed: 0, spoiled: 0 })
  })
})

describe('recordGoods', () => {
  it('最多保留最近 260 週', () => {
    let h = [goodsPoint(simAt(0))]
    for (let c = 1; c <= 300; c++) h = recordGoods(h, simAt(c))
    expect(h).toHaveLength(260)
    expect(h[0].cycle).toBe(41)
    expect(h.at(-1)?.cycle).toBe(300)
  })
})

function pt(cycle: number, produced: number, consumed: number, spoiled = 0): GoodsPoint {
  return { cycle, produced, consumed, spoiled }
}

const { width, left, right, top, height, bottom } = GOODS_CHART

describe('goodsChart', () => {
  it('X 軸一開始就固定 5 年寬:第 0 週在左緣,第 259 週在右緣', () => {
    const c = goodsChart([pt(0, 0, 0)])
    expect(c.x(0)).toBe(left)
    expect(c.x(259)).toBe(width - right)
  })

  it('滿 5 年後往左捲動:最舊一週在左緣', () => {
    const h = Array.from({ length: 260 }, (_, i) => pt(i + 41, 10, 10))
    expect(goodsChart(h).x(41)).toBe(left)
    expect(goodsChart(h).x(300)).toBe(width - right)
  })

  it('單一 Y 軸從 0 開始,上限取兩條線的最大值再取整', () => {
    const c = goodsChart([pt(0, 0, 0), pt(1, 640, 1050), pt(2, 720, 980)])
    expect(c.y.domain()).toEqual([0, 1200])
    expect(c.y(0)).toBe(height - bottom)
    expect(c.y(1200)).toBe(top)
  })

  it('全為 0 時仍有高度', () => {
    const [lo, hi] = goodsChart([pt(0, 0, 0)]).y.domain()
    expect(lo).toBe(0)
    expect(hi).toBeGreaterThan(0)
  })

  it('兩條線:企業生產、家戶消耗,皆為連續實線', () => {
    const c = goodsChart([pt(0, 0, 0), pt(1, 640, 1050), pt(2, 720, 980)])
    expect(Object.keys(c.lines)).toEqual(['produced', 'consumed'])
    expect(c.lines.produced.match(/M/g)).toHaveLength(1)
    expect(c.lines.consumed.match(/M/g)).toHaveLength(1)
    // 開局兩值皆為 0:從繪圖區左下角起筆
    expect(c.lines.produced.startsWith('M52,214')).toBe(true)
    expect(c.lines.consumed.startsWith('M52,214')).toBe(true)
    expect(c.lines.produced).not.toBe(c.lines.consumed)
  })

  it('年度刻度只標在每年起點,寫「第 Y 年」', () => {
    expect(goodsChart([pt(0, 0, 0)]).yearTicks.map((t) => t.label)).toEqual(['第 1 年', '第 2 年', '第 3 年', '第 4 年', '第 5 年'])
  })
})

describe('goodsPointAtX', () => {
  const h = [pt(0, 0, 0), pt(1, 640, 1050), pt(2, 720, 980)]

  it('游標 x → 最近的一週', () => {
    expect(goodsPointAtX(h, goodsChart(h).x(1) + 0.4)?.cycle).toBe(1)
  })

  it('超出資料範圍時貼齊兩端;沒有資料為 undefined', () => {
    expect(goodsPointAtX(h, 0)?.cycle).toBe(0)
    expect(goodsPointAtX(h, width)?.cycle).toBe(2)
    expect(goodsPointAtX([], 100)).toBeUndefined()
  })
})

describe('goodsTooltipRow', () => {
  const rows = (p: GoodsPoint) => [goodsTooltipRow(p, 'produced'), goodsTooltipRow(p, 'consumed')]

  it('兩列:生產、消耗;有腐壞時在消耗後附註', () => {
    expect(rows(pt(5, 640, 1050, 50))).toEqual(['生產 640', '消耗 1050(腐壞 50)'])
  })

  it('腐壞為 0 時不寫括號', () => {
    expect(rows(pt(5, 640, 1000))).toEqual(['生產 640', '消耗 1000'])
  })

  it('死亡那週消耗只剩腐壞', () => {
    expect(rows(pt(9, 320, 80, 80))).toEqual(['生產 320', '消耗 80(腐壞 80)'])
  })
})

describe('goodsLegend / goodsSummary', () => {
  it('圖例兩項:名稱與最新一週的值', () => {
    expect(goodsLegend(pt(5, 640, 1050, 50)).map((i) => `${i.key} ${i.name} ${i.value}`)).toEqual([
      'produced 企業生產 640',
      'consumed 家戶消耗 1050',
    ])
  })

  it('沒有資料時各項為「—」', () => {
    expect(goodsLegend(undefined).map((i) => i.value)).toEqual(['—', '—'])
  })

  it('摘要依圖例順序列出', () => {
    expect(goodsSummary(pt(5, 640, 1050, 50))).toBe('企業生產 640、家戶消耗 1050')
  })
})

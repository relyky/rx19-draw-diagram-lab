import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PARAMS,
  SUSTAIN_OFF,
  SUSTAIN_RECOMMENDED,
  annualGrowth,
  annualGrowthPercent,
  foodSufficiency,
  formatTime,
  initialState,
  goodsStock,
  moneySupply,
  periodDecline,
  periodDeclinePercent,
  postedPrice,
  stepCycle,
} from './simulation'
import type { SimParams, SimState } from './simulation'

/** 行為測試用的固定參數:與預設值脫鉤,預設值調整時手算範例不受影響。 */
const P: SimParams = {
  initialPopulation: 1,
  maxStamina: 24,
  sellThreshold: 4,
  goodsPerStamina: 5,
  goodsPerLabor: 10,
  firmGoods: 10,
  // 市場牌價皆為 100,首週的賣出能整除
  goodsMarketGoods: 90,
  goodsMarketMoney: 9000,
  laborMarketLabor: 108,
  laborMarketMoney: 10800,
  ...SUSTAIN_OFF,
}

const NO_TALLY = { refillGot: 0, refillNeed: 0 }
const NO_YTD = { gdp: 0, gtv: 0, ...NO_TALLY }

/** 以預設初始值為底,覆寫部分屬性。 */
function stateWith(patch: {
  hh?: Partial<SimState['hh']>
  firm?: Partial<SimState['firm']>
  goodsMarket?: Partial<SimState['goodsMarket']>
  laborMarket?: Partial<SimState['laborMarket']>
}): SimState {
  const s = initialState(P)
  return {
    ...s,
    hh: { ...s.hh, ...patch.hh },
    firm: { ...s.firm, ...patch.firm },
    goodsMarket: { ...s.goodsMarket, ...patch.goodsMarket },
    laborMarket: { ...s.laborMarket, ...patch.laborMarket },
  }
}

describe('stepCycle', () => {
  it('第一週期:家戶出售 ceil(23/2)=12 體力、企業賣出 10 商品,皆全數成交', () => {
    const s = stepCycle(initialState(P), P)
    // 銷售:floor(9000 × 10 ÷ 100) = 900;勞動力出售:floor(10800 × 12 ÷ 120) = 1080
    expect(s.cycle).toBe(1)
    expect(s.hh).toEqual({ population: 1, stamina: 11, goods: 0, money: 1080 })
    expect(s.firm).toEqual({ goods: 0, money: 900, labor: 0 })
    expect(s.goodsMarket).toEqual({ goods: 100, money: 8100 })
    expect(s.laborMarket).toEqual({ labor: 120, money: 9720 })
  })

  it('第二週期:買入付出全部貨幣;勞動力市場先賣後買;返的東西下週期才可用', () => {
    const s = stepCycle(stepCycle(initialState(P), P), P)
    // 消費 1080 元:floor(100 × 1080 ÷ 9180) = 11 個
    // 出售 5 體力:floor(9720 × 5 ÷ 125) = 388
    // 雇用 450 元,在出售之後:floor(125 × 450 ÷ 9782) = 5 勞動力
    expect(s.hh).toEqual({ population: 1, stamina: 5, goods: 11, money: 388 })
    expect(s.firm).toEqual({ goods: 0, money: 450, labor: 5 })
    expect(s.goodsMarket).toEqual({ goods: 89, money: 9180 })
    expect(s.laborMarket).toEqual({ labor: 120, money: 9782 })
  })

  it('家戶以週期開始的商品補體力,不足一份的商品保留,補完再決定出售', () => {
    const s = stepCycle(stateWith({ hh: { stamina: 20, goods: 12 } }), P)
    // 20→19,補 floor(12/5)=2 → 21,剩 2 個商品;出售 ceil(21/2)=11,得 floor(10800 × 11 ÷ 119) = 998
    expect(s.hh).toEqual({ population: 1, stamina: 10, goods: 2, money: 998 })
  })

  it('補體力不超過最大體力', () => {
    const s = stepCycle(stateWith({ hh: { stamina: 24, goods: 50 } }), P)
    // 24→23,只補 1 → 24,扣 5 個商品;出售 12 得 1080
    expect(s.hh).toEqual({ population: 1, stamina: 12, goods: 45, money: 1080 })
  })

  it('企業把勞動力轉成商品,週期開始有勞動力時照樣雇用', () => {
    const s = stepCycle(stateWith({ firm: { goods: 0, labor: 3, money: 1000 } }), P)
    // 3 勞動力 → 30 商品;雇用 500 元,在家戶出售 12 之後:floor(120 × 500 ÷ 10220) = 5
    expect(s.firm).toEqual({ goods: 30, money: 500, labor: 5 })
    expect(s.laborMarket).toEqual({ labor: 115, money: 10220 })
  })

  it('家戶體力歸零即死亡,不再交易,貨幣與商品保留;企業照常運作', () => {
    const s = stepCycle(stateWith({ hh: { stamina: 1, goods: 7, money: 500 } }), P)
    expect(s.dead).toBe(true)
    expect(s.hh).toEqual({ population: 1, stamina: 0, goods: 7, money: 500 })
    expect(s.firm.money).toBe(900)
    expect(s.laborMarket).toEqual({ labor: 108, money: 10800 })
  })

  it('死亡後不再推進', () => {
    const dead = stepCycle(stateWith({ hh: { stamina: 1 } }), P)
    expect(stepCycle(dead, P)).toBe(dead)
  })
})

describe('stepCycle 成交紀錄', () => {
  const none = { amount: 0, qty: 0 }

  it('初始狀態沒有任何成交', () => {
    const s = initialState(P)
    expect(s.deals.goodsMarket).toEqual({ sale: none, buy: none })
    expect(s.deals.laborMarket).toEqual({ sale: none, buy: none })
  })

  it('第一週期:只有賣出成交', () => {
    const s = stepCycle(initialState(P), P)
    // 企業賣 10 商品得 900;家戶賣 12 體力得 1080;沒有消費與雇用
    expect(s.deals.goodsMarket).toEqual({ sale: { amount: 900, qty: 10 }, buy: none })
    expect(s.deals.laborMarket).toEqual({ sale: { amount: 1080, qty: 12 }, buy: none })
  })

  it('第二週期:只記本週的賣出與買入', () => {
    const s = stepCycle(stepCycle(initialState(P), P), P)
    // 商品:無銷售;消費付 1080 買 11。勞動力:出售 5 得 388;雇用付 450 買 5
    expect(s.deals.goodsMarket).toEqual({ sale: none, buy: { amount: 1080, qty: 11 } })
    expect(s.deals.laborMarket).toEqual({ sale: { amount: 388, qty: 5 }, buy: { amount: 450, qty: 5 } })
  })

  it('本週完全沒有成交時,賣出與買入皆為 0', () => {
    const s1 = stepCycle(initialState(P), P)
    // 企業沒有商品也沒有錢;家戶沒錢,體力 4→3 不高於門檻,不出售
    const idle = { ...s1, firm: { goods: 0, money: 0, labor: 0 }, hh: { ...s1.hh, stamina: 4, money: 0 } }
    const s = stepCycle(idle, P)
    expect(s.deals.goodsMarket).toEqual({ sale: none, buy: none })
    expect(s.deals.laborMarket).toEqual({ sale: none, buy: none })
  })

  it('成交金額 ÷ 成交量 帶小數', () => {
    const Q: SimParams = {
      ...P,
      firmGoods: 10000,
      goodsMarketGoods: 1000000,
      goodsMarketMoney: 10000000,
    }
    const s0 = initialState(Q)
    const s = stepCycle({ ...s0, hh: { ...s0.hh, money: 100000 } }, Q)
    // 銷售:floor(10⁷ × 10⁴ ÷ 1,010,000) = 99009;消費:floor(1,010,000 × 10⁵ ÷ 10,000,991) = 10098
    expect(s.deals.goodsMarket).toEqual({
      sale: { amount: 99009, qty: 10000 },
      buy: { amount: 100000, qty: 10098 },
    })
  })
})

describe('stepCycle 人口', () => {
  it('勞動力 = 人口 × 交易體力,全數成交', () => {
    const Q: SimParams = { ...P, initialPopulation: 100, laborMarketLabor: 1000, laborMarketMoney: 100000 }
    const s = stepCycle(initialState(Q), Q)
    // 送出 12 體力 = 1200 勞動力:floor(100000 × 1200 ÷ 2200) = 54545
    expect(s.hh).toEqual({ population: 100, stamina: 11, goods: 0, money: 54545 })
    expect(s.laborMarket).toEqual({ labor: 2200, money: 100000 - 54545 })
  })

  it.each([
    { goods: 31, stamina: 10, left: 1, money: 2527 }, // 補 floor(31/15)=2 → 21,出售 11 × 3 人:floor(10800 × 33 ÷ 141)
    { goods: 14, stamina: 9, left: 14, money: 2347 }, // 不足 15 個不補,出售 10 × 3 人:floor(10800 × 30 ÷ 138)
  ])('補 1 體力需 商品消耗比 × 人口 個商品:商品 $goods', ({ goods, stamina, left, money }) => {
    const Q: SimParams = { ...P, initialPopulation: 3 }
    const s0 = initialState(Q)
    const s = stepCycle({ ...s0, hh: { ...s0.hh, stamina: 20, goods } }, Q)
    expect(s.hh).toEqual({ population: 3, stamina, goods: left, money })
  })
})

describe('預設參數平衡', () => {
  it('家戶 3 年內不死,企業自第 3 週起每週末同時持有勞動力與商品', () => {
    let s = initialState(DEFAULT_PARAMS)
    for (let i = 0; i < 3 * 52; i++) {
      s = stepCycle(s, DEFAULT_PARAMS)
      if (s.cycle >= 3) {
        expect(s.firm.labor).toBeGreaterThan(0)
        expect(s.firm.goods).toBeGreaterThan(0)
      }
    }
    expect(s.dead).toBe(false)
  })
})

describe('initialState', () => {
  it('預設參數與規格 §3 一致', () => {
    expect(DEFAULT_PARAMS).toEqual({
      initialPopulation: 100,
      maxStamina: 24,
      sellThreshold: 3,
      goodsPerStamina: 3,
      goodsPerLabor: 8,
      firmGoods: 10000,
      goodsMarketGoods: 10000,
      goodsMarketMoney: 100000,
      laborMarketLabor: 1000,
      laborMarketMoney: 100000,
      landCapacity: 70,
      famineDieOffPercent: 0,
      fixedWorkStamina: 0,
      spoilagePercent: 0,
    })
  })

  it('初始值與規格 §3 一致', () => {
    const s = initialState(DEFAULT_PARAMS)
    expect(s.hh).toEqual({ population: 100, stamina: 24, goods: 0, money: 0 })
    expect(s.firm).toEqual({ goods: 10000, money: 0, labor: 0 })
    expect(s.goodsMarket).toEqual({ goods: 10000, money: 100000 })
    expect(s.laborMarket).toEqual({ labor: 1000, money: 100000 })
    expect(s.cycle).toBe(0)
    expect(s.dead).toBe(false)
  })

  it('企業初始商品取自參數', () => {
    expect(initialState({ ...P, firmGoods: 37 }).firm.goods).toBe(37)
  })

  it('預設商品牌價 10.0000、勞動力牌價 100.0000', () => {
    const s = initialState(DEFAULT_PARAMS)
    expect(postedPrice(s.goodsMarket.money, s.goodsMarket.goods).toFixed(4)).toBe('10.0000')
    expect(postedPrice(s.laborMarket.money, s.laborMarket.labor).toFixed(4)).toBe('100.0000')
  })
})

describe('統計', () => {
  it('GDP 累計消費金額、GTV 累計四種交易金額', () => {
    const s = stepCycle(stepCycle(initialState(P), P), P)
    // 補充需求:第 1 週 24−23=1、第 2 週 24−10=14;兩週都沒有商品可補
    expect(s.stats.current).toEqual({
      gdp: 1080,
      gtv: 900 + 1080 + 1080 + 388 + 450,
      refillGot: 0,
      refillNeed: 15,
    })
    expect(s.stats.years).toEqual([])
  })

  it('第 52 週結束時把今年歸檔並重新累計', () => {
    const current = { gdp: 7, gtv: 9, refillGot: 50, refillNeed: 49 }
    const s0 = { ...initialState(P), cycle: 51, stats: { years: [], current, period: NO_TALLY } }
    const s = stepCycle(s0, P)
    // 本週需求 1、實得 0 → 50/50 = 100%;人口 1 × 5% = 0.05 → 0
    // 本期 0/1 = 0% → 待減 0.1,不到 1 人
    expect(s.stats.years).toEqual([{ year: 1, gdp: 7, gtv: 9 + 900 + 1080, population: 1, sufficiency: 1 }])
    expect(s.stats.current).toEqual({ gdp: 0, gtv: 0, refillGot: 0, refillNeed: 0 })
    expect(s.stats.period).toEqual(NO_TALLY)
  })

  it('只保留最近 5 年', () => {
    const years = [1, 2, 3, 4, 5].map((year) => ({ year, gdp: year, gtv: year, population: 1, sufficiency: 1 }))
    const current = { gdp: 0, gtv: 0, refillGot: 0, refillNeed: 0 }
    const s0 = { ...initialState(P), cycle: 6 * 52 - 1, stats: { years, current, period: NO_TALLY } }
    const s = stepCycle(s0, P)
    expect(s.stats.years.map((y) => y.year)).toEqual([2, 3, 4, 5, 6])
  })

  it('貨幣總量為四個節點的貨幣加總', () => {
    expect(moneySupply(initialState(P))).toBe(19800)
    expect(moneySupply(stateWith({ hh: { money: 3 }, firm: { money: 4 } }))).toBe(19807)
  })

  it('商品總量為家戶、企業、商品市場的商品加總', () => {
    const s0 = initialState(P)
    expect(goodsStock(s0)).toBe(s0.firm.goods + s0.goodsMarket.goods)
    expect(goodsStock(stateWith({ hh: { goods: 3 }, firm: { goods: 4 } }))).toBe(7 + s0.goodsMarket.goods)
  })
})

describe('糧食充足率與人口增減', () => {
  it('糧食充足率 = Σ補充實得 ÷ Σ補充需求;需求為 0 時為 100%', () => {
    expect(foodSufficiency({ refillGot: 3, refillNeed: 4 })).toBe(0.75)
    expect(foodSufficiency({ refillGot: 0, refillNeed: 0 })).toBe(1)
  })

  it.each([
    [1.2, 5],
    [1, 5],
    [0.95, 4.5],
    [0.9, 4],
    [0.85, 3.5],
    [0.8, 3],
    [0.75, 1.5],
    [0.7, 0],
    [0.5, 0],
    [0, 0],
  ])('當年充足率 %f → 年增加率 %f%%', (sufficiency, pct) => {
    expect(annualGrowthPercent(sufficiency)).toBeCloseTo(pct, 10)
  })

  it.each([
    [1, 0],
    [0.6, 0],
    [0.55, 0.2],
    [0.5, 0.4],
    [0.45, 0.6],
    [0.4, 0.8],
    [0.3, 1.7],
    [0.25, 2.5],
    [0.2, 3.3],
    [0.1, 6],
    [0.05, 8],
    [0, 10],
  ])('本期充足率 %f → 每 4 週減少率 %f%%', (sufficiency, pct) => {
    expect(periodDeclinePercent(sufficiency)).toBeCloseTo(pct, 10)
  })

  it.each([
    [100, 1, 5],
    [100, 0.5, 0], // 70% 以下不增加
    [10, 1, 0], // 0.5 → 0(偶數)
    [30, 1, 2], // 1.5 → 2(偶數)
    [10, 0.8, 0], // 0.3 → 0:小人口被捨入吃掉
  ])('人口 %i、當年充足率 %f → 增加 %i 人', (population, sufficiency, change) => {
    expect(annualGrowth(population, sufficiency)).toBe(change)
  })

  it('本期減少以待減人數累計小數:100 人、50% 連續 3 期,第 3 期才扣 1 人', () => {
    const a = periodDecline(100, 0, 0.5)
    expect(a.decline).toBe(0)
    expect(a.pending).toBeCloseTo(0.4, 10)
    const b = periodDecline(100, a.pending, 0.5)
    expect(b.decline).toBe(0)
    const c = periodDecline(100, b.pending, 0.5)
    expect(c.decline).toBe(1)
    expect(c.pending).toBeCloseTo(0.2, 10)
  })

  it('本期減少不超過人口', () => {
    expect(periodDecline(1, 5, 0)).toEqual({ decline: 1, pending: 4.1 })
  })

  it('每週累計補充需求與實得,並回傳體力明細', () => {
    const s = stepCycle(stateWith({ hh: { stamina: 20, goods: 12 } }), P)
    // 20→19,需求 5、補 2 → 21;送出 11 全數成交
    expect(s.stats.current).toMatchObject({ refillGot: 2, refillNeed: 5 })
    expect(s.staminaSteps).toEqual({ decay: 1, refill: 2, sent: 11 })
  })

  it('第 52 週入帳後結算人口,年度表格記結算後的人口', () => {
    const Q: SimParams = { ...P, initialPopulation: 100 }
    const current = { gdp: 0, gtv: 0, refillGot: 100, refillNeed: 99 }
    const period = { refillGot: 3, refillNeed: 2 }
    const s = stepCycle({ ...initialState(Q), cycle: 51, stats: { years: [], current, period } }, Q)
    // 本週需求 1 → 當年 100/100 = 100% → +5%;本期 3/3 = 100% → 不減少
    expect(s.hh.population).toBe(105)
    expect(s.stats.years[0]).toMatchObject({ population: 105, sufficiency: 1 })
    expect(s.dead).toBe(false)
  })

  it('其他週不結算人口', () => {
    const Q: SimParams = { ...P, initialPopulation: 100 }
    const current = { gdp: 0, gtv: 0, refillGot: 0, refillNeed: 99 }
    const period = { refillGot: 0, refillNeed: 99 }
    const s = stepCycle({ ...initialState(Q), cycle: 50, stats: { years: [], current, period } }, Q)
    // 第 51 週:不是 4 的倍數,也不是年底
    expect(s.hh.population).toBe(100)
    expect(s.stats.period).toEqual({ refillGot: 0, refillNeed: 100 })
  })

  it('每 4 週依本期充足率結算減少,本期歸零,當年照常累計', () => {
    const Q: SimParams = { ...P, initialPopulation: 100 }
    const current = { gdp: 0, gtv: 0, refillGot: 0, refillNeed: 10 }
    const period = { refillGot: 0, refillNeed: 10 }
    const s = stepCycle({ ...initialState(Q), cycle: 3, stats: { years: [], current, period } }, Q)
    // 本週需求 1 → 本期 0/11 = 0% → 100 × 10% = 10 人
    expect(s.hh.population).toBe(90)
    expect(s.pendingDecline).toBeCloseTo(0, 10)
    expect(s.stats.period).toEqual(NO_TALLY)
    expect(s.stats.current).toMatchObject({ refillGot: 0, refillNeed: 11 })
    expect(s.dead).toBe(false)
  })

  it('待減人數跨期保留,開局為 0', () => {
    const Q: SimParams = { ...P, initialPopulation: 100 }
    expect(initialState(Q).pendingDecline).toBe(0)
    const period = { refillGot: 5, refillNeed: 9 }
    const s0 = { ...initialState(Q), cycle: 3, pendingDecline: 0.7, stats: { years: [], current: NO_YTD, period } }
    // 本期 5/10 = 50% → 0.7 + 0.4 = 1.1 → 扣 1 人,留 0.1
    const s = stepCycle(s0, Q)
    expect(s.hh.population).toBe(99)
    expect(s.pendingDecline).toBeCloseTo(0.1, 10)
    // 非結算週保留原值
    expect(stepCycle(s, Q).pendingDecline).toBeCloseTo(0.1, 10)
  })

  it('第 52 週先減後增:增加以減少後的人口計算', () => {
    const Q: SimParams = { ...P, initialPopulation: 100 }
    const current = { gdp: 0, gtv: 0, refillGot: 100, refillNeed: 99 }
    const period = { refillGot: 0, refillNeed: 0 }
    const s = stepCycle({ ...initialState(Q), cycle: 51, stats: { years: [], current, period } }, Q)
    // 本期 0/1 = 0% → 減 10 人 → 90;當年 100% → 90 × 5% = 4.5 → 4(偶數)
    expect(s.hh.population).toBe(94)
    expect(s.stats.years[0]).toMatchObject({ population: 94, sufficiency: 1 })
  })

  it('本期減少使人口歸零即死亡', () => {
    const s0 = { ...initialState(P), cycle: 3, pendingDecline: 0.95 }
    // 人口 1、本期 0/1 = 0% → 0.95 + 0.1 = 1.05 → 扣 1 人
    const s = stepCycle(s0, P)
    expect(s.hh.population).toBe(0)
    expect(s.dead).toBe(true)
  })

  it('第 52 週因體力歸零死亡時不結算人口', () => {
    const Q: SimParams = { ...P, initialPopulation: 100 }
    const s0 = initialState(Q)
    const current = { gdp: 0, gtv: 0, refillGot: 100, refillNeed: 100 }
    const period = { refillGot: 0, refillNeed: 100 }
    const s = stepCycle({ ...s0, cycle: 51, hh: { ...s0.hh, stamina: 1 }, stats: { years: [], current, period } }, Q)
    expect(s.dead).toBe(true)
    expect(s.hh.population).toBe(100)
  })
})

describe('stepCycle 交易清單', () => {
  it('列出本週期實際發起的交易', () => {
    expect(stepCycle(initialState(P), P).trades).toEqual(['sale', 'laborSale'])
    expect(stepCycle(stepCycle(initialState(P), P), P).trades).toEqual(['consume', 'laborSale', 'hire'])
  })
})

describe('formatTime', () => {
  it.each([
    [0, '第 1 年 Q1 第 1 週'],
    [13, '第 1 年 Q2 第 14 週'],
    [51, '第 1 年 Q4 第 52 週'],
    [52, '第 2 年 Q1 第 1 週'],
  ])('週期索引 %i → %s', (cycle, label) => {
    expect(formatTime(cycle)).toBe(label)
  })
})

describe('永續規則', () => {
  it('恆定乘積市場:牌價遠低於 1 時照樣成交', () => {
    // 商品市場 48 元對 119296 商品,牌價約 0.0004
    const s0 = stateWith({ hh: { money: 1000 }, firm: { goods: 0 }, goodsMarket: { goods: 119296, money: 48 } })
    const s = stepCycle(s0, P)
    // 買:floor(119296 × 1000 ÷ (48 + 1000)) = 113832
    expect(s.hh.goods).toBe(113832)
    expect(s.goodsMarket).toEqual({ goods: 119296 - 113832, money: 1048 })
  })

  it('土地承載:產出 = floor(勞動力 × 產出比 × K ÷ (K + 人口))', () => {
    const Q: SimParams = { ...P, initialPopulation: 50, landCapacity: 150 }
    const s0 = initialState(Q)
    const s = stepCycle({ ...s0, firm: { ...s0.firm, goods: 0, labor: 7 } }, Q)
    // 7 × 10 × 150 ÷ 200 = 52.5 → 52
    expect(s.firm.goods).toBe(52)
  })

  it('饑荒逐步死亡:體力歸零時人口減少 ceil(人口×%)、體力回到 1,不死亡', () => {
    const Q: SimParams = { ...P, initialPopulation: 100, famineDieOffPercent: 10 }
    const s0 = initialState(Q)
    const s = stepCycle({ ...s0, hh: { ...s0.hh, stamina: 1 } }, Q)
    expect(s.dead).toBe(false)
    expect(s.hh.population).toBe(90)
    expect(s.hh.stamina).toBe(1)
  })

  it('饑荒逐步死亡:剩 1 人時仍會死亡', () => {
    const Q: SimParams = { ...P, initialPopulation: 1, famineDieOffPercent: 10 }
    const s0 = initialState(Q)
    expect(stepCycle({ ...s0, hh: { ...s0.hh, stamina: 1 } }, Q).dead).toBe(true)
  })

  it('固定工時:每週出售固定體力,低於門檻也照常出售,至少留 1', () => {
    const Q: SimParams = { ...P, fixedWorkStamina: 8 }
    const s0 = initialState(Q)
    expect(stepCycle(s0, Q).staminaSteps.sent).toBe(8)
    // 體力 3(低於門檻 4)扣 1 後為 2,可出售 1
    expect(stepCycle({ ...s0, hh: { ...s0.hh, stamina: 3 } }, Q).staminaSteps.sent).toBe(1)
  })

  it('存貨腐壞:家戶商品每週減少 floor(商品×%)', () => {
    const Q: SimParams = { ...P, spoilagePercent: 10 }
    const s0 = stateWith({ hh: { stamina: 24, goods: 1005 } })
    // 體力 24−1=23,補 1 體力用 5 商品 → 1000,腐壞 100 → 900
    expect(stepCycle(s0, Q).hh.goods).toBe(900)
  })

  it('全部關閉時四個欄位皆為 0', () => {
    expect(SUSTAIN_OFF).toEqual({
      landCapacity: 0,
      famineDieOffPercent: 0,
      fixedWorkStamina: 0,
      spoilagePercent: 0,
    })
  })

  it('建議值:預設參數下人口 100 年後仍在,且最後 50 年都在 170 到 220 人之間', () => {
    const Q: SimParams = { ...DEFAULT_PARAMS, ...SUSTAIN_RECOMMENDED }
    let s = initialState(Q)
    const pops: number[] = []
    for (let y = 1; y <= 100; y++) {
      for (let w = 0; w < 52; w++) s = stepCycle(s, Q)
      pops.push(s.hh.population)
    }
    expect(s.dead).toBe(false)
    const tail = pops.slice(50)
    expect(Math.min(...tail)).toBeGreaterThanOrEqual(170)
    expect(Math.max(...tail)).toBeLessThanOrEqual(220)
  })
})

describe('stepCycle 商品消耗數與商品生產數', () => {
  it('初始狀態皆為 0', () => {
    expect(initialState(P).weekly).toEqual({ goodsConsumed: 0, goodsProduced: 0, staminaAfterRefill: 0 })
  })

  it('補充後體力:補充之後、送出出售之前的每人體力', () => {
    // 體力 24−1=23,補 1 → 24,之後才送出
    const s = stepCycle(stateWith({ hh: { stamina: 24, goods: 1005 } }), P)
    expect(s.weekly.staminaAfterRefill).toBe(24)
    expect(s.hh.stamina).toBeLessThan(24)
  })

  it('補充後體力:沒有商品時為自然消耗後的體力', () => {
    const s = stepCycle(stateWith({ hh: { stamina: 10, goods: 0 } }), P)
    expect(s.weekly.staminaAfterRefill).toBe(9)
  })

  it('補充後體力:死亡那週為 0', () => {
    const s = stepCycle(stateWith({ hh: { stamina: 1, goods: 0 } }), P)
    expect(s.dead).toBe(true)
    expect(s.weekly.staminaAfterRefill).toBe(0)
  })

  it('商品消耗數:沒開腐壞時只算補體力吃掉的商品', () => {
    // 體力 24−1=23,補 1 體力用 5 商品
    const s = stepCycle(stateWith({ hh: { stamina: 24, goods: 1005 } }), P)
    expect(s.weekly.goodsConsumed).toBe(5)
  })

  it('商品消耗數:補體力吃掉的加上腐壞損耗的', () => {
    const Q: SimParams = { ...P, spoilagePercent: 10 }
    // 補體力 5,剩 1000 腐壞 100
    const s = stepCycle(stateWith({ hh: { stamina: 24, goods: 1005 } }), Q)
    expect(s.weekly.goodsConsumed).toBe(105)
  })

  it('商品生產數:勞動力 × 勞動力產出比', () => {
    // 上週的 10 商品本週全數賣出
    const s = stepCycle(stateWith({ firm: { goods: 10, labor: 7 } }), P)
    expect(s.weekly.goodsProduced).toBe(70)
    expect(s.firm.goods).toBe(70)
  })

  it('商品生產數:啟用土地承載時套用遞減', () => {
    const Q: SimParams = { ...P, initialPopulation: 50, landCapacity: 150 }
    const s0 = initialState(Q)
    const s = stepCycle({ ...s0, firm: { ...s0.firm, goods: 0, labor: 7 } }, Q)
    // 7 × 10 × 150 ÷ 200 = 52.5 → 52
    expect(s.weekly.goodsProduced).toBe(52)
  })
})

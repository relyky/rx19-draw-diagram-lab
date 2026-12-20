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
  latestYearSufficiency,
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
  fixedWorkStamina: 12,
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
  it('第一週期:家戶出售 min(固定工時 12, 23 − 門檻 4)=12 體力、企業賣出 10 商品,皆全數成交', () => {
    const s = stepCycle(initialState(P), P)
    // 銷售:floor(9000 × 10 ÷ 100) = 900;勞動力出售:floor(10800 × 12 ÷ 120) = 1080
    expect(s.cycle).toBe(1)
    expect(s.hh).toEqual({ population: 1, stamina: 11, goods: 0, money: 1080 })
    expect(s.firm).toEqual({ goods: 0, money: 900, labor: 0 })
    expect(s.goodsMarket).toEqual({ goods: 100, money: 8100 })
    expect(s.laborMarket).toEqual({ labor: 120, money: 9720 })
  })

  it('第二週期:買入只付剛好的金額並找零;勞動力市場先賣後買;返的東西下週期才可用', () => {
    const s = stepCycle(stepCycle(initialState(P), P), P)
    // 消費 1080 元:floor(100 × 1080 ÷ 9180) = 11 個,付 round(8100 × 11 ÷ 89 = 1001.12) = 1001,找零 79
    // 體力 11→10,出售 min(12, 10 − 4) = 6 體力:round(9720 × 6 ÷ 126 = 462.86) = 463
    // 雇用 450 元,在出售之後:floor(126 × 450 ÷ 9707) = 5 勞動力,付 round(9257 × 5 ÷ 121 = 382.52) = 383,找零 67
    expect(s.hh).toEqual({ population: 1, stamina: 4, goods: 11, money: 463 + 79 })
    expect(s.firm).toEqual({ goods: 0, money: 450 + 67, labor: 5 })
    expect(s.goodsMarket).toEqual({ goods: 89, money: 9101 })
    expect(s.laborMarket).toEqual({ labor: 121, money: 9640 })
  })

  it('家戶以週期開始的商品補體力,不足一份的商品保留,補完再決定出售', () => {
    const s = stepCycle(stateWith({ hh: { stamina: 20, goods: 12 } }), P)
    // 20→19,補 floor(12/5)=2 → 21,剩 2 個商品;出售 min(12, 21 − 4) = 12,得 round(10800 × 12 ÷ 120) = 1080
    expect(s.hh).toEqual({ population: 1, stamina: 9, goods: 2, money: 1080 })
  })

  it('補體力不超過最大體力', () => {
    const s = stepCycle(stateWith({ hh: { stamina: 24, goods: 50 } }), P)
    // 24→23,只補 1 → 24,扣 5 個商品;出售 12 得 1080
    expect(s.hh).toEqual({ population: 1, stamina: 12, goods: 45, money: 1080 })
  })

  it('企業把勞動力轉成商品,週期開始有勞動力時照樣雇用', () => {
    const s = stepCycle(stateWith({ firm: { goods: 0, labor: 3, money: 1000 } }), P)
    // 3 勞動力 → 30 商品;雇用 500 元,在家戶出售 12 之後:floor(120 × 500 ÷ 10220) = 5,
    // 付 round(9720 × 5 ÷ 115 = 422.6) = 423,找零 77
    expect(s.firm).toEqual({ goods: 30, money: 500 + 77, labor: 5 })
    expect(s.laborMarket).toEqual({ labor: 115, money: 10143 })
  })

  it('人口 1 時體力歸零即全數死亡,不再交易,貨幣與商品保留;企業照常運作', () => {
    const s = stepCycle(stateWith({ hh: { stamina: 1, goods: 7, money: 500 } }), P)
    expect(s.dead).toBe(true)
    expect(s.hh).toEqual({ population: 0, stamina: 0, goods: 7, money: 500 })
    expect(s.firm.money).toBe(900)
    expect(s.laborMarket).toEqual({ labor: 108, money: 10800 })
  })

  it.each([
    // [週期開始體力, 補後體力, 出售, 留下]
    [24, 23, 8, 15], // 超過門檻很多:賣滿固定工時 8
    [7, 6, 2, 4], // 補後 6、門檻 4:只賣超過門檻的 2
    [5, 4, 0, 4], // 補後 4 不大於門檻 4:不出售
  ])('固定工時 8、門檻 4:體力 %i 補後 %i → 出售 %i,留 %i', (start, _after, sent, left) => {
    const Q: SimParams = { ...P, fixedWorkStamina: 8 }
    const s = stepCycle(stateWith({ hh: { stamina: start, goods: 0 } }), Q)
    expect(s.staminaSteps.sent).toBe(sent)
    expect(s.hh.stamina).toBe(left)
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
    // 商品:無銷售;消費買 11 付 1001。勞動力:出售 6 得 463;雇用買 5 付 383
    expect(s.deals.goodsMarket).toEqual({ sale: none, buy: { amount: 1001, qty: 11 } })
    expect(s.deals.laborMarket).toEqual({ sale: { amount: 463, qty: 6 }, buy: { amount: 383, qty: 5 } })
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
    // 銷售:round(10⁷ × 10⁴ ÷ 1,010,000 = 99009.9) = 99010
    // 消費:floor(1,010,000 × 10⁵ ÷ 10,000,990) = 10099,付 round(9,900,990 × 10099 ÷ 999,901 = 99999.998) = 100000
    expect(s.deals.goodsMarket).toEqual({
      sale: { amount: 99010, qty: 10000 },
      buy: { amount: 100000, qty: 10099 },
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
    { goods: 31, stamina: 9, left: 1, money: 2700 }, // 補 floor(31/15)=2 → 21,出售 12 × 3 人:round(10800 × 36 ÷ 144) = 2700
    { goods: 14, stamina: 7, left: 14, money: 2700 }, // 不足 15 個不補,19 出售 12 × 3 人:2700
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

  // 掃參數:人口減少要快到在體力歸零前收斂。實測末 50 年人口:預設 92–103、K 50 為 66–75、K 150 為 198–224
  it.each([
    ['預設(土地承載 K 70)', DEFAULT_PARAMS, 80, 115],
    ['土地承載 K 50', { ...DEFAULT_PARAMS, landCapacity: 50 }, 55, 90],
    ['土地承載 K 150', { ...DEFAULT_PARAMS, landCapacity: 150 }, 180, 245],
  ] as const)('%s:100 年內不死、體力不曾歸零,末 50 年人口在 %i 到 %i 之間', (_, params, lo, hi) => {
    let s = initialState(params)
    const pops: number[] = []
    let famineDeaths = 0
    for (let y = 1; y <= 100; y++) {
      for (let w = 0; w < 52; w++) {
        s = stepCycle(s, params)
        famineDeaths += s.weekly.famineDeaths
      }
      pops.push(s.hh.population)
    }
    expect(s.dead).toBe(false)
    expect(famineDeaths).toBe(0)
    const tail = pops.slice(50)
    expect(Math.min(...tail)).toBeGreaterThanOrEqual(lo)
    expect(Math.max(...tail)).toBeLessThanOrEqual(hi)
  })
})

describe('initialState', () => {
  it('預設參數與規格 §3 一致', () => {
    expect(DEFAULT_PARAMS).toEqual({
      initialPopulation: 100,
      maxStamina: 24,
      sellThreshold: 3,
      fixedWorkStamina: 8,
      goodsPerStamina: 3,
      goodsPerLabor: 8,
      firmGoods: 10000,
      goodsMarketGoods: 10000,
      goodsMarketMoney: 100000,
      laborMarketLabor: 1000,
      laborMarketMoney: 100000,
      landCapacity: 70,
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
      gdp: 1001,
      gtv: 900 + 1080 + 1001 + 463 + 383,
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
    // 本期保留剛結算的累計,下一期第 1 週才重新起算
    expect(s.stats.period).toEqual({ refillGot: 0, refillNeed: 1 })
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
    [0.55, 2.5],
    [0.5, 5],
    [0.45, 7.5],
    [0.4, 10],
    [0.3, 20],
    [0.25, 27.5],
    [0.2, 35],
    [0.1, 55],
    [0.05, 65],
    [0, 75],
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

  it('本期減少以待減人數累計小數:10 人、50% 連續 2 期,第 2 期才扣 1 人', () => {
    // 每期 10 × 5% = 0.5
    const a = periodDecline(10, 0, 0.5)
    expect(a.decline).toBe(0)
    expect(a.pending).toBeCloseTo(0.5, 10)
    const b = periodDecline(10, a.pending, 0.5)
    expect(b.decline).toBe(1)
    expect(b.pending).toBeCloseTo(0, 10)
  })

  it('本期減少不超過人口', () => {
    expect(periodDecline(1, 5, 0)).toEqual({ decline: 1, pending: 4.75 })
  })

  it('每週累計補充需求與實得,並回傳體力明細', () => {
    const s = stepCycle(stateWith({ hh: { stamina: 20, goods: 12 } }), P)
    // 20→19,需求 5、補 2 → 21;送出 12 全數成交
    expect(s.stats.current).toMatchObject({ refillGot: 2, refillNeed: 5 })
    expect(s.staminaSteps).toEqual({ decay: 1, refill: 2, sent: 12 })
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

  it('結算週的下一週,本期從這一週重新累計', () => {
    const Q: SimParams = { ...P, initialPopulation: 100 }
    const current = { gdp: 0, gtv: 0, refillGot: 0, refillNeed: 11 }
    const period = { refillGot: 0, refillNeed: 11 }
    const s = stepCycle({ ...initialState(Q), cycle: 4, stats: { years: [], current, period } }, Q)
    // 第 5 週是新一期的第 1 週:只算本週需求 1
    expect(s.stats.period).toEqual({ refillGot: 0, refillNeed: 1 })
  })

  it.each([
    ['年中:今年累計中', 30, { refillGot: 1, refillNeed: 4 }, 0.25],
    ['第 52 週結算後:剛歸檔那一年', 52, { refillGot: 0, refillNeed: 0 }, 0.8],
  ])('目前今年糧食充足率,%s', (_, cycle, tally, expected) => {
    const years = [{ year: 1, gdp: 0, gtv: 0, population: 1, sufficiency: 0.8 }]
    const s = { ...initialState(P), cycle, stats: { years, current: { gdp: 0, gtv: 0, ...tally }, period: NO_TALLY } }
    expect(latestYearSufficiency(s)).toBe(expected)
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

  it('每 4 週依本期充足率結算減少,本期保留剛結算的累計,當年照常累計', () => {
    const Q: SimParams = { ...P, initialPopulation: 100 }
    const current = { gdp: 0, gtv: 0, refillGot: 0, refillNeed: 10 }
    const period = { refillGot: 0, refillNeed: 10 }
    const s = stepCycle({ ...initialState(Q), cycle: 3, stats: { years: [], current, period } }, Q)
    // 本週需求 1 → 本期 0/11 = 0% → 100 × 75% = 75 人
    expect(s.hh.population).toBe(25)
    expect(s.pendingDecline).toBeCloseTo(0, 10)
    expect(s.stats.period).toEqual({ refillGot: 0, refillNeed: 11 })
    expect(s.stats.current).toMatchObject({ refillGot: 0, refillNeed: 11 })
    expect(s.dead).toBe(false)
  })

  it('待減人數跨期保留,開局為 0', () => {
    const Q: SimParams = { ...P, initialPopulation: 100 }
    expect(initialState(Q).pendingDecline).toBe(0)
    const period = { refillGot: 5, refillNeed: 9 }
    const s0 = { ...initialState(Q), cycle: 3, pendingDecline: 0.7, stats: { years: [], current: NO_YTD, period } }
    // 本期 5/10 = 50% → 0.7 + 100 × 5% = 5.7 → 扣 5 人,留 0.7
    const s = stepCycle(s0, Q)
    expect(s.hh.population).toBe(95)
    expect(s.pendingDecline).toBeCloseTo(0.7, 10)
    // 非結算週保留原值
    expect(stepCycle(s, Q).pendingDecline).toBeCloseTo(0.7, 10)
  })

  it('第 52 週先減後增:增加以減少後的人口計算', () => {
    const Q: SimParams = { ...P, initialPopulation: 100 }
    const current = { gdp: 0, gtv: 0, refillGot: 100, refillNeed: 99 }
    const period = { refillGot: 0, refillNeed: 0 }
    const s = stepCycle({ ...initialState(Q), cycle: 51, stats: { years: [], current, period } }, Q)
    // 本期 0/1 = 0% → 減 75 人 → 25;當年 100% → 25 × 5% = 1.25 → 1
    expect(s.hh.population).toBe(26)
    expect(s.stats.years[0]).toMatchObject({ population: 26, sufficiency: 1 })
  })

  it('本期減少使人口歸零即死亡', () => {
    const s0 = { ...initialState(P), cycle: 3, pendingDecline: 0.95 }
    // 人口 1、本期 0/1 = 0% → 0.95 + 0.75 = 1.7 → 扣 1 人
    const s = stepCycle(s0, P)
    expect(s.hh.population).toBe(0)
    expect(s.dead).toBe(true)
  })

  it('第 52 週因體力歸零死亡時不結算人口', () => {
    const s0 = initialState(P)
    const current = { gdp: 0, gtv: 0, refillGot: 100, refillNeed: 100 }
    const period = { refillGot: 0, refillNeed: 100 }
    // 人口 1:體力歸零死 1 人 → 0,不再結算減少與增加
    const s = stepCycle({ ...s0, cycle: 51, hh: { ...s0.hh, stamina: 1 }, stats: { years: [], current, period } }, P)
    expect(s.dead).toBe(true)
    expect(s.hh.population).toBe(0)
    expect(s.weekly.famineDeaths).toBe(1)
  })

  it('體力歸零:人口減少 25%(無條件捨去,至少 1 人),倖存者體力重設為 1,本週照常補充與交易', () => {
    // 人口 100 → 死 25 → 75;體力 1 → 0 → 重設 1;每份 5 × 75 = 375 個商品,1000 個補 2 → 3
    const s = stepCycle(stateWith({ hh: { population: 100, stamina: 1, goods: 1000 } }), P)
    expect(s.dead).toBe(false)
    expect(s.hh.population).toBe(75)
    expect(s.weekly).toMatchObject({ famineDeaths: 25, staminaAfterRefill: 3, refillGot: 2, refillNeed: 23 })
    // 補後 3 不大於賣體力門檻 4,不出售
    expect(s.hh.stamina).toBe(3)
    expect(s.hh.goods).toBe(1000 - 750)
  })

  it('體力歸零:人口 3 人時至少死 1 人', () => {
    const s = stepCycle(stateWith({ hh: { population: 3, stamina: 1 } }), P)
    expect(s.weekly.famineDeaths).toBe(1)
    expect(s.hh.population).toBe(2)
    expect(s.dead).toBe(false)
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

  it('存貨腐壞:家戶商品每週減少 floor(商品×%)', () => {
    const Q: SimParams = { ...P, spoilagePercent: 10 }
    const s0 = stateWith({ hh: { stamina: 24, goods: 1005 } })
    // 體力 24−1=23,補 1 體力用 5 商品 → 1000,腐壞 100 → 900
    expect(stepCycle(s0, Q).hh.goods).toBe(900)
  })

  it('全部關閉時兩個欄位皆為 0', () => {
    expect(SUSTAIN_OFF).toEqual({ landCapacity: 0, spoilagePercent: 0 })
  })

  it('建議值:土地承載 150、存貨腐壞 10', () => {
    expect(SUSTAIN_RECOMMENDED).toEqual({ landCapacity: 150, spoilagePercent: 10 })
  })

  it('建議值:預設參數下人口 100 年後仍在,且最後 50 年都在 185 到 225 人之間(實測 198～212)', () => {
    const Q: SimParams = { ...DEFAULT_PARAMS, ...SUSTAIN_RECOMMENDED }
    let s = initialState(Q)
    const pops: number[] = []
    for (let y = 1; y <= 100; y++) {
      for (let w = 0; w < 52; w++) s = stepCycle(s, Q)
      pops.push(s.hh.population)
    }
    expect(s.dead).toBe(false)
    const tail = pops.slice(50)
    expect(Math.min(...tail)).toBeGreaterThanOrEqual(185)
    expect(Math.max(...tail)).toBeLessThanOrEqual(225)
  })
})

describe('stepCycle 商品消耗數與商品生產數', () => {
  it('初始狀態皆為 0', () => {
    expect(initialState(P).weekly).toEqual({
      goodsConsumed: 0,
      goodsSpoiled: 0,
      goodsProduced: 0,
      staminaAfterRefill: 0,
      refillGot: 0,
      refillNeed: 0,
      famineDeaths: 0,
    })
  })

  it('補充實得與補充需求:本週補到的體力與補滿所需的體力', () => {
    // 體力 10−1=9,需求 24−9=15;商品 12 只夠補 2(每體力 5 商品)
    const s = stepCycle(stateWith({ hh: { stamina: 10, goods: 12 } }), P)
    expect(s.weekly.refillGot).toBe(2)
    expect(s.weekly.refillNeed).toBe(15)
  })

  it('補充實得與補充需求:死亡那週皆為 0', () => {
    const s = stepCycle(stateWith({ hh: { stamina: 1, goods: 100 } }), P)
    expect(s.dead).toBe(true)
    expect(s.weekly.refillGot).toBe(0)
    expect(s.weekly.refillNeed).toBe(0)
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

  it('商品腐壞數:存貨因腐壞而損失的商品;商品消耗數 = 補體力消耗 + 商品腐壞數', () => {
    const Q: SimParams = { ...P, spoilagePercent: 10 }
    // 補體力 5,剩 1000 腐壞 100
    const s = stepCycle(stateWith({ hh: { stamina: 24, goods: 1005 } }), Q)
    expect(s.weekly.goodsSpoiled).toBe(100)
    expect(s.weekly.goodsConsumed).toBe(5 + 100)
  })

  it('商品腐壞數:沒開腐壞時為 0', () => {
    const s = stepCycle(stateWith({ hh: { stamina: 24, goods: 1005 } }), P)
    expect(s.weekly.goodsSpoiled).toBe(0)
  })

  it('商品腐壞數:死亡那週沒有補體力,消耗只剩腐壞', () => {
    const Q: SimParams = { ...P, spoilagePercent: 10 }
    const s = stepCycle(stateWith({ hh: { stamina: 1, goods: 1000 } }), Q)
    expect(s.dead).toBe(true)
    expect(s.weekly.goodsSpoiled).toBe(100)
    expect(s.weekly.goodsConsumed).toBe(100)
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

describe('恆定乘積市場的取整', () => {
  it('買入:成交量無條件捨去,金額只收剛好的銀行家捨入值,其餘找零', () => {
    // 商品市場 10000 個、100000 元;家戶帶 1050 元
    // 成交量 floor(10000 × 1050 ÷ 101050 = 103.9) = 103;金額 round(100000 × 103 ÷ 9897 = 1040.72) = 1041
    const s0 = stateWith({ hh: { money: 1050 }, firm: { goods: 0 }, goodsMarket: { goods: 10000, money: 100000 } })
    const s = stepCycle(s0, P)
    expect(s.deals.goodsMarket.buy).toEqual({ amount: 1041, qty: 103 })
    expect(s.goodsMarket).toEqual({ goods: 10000 - 103, money: 100000 + 1041 })
  })

  it('買入:極低價時至少付 1', () => {
    // 商品市場 10000 個、1000 元(牌價 0.1);帶 1 元買到 floor(10000 × 1 ÷ 1001) = 9 個,精確金額 0.9 → 至少 1
    const s0 = stateWith({ hh: { money: 1 }, firm: { goods: 0 }, goodsMarket: { goods: 10000, money: 1000 } })
    expect(stepCycle(s0, P).deals.goodsMarket.buy).toEqual({ amount: 1, qty: 9 })
  })

  it('長期不漂移:建議值下第 50 到 100 年商品牌價變動不到 2%', () => {
    const Q: SimParams = { ...DEFAULT_PARAMS, ...SUSTAIN_RECOMMENDED }
    let s = initialState(Q)
    let at50 = 0
    for (let y = 1; y <= 100; y++) {
      for (let w = 0; w < 52; w++) s = stepCycle(s, Q)
      if (y === 50) at50 = postedPrice(s.goodsMarket.money, s.goodsMarket.goods)
    }
    expect(s.dead).toBe(false)
    const at100 = postedPrice(s.goodsMarket.money, s.goodsMarket.goods)
    expect(Math.abs(at100 - at50) / at50).toBeLessThan(0.02)
  })
})

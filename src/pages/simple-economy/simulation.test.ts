import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PARAMS,
  SUSTAIN_OFF,
  SUSTAIN_RECOMMENDED,
  foodSufficiency,
  formatTime,
  growthRatePercent,
  initialState,
  moneySupply,
  populationChange,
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
  goodsMarketGoods: 100,
  goodsMarketMoney: 10000,
  laborMarketLabor: 100,
  laborMarketMoney: 10000,
  ...SUSTAIN_OFF,
}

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
  it('第一週期:家戶出售 ceil(23/2)=12 體力、企業賣出 10 商品,皆以 100 成交', () => {
    const s = stepCycle(initialState(P), P)
    expect(s.cycle).toBe(1)
    expect(s.hh).toEqual({ population: 1, stamina: 11, goods: 0, money: 1200 })
    expect(s.firm).toEqual({ goods: 0, money: 1000, labor: 0 })
    expect(s.goodsMarket).toEqual({ goods: 110, money: 9000 })
    expect(s.laborMarket).toEqual({ labor: 112, money: 8800 })
  })

  it('第二週期:消費與雇用找零;勞動力市場先賣後買;返的東西下週期才可用', () => {
    const s = stepCycle(stepCycle(initialState(P), P), P)
    // 消費 1200 元,成交價 round(9000/110=81.82)=82,買 14 個付 1148,找零 52
    // 出售 5 體力,成交價 round(8800/112=78.57)=79,得 395
    // 雇用 500 元,在出售之後:成交價 round(8405/117=71.84)=72,買 6 付 432,找零 68
    expect(s.hh).toEqual({ population: 1, stamina: 5, goods: 14, money: 52 + 395 })
    expect(s.firm).toEqual({ goods: 0, money: 500 + 68, labor: 6 })
    expect(s.goodsMarket).toEqual({ goods: 96, money: 10148 })
    expect(s.laborMarket).toEqual({ labor: 111, money: 8837 })
  })

  it('家戶以週期開始的商品補體力,不足一份的商品保留,補完再決定出售', () => {
    const s = stepCycle(stateWith({ hh: { stamina: 20, goods: 12 } }), P)
    // 20→19,補 floor(12/5)=2 → 21,剩 2 個商品;出售 ceil(21/2)=11
    expect(s.hh).toEqual({ population: 1, stamina: 10, goods: 2, money: 1100 })
  })

  it('補體力不超過最大體力', () => {
    const s = stepCycle(stateWith({ hh: { stamina: 24, goods: 50 } }), P)
    // 24→23,只補 1 → 24,扣 5 個商品;出售 12
    expect(s.hh).toEqual({ population: 1, stamina: 12, goods: 45, money: 1200 })
  })

  it('企業把勞動力轉成商品,週期開始有勞動力時照樣雇用', () => {
    const s = stepCycle(stateWith({ firm: { goods: 0, labor: 3, money: 1000 } }), P)
    // 3 勞動力 → 30 商品;雇用 500 元,在家戶出售 12 之後:成交價 round(8800/112=78.57)=79,買 6 付 474,找零 26
    expect(s.firm).toEqual({ goods: 30, money: 500 + 26, labor: 6 })
    expect(s.laborMarket).toEqual({ labor: 112 - 6, money: 8800 + 474 })
  })

  it('家戶體力歸零即死亡,不再交易,貨幣與商品保留;企業照常運作', () => {
    const s = stepCycle(stateWith({ hh: { stamina: 1, goods: 7, money: 500 } }), P)
    expect(s.dead).toBe(true)
    expect(s.hh).toEqual({ population: 1, stamina: 0, goods: 7, money: 500 })
    expect(s.firm.money).toBe(1000)
    expect(s.laborMarket).toEqual({ labor: 100, money: 10000 })
  })

  it.each([
    { money: 820, goods: 8, price: 102 }, // 102.5 → 102(偶數)
    { money: 1035, goods: 10, price: 104 }, // 103.5 → 104(偶數)
    { money: 1037, goods: 10, price: 104 }, // 103.7 → 104
  ])('成交價以銀行家捨入:$money / $goods → $price', ({ money, goods, price }) => {
    const s = stepCycle(stateWith({ firm: { goods: 1 }, goodsMarket: { money, goods } }), P)
    expect(s.firm.money).toBe(price)
  })

  it('市場貨幣不足時未賣出的體力退回家戶', () => {
    const s = stepCycle(stateWith({ laborMarket: { labor: 10, money: 300 } }), P)
    // 送出 12 體力,成交價 30,市場只付得起 10 單位,退回 2
    expect(s.hh).toEqual({ population: 1, stamina: 13, goods: 0, money: 300 })
    expect(s.laborMarket).toEqual({ labor: 20, money: 0 })
  })

  it('成交價捨入為 0 時不成交,全數退回', () => {
    const s = stepCycle(stateWith({ goodsMarket: { goods: 1000, money: 10 } }), P)
    expect(s.firm).toEqual({ goods: 10, money: 0, labor: 0 })
    expect(s.goodsMarket).toEqual({ goods: 1000, money: 10 })
  })

  it('市場貨物為 0 時牌價無意義,不成交', () => {
    const s = stepCycle(stateWith({ goodsMarket: { goods: 0, money: 0 } }), P)
    expect(s.firm).toEqual({ goods: 10, money: 0, labor: 0 })
    expect(s.goodsMarket).toEqual({ goods: 0, money: 0 })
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
    expect(s.deals.goodsMarket).toEqual({ sale: none, buy: none, last: null, prior: null })
    expect(s.deals.laborMarket).toEqual({ sale: none, buy: none, last: null, prior: null })
  })

  it('第一週期:只有賣出成交,最後一次成交為賣出', () => {
    const s = stepCycle(initialState(P), P)
    // 企業賣 10 商品 @100;家戶賣 12 體力 @100;沒有消費與雇用
    expect(s.deals.goodsMarket).toEqual({ sale: { amount: 1000, qty: 10 }, buy: none, last: { amount: 1000, qty: 10 }, prior: null })
    expect(s.deals.laborMarket).toEqual({ sale: { amount: 1200, qty: 12 }, buy: none, last: { amount: 1200, qty: 12 }, prior: null })
  })

  it('第二週期:最後一次成交為買入;本週無賣出時,前一次沿用上週的成交', () => {
    const s = stepCycle(stepCycle(initialState(P), P), P)
    // 商品:無銷售;消費買 14 付 1148。勞動力:出售 5 得 395;雇用買 6 付 432
    expect(s.deals.goodsMarket).toEqual({
      sale: none,
      buy: { amount: 1148, qty: 14 },
      last: { amount: 1148, qty: 14 },
      prior: { amount: 1000, qty: 10 },
    })
    expect(s.deals.laborMarket).toEqual({
      sale: { amount: 395, qty: 5 },
      buy: { amount: 432, qty: 6 },
      last: { amount: 432, qty: 6 },
      prior: { amount: 395, qty: 5 },
    })
  })

  it('本週完全沒有成交時,沿用之前的最後一次成交', () => {
    const s1 = stepCycle(initialState(P), P)
    const frozen = { ...s1, goodsMarket: { goods: 1000, money: 10 }, firm: { ...s1.firm, goods: 10 }, hh: { ...s1.hh, money: 0 } }
    const s = stepCycle(frozen, P)
    // 成交價捨入為 0,銷售送出但不成交;家戶沒錢不消費
    expect(s.deals.goodsMarket).toEqual({ sale: none, buy: none, last: { amount: 1000, qty: 10 }, prior: null })
  })

  it('恆定乘積市場:成交金額 ÷ 成交量 帶小數', () => {
    const Q: SimParams = {
      ...P,
      constantProductMarket: 1,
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
      last: { amount: 100000, qty: 10098 },
      prior: { amount: 99009, qty: 10000 },
    })
  })
})

describe('stepCycle 人口', () => {
  it('勞動力 = 人口 × 交易體力,按人口整除成交,未賣出的體力退回', () => {
    const Q: SimParams = { ...P, initialPopulation: 100, laborMarketLabor: 1000, laborMarketMoney: 100000 }
    const s = stepCycle(initialState(Q), Q)
    // 送出 12 體力 = 1200 勞動力;成交價 100,市場付得起 1000 → 成交 10 份(1000 勞動力),退回 2 體力
    expect(s.hh).toEqual({ population: 100, stamina: 13, goods: 0, money: 100000 })
    expect(s.laborMarket).toEqual({ labor: 2000, money: 0 })
  })

  it('不足一份人口時整份不成交', () => {
    const Q: SimParams = { ...P, initialPopulation: 100, laborMarketLabor: 10, laborMarketMoney: 999 }
    const s = stepCycle(initialState(Q), Q)
    // 成交價 round(99.9)=100,市場只付得起 9 勞動力,不足 100 → 0 份
    expect(s.hh).toEqual({ population: 100, stamina: 23, goods: 0, money: 0 })
    expect(s.laborMarket).toEqual({ labor: 10, money: 999 })
  })

  it.each([
    { goods: 31, stamina: 10, left: 1, money: 3300 }, // 補 floor(31/15)=2 → 21,出售 11 份 × 3 人
    { goods: 14, stamina: 9, left: 14, money: 3000 }, // 不足 15 個不補,出售 10 份 × 3 人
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
      constantProductMarket: 1,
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
      gdp: 1148,
      gtv: 1000 + 1200 + 1148 + 395 + 432,
      refillGot: 0,
      refillNeed: 15,
    })
    expect(s.stats.years).toEqual([])
  })

  it('第 52 週結束時把今年歸檔並重新累計', () => {
    const current = { gdp: 7, gtv: 9, refillGot: 50, refillNeed: 49 }
    const s0 = { ...initialState(P), cycle: 51, stats: { years: [], current } }
    const s = stepCycle(s0, P)
    // 本週需求 1、實得 0 → 50/50 = 100%;人口 1 × 5% = 0.05 → 0
    expect(s.stats.years).toEqual([{ year: 1, gdp: 7, gtv: 9 + 1000 + 1200, population: 1, sufficiency: 1 }])
    expect(s.stats.current).toEqual({ gdp: 0, gtv: 0, refillGot: 0, refillNeed: 0 })
  })

  it('只保留最近 5 年', () => {
    const years = [1, 2, 3, 4, 5].map((year) => ({ year, gdp: year, gtv: year, population: 1, sufficiency: 1 }))
    const current = { gdp: 0, gtv: 0, refillGot: 0, refillNeed: 0 }
    const s0 = { ...initialState(P), cycle: 6 * 52 - 1, stats: { years, current } }
    const s = stepCycle(s0, P)
    expect(s.stats.years.map((y) => y.year)).toEqual([2, 3, 4, 5, 6])
  })

  it('貨幣總量為四個節點的貨幣加總', () => {
    expect(moneySupply(initialState(P))).toBe(20000)
    expect(moneySupply(stateWith({ hh: { money: 3 }, firm: { money: 4 } }))).toBe(20007)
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
    [0.65, 0],
    [0.6, 0],
    [0.55, -1.5],
    [0.5, -3],
    [0.45, -4.5],
    [0.4, -6],
    [0.35, -8],
    [0.3, -10],
    [0.1, -10],
  ])('充足率 %f → 年增減率 %f%%', (sufficiency, pct) => {
    expect(growthRatePercent(sufficiency)).toBeCloseTo(pct, 10)
  })

  it.each([
    [100, 1, 5],
    [100, 0.5, -3],
    [100, 0.2, -10],
    [10, 1, 0], // 0.5 → 0(偶數)
    [30, 1, 2], // 1.5 → 2(偶數)
    [10, 0.8, 0], // 0.3 → 0:小人口被捨入吃掉
  ])('人口 %i、充足率 %f → 增減 %i 人', (population, sufficiency, change) => {
    expect(populationChange(population, sufficiency)).toBe(change)
  })

  it('每週累計補充需求與實得,並回傳體力明細', () => {
    const s = stepCycle(stateWith({ hh: { stamina: 20, goods: 12 } }), P)
    // 20→19,需求 5、補 2 → 21;送出 11 全數成交
    expect(s.stats.current).toMatchObject({ refillGot: 2, refillNeed: 5 })
    expect(s.staminaSteps).toEqual({ decay: 1, refill: 2, sent: 11, returned: 0 })
  })

  it('體力明細記下未賣出退回的體力', () => {
    const s = stepCycle(stateWith({ laborMarket: { labor: 10, money: 300 } }), P)
    expect(s.staminaSteps).toEqual({ decay: 1, refill: 0, sent: 12, returned: 2 })
  })

  it('第 52 週入帳後結算人口,年度表格記結算後的人口', () => {
    const Q: SimParams = { ...P, initialPopulation: 100 }
    const current = { gdp: 0, gtv: 0, refillGot: 100, refillNeed: 99 }
    const s = stepCycle({ ...initialState(Q), cycle: 51, stats: { years: [], current } }, Q)
    // 本週需求 1 → 100/100 = 100% → +5%
    expect(s.hh.population).toBe(105)
    expect(s.stats.years[0]).toMatchObject({ population: 105, sufficiency: 1 })
    expect(s.dead).toBe(false)
  })

  it('其他週不結算人口', () => {
    const Q: SimParams = { ...P, initialPopulation: 100 }
    const current = { gdp: 0, gtv: 0, refillGot: 0, refillNeed: 99 }
    const s = stepCycle({ ...initialState(Q), cycle: 50, stats: { years: [], current } }, Q)
    expect(s.hh.population).toBe(100)
  })

  it('第 52 週因體力歸零死亡時不結算人口', () => {
    const Q: SimParams = { ...P, initialPopulation: 100 }
    const s0 = initialState(Q)
    const current = { gdp: 0, gtv: 0, refillGot: 100, refillNeed: 100 }
    const s = stepCycle({ ...s0, cycle: 51, hh: { ...s0.hh, stamina: 1 }, stats: { years: [], current } }, Q)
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
  it('恆定乘積市場:賣 q 得 floor(貨幣×q÷(貨物+q)),牌價取整為 0 時照樣成交', () => {
    const Q: SimParams = { ...P, constantProductMarket: 1 }
    // 商品市場 48 元對 119296 商品:原規則牌價取整為 0、不成交
    const s0 = stateWith({ hh: { money: 1000 }, firm: { goods: 0 }, goodsMarket: { goods: 119296, money: 48 } })
    expect(stepCycle(s0, P).hh.goods).toBe(0)
    const s = stepCycle(s0, Q)
    // 買:floor(119296 × 1000 ÷ (48 + 1000)) = 113832
    expect(s.hh.goods).toBe(113832)
    expect(s.goodsMarket).toEqual({ goods: 119296 - 113832, money: 1048 })
  })

  it('恆定乘積市場:第一週企業賣 10 商品、家戶賣 12 體力', () => {
    const Q: SimParams = { ...P, constantProductMarket: 1 }
    const s = stepCycle(initialState(Q), Q)
    // 銷售:floor(10000 × 10 ÷ 110) = 909;勞動力出售:floor(10000 × 12 ÷ 112) = 1071
    expect(s.firm.money).toBe(909)
    expect(s.hh.money).toBe(1071)
    expect(s.goodsMarket).toEqual({ goods: 110, money: 10000 - 909 })
    expect(s.laborMarket).toEqual({ labor: 112, money: 10000 - 1071 })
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

  it('全部關閉時五個欄位皆為 0', () => {
    expect(SUSTAIN_OFF).toEqual({
      constantProductMarket: 0,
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
    expect(initialState(P).weekly).toEqual({ goodsConsumed: 0, goodsProduced: 0 })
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

  it('商品生產數:勞動力 × 勞動力產出比,不含上週退回的商品', () => {
    // 市場沒有貨幣,企業的 10 商品全數退回
    const s = stepCycle(stateWith({ firm: { goods: 10, labor: 7 }, goodsMarket: { money: 0 } }), P)
    expect(s.weekly.goodsProduced).toBe(70)
    expect(s.firm.goods).toBe(80)
  })

  it('商品生產數:啟用土地承載時套用遞減', () => {
    const Q: SimParams = { ...P, initialPopulation: 50, landCapacity: 150 }
    const s0 = initialState(Q)
    const s = stepCycle({ ...s0, firm: { ...s0.firm, goods: 0, labor: 7 } }, Q)
    // 7 × 10 × 150 ÷ 200 = 52.5 → 52
    expect(s.weekly.goodsProduced).toBe(52)
  })
})

/**
 * 簡化模型的數量模擬:純函式核心,不依賴時鐘。
 * 規格見 docs/spec.md;詞彙見 GLOSSARY.md。
 */

export interface SimParams {
  /** 家戶初始人口:勞動力 = 人口 × 交易體力;人口每年依糧食充足率增減 */
  initialPopulation: number
  /** 最大體力(每人) */
  maxStamina: number
  /** 賣體力門檻:體力需大於此值才出售 */
  sellThreshold: number
  /** 商品消耗比:每人幾個商品補 1 體力 */
  goodsPerStamina: number
  /** 勞動力產出比:1 勞動力產出幾個商品 */
  goodsPerLabor: number
  /** 企業初始商品 */
  firmGoods: number
  goodsMarketGoods: number
  goodsMarketMoney: number
  laborMarketLabor: number
  laborMarketMoney: number
  // ── 永續規則:皆為 0 時與原規則相同 ──
  /** 恆定乘積市場:0 = 原規則(牌價取整成交),1 = 恆定乘積(貨幣 × 貨物 = 定值) */
  constantProductMarket: number
  /** 土地承載 K:企業產出 × K ÷ (K + 人口);0 = 關閉 */
  landCapacity: number
  /** 饑荒每週減少人口 %:體力歸零時人口減少此比例、體力回到 1;0 = 關閉(全家死亡) */
  famineDieOffPercent: number
  /** 固定工時:每週固定出售的體力(至少留 1);0 = 關閉(依賣體力門檻賣一半) */
  fixedWorkStamina: number
  /** 存貨腐壞 %:家戶商品每週損耗此比例;0 = 關閉 */
  spoilagePercent: number
}

/** 永續規則全部關閉。 */
export const SUSTAIN_OFF = {
  constantProductMarket: 0,
  landCapacity: 0,
  famineDieOffPercent: 0,
  fixedWorkStamina: 0,
  spoilagePercent: 0,
} as const satisfies Partial<SimParams>

/** 實測可長期穩定人口的一組永續規則(預設其他參數下,第 50 年後人口約在 180–210 人間擺盪)。 */
export const SUSTAIN_RECOMMENDED = {
  constantProductMarket: 1,
  landCapacity: 150,
  famineDieOffPercent: 10,
  fixedWorkStamina: 8,
  spoilagePercent: 10,
} as const satisfies Partial<SimParams>

export const DEFAULT_PARAMS: SimParams = {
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
  ...SUSTAIN_OFF,
  constantProductMarket: 1,
  landCapacity: 70,
}

/** 1 年的交易週期數。 */
export const CYCLES_PER_YEAR = 52
/** GDP / GTV 保留的年數。 */
export const KEPT_YEARS = 5

/** 四筆交易:消費、銷售、勞動力出售、勞動力雇用。 */
export type TxKind = 'consume' | 'sale' | 'laborSale' | 'hire'

export interface YearStat {
  year: number
  gdp: number
  gtv: number
  /** 年度結算後的人口。 */
  population: number
  /** 當年的糧食充足率(0 起算的比率,1 = 100%)。 */
  sufficiency: number
}

export interface YearToDate {
  gdp: number
  gtv: number
  /** 今年 Σ補充實得(體力)。 */
  refillGot: number
  /** 今年 Σ補充需求(最大體力 − 補充前體力)。 */
  refillNeed: number
}

export interface Stats {
  /** 已結束的年度,最舊在前,最多 KEPT_YEARS 筆。 */
  years: YearStat[]
  /** 今年累計中。 */
  current: YearToDate
}

/** 本週期家戶每人體力的變化明細,依發生順序;供計數動畫使用。 */
export interface StaminaSteps {
  /** 自然消耗(0 或 1)。 */
  decay: number
  /** 消費商品補充的體力。 */
  refill: number
  /** 送去勞動力市場出售的體力(往)。 */
  sent: number
  /** 未賣出而退回的體力(返)。 */
  returned: number
}

/** 一個交易週期內的商品進出(見 GLOSSARY:商品消耗數、商品生產數)。 */
export interface WeeklyGoods {
  /** 家戶補體力吃掉的商品,加上存貨腐壞損耗的商品。 */
  goodsConsumed: number
  /** 企業新生產的商品(含土地承載遞減),不含上週退回的商品。 */
  goodsProduced: number
}

const NO_WEEKLY_GOODS: WeeklyGoods = { goodsConsumed: 0, goodsProduced: 0 }
const EMPTY_YTD: YearToDate = { gdp: 0, gtv: 0, refillGot: 0, refillNeed: 0 }
const NO_STAMINA_STEPS: StaminaSteps = { decay: 0, refill: 0, sent: 0, returned: 0 }

/** 糧食充足率 = Σ補充實得 ÷ Σ補充需求;需求為 0 時視為 100%。 */
export function foodSufficiency(ytd: Pick<YearToDate, 'refillGot' | 'refillNeed'>): number {
  return ytd.refillNeed === 0 ? 1 : ytd.refillGot / ytd.refillNeed
}

/** 糧食充足率 → 年增減率(%)的對照點,點與點之間線性內插。 */
const GROWTH_POINTS: readonly (readonly [number, number])[] = [
  [0.3, -10],
  [0.4, -6],
  [0.5, -3],
  [0.6, 0],
  [0.7, 0],
  [0.8, 3],
  [0.9, 4],
  [1.0, 5],
]

/** 人口年增減率(%):100% 以上封頂 +5%,30% 以下一律 -10%。 */
export function growthRatePercent(sufficiency: number): number {
  const first = GROWTH_POINTS[0]
  const last = GROWTH_POINTS[GROWTH_POINTS.length - 1]
  if (sufficiency <= first[0]) return first[1]
  if (sufficiency >= last[0]) return last[1]
  for (let i = 1; i < GROWTH_POINTS.length; i++) {
    const [x1, y1] = GROWTH_POINTS[i]
    if (sufficiency > x1) continue
    const [x0, y0] = GROWTH_POINTS[i - 1]
    return y0 + ((y1 - y0) * (sufficiency - x0)) / (x1 - x0)
  }
  return last[1]
}

/** 年度人口增減人數 = 銀行家捨入(人口 × 增減率)。 */
export function populationChange(population: number, sufficiency: number): number {
  return bankersRound((population * growthRatePercent(sufficiency)) / 100)
}

/** 一筆交易的成交金額與成交量;成交量 0 代表未成交。成交價 = 成交金額 ÷ 成交量。 */
export interface Deal {
  amount: number
  qty: number
}

/** 一個市場的成交紀錄。 */
export interface MarketDeals {
  /** 本週期的賣出(銷售/勞動力出售)。 */
  sale: Deal
  /** 本週期的買入(消費/勞動力雇用),在賣出之後。 */
  buy: Deal
  /** 至今最後一次成交(成交量 > 0);尚無成交為 null。 */
  last: Deal | null
  /** last 之前的那一次成交。 */
  prior: Deal | null
}

const NO_DEAL: Deal = { amount: 0, qty: 0 }
const NO_DEALS: MarketDeals = { sale: NO_DEAL, buy: NO_DEAL, last: null, prior: null }

/** 依序記入本週期的賣出、買入,更新最後一次成交;只保留成交金額與成交量。 */
function recordDeals(before: MarketDeals, saleFill: Deal, buyFill: Deal): MarketDeals {
  const sale: Deal = { amount: saleFill.amount, qty: saleFill.qty }
  const buy: Deal = { amount: buyFill.amount, qty: buyFill.qty }
  let { last, prior } = before
  for (const d of [sale, buy]) {
    if (d.qty <= 0) continue
    prior = last
    last = d
  }
  return { sale, buy, last, prior }
}

/** 成交價 = 成交金額 ÷ 成交量。 */
export function dealPriceOf(d: Deal): number {
  return d.amount / d.qty
}

export interface SimState {
  /** 已完成的交易週期數。 */
  cycle: number
  /** 家戶:體力為每人體力,全家同步。 */
  hh: { population: number; stamina: number; goods: number; money: number }
  firm: { goods: number; money: number; labor: number }
  goodsMarket: { goods: number; money: number }
  laborMarket: { labor: number; money: number }
  dead: boolean
  stats: Stats
  /** 最近一個週期發起的交易,依處理順序。 */
  trades: TxKind[]
  /** 最近一個週期家戶每人體力的變化明細。 */
  staminaSteps: StaminaSteps
  /** 兩個市場的成交紀錄。 */
  deals: { goodsMarket: MarketDeals; laborMarket: MarketDeals }
  /** 最近一個週期的商品消耗數與商品生產數。 */
  weekly: WeeklyGoods
}

export function initialState(params: SimParams): SimState {
  return {
    cycle: 0,
    hh: { population: params.initialPopulation, stamina: params.maxStamina, goods: 0, money: 0 },
    firm: { goods: params.firmGoods, money: 0, labor: 0 },
    goodsMarket: { goods: params.goodsMarketGoods, money: params.goodsMarketMoney },
    laborMarket: { labor: params.laborMarketLabor, money: params.laborMarketMoney },
    dead: false,
    stats: { years: [], current: EMPTY_YTD },
    trades: [],
    staminaSteps: NO_STAMINA_STEPS,
    deals: { goodsMarket: NO_DEALS, laborMarket: NO_DEALS },
    weekly: NO_WEEKLY_GOODS,
  }
}

/** 貨幣總量:四個節點持有的貨幣加總。 */
export function moneySupply(s: SimState): number {
  return s.hh.money + s.firm.money + s.goodsMarket.money + s.laborMarket.money
}

/** 週期索引(0 起算)→ 年、季、週(皆 1 起算)。 */
export function timeOf(cycleIndex: number): { year: number; quarter: number; week: number } {
  const year = Math.floor(cycleIndex / CYCLES_PER_YEAR) + 1
  const week = (cycleIndex % CYCLES_PER_YEAR) + 1
  const quarter = Math.floor((week - 1) / (CYCLES_PER_YEAR / 4)) + 1
  return { year, quarter, week }
}

/** 畫面上的目前週期索引:執行中為進行中的週期,死亡後停在死亡那一週。 */
export function currentCycleIndex(s: SimState): number {
  return s.dead ? s.cycle - 1 : s.cycle
}

/** 週期索引 →「第 Y 年 Qn 第 W 週」。 */
export function formatTime(cycleIndex: number): string {
  const { year, quarter, week } = timeOf(cycleIndex)
  return `第 ${year} 年 Q${quarter} 第 ${week} 週`
}

/** 牌價 = 市場貨幣 ÷ 市場貨物。 */
export function postedPrice(money: number, stock: number): number {
  return money / stock
}

/** 「一半」一律無條件進位。 */
function half(x: number): number {
  return Math.ceil(x / 2)
}

/** 銀行家捨入(round half to even)。 */
function bankersRound(x: number): number {
  const floor = Math.floor(x)
  const diff = x - floor
  if (diff > 0.5) return floor + 1
  if (diff < 0.5) return floor
  return floor % 2 === 0 ? floor : floor + 1
}

interface Market {
  stock: number
  money: number
}

/**
 * 成交價 = 交易前牌價以銀行家捨入取整。
 * 回傳 0 代表不成交:捨入後為 0,或市場貨物為 0 時牌價無意義。
 */
function dealPrice(m: Market): number {
  if (m.stock <= 0) return 0
  return bankersRound(postedPrice(m.money, m.stock))
}

interface Fill {
  market: Market
  /** 成交量 */
  qty: number
  /** 成交金額 */
  amount: number
}

/**
 * 恆定乘積市場(貨幣 × 貨物 ≈ 定值):
 * 賣出 q 單位收到 floor(貨幣 × q ÷ (貨物 + q)),全數成交;
 * 送出 m 貨幣買到 floor(貨物 × m ÷ (貨幣 + m)),買不到任何一單位時全數找零。
 * 價格永遠大於 0,市場不會被買空,也不會因牌價取整為 0 而停止交易。
 */
function cpSell(m: Market, q: number): Fill {
  if (q <= 0) return { market: m, qty: 0, amount: 0 }
  const amount = Math.floor((m.money * q) / (m.stock + q))
  return { market: { stock: m.stock + q, money: m.money - amount }, qty: q, amount }
}

function cpBuy(m: Market, money: number): Fill {
  if (money <= 0) return { market: m, qty: 0, amount: 0 }
  const qty = Math.floor((m.stock * money) / (m.money + money))
  const amount = qty > 0 ? money : 0
  return { market: { stock: m.stock - qty, money: m.money + amount }, qty, amount }
}

/** 賣方送出 q 單位貨物。 */
function sell(m: Market, q: number): Fill {
  const p = dealPrice(m)
  const qty = p === 0 ? 0 : Math.min(q, Math.floor(m.money / p))
  const amount = qty * p
  return { market: { stock: m.stock + qty, money: m.money - amount }, qty, amount }
}

/** 買方送出 money 貨幣。 */
function buy(m: Market, money: number): Fill {
  const p = dealPrice(m)
  const qty = p === 0 ? 0 : Math.min(Math.floor(money / p), m.stock)
  const amount = qty * p
  return { market: { stock: m.stock - qty, money: m.money + amount }, qty, amount }
}

/**
 * 賣方以整份送出 lots 份、每份 lotSize 單位:只成交整份,不足一份的退回。
 * lotSize = 1 時與 sell 相同。
 */
function sellInLots(m: Market, lots: number, lotSize: number): Fill & { lots: number } {
  const p = dealPrice(m)
  const soldLots = p === 0 ? 0 : Math.min(lots, Math.floor(m.money / (p * lotSize)))
  const qty = soldLots * lotSize
  const amount = qty * p
  return { market: { stock: m.stock + qty, money: m.money - amount }, qty, amount, lots: soldLots }
}

export function stepCycle(state: SimState, params: SimParams): SimState {
  if (state.dead) return state
  const hh = { ...state.hh }
  const firm = { ...state.firm }
  let goodsMarket: Market = { stock: state.goodsMarket.goods, money: state.goodsMarket.money }
  let laborMarket: Market = { stock: state.laborMarket.labor, money: state.laborMarket.money }

  const cp = params.constantProductMarket > 0

  // 家戶
  hh.stamina -= 1
  // 永續規則:饑荒逐步減少人口,而非全家死亡
  if (params.famineDieOffPercent > 0 && hh.stamina <= 0 && hh.population > 1) {
    const famineDeaths = Math.min(hh.population - 1, Math.max(1, Math.ceil((hh.population * params.famineDieOffPercent) / 100)))
    hh.population -= famineDeaths
    hh.stamina = 1
  }
  const dead = hh.stamina <= 0
  let spent = 0
  let staminaSent = 0
  let refill = 0
  let refillNeed = 0
  let goodsConsumed = 0
  if (!dead) {
    spent = hh.money
    hh.money = 0
    const goodsPerRefill = params.goodsPerStamina * hh.population
    refillNeed = params.maxStamina - hh.stamina
    refill = Math.min(Math.floor(hh.goods / goodsPerRefill), refillNeed)
    hh.stamina += refill
    hh.goods -= refill * goodsPerRefill
    goodsConsumed += refill * goodsPerRefill
    if (params.fixedWorkStamina > 0) {
      // 永續規則:固定工時,飢餓時也照常工作(至少留 1 體力)
      staminaSent = Math.max(0, Math.min(params.fixedWorkStamina, hh.stamina - 1))
      hh.stamina -= staminaSent
    } else if (hh.stamina > params.sellThreshold) {
      staminaSent = half(hh.stamina)
      hh.stamina -= staminaSent
    }
  }
  // 永續規則:家戶存貨腐壞
  if (params.spoilagePercent > 0) {
    const spoiled = Math.floor((hh.goods * params.spoilagePercent) / 100)
    hh.goods -= spoiled
    goodsConsumed += spoiled
  }

  // 企業
  const goodsSent = firm.goods
  // 永續規則:土地承載,人口越多每單位勞動力產出越少(報酬遞減)
  const goodsProduced =
    params.landCapacity > 0
      ? Math.floor((firm.labor * params.goodsPerLabor * params.landCapacity) / (params.landCapacity + state.hh.population))
      : firm.labor * params.goodsPerLabor
  firm.goods = goodsProduced
  firm.labor = 0
  let wage = 0
  if (firm.money > 0) {
    wage = half(firm.money)
    firm.money -= wage
  }

  // 商品市場:先賣
  const sale = cp ? cpSell(goodsMarket, goodsSent) : sell(goodsMarket, goodsSent)
  goodsMarket = sale.market
  // 再買
  const purchase = cp ? cpBuy(goodsMarket, spent) : buy(goodsMarket, spent)
  goodsMarket = purchase.market

  // 勞動力市場:先賣(勞動力 = 人口 × 交易體力,以人口為一份成交)
  const laborSale = cp
    ? { ...cpSell(laborMarket, staminaSent * hh.population), lots: staminaSent }
    : sellInLots(laborMarket, staminaSent, hh.population)
  laborMarket = laborSale.market
  // 再買
  const hire = cp ? cpBuy(laborMarket, wage) : buy(laborMarket, wage)
  laborMarket = hire.market

  // 返:入帳
  firm.money += sale.amount
  firm.goods += goodsSent - sale.qty
  hh.money += laborSale.amount
  hh.stamina += staminaSent - laborSale.lots
  hh.goods += purchase.qty
  hh.money += spent - purchase.amount
  firm.labor += hire.qty
  firm.money += wage - hire.amount

  const trades: TxKind[] = []
  if (goodsSent > 0) trades.push('sale')
  if (spent > 0) trades.push('consume')
  if (staminaSent > 0) trades.push('laborSale')
  if (wage > 0) trades.push('hire')

  const staminaSteps: StaminaSteps = {
    decay: 1,
    refill,
    sent: staminaSent,
    returned: staminaSent - laborSale.lots,
  }

  const cycle = state.cycle + 1
  const ytd = state.stats.current
  const current: YearToDate = {
    gdp: ytd.gdp + purchase.amount,
    gtv: ytd.gtv + sale.amount + purchase.amount + laborSale.amount + hire.amount,
    refillGot: ytd.refillGot + refill,
    refillNeed: ytd.refillNeed + refillNeed,
  }
  let stats: Stats = { years: state.stats.years, current }
  let starved = false
  if (cycle % CYCLES_PER_YEAR === 0) {
    // 年度結算:先結算人口(體力歸零死亡的那週不結算),再寫入年度表格
    const sufficiency = foodSufficiency(current)
    if (!dead) {
      hh.population = Math.max(0, hh.population + populationChange(hh.population, sufficiency))
      starved = hh.population === 0
    }
    const year: YearStat = {
      year: cycle / CYCLES_PER_YEAR,
      gdp: current.gdp,
      gtv: current.gtv,
      population: hh.population,
      sufficiency,
    }
    stats = { years: [...state.stats.years, year].slice(-KEPT_YEARS), current: EMPTY_YTD }
  }

  return {
    cycle,
    hh,
    firm,
    goodsMarket: { goods: goodsMarket.stock, money: goodsMarket.money },
    laborMarket: { labor: laborMarket.stock, money: laborMarket.money },
    dead: dead || starved,
    stats,
    trades,
    staminaSteps,
    deals: {
      goodsMarket: recordDeals(state.deals.goodsMarket, sale, purchase),
      laborMarket: recordDeals(state.deals.laborMarket, laborSale, hire),
    },
    weekly: { goodsConsumed, goodsProduced },
  }
}

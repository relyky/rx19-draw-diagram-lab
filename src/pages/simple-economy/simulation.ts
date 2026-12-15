/**
 * 簡化模型的數量模擬:純函式核心,不依賴時鐘。
 * 規格見 docs/spec.md;詞彙見 GLOSSARY.md。
 */

export interface SimParams {
  /** 家戶人口:勞動力 = 人口 × 交易體力 */
  population: number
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
}

export const DEFAULT_PARAMS: SimParams = {
  population: 100,
  maxStamina: 24,
  sellThreshold: 3,
  goodsPerStamina: 3,
  goodsPerLabor: 10,
  // 市場與企業初始量 = 人口 1 時的平衡值 × 100,牌價與漲跌動態與人口 1 時相同
  firmGoods: 10000,
  goodsMarketGoods: 1000000,
  goodsMarketMoney: 10000000,
  laborMarketLabor: 100000,
  laborMarketMoney: 10000000,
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
}

export interface Stats {
  /** 已結束的年度,最舊在前,最多 KEPT_YEARS 筆。 */
  years: YearStat[]
  /** 今年累計中。 */
  current: { gdp: number; gtv: number }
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
}

export function initialState(params: SimParams): SimState {
  return {
    cycle: 0,
    hh: { population: params.population, stamina: params.maxStamina, goods: 0, money: 0 },
    firm: { goods: params.firmGoods, money: 0, labor: 0 },
    goodsMarket: { goods: params.goodsMarketGoods, money: params.goodsMarketMoney },
    laborMarket: { labor: params.laborMarketLabor, money: params.laborMarketMoney },
    dead: false,
    stats: { years: [], current: { gdp: 0, gtv: 0 } },
    trades: [],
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

  // 家戶
  hh.stamina -= 1
  const dead = hh.stamina <= 0
  let spent = 0
  let staminaSent = 0
  if (!dead) {
    spent = hh.money
    hh.money = 0
    const goodsPerRefill = params.goodsPerStamina * hh.population
    const refill = Math.min(Math.floor(hh.goods / goodsPerRefill), params.maxStamina - hh.stamina)
    hh.stamina += refill
    hh.goods -= refill * goodsPerRefill
    if (hh.stamina > params.sellThreshold) {
      staminaSent = half(hh.stamina)
      hh.stamina -= staminaSent
    }
  }

  // 企業
  const goodsSent = firm.goods
  firm.goods = firm.labor * params.goodsPerLabor
  firm.labor = 0
  let wage = 0
  if (state.firm.labor === 0 && firm.money > 0) {
    wage = half(firm.money)
    firm.money -= wage
  }

  // 商品市場:先賣
  const sale = sell(goodsMarket, goodsSent)
  goodsMarket = sale.market
  // 再買
  const purchase = buy(goodsMarket, spent)
  goodsMarket = purchase.market

  // 勞動力市場:先賣(勞動力 = 人口 × 交易體力,以人口為一份成交)
  const laborSale = sellInLots(laborMarket, staminaSent, hh.population)
  laborMarket = laborSale.market
  // 再買
  const hire = buy(laborMarket, wage)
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

  const cycle = state.cycle + 1
  const current = {
    gdp: state.stats.current.gdp + purchase.amount,
    gtv: state.stats.current.gtv + sale.amount + purchase.amount + laborSale.amount + hire.amount,
  }
  const stats: Stats =
    cycle % CYCLES_PER_YEAR === 0
      ? {
          years: [...state.stats.years, { year: cycle / CYCLES_PER_YEAR, ...current }].slice(-KEPT_YEARS),
          current: { gdp: 0, gtv: 0 },
        }
      : { years: state.stats.years, current }

  return {
    cycle,
    hh,
    firm,
    goodsMarket: { goods: goodsMarket.stock, money: goodsMarket.money },
    laborMarket: { labor: laborMarket.stock, money: laborMarket.money },
    dead,
    stats,
    trades,
  }
}

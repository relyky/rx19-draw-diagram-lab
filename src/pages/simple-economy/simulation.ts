/**
 * 簡化模型的數量模擬:純函式核心,不依賴時鐘。
 * 規格見 docs/spec.md;詞彙見 GLOSSARY.md。
 */

export interface SimParams {
  /** 家戶初始人口:勞動力 = 人口 × 交易體力;人口每 4 週結算減少、每年結算增加 */
  initialPopulation: number
  /** 最大體力(每人) */
  maxStamina: number
  /** 賣體力門檻:體力需大於此值才出售 */
  sellThreshold: number
  /** 固定工時:每週每人出售的體力上限(只賣超過賣體力門檻的部分);至少 1 */
  fixedWorkStamina: number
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
  // ── 永續規則:0 = 關閉 ──
  /** 土地承載 K:企業產出 × K ÷ (K + 人口);0 = 關閉 */
  landCapacity: number
  /** 存貨腐壞 %:家戶商品每週損耗此比例;0 = 關閉 */
  spoilagePercent: number
}

/** 永續規則全部關閉。 */
export const SUSTAIN_OFF = {
  landCapacity: 0,
  spoilagePercent: 0,
} as const satisfies Partial<SimParams>

/** 實測可長期穩定人口的一組永續規則(預設其他參數下,第 50 年後人口約在 198–212 人間擺盪)。 */
export const SUSTAIN_RECOMMENDED = {
  landCapacity: 150,
  spoilagePercent: 10,
} as const satisfies Partial<SimParams>

export const DEFAULT_PARAMS: SimParams = {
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
  ...SUSTAIN_OFF,
  landCapacity: 70,
}

/** 1 年的交易週期數。 */
export const CYCLES_PER_YEAR = 52
/** 1 期(人口減少的結算單位)的交易週期數;1 年 13 期。 */
export const CYCLES_PER_PERIOD = 4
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

/** 一段期間的補體力累計,用來算糧食充足率。 */
export interface RefillTally {
  /** Σ補充實得(體力)。 */
  refillGot: number
  /** Σ補充需求(最大體力 − 補充前體力)。 */
  refillNeed: number
}

export interface YearToDate extends RefillTally {
  gdp: number
  gtv: number
}

export interface Stats {
  /** 已結束的年度,最舊在前,最多 KEPT_YEARS 筆。 */
  years: YearStat[]
  /** 今年累計中;當年糧食充足率決定年底的人口增加。 */
  current: YearToDate
  /** 本期(4 週)累計到最近一週;本期糧食充足率決定期末的人口減少。結算週保留剛結算的值,下一期第 1 週才重新起算。 */
  period: RefillTally
}

/** 本週期家戶每人體力的變化明細,依發生順序;供計數動畫使用。 */
export interface StaminaSteps {
  /** 自然消耗(0 或 1)。 */
  decay: number
  /** 消費商品補充的體力。 */
  refill: number
  /** 送去勞動力市場出售的體力(往)。 */
  sent: number
}

/** 一個交易週期的每週數值(見 GLOSSARY:商品消耗數、商品腐壞數、商品生產數、補充後體力)。 */
export interface WeeklyValues {
  /** 家戶補體力吃掉的商品,加上存貨腐壞損耗的商品。 */
  goodsConsumed: number
  /** 家戶存貨因腐壞而損失的商品,是商品消耗數的一部分;沒開腐壞為 0。 */
  goodsSpoiled: number
  /** 企業新生產的商品(含土地承載遞減), */
  goodsProduced: number
  /** 家戶補充體力後、送出出售前的每人體力;死亡那週為 0。 */
  staminaAfterRefill: number
  /** 補充實得:本週補到的每人體力;死亡那週為 0。 */
  refillGot: number
  /** 補充需求:本週補滿到最大體力所需的每人體力;死亡那週為 0。 */
  refillNeed: number
  /** 體力歸零死亡人數:本週自然消耗使體力歸零而死亡的人數;沒有歸零為 0。 */
  famineDeaths: number
}

const NO_WEEKLY: WeeklyValues = {
  goodsConsumed: 0,
  goodsSpoiled: 0,
  goodsProduced: 0,
  staminaAfterRefill: 0,
  refillGot: 0,
  refillNeed: 0,
  famineDeaths: 0,
}
const EMPTY_YTD: YearToDate = { gdp: 0, gtv: 0, refillGot: 0, refillNeed: 0 }
const EMPTY_TALLY: RefillTally = { refillGot: 0, refillNeed: 0 }
const NO_STAMINA_STEPS: StaminaSteps = { decay: 0, refill: 0, sent: 0 }

/** 糧食充足率 = Σ補充實得 ÷ Σ補充需求;需求為 0 時視為 100%。 */
export function foodSufficiency(tally: RefillTally): number {
  return tally.refillNeed === 0 ? 1 : tally.refillGot / tally.refillNeed
}

/** 頂部顯示的今年糧食充足率:今年累計到最近一週;第 52 週結算後今年累計已歸零,改取剛歸檔那一年。 */
export function latestYearSufficiency(s: SimState): number {
  const archived = s.stats.years[s.stats.years.length - 1]
  if (s.cycle > 0 && s.cycle % CYCLES_PER_YEAR === 0 && archived) return archived.sufficiency
  return foodSufficiency(s.stats.current)
}

type CurvePoints = readonly (readonly [number, number])[]

/** 依充足率由小到大的對照點線性內插,兩端之外取端點值。 */
function interpolate(points: CurvePoints, x: number): number {
  const first = points[0]
  const last = points[points.length - 1]
  if (x <= first[0]) return first[1]
  if (x >= last[0]) return last[1]
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i]
    if (x > x1) continue
    const [x0, y0] = points[i - 1]
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
  }
  return last[1]
}

/** 當年糧食充足率 → 年增加率(%)。 */
const ANNUAL_GROWTH_POINTS: CurvePoints = [
  [0.7, 0],
  [0.8, 3],
  [0.9, 4],
  [1.0, 5],
]

/** 本期糧食充足率 → 每 4 週減少率(%)。 */
const PERIOD_DECLINE_POINTS: CurvePoints = [
  [0, 75],
  [0.1, 55],
  [0.2, 35],
  [0.3, 20],
  [0.4, 10],
  [0.5, 5],
  [0.6, 0],
]

/** 體力歸零時死亡的人口比例。 */
export const FAMINE_DEATH_RATE = 0.25

/** 年增加率(%):70% 以下一律 0,100% 以上封頂 5。 */
export function annualGrowthPercent(sufficiency: number): number {
  return interpolate(ANNUAL_GROWTH_POINTS, sufficiency)
}

/** 每 4 週減少率(%,正值):60% 以上一律 0,0% 為 75。 */
export function periodDeclinePercent(sufficiency: number): number {
  return interpolate(PERIOD_DECLINE_POINTS, sufficiency)
}

/** 年度增加人數 = 銀行家捨入(人口 × 年增加率)。 */
export function annualGrowth(population: number, sufficiency: number): number {
  return bankersRound((population * annualGrowthPercent(sufficiency)) / 100)
}

/** 本期減少:待減人數累加 人口 × 減少率,取整數部分扣人口,小數留到下一期。 */
export function periodDecline(
  population: number,
  pending: number,
  sufficiency: number,
): { decline: number; pending: number } {
  const total = pending + (population * periodDeclinePercent(sufficiency)) / 100
  const decline = Math.min(population, Math.floor(total))
  return { decline, pending: total - decline }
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
}

const NO_DEAL: Deal = { amount: 0, qty: 0 }
const NO_DEALS: MarketDeals = { sale: NO_DEAL, buy: NO_DEAL }

/** 記入本週期的賣出、買入;只保留成交金額與成交量。 */
function recordDeals(saleFill: Deal, buyFill: Deal): MarketDeals {
  return {
    sale: { amount: saleFill.amount, qty: saleFill.qty },
    buy: { amount: buyFill.amount, qty: buyFill.qty },
  }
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
  /** 待減人數:尚未扣掉的人口減少小數累計,跨期、跨年保留。 */
  pendingDecline: number
  /** 最近一個週期發起的交易,依處理順序。 */
  trades: TxKind[]
  /** 最近一個週期家戶每人體力的變化明細。 */
  staminaSteps: StaminaSteps
  /** 兩個市場的成交紀錄。 */
  deals: { goodsMarket: MarketDeals; laborMarket: MarketDeals }
  /** 最近一個週期的商品消耗數與商品生產數。 */
  weekly: WeeklyValues
}

export function initialState(params: SimParams): SimState {
  return {
    cycle: 0,
    hh: { population: params.initialPopulation, stamina: params.maxStamina, goods: 0, money: 0 },
    firm: { goods: params.firmGoods, money: 0, labor: 0 },
    goodsMarket: { goods: params.goodsMarketGoods, money: params.goodsMarketMoney },
    laborMarket: { labor: params.laborMarketLabor, money: params.laborMarketMoney },
    dead: false,
    stats: { years: [], current: EMPTY_YTD, period: EMPTY_TALLY },
    pendingDecline: 0,
    trades: [],
    staminaSteps: NO_STAMINA_STEPS,
    deals: { goodsMarket: NO_DEALS, laborMarket: NO_DEALS },
    weekly: NO_WEEKLY,
  }
}

/** 貨幣總量:四個節點持有的貨幣加總。 */
export function moneySupply(s: SimState): number {
  return s.hh.money + s.firm.money + s.goodsMarket.money + s.laborMarket.money
}

/** 商品總量:家戶、企業、商品市場持有的商品加總。 */
export function goodsStock(s: SimState): number {
  return s.hh.goods + s.firm.goods + s.goodsMarket.goods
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

interface Fill {
  market: Market
  /** 成交量 */
  qty: number
  /** 成交金額 */
  amount: number
}

/**
 * 恆定乘積市場(貨幣 × 貨物 ≈ 定值),兩個市場唯一的成交方式(docs/adr/0001):
 * 賣出 q 單位全數成交,收到 銀行家捨入(貨幣 × q ÷ (貨物 + q));
 * 送出 m 貨幣買到 floor(貨物 × m ÷ (貨幣 + m)),只付這些數量剛好需要的
 * 銀行家捨入(貨幣 × 成交量 ÷ (貨物 − 成交量))(至少 1),其餘找零;買不到任何一單位時全數找零。
 * 成交量無條件捨去以免錢不夠;金額用銀行家捨入,長期不偏向買方或賣方,牌價不會因取整而漂移。
 * 價格永遠大於 0,市場不會被買空。
 */
function sell(m: Market, q: number): Fill {
  if (q <= 0) return { market: m, qty: 0, amount: 0 }
  const amount = bankersRound((m.money * q) / (m.stock + q))
  return { market: { stock: m.stock + q, money: m.money - amount }, qty: q, amount }
}

function buy(m: Market, money: number): Fill {
  if (money <= 0) return { market: m, qty: 0, amount: 0 }
  const qty = Math.floor((m.stock * money) / (m.money + money))
  // 精確金額 ≤ money,捨入後也不會超過;至少收 1,免得極低價時白拿
  const amount = qty > 0 ? Math.max(1, bankersRound((m.money * qty) / (m.stock - qty))) : 0
  return { market: { stock: m.stock - qty, money: m.money + amount }, qty, amount }
}

export function stepCycle(state: SimState, params: SimParams): SimState {
  if (state.dead) return state
  const hh = { ...state.hh }
  const firm = { ...state.firm }
  let goodsMarket: Market = { stock: state.goodsMarket.goods, money: state.goodsMarket.money }
  let laborMarket: Market = { stock: state.laborMarket.labor, money: state.laborMarket.money }

  // 家戶
  hh.stamina -= 1
  let famineDeaths = 0
  if (hh.stamina <= 0) {
    // 體力歸零:一部分人口死亡(至少 1 人),倖存者體力重設為 1,本週照常進行
    famineDeaths = Math.min(hh.population, Math.max(1, Math.floor(hh.population * FAMINE_DEATH_RATE)))
    hh.population -= famineDeaths
    hh.stamina = hh.population > 0 ? 1 : 0
  }
  const dead = hh.population === 0
  let spent = 0
  let staminaSent = 0
  let refill = 0
  let refillNeed = 0
  let goodsConsumed = 0
  let staminaAfterRefill = 0
  if (!dead) {
    spent = hh.money
    hh.money = 0
    const goodsPerRefill = params.goodsPerStamina * hh.population
    refillNeed = params.maxStamina - hh.stamina
    refill = Math.min(Math.floor(hh.goods / goodsPerRefill), refillNeed)
    hh.stamina += refill
    hh.goods -= refill * goodsPerRefill
    goodsConsumed += refill * goodsPerRefill
    staminaAfterRefill = hh.stamina
    if (hh.stamina > params.sellThreshold) {
      // 固定工時,但只賣超過賣體力門檻的部分,至少留下門檻的體力
      staminaSent = Math.min(params.fixedWorkStamina, hh.stamina - params.sellThreshold)
      hh.stamina -= staminaSent
    }
  }
  // 永續規則:家戶存貨腐壞
  let goodsSpoiled = 0
  if (params.spoilagePercent > 0) {
    goodsSpoiled = Math.floor((hh.goods * params.spoilagePercent) / 100)
    hh.goods -= goodsSpoiled
    goodsConsumed += goodsSpoiled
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
  const sale = sell(goodsMarket, goodsSent)
  goodsMarket = sale.market
  // 再買
  const purchase = buy(goodsMarket, spent)
  goodsMarket = purchase.market

  // 勞動力市場:先賣(勞動力 = 人口 × 交易體力)
  const laborSale = sell(laborMarket, staminaSent * hh.population)
  laborMarket = laborSale.market
  // 再買
  const hire = buy(laborMarket, wage)
  laborMarket = hire.market

  // 返:入帳(賣出一律全數成交)
  firm.money += sale.amount
  hh.money += laborSale.amount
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
  }

  const cycle = state.cycle + 1
  const ytd = state.stats.current
  const current: YearToDate = {
    gdp: ytd.gdp + purchase.amount,
    gtv: ytd.gtv + sale.amount + purchase.amount + laborSale.amount + hire.amount,
    refillGot: ytd.refillGot + refill,
    refillNeed: ytd.refillNeed + refillNeed,
  }
  // 新一期的第 1 週重新起算;上一期的累計保留到這時才丟棄
  const tally = state.cycle % CYCLES_PER_PERIOD === 0 ? EMPTY_TALLY : state.stats.period
  const period: RefillTally = { refillGot: tally.refillGot + refill, refillNeed: tally.refillNeed + refillNeed }
  let years = state.stats.years
  let ytdAfter = current
  let pendingDecline = state.pendingDecline
  let starved = false
  // 家戶死亡(人口歸零)的那週不結算人口
  if (cycle % CYCLES_PER_PERIOD === 0) {
    // 每 4 週結算人口減少
    if (!dead) {
      const settled = periodDecline(hh.population, pendingDecline, foodSufficiency(period))
      hh.population -= settled.decline
      pendingDecline = settled.pending
      starved = hh.population === 0
    }
  }
  if (cycle % CYCLES_PER_YEAR === 0) {
    // 年度結算:先做完當期減少,再結算增加,最後寫入年度表格
    const sufficiency = foodSufficiency(current)
    if (!dead && !starved) hh.population += annualGrowth(hh.population, sufficiency)
    const year: YearStat = {
      year: cycle / CYCLES_PER_YEAR,
      gdp: current.gdp,
      gtv: current.gtv,
      population: hh.population,
      sufficiency,
    }
    years = [...years, year].slice(-KEPT_YEARS)
    ytdAfter = EMPTY_YTD
  }
  const stats: Stats = { years, current: ytdAfter, period }

  return {
    cycle,
    hh,
    firm,
    goodsMarket: { goods: goodsMarket.stock, money: goodsMarket.money },
    laborMarket: { labor: laborMarket.stock, money: laborMarket.money },
    dead: dead || starved,
    stats,
    pendingDecline,
    trades,
    staminaSteps,
    deals: {
      goodsMarket: recordDeals(sale, purchase),
      laborMarket: recordDeals(laborSale, hire),
    },
    weekly: { goodsConsumed, goodsSpoiled, goodsProduced, staminaAfterRefill, refillGot: refill, refillNeed, famineDeaths },
  }
}

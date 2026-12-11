// 循環流量模型:四個經濟單位以成對的實體流與貨幣流循環往來,
// 企業與家戶另以轉化(生產、消費)換轉生產要素量與商品量(詞彙見 GLOSSARY.md)。

export type UnitName = '家戶' | '企業' | '商品與服務市場' | '生產要素市場'
export type UnitRole = '經濟主體' | '市場'

/** 實體量的種類:生產要素量、商品量。 */
export type RealKind = 'factor' | 'goods'

/** 方向:−1 付出、+1 收到、0 不涉及。 */
export type Direction = -1 | 0 | 1

/**
 * 交易中一端的 flow:只記各量的方向,不記數量;
 * 數量在結算當下計算:實體量增減 = 方向 × 實體數量,貨幣增減 = 方向 × 金額。
 */
export interface Flow {
  factor_dir: Direction
  goods_dir: Direction
  currency_dir: Direction
}

/** 一端在一筆交易或轉化中的實際增減。 */
export interface Delta {
  factor_delta: number
  goods_delta: number
  currency_delta: number
}

/**
 * 一筆交易在結算當下的數量,兩端共用:real 為搬運的實體量,money 為支付的金額。
 * factor 交易 1 元 1 個(real = money);goods 交易 1 元 N 個(real = money × N)。
 */
export interface TradeQuantity {
  real: number
  money: number
}

/** flow 以數量 quantity 結算時的增減。 */
export function flowDelta(flow: Flow, quantity: TradeQuantity): Delta {
  return {
    factor_delta: flow.factor_dir * quantity.real,
    goods_delta: flow.goods_dir * quantity.real,
    currency_delta: flow.currency_dir * quantity.money,
  }
}

export interface Holdings {
  factor: number
  goods: number
  currency: number
}

/** 轉化的鍵:企業的生產、家戶的消費。 */
export type TransformationKey = 'produce' | 'consume'

/**
 * 轉化只記方向:投入為 −1、產出為 +1;實際量於結算時依模擬參數計算
 * (生產 1 factor → P goods;消費 U goods → 1 factor)。
 * 不涉及貨幣,也不沿任何路徑移動。
 */
export interface Transformation {
  factor_dir: Direction
  goods_dir: Direction
}

/**
 * 經濟單位;factor / goods / currency 即稟賦。
 * 家戶的 factor 稟賦於模擬開始(或重設)時改取當下的上限 L。
 */
export interface EconomicUnit extends Holdings {
  name: UnitName
  role: UnitRole
  flows: Record<string, Flow>
  transformations: Partial<Record<TransformationKey, Transformation>>
}

export type FlowKind = 'real' | 'money'

/** 圖面上的一條有向路徑:實體流或貨幣流。 */
export interface FlowPath {
  kind: FlowKind
  from: UnitName
  to: UnitName
}

/** 一筆交易 = 一條實體流 + 一條反向貨幣流,由兩端經濟單位各自的 flow 組成。 */
export interface Transaction {
  name: string
  realPath: string
  moneyPath: string
  pairs: [UnitName, string][]
  /** 結算後同一時刻接著結算的轉化。 */
  then?: [UnitName, TransformationKey]
  /** 結算後該經濟單位剩下的 factor 全數閒置耗盡。 */
  idleAfter?: UnitName
}

export interface CircularFlowModel {
  units: EconomicUnit[]
  paths: Record<string, FlowPath>
  transactions: Transaction[]
}

export const PERIOD_MS = 3000
export const STAGGER_MS = 750
export const MAX_LOG = 8
/**
 * 模擬參數:不屬於模擬狀態,重設時保留,改變後下一次用到的計算即採用。
 * productivity 生產力 P、upkeep 生活耗用 U、laborCap 上限 L、goodsPerCurrency 物價 N(1 元買 N 個 goods)。
 */
export interface SimParams {
  productivity: number
  upkeep: number
  laborCap: number
  goodsPerCurrency: number
}

export type SimParamKey = keyof SimParams

export const DEFAULT_PARAMS: SimParams = {
  productivity: 1,
  upkeep: 1,
  laborCap: 10,
  goodsPerCurrency: 1,
}

/** 各模擬參數的名稱、符號與整數範圍。 */
export const PARAM_SPECS: Record<SimParamKey, { name: string; symbol: string; min: number; max: number }> = {
  productivity: { name: '生產力', symbol: 'P', min: 1, max: 5 },
  upkeep: { name: '生活耗用', symbol: 'U', min: 1, max: 5 },
  laborCap: { name: '上限', symbol: 'L', min: 1, max: 20 },
  goodsPerCurrency: { name: '物價', symbol: 'N', min: 1, max: 5 },
}

/** 模擬參數須為範圍內的整數。 */
export const isValidParam = (key: SimParamKey, n: number) =>
  Number.isInteger(n) && n >= PARAM_SPECS[key].min && n <= PARAM_SPECS[key].max

/** 家戶:factor 稟賦與上限 L 所屬的經濟單位。 */
export const HOUSEHOLD: UnitName = '家戶'
export const FIRM: UnitName = '企業'
export const GOODS_MARKET: UnitName = '商品與服務市場'
export const FACTOR_MARKET: UnitName = '生產要素市場'

/** 交易名稱:交易表與數量公式共用的鍵。週期由「勞動與土地」開始、「買回商品」結束。 */
export const LABOR_TRANSACTION = '勞動與土地'
export const FACTOR_TRANSACTION = '生產要素'
/** 企業銷售的交易;其數量即企業本期銷量。 */
export const SALES_TRANSACTION = '產出商品'
export const PURCHASE_TRANSACTION = '買回商品'

export const TRANSFORMATION_NAMES: Record<TransformationKey, string> = {
  produce: '生產',
  consume: '消費',
}

export const CIRCULAR_FLOW_MODEL: CircularFlowModel = {
  units: [
    {
      name: HOUSEHOLD,
      role: '經濟主體',
      factor: 10,
      goods: 0,
      currency: 10,
      flows: {
        to_factor_market: { factor_dir: -1, goods_dir: 0, currency_dir: 1 },
        from_goods_market: { factor_dir: 0, goods_dir: 1, currency_dir: -1 },
      },
      transformations: {
        consume: { factor_dir: 1, goods_dir: -1 },
      },
    },
    {
      name: FIRM,
      role: '經濟主體',
      factor: 0,
      goods: 0,
      currency: 30,
      flows: {
        from_factor_market: { factor_dir: 1, goods_dir: 0, currency_dir: -1 },
        to_goods_market: { factor_dir: 0, goods_dir: -1, currency_dir: 1 },
      },
      transformations: {
        produce: { factor_dir: -1, goods_dir: 1 },
      },
    },
    {
      name: GOODS_MARKET,
      role: '市場',
      factor: 0,
      goods: 0,
      currency: 400,
      flows: {
        from_firm: { factor_dir: 0, goods_dir: 1, currency_dir: -1 },
        to_household: { factor_dir: 0, goods_dir: -1, currency_dir: 1 },
      },
      transformations: {},
    },
    {
      name: FACTOR_MARKET,
      role: '市場',
      factor: 0,
      goods: 0,
      currency: 400,
      flows: {
        from_household: { factor_dir: 1, goods_dir: 0, currency_dir: -1 },
        to_firm: { factor_dir: -1, goods_dir: 0, currency_dir: 1 },
      },
      transformations: {},
    },
  ],
  paths: {
    'path-goods-1': { kind: 'real', from: HOUSEHOLD, to: FACTOR_MARKET },
    'path-goods-2': { kind: 'real', from: FACTOR_MARKET, to: FIRM },
    'path-goods-3': { kind: 'real', from: FIRM, to: GOODS_MARKET },
    'path-goods-4': { kind: 'real', from: GOODS_MARKET, to: HOUSEHOLD },
    'path-money-1': { kind: 'money', from: HOUSEHOLD, to: GOODS_MARKET },
    'path-money-2': { kind: 'money', from: GOODS_MARKET, to: FIRM },
    'path-money-3': { kind: 'money', from: FIRM, to: FACTOR_MARKET },
    'path-money-4': { kind: 'money', from: FACTOR_MARKET, to: HOUSEHOLD },
  },
  transactions: [
    {
      name: LABOR_TRANSACTION,
      realPath: 'path-goods-1',
      moneyPath: 'path-money-4',
      pairs: [
        [HOUSEHOLD, 'to_factor_market'],
        [FACTOR_MARKET, 'from_household'],
      ],
      idleAfter: HOUSEHOLD,
    },
    {
      name: FACTOR_TRANSACTION,
      realPath: 'path-goods-2',
      moneyPath: 'path-money-3',
      pairs: [
        [FACTOR_MARKET, 'to_firm'],
        [FIRM, 'from_factor_market'],
      ],
      then: [FIRM, 'produce'],
    },
    {
      name: SALES_TRANSACTION,
      realPath: 'path-goods-3',
      moneyPath: 'path-money-2',
      pairs: [
        [FIRM, 'to_goods_market'],
        [GOODS_MARKET, 'from_firm'],
      ],
    },
    {
      name: PURCHASE_TRANSACTION,
      realPath: 'path-goods-4',
      moneyPath: 'path-money-1',
      pairs: [
        [GOODS_MARKET, 'to_household'],
        [HOUSEHOLD, 'from_goods_market'],
      ],
      then: [HOUSEHOLD, 'consume'],
    },
  ],
}

// ===== 模擬 =====

export type HoldingsByUnit = Record<string, Holdings>

export interface UnitChange extends Delta {
  unit: UnitName
}

export const IDLE_DEPLETION_NAME = '閒置耗盡'

/** 「最近交易」的一筆紀錄:一筆交易、一次轉化或一次閒置耗盡。 */
export interface LogEntry {
  id: number
  kind: 'transaction' | 'transformation' | 'depletion'
  name: string
  changes: UnitChange[]
}

/**
 * 每種轉化的累計實際量:
 * produce 的 input 為生產投入 factor、output 為生產產出 goods;
 * consume 的 input 為消費投入 goods、output 為消費恢復 factor。
 */
export type TransformedTotals = Record<TransformationKey, { input: number; output: number }>

export interface SimState {
  timeMs: number
  /** 本次模擬開始(或重設)時的稟賦;守恆檢查以此為準。 */
  endowment: HoldingsByUnit
  holdings: HoldingsByUnit
  transformed: TransformedTotals
  /** 累計閒置耗盡的家戶 factor。 */
  idleDepleted: number
  /** 最新在上,最多 MAX_LOG 筆。 */
  log: LogEntry[]
  /** 已記錄的事件總數,用來產生紀錄 id。 */
  loggedCount: number
  /** 企業上期銷量:上一筆「產出商品」的數量;null 表示尚未銷售過(第一期)。 */
  lastSales: number | null
  /** 本週期至今各筆交易數量的總和;週期由「勞動與土地」開始。 */
  cycleQuantity: number
  /** 循環停擺:最近一個完整週期四筆交易數量都是 0;有交易成交即取消。 */
  stalled: boolean
  /** 累計偵測到的零交易週期數;介面層每多一個即再暫停一次。 */
  stallCount: number
}

export function initialSim(model: CircularFlowModel, params: SimParams): SimState {
  const endowment = endowments(model, params)
  return {
    timeMs: 0,
    endowment,
    holdings: endowment,
    transformed: { produce: { input: 0, output: 0 }, consume: { input: 0, output: 0 } },
    idleDepleted: 0,
    log: [],
    loggedCount: 0,
    lastSales: null,
    cycleQuantity: 0,
    stalled: false,
    stallCount: 0,
  }
}

/** 各經濟單位的稟賦;家戶的 factor 取 params 的上限 L。 */
export function endowments(model: CircularFlowModel, params: SimParams): HoldingsByUnit {
  return Object.fromEntries(
    model.units.map((u) => [
      u.name,
      {
        factor: u.name === HOUSEHOLD ? params.laborCap : u.factor,
        goods: u.goods,
        currency: u.currency,
      },
    ]),
  )
}

export function totals(holdings: HoldingsByUnit): Holdings {
  const sum: Holdings = { factor: 0, goods: 0, currency: 0 }
  for (const h of Object.values(holdings)) {
    sum.factor += h.factor
    sum.goods += h.goods
    sum.currency += h.currency
  }
  return sum
}

export interface Conservation {
  base: Holdings
  current: Holdings
  /** Σ currency 等於稟賦總和(不變量)。 */
  currencyOk: boolean
  /** Σ factor − 稟賦 = 累計消費恢復 − 累計生產投入 − 累計閒置耗盡。 */
  factorOk: boolean
  /** Σ goods − 稟賦 = 累計生產產出 goods − 累計消費投入 goods。 */
  goodsOk: boolean
  ok: boolean
}

/** 守恆檢查:貨幣量不變量,以及 factor、goods 各自的帳務式;稟賦以本次重設時為準。 */
export function checkConservation(sim: SimState): Conservation {
  const base = totals(sim.endowment)
  const current = totals(sim.holdings)
  const { produce, consume } = sim.transformed
  const currencyOk = current.currency === base.currency
  const factorOk =
    current.factor - base.factor === consume.output - produce.input - sim.idleDepleted
  const goodsOk = current.goods - base.goods === produce.output - consume.input
  return { base, current, currencyOk, factorOk, goodsOk, ok: currencyOk && factorOk && goodsOk }
}

/** 第 i 筆交易在 timeMs 之前(含)已抵達的次數。 */
function arrivals(i: number, timeMs: number): number {
  const local = timeMs - i * STAGGER_MS
  return local < 0 ? 0 : Math.floor(local / PERIOD_MS)
}

/** 第 i 筆交易的圓點在本週期走到的比例 0..1;尚未啟動回傳 null。 */
export function dotProgress(i: number, timeMs: number): number | null {
  const local = timeMs - i * STAGGER_MS
  return local < 0 ? null : (local % PERIOD_MS) / PERIOD_MS
}

/**
 * 企業本期僱用需求(以銷定產),受企業現金限制:
 * 第一期為 L;之後為 max(0, ceil((上期銷量 − 企業 goods 存貨) ÷ P))。
 */
function firmHiringDemand(
  holdings: HoldingsByUnit,
  params: SimParams,
  lastSales: number | null,
): number {
  const wanted =
    lastSales === null
      ? params.laborCap
      : Math.max(0, Math.ceil((lastSales - holdings[FIRM].goods) / params.productivity))
  return Math.min(wanted, holdings[FIRM].currency)
}

/** 數量公式除持有量與參數外需要的模擬狀態。 */
type SalesHistory = Pick<SimState, 'lastSales'>

/** 家戶本期購買需求:恢復到 L 所需的 goods,扣掉手上已有的。 */
function householdPurchaseDemand(holdings: HoldingsByUnit, params: SimParams): number {
  const h = holdings[HOUSEHOLD]
  return (params.laborCap - h.factor) * params.upkeep - h.goods
}

/** 家戶本期要買的組數(1 組 = 1 元 = N 個 goods):購買需求無條件進位成組,受家戶現金限制。 */
function householdPurchaseLots(holdings: HoldingsByUnit, params: SimParams): number {
  const demand = Math.max(0, householdPurchaseDemand(holdings, params))
  return Math.min(Math.ceil(demand / params.goodsPerCurrency), holdings[HOUSEHOLD].currency)
}

/**
 * 商品與服務市場本期向企業採購的組數:只買下游接得住的量,不囤貨——
 * 家戶要買的 goods(組數 × N)扣掉市場手上已有的存貨,缺額無條件進位成組。
 */
function goodsMarketPurchaseLots(holdings: HoldingsByUnit, params: SimParams): number {
  const n = params.goodsPerCurrency
  const shortfall = householdPurchaseLots(holdings, params) * n - holdings[GOODS_MARKET].goods
  return Math.max(0, Math.ceil(shortfall / n))
}

/** factor 交易:1 元 1 個。 */
const factorTrade = (n: number): TradeQuantity => ({ real: n, money: n })

/** goods 交易:以組成交,1 組 = 1 元 = N 個 goods。 */
const goodsTrade = (lots: number, params: SimParams): TradeQuantity => ({
  real: lots * params.goodsPerCurrency,
  money: lots,
})

/**
 * 各交易的數量公式:賣方存量、下游需求、買方現金三者取小。
 * goods 交易以組計:賣方存量向下取整成組,需求向上取整成組。
 */
const QUANTITY_RULES: Record<
  string,
  (holdings: HoldingsByUnit, params: SimParams, history: SalesHistory) => TradeQuantity
> = {
  [LABOR_TRANSACTION]: (h, p, { lastSales }) =>
    factorTrade(
      Math.min(h[HOUSEHOLD].factor, firmHiringDemand(h, p, lastSales), h[FACTOR_MARKET].currency),
    ),
  [FACTOR_TRANSACTION]: (h) => factorTrade(Math.min(h[FACTOR_MARKET].factor, h[FIRM].currency)),
  [SALES_TRANSACTION]: (h, p) =>
    goodsTrade(
      Math.min(
        Math.floor(h[FIRM].goods / p.goodsPerCurrency),
        goodsMarketPurchaseLots(h, p),
        h[GOODS_MARKET].currency,
      ),
      p,
    ),
  [PURCHASE_TRANSACTION]: (h, p) =>
    goodsTrade(
      Math.min(
        Math.floor(h[GOODS_MARKET].goods / p.goodsPerCurrency),
        householdPurchaseLots(h, p),
        h[HOUSEHOLD].currency,
      ),
      p,
    ),
}

const NO_TRADE: TradeQuantity = { real: 0, money: 0 }

/**
 * 交易在結算當下的數量(兩端共用),不小於 0:
 * 依當下持有量(已含同次推進中先前的結算)與模擬參數計算。
 */
function transactionQuantity(
  transaction: Transaction,
  holdings: HoldingsByUnit,
  params: SimParams,
  history: SalesHistory,
): TradeQuantity {
  const rule = QUANTITY_RULES[transaction.name]
  const q = rule ? rule(holdings, params, history) : NO_TRADE
  return q.real > 0 && q.money > 0 ? q : NO_TRADE
}

/**
 * 各筆交易若在此刻結算的數量(依目前持有量與模擬參數),供圓點標示本筆數量;
 * 實際數量仍於抵達結算當下計算。
 */
export function pendingQuantities(
  model: CircularFlowModel,
  sim: SimState,
  params: SimParams,
): TradeQuantity[] {
  return model.transactions.map((t) => transactionQuantity(t, sim.holdings, params, sim))
}

/**
 * 轉化在結算當下的投入量與產出量:
 * 生產投入企業全部 factor,產出 P 倍 goods;
 * 消費每 U 個 goods 恢復 1 factor,最多恢復到 L,不足 U 個不消費。
 */
function transformationAmounts(
  key: TransformationKey,
  holdings: HoldingsByUnit,
  params: SimParams,
): { input: number; output: number } {
  if (key === 'produce') {
    const input = holdings[FIRM].factor
    return { input, output: input * params.productivity }
  }
  const h = holdings[HOUSEHOLD]
  const restored = Math.max(
    0,
    Math.min(Math.floor(h.goods / params.upkeep), params.laborCap - h.factor),
  )
  return { input: restored * params.upkeep, output: restored }
}

/**
 * 推進模擬時間 dtMs;期間抵達的交易依抵達時間先後結算,數量於結算當下計算;
 * 「產出商品」的數量記為企業上期銷量,供下一次「勞動與土地」以銷定產;
 * 「勞動與土地」結算後家戶剩下的 factor 閒置耗盡;有指定轉化的交易結算後同一時刻依 params 結算轉化。
 * 只記錄數量大於 0 的事件:0 量的交易、轉化與閒置耗盡都不記錄。
 * 一整個週期四筆交易數量都是 0 即標示循環停擺並累計 stallCount;有成交即取消標示。
 */
export function advance(
  model: CircularFlowModel,
  sim: SimState,
  dtMs: number,
  params: SimParams,
): SimState {
  const timeMs = sim.timeMs + dtMs
  const events: { at: number; tx: number }[] = []
  model.transactions.forEach((_, i) => {
    for (let k = arrivals(i, sim.timeMs) + 1; k <= arrivals(i, timeMs); k++) {
      events.push({ at: i * STAGGER_MS + k * PERIOD_MS, tx: i })
    }
  })
  if (events.length === 0) return { ...sim, timeMs }

  events.sort((a, b) => a.at - b.at || a.tx - b.tx)
  const unitOf = new Map(model.units.map((u) => [u.name, u]))
  const holdings = { ...sim.holdings }
  const transformed: TransformedTotals = {
    produce: { ...sim.transformed.produce },
    consume: { ...sim.transformed.consume },
  }
  const newEntries: LogEntry[] = []
  let loggedCount = sim.loggedCount
  let idleDepleted = sim.idleDepleted
  let lastSales = sim.lastSales
  let { cycleQuantity, stalled, stallCount } = sim

  const apply = (unit: UnitName, delta: Delta): UnitChange => {
    const h = holdings[unit]
    holdings[unit] = {
      factor: h.factor + delta.factor_delta,
      goods: h.goods + delta.goods_delta,
      currency: h.currency + delta.currency_delta,
    }
    return { unit, ...delta }
  }

  for (const { tx } of events) {
    const transaction = model.transactions[tx]
    const quantity = transactionQuantity(transaction, holdings, params, { lastSales })
    const traded = quantity.real > 0
    if (transaction.name === SALES_TRANSACTION) lastSales = quantity.real
    // 循環停擺:週期由「勞動與土地」開始,「買回商品」結算時若整個週期都沒成交即停擺
    if (transaction.name === LABOR_TRANSACTION) cycleQuantity = 0
    cycleQuantity += quantity.real
    if (traded) stalled = false
    else if (transaction.name === PURCHASE_TRANSACTION && cycleQuantity === 0) {
      stalled = true
      stallCount++
    }
    const changes = transaction.pairs.map(([unit, flowKey]) =>
      apply(unit, flowDelta(unitOf.get(unit)!.flows[flowKey], quantity)),
    )
    if (traded) {
      newEntries.unshift({ id: loggedCount++, kind: 'transaction', name: transaction.name, changes })
    }

    if (transaction.idleAfter) {
      const unit = transaction.idleAfter
      const idle = holdings[unit].factor
      if (idle > 0) {
        idleDepleted += idle
        newEntries.unshift({
          id: loggedCount++,
          kind: 'depletion',
          name: IDLE_DEPLETION_NAME,
          changes: [apply(unit, { factor_delta: -idle, goods_delta: 0, currency_delta: 0 })],
        })
      }
    }

    if (transaction.then) {
      const [unit, key] = transaction.then
      const t = unitOf.get(unit)!.transformations[key]!
      const { input, output } = transformationAmounts(key, holdings, params)
      if (input === 0) continue
      const amount = (dir: Direction) => (dir < 0 ? -input : dir > 0 ? output : 0)
      const delta: Delta = {
        factor_delta: amount(t.factor_dir),
        goods_delta: amount(t.goods_dir),
        currency_delta: 0,
      }
      transformed[key].input += input
      transformed[key].output += output
      newEntries.unshift({
        id: loggedCount++,
        kind: 'transformation',
        name: TRANSFORMATION_NAMES[key],
        changes: [apply(unit, delta)],
      })
    }
  }
  const log = [...newEntries, ...sim.log].slice(0, MAX_LOG)
  return {
    ...sim,
    timeMs,
    holdings,
    transformed,
    idleDepleted,
    log,
    loggedCount,
    lastSales,
    cycleQuantity,
    stalled,
    stallCount,
  }
}

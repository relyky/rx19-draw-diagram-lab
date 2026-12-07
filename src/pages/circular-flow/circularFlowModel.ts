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
 * 數量在結算當下計算,增減 = 方向 × 數量(單價一律 1,貨幣金額 = 數量)。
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

/** flow 以數量 quantity 結算時的增減。 */
export function flowDelta(flow: Flow, quantity: number): Delta {
  return {
    factor_delta: flow.factor_dir * quantity,
    goods_delta: flow.goods_dir * quantity,
    currency_delta: flow.currency_dir * quantity,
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
 * 轉化的增減:投入為 −1;產出寫成 +1,代表「+n」,結算時乘上轉化比率 n。
 * 不涉及貨幣,也不沿任何路徑移動。
 */
export interface Transformation {
  factor_delta: number
  goods_delta: number
}

/** 每種轉化的產出量 n(投入固定 1),1–5 的整數。 */
export type TransformationRatios = Record<TransformationKey, number>

/** 經濟單位;factor / goods / currency 即稟賦。 */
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
}

export interface CircularFlowModel {
  units: EconomicUnit[]
  paths: Record<string, FlowPath>
  transactions: Transaction[]
}

export const PERIOD_MS = 3000
export const STAGGER_MS = 750
export const MAX_LOG = 8
export const MIN_RATIO = 1
export const MAX_RATIO = 5
export const DEFAULT_RATIOS: TransformationRatios = { produce: 1, consume: 1 }

/** 模擬參數:不屬於模擬狀態,重設時保留,改變後下一次用到的計算即採用。 */
export interface SimParams {
  ratios: TransformationRatios
}

export const DEFAULT_PARAMS: SimParams = { ratios: DEFAULT_RATIOS }

/** 轉化比率須為 MIN_RATIO–MAX_RATIO 的整數。 */
export const isValidRatio = (n: number) =>
  Number.isInteger(n) && n >= MIN_RATIO && n <= MAX_RATIO

export const TRANSFORMATION_NAMES: Record<TransformationKey, string> = {
  produce: '生產',
  consume: '消費',
}

export const CIRCULAR_FLOW_MODEL: CircularFlowModel = {
  units: [
    {
      name: '家戶',
      role: '經濟主體',
      factor: 10,
      goods: 0,
      currency: 10,
      flows: {
        to_factor_market: { factor_dir: -1, goods_dir: 0, currency_dir: 1 },
        from_goods_market: { factor_dir: 0, goods_dir: 1, currency_dir: -1 },
      },
      transformations: {
        consume: { factor_delta: 1, goods_delta: -1 },
      },
    },
    {
      name: '企業',
      role: '經濟主體',
      factor: 0,
      goods: 0,
      currency: 30,
      flows: {
        from_factor_market: { factor_dir: 1, goods_dir: 0, currency_dir: -1 },
        to_goods_market: { factor_dir: 0, goods_dir: -1, currency_dir: 1 },
      },
      transformations: {
        produce: { factor_delta: -1, goods_delta: 1 },
      },
    },
    {
      name: '商品與服務市場',
      role: '市場',
      factor: 0,
      goods: 0,
      currency: 0,
      flows: {
        from_firm: { factor_dir: 0, goods_dir: 1, currency_dir: -1 },
        to_household: { factor_dir: 0, goods_dir: -1, currency_dir: 1 },
      },
      transformations: {},
    },
    {
      name: '生產要素市場',
      role: '市場',
      factor: 0,
      goods: 0,
      currency: 0,
      flows: {
        from_household: { factor_dir: 1, goods_dir: 0, currency_dir: -1 },
        to_firm: { factor_dir: -1, goods_dir: 0, currency_dir: 1 },
      },
      transformations: {},
    },
  ],
  paths: {
    'path-goods-1': { kind: 'real', from: '家戶', to: '生產要素市場' },
    'path-goods-2': { kind: 'real', from: '生產要素市場', to: '企業' },
    'path-goods-3': { kind: 'real', from: '企業', to: '商品與服務市場' },
    'path-goods-4': { kind: 'real', from: '商品與服務市場', to: '家戶' },
    'path-money-1': { kind: 'money', from: '家戶', to: '商品與服務市場' },
    'path-money-2': { kind: 'money', from: '商品與服務市場', to: '企業' },
    'path-money-3': { kind: 'money', from: '企業', to: '生產要素市場' },
    'path-money-4': { kind: 'money', from: '生產要素市場', to: '家戶' },
  },
  transactions: [
    {
      name: '勞動與土地',
      realPath: 'path-goods-1',
      moneyPath: 'path-money-4',
      pairs: [
        ['家戶', 'to_factor_market'],
        ['生產要素市場', 'from_household'],
      ],
    },
    {
      name: '生產要素',
      realPath: 'path-goods-2',
      moneyPath: 'path-money-3',
      pairs: [
        ['生產要素市場', 'to_firm'],
        ['企業', 'from_factor_market'],
      ],
      then: ['企業', 'produce'],
    },
    {
      name: '產出商品',
      realPath: 'path-goods-3',
      moneyPath: 'path-money-2',
      pairs: [
        ['企業', 'to_goods_market'],
        ['商品與服務市場', 'from_firm'],
      ],
    },
    {
      name: '買回商品',
      realPath: 'path-goods-4',
      moneyPath: 'path-money-1',
      pairs: [
        ['商品與服務市場', 'to_household'],
        ['家戶', 'from_goods_market'],
      ],
      then: ['家戶', 'consume'],
    },
  ],
}

// ===== 模擬 =====

export type HoldingsByUnit = Record<string, Holdings>

export interface UnitChange extends Delta {
  unit: UnitName
}

/** 「最近交易」的一筆紀錄:一筆交易或一次轉化。 */
export interface LogEntry {
  id: number
  kind: 'transaction' | 'transformation'
  name: string
  changes: UnitChange[]
}

/**
 * 每種轉化的累計實際量:
 * produce 的 input 為生產投入 factor、output 為生產產出 goods;
 * consume 的 input 為消費投入 goods、output 為消費產出 factor。
 */
export type TransformedTotals = Record<TransformationKey, { input: number; output: number }>

export interface SimState {
  timeMs: number
  holdings: HoldingsByUnit
  transformed: TransformedTotals
  /** 最新在上,最多 MAX_LOG 筆。 */
  log: LogEntry[]
  /** 已記錄的交易與轉化總數,用來產生紀錄 id。 */
  loggedCount: number
}

export function initialSim(model: CircularFlowModel): SimState {
  return {
    timeMs: 0,
    holdings: endowments(model),
    transformed: { produce: { input: 0, output: 0 }, consume: { input: 0, output: 0 } },
    log: [],
    loggedCount: 0,
  }
}

export function endowments(model: CircularFlowModel): HoldingsByUnit {
  return Object.fromEntries(
    model.units.map((u) => [u.name, { factor: u.factor, goods: u.goods, currency: u.currency }]),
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
  /** Σ factor − 稟賦 = 累計消費產出 factor − 累計生產投入 factor。 */
  factorOk: boolean
  /** Σ goods − 稟賦 = 累計生產產出 goods − 累計消費投入 goods。 */
  goodsOk: boolean
  ok: boolean
}

/** 守恆檢查:貨幣量不變量,以及 factor、goods 各自的帳務式。 */
export function checkConservation(model: CircularFlowModel, sim: SimState): Conservation {
  const base = totals(endowments(model))
  const current = totals(sim.holdings)
  const { produce, consume } = sim.transformed
  const currencyOk = current.currency === base.currency
  const factorOk = current.factor - base.factor === consume.output - produce.input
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
 * 交易在結算當下的數量(兩端共用,單價 1):
 * 可依當下持有量(已含同次推進中先前的結算)與模擬參數計算;目前一律為 1。
 */
const transactionQuantity: (
  transaction: Transaction,
  holdings: HoldingsByUnit,
  params: SimParams,
) => number = () => 1

/**
 * 推進模擬時間 dtMs;期間抵達的交易依抵達時間先後結算,數量於結算當下計算;
 * 有指定轉化的交易結算後同一時刻依 params 的轉化比率結算轉化。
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
    const quantity = transactionQuantity(transaction, holdings, params)
    const changes = transaction.pairs.map(([unit, flowKey]) =>
      apply(unit, flowDelta(unitOf.get(unit)!.flows[flowKey], quantity)),
    )
    newEntries.unshift({ id: loggedCount++, kind: 'transaction', name: transaction.name, changes })

    if (transaction.then) {
      const [unit, key] = transaction.then
      const t = unitOf.get(unit)!.transformations[key]!
      const n = params.ratios[key]
      const scale = (d: number) => (d > 0 ? d * n : d)
      const delta: Delta = {
        factor_delta: scale(t.factor_delta),
        goods_delta: scale(t.goods_delta),
        currency_delta: 0,
      }
      const values = [delta.factor_delta, delta.goods_delta]
      transformed[key].input += -Math.min(0, ...values)
      transformed[key].output += Math.max(0, ...values)
      newEntries.unshift({
        id: loggedCount++,
        kind: 'transformation',
        name: TRANSFORMATION_NAMES[key],
        changes: [apply(unit, delta)],
      })
    }
  }
  const log = [...newEntries, ...sim.log].slice(0, MAX_LOG)
  return { timeMs, holdings, transformed, log, loggedCount }
}

// 循環流量模型:四個經濟單位以成對的實體流與貨幣流循環往來(詞彙見 GLOSSARY.md)。

export type UnitName = '家戶' | '企業' | '商品與服務市場' | '生產要素市場'
export type UnitRole = '經濟主體' | '市場'

export interface Flow {
  goods_delta: number
  currency_delta: number
}

export interface Holdings {
  goods_count: number
  currency: number
}

/** 經濟單位;goods_count / currency 即稟賦。 */
export interface EconomicUnit extends Holdings {
  name: UnitName
  role: UnitRole
  flows: Record<string, Flow>
}

export type FlowKind = 'goods' | 'money'

/** 圖面上的一條有向路徑:實體流或貨幣流。 */
export interface FlowPath {
  kind: FlowKind
  from: UnitName
  to: UnitName
}

/** 一筆交易 = 一條實體流 + 一條反向貨幣流,由兩端經濟單位各自的 flow 組成。 */
export interface Transaction {
  name: string
  goodsPath: string
  moneyPath: string
  pairs: [UnitName, string][]
}

export interface CircularFlowModel {
  units: EconomicUnit[]
  paths: Record<string, FlowPath>
  transactions: Transaction[]
}

export const PERIOD_MS = 3000
export const STAGGER_MS = 750
export const MAX_LOG = 8

export const CIRCULAR_FLOW_MODEL: CircularFlowModel = {
  units: [
    {
      name: '家戶',
      role: '經濟主體',
      goods_count: 10,
      currency: 10,
      flows: {
        to_factor_market: { goods_delta: -1, currency_delta: 1 },
        from_goods_market: { goods_delta: 1, currency_delta: -1 },
      },
    },
    {
      name: '企業',
      role: '經濟主體',
      goods_count: 0,
      currency: 30,
      flows: {
        from_factor_market: { goods_delta: 1, currency_delta: -1 },
        to_goods_market: { goods_delta: -1, currency_delta: 1 },
      },
    },
    {
      name: '商品與服務市場',
      role: '市場',
      goods_count: 0,
      currency: 0,
      flows: {
        from_firm: { goods_delta: 1, currency_delta: -1 },
        to_household: { goods_delta: -1, currency_delta: 1 },
      },
    },
    {
      name: '生產要素市場',
      role: '市場',
      goods_count: 0,
      currency: 0,
      flows: {
        from_household: { goods_delta: 1, currency_delta: -1 },
        to_firm: { goods_delta: -1, currency_delta: 1 },
      },
    },
  ],
  paths: {
    'path-goods-1': { kind: 'goods', from: '家戶', to: '生產要素市場' },
    'path-goods-2': { kind: 'goods', from: '生產要素市場', to: '企業' },
    'path-goods-3': { kind: 'goods', from: '企業', to: '商品與服務市場' },
    'path-goods-4': { kind: 'goods', from: '商品與服務市場', to: '家戶' },
    'path-money-1': { kind: 'money', from: '家戶', to: '商品與服務市場' },
    'path-money-2': { kind: 'money', from: '商品與服務市場', to: '企業' },
    'path-money-3': { kind: 'money', from: '企業', to: '生產要素市場' },
    'path-money-4': { kind: 'money', from: '生產要素市場', to: '家戶' },
  },
  transactions: [
    {
      name: '勞動與土地',
      goodsPath: 'path-goods-1',
      moneyPath: 'path-money-4',
      pairs: [
        ['家戶', 'to_factor_market'],
        ['生產要素市場', 'from_household'],
      ],
    },
    {
      name: '生產要素',
      goodsPath: 'path-goods-2',
      moneyPath: 'path-money-3',
      pairs: [
        ['生產要素市場', 'to_firm'],
        ['企業', 'from_factor_market'],
      ],
    },
    {
      name: '產出商品',
      goodsPath: 'path-goods-3',
      moneyPath: 'path-money-2',
      pairs: [
        ['企業', 'to_goods_market'],
        ['商品與服務市場', 'from_firm'],
      ],
    },
    {
      name: '買回商品',
      goodsPath: 'path-goods-4',
      moneyPath: 'path-money-1',
      pairs: [
        ['商品與服務市場', 'to_household'],
        ['家戶', 'from_goods_market'],
      ],
    },
  ],
}

// ===== 模擬 =====

export type HoldingsByUnit = Record<string, Holdings>

export interface UnitChange {
  unit: UnitName
  goods_delta: number
  currency_delta: number
}

/** 「最近交易」的一筆紀錄。 */
export interface LogEntry {
  id: number
  transaction: string
  changes: UnitChange[]
}

export interface SimState {
  timeMs: number
  holdings: HoldingsByUnit
  /** 最新在上,最多 MAX_LOG 筆。 */
  log: LogEntry[]
  /** 已結算的交易總數,用來產生紀錄 id。 */
  settledCount: number
}

export function initialSim(model: CircularFlowModel): SimState {
  return { timeMs: 0, holdings: endowments(model), log: [], settledCount: 0 }
}

export function endowments(model: CircularFlowModel): HoldingsByUnit {
  return Object.fromEntries(
    model.units.map((u) => [u.name, { goods_count: u.goods_count, currency: u.currency }]),
  )
}

export function totals(holdings: HoldingsByUnit): Holdings {
  let goods_count = 0
  let currency = 0
  for (const h of Object.values(holdings)) {
    goods_count += h.goods_count
    currency += h.currency
  }
  return { goods_count, currency }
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

/** 推進模擬時間 dtMs;期間抵達的交易依抵達時間先後結算。 */
export function advance(model: CircularFlowModel, sim: SimState, dtMs: number): SimState {
  const timeMs = sim.timeMs + dtMs
  const events: { at: number; tx: number }[] = []
  model.transactions.forEach((_, i) => {
    for (let k = arrivals(i, sim.timeMs) + 1; k <= arrivals(i, timeMs); k++) {
      events.push({ at: i * STAGGER_MS + k * PERIOD_MS, tx: i })
    }
  })
  if (events.length === 0) return { ...sim, timeMs }

  events.sort((a, b) => a.at - b.at || a.tx - b.tx)
  const flowsOf = new Map(model.units.map((u) => [u.name, u.flows]))
  const holdings = { ...sim.holdings }
  const newEntries: LogEntry[] = []
  let settledCount = sim.settledCount
  for (const { tx } of events) {
    const transaction = model.transactions[tx]
    const changes: UnitChange[] = transaction.pairs.map(([unit, flowKey]) => {
      const flow = flowsOf.get(unit)![flowKey]
      const h = holdings[unit]
      holdings[unit] = {
        goods_count: h.goods_count + flow.goods_delta,
        currency: h.currency + flow.currency_delta,
      }
      return { unit, goods_delta: flow.goods_delta, currency_delta: flow.currency_delta }
    })
    newEntries.unshift({ id: settledCount++, transaction: transaction.name, changes })
  }
  const log = [...newEntries, ...sim.log].slice(0, MAX_LOG)
  return { timeMs, holdings, log, settledCount }
}

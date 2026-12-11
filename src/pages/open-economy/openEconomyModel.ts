// 開放經濟模型:七個固定的經濟單位只以貨幣量往來,
// 金融市場的借款到期還本付息(詞彙見 GLOSSARY.md,規格見 docs/spec.md)。

export type UnitName =
  | '家戶'
  | '企業'
  | '政府'
  | '世界其他地區'
  | '金融市場'
  | '商品與服務市場'
  | '生產要素市場'

export type UnitRole = '經濟主體' | '市場'

/** 經濟單位;endowment 為稟賦(貨幣量)。 */
export interface EconomicUnit {
  name: UnitName
  role: UnitRole
  endowment: number
}

/** 七個經濟單位與稟賦(spec §2)。 */
export const UNITS: readonly EconomicUnit[] = [
  { name: '家戶', role: '經濟主體', endowment: 30 },
  { name: '企業', role: '經濟主體', endowment: 30 },
  { name: '政府', role: '經濟主體', endowment: 20 },
  { name: '世界其他地區', role: '經濟主體', endowment: 20 },
  { name: '金融市場', role: '市場', endowment: 20 },
  { name: '商品與服務市場', role: '市場', endowment: 0 },
  { name: '生產要素市場', role: '市場', endowment: 0 },
]

/** 線的種類:支付(實線)、借貸(虛線)。 */
export type LineKind = 'payment' | 'lending'

/** 線的 id;圖面上對應的 SVG path 以同一個 id 命名。 */
export type LineId =
  | 'wage-firm'
  | 'wage-household'
  | 'tax'
  | 'transfer'
  | 'consumption'
  | 'government-purchase'
  | 'investment'
  | 'export'
  | 'import'
  | 'gdp'
  | 'deposit-household'
  | 'deposit-rest-of-world'
  | 'loan-government'
  | 'loan-firm'
  | 'loan-rest-of-world'

/**
 * 一條線:支付時 from 付款、to 收款;
 * 借貸時 from → to 為 ① 借貸的錢流方向,② 還款時反向。
 */
export interface Line {
  id: LineId
  name: string
  kind: LineKind
  from: UnitName
  to: UnitName
}

/** 15 條線:10 筆支付依結算順序、5 筆借貸依 ① 的順序(spec §3、§5)。 */
export const LINES: readonly Line[] = [
  { id: 'wage-firm', name: '工資(企業)', kind: 'payment', from: '企業', to: '生產要素市場' },
  { id: 'wage-household', name: '工資(家戶)', kind: 'payment', from: '生產要素市場', to: '家戶' },
  { id: 'tax', name: '稅收', kind: 'payment', from: '家戶', to: '政府' },
  { id: 'transfer', name: '轉移支付', kind: 'payment', from: '政府', to: '家戶' },
  { id: 'consumption', name: '消費支出', kind: 'payment', from: '家戶', to: '商品與服務市場' },
  { id: 'government-purchase', name: '政府採購', kind: 'payment', from: '政府', to: '商品與服務市場' },
  { id: 'investment', name: '投資支出', kind: 'payment', from: '企業', to: '商品與服務市場' },
  { id: 'export', name: '出口', kind: 'payment', from: '世界其他地區', to: '商品與服務市場' },
  { id: 'import', name: '進口', kind: 'payment', from: '商品與服務市場', to: '世界其他地區' },
  { id: 'gdp', name: 'GDP', kind: 'payment', from: '商品與服務市場', to: '企業' },
  { id: 'deposit-household', name: '家戶存款', kind: 'lending', from: '家戶', to: '金融市場' },
  {
    id: 'deposit-rest-of-world',
    name: '世界其他地區存款',
    kind: 'lending',
    from: '世界其他地區',
    to: '金融市場',
  },
  { id: 'loan-government', name: '政府借款', kind: 'lending', from: '金融市場', to: '政府' },
  { id: 'loan-firm', name: '企業借款', kind: 'lending', from: '金融市場', to: '企業' },
  {
    id: 'loan-rest-of-world',
    name: '世界其他地區借款',
    kind: 'lending',
    from: '金融市場',
    to: '世界其他地區',
  },
]

// ── 模擬參數(spec §4) ─────────────────────────────────────────────

/** 16 個模擬參數的 key;倍速不在其中(由模擬 actor 持有)。 */
export type ParamKey =
  | 'governmentPurchase'
  | 'transfer'
  | 'tax'
  | 'consumption'
  | 'wage'
  | 'investment'
  | 'export'
  | 'import'
  | 'depositHousehold'
  | 'depositRestOfWorld'
  | 'loanGovernment'
  | 'loanFirm'
  | 'loanRestOfWorld'
  | 'depositRate'
  | 'loanRate'
  | 'term'

export type Params = Record<ParamKey, number>

export interface ParamSpec {
  key: ParamKey
  label: string
  min: number
  max: number
  default: number
}

/** 參數範圍與預設;皆為整數(spec §4)。 */
export const PARAM_SPECS: readonly ParamSpec[] = [
  { key: 'governmentPurchase', label: '政府採購', min: 0, max: 50, default: 4 },
  { key: 'transfer', label: '轉移支付', min: 0, max: 50, default: 2 },
  { key: 'tax', label: '稅收', min: 0, max: 50, default: 6 },
  { key: 'consumption', label: '消費支出', min: 0, max: 50, default: 6 },
  { key: 'wage', label: '工資', min: 0, max: 50, default: 10 },
  { key: 'investment', label: '投資支出', min: 0, max: 50, default: 2 },
  { key: 'export', label: '出口', min: 0, max: 50, default: 3 },
  { key: 'import', label: '進口', min: 0, max: 50, default: 3 },
  { key: 'depositHousehold', label: '家戶存款', min: 0, max: 100, default: 20 },
  { key: 'depositRestOfWorld', label: '世界其他地區存款', min: 0, max: 100, default: 10 },
  { key: 'loanGovernment', label: '政府借款', min: 0, max: 100, default: 10 },
  { key: 'loanFirm', label: '企業借款', min: 0, max: 100, default: 20 },
  { key: 'loanRestOfWorld', label: '世界其他地區借款', min: 0, max: 100, default: 10 },
  { key: 'depositRate', label: '存款利率(%)', min: 0, max: 100, default: 5 },
  { key: 'loanRate', label: '借款利率(%)', min: 0, max: 100, default: 10 },
  { key: 'term', label: '期限 T(週期)', min: 1, max: 10, default: 1 },
]

export const DEFAULT_PARAMS: Params = Object.fromEntries(
  PARAM_SPECS.map((s) => [s.key, s.default]),
) as Params

/** 參數值是否在範圍內(整數);範圍外的值不採用。 */
export function isValidParam(key: ParamKey, value: number): boolean {
  const spec = PARAM_SPECS.find((s) => s.key === key)
  return (
    spec !== undefined && Number.isInteger(value) && value >= spec.min && value <= spec.max
  )
}

/** 倍速範圍:0.5–2,間隔 0.1。 */
export const SPEED_RANGE = { min: 0.5, max: 2, step: 0.1, default: 1 } as const

export function isValidSpeed(speed: number): boolean {
  const tenths = Math.round(speed * 10)
  return (
    Number.isFinite(speed) &&
    Math.abs(speed * 10 - tenths) < 1e-9 &&
    speed >= SPEED_RANGE.min &&
    speed <= SPEED_RANGE.max
  )
}

// ── 週期與時段(spec §5) ───────────────────────────────────────────

/** 1 倍速下每個時段的長度(毫秒)。 */
export const SLOT_MS = 400
export const SLOTS_PER_CYCLE = 20
export const CYCLE_MS = SLOT_MS * SLOTS_PER_CYCLE

export type Phase = 'lend' | 'pay' | 'repay'

/**
 * 一個時段:lend 為 ① 借貸(錢沿線的方向)、pay 為支付、repay 為 ② 還款(錢沿線反向)。
 * 第 i 個元素是第 i+1 個時段。
 */
export interface Slot {
  phase: Phase
  line: LineId
}

const lendingLines = LINES.filter((l) => l.kind === 'lending').map((l) => l.id)
const paymentLines = LINES.filter((l) => l.kind === 'payment').map((l) => l.id)
/** ② 還款順序:借款人先還,金融市場再付存款人。 */
const repayOrder: LineId[] = [
  'loan-government',
  'loan-firm',
  'loan-rest-of-world',
  'deposit-household',
  'deposit-rest-of-world',
]

export const SLOTS: readonly Slot[] = [
  ...lendingLines.map((line): Slot => ({ phase: 'lend', line })),
  ...paymentLines.map((line): Slot => ({ phase: 'pay', line })),
  ...repayOrder.map((line): Slot => ({ phase: 'repay', line })),
]

// ── 模擬狀態 ──────────────────────────────────────────────────────

export type Money = Record<UnitName, number>

/** 最近紀錄的一筆;kind 區分支付、存款、借款、付息、還本、逾期(後幾種由借貸補上)。 */
export type LogEntry = {
  id: number
  cycle: number
  kind: 'payment'
  line: LineId
  from: UnitName
  to: UnitName
  amount: number
}

export const LOG_LIMIT = 8

export interface SimState {
  /** 自模擬開始經過的模擬時間(毫秒)。 */
  timeMs: number
  /** 已結算的時段數(跨週期累計);下一個要結算的是第 settledSlots 個(0 起算)。 */
  settledSlots: number
  money: Money
  /** 最新在上,最多 LOG_LIMIT 筆。 */
  log: readonly LogEntry[]
  /** 下一筆紀錄的 id。 */
  nextLogId: number
}

export function initialMoney(): Money {
  return Object.fromEntries(UNITS.map((u) => [u.name, u.endowment])) as Money
}

/** 建立初始模擬狀態:貨幣量為稟賦、紀錄清空、週期歸零。 */
export function initialSim(): SimState {
  return { timeMs: 0, settledSlots: 0, money: initialMoney(), log: [], nextLogId: 1 }
}

/** 目前週期(0 起算)。 */
export function cycleOf(timeMs: number): number {
  return Math.floor(timeMs / CYCLE_MS)
}

/** 時間推進 dtMs(模擬時間),依序結算期間到期(抵達)的時段。 */
export function advance(sim: SimState, dtMs: number, params: Params): SimState {
  const timeMs = sim.timeMs + dtMs
  let next: SimState = { ...sim, timeMs }
  const due = Math.floor(timeMs / SLOT_MS)
  while (next.settledSlots < due) {
    next = settleSlot(next, next.settledSlots, params)
  }
  return next
}

/** 結算全域第 slotNo 個時段(0 起算),回傳新狀態。 */
function settleSlot(sim: SimState, slotNo: number, params: Params): SimState {
  const slot = SLOTS[slotNo % SLOTS_PER_CYCLE]
  const settled = { ...sim, settledSlots: slotNo + 1 }
  if (slot.phase !== 'pay') return settled // 借貸與還款由後續工作補上
  const line = lineById(slot.line)
  const amount = slotAmount(sim, slotNo % SLOTS_PER_CYCLE, params)
  if (amount === 0) return settled
  const money = {
    ...sim.money,
    [line.from]: sim.money[line.from] - amount,
    [line.to]: sim.money[line.to] + amount,
  }
  const entry: LogEntry = {
    id: sim.nextLogId,
    cycle: cycleOf(slotNo * SLOT_MS),
    kind: 'payment',
    line: line.id,
    from: line.from,
    to: line.to,
    amount,
  }
  return {
    ...settled,
    money,
    log: [entry, ...sim.log].slice(0, LOG_LIMIT),
    nextLogId: sim.nextLogId + 1,
  }
}

/** 支付金額取自的參數;不在表中的支付(兩個市場轉出)付出手上全部。 */
const PAYMENT_PARAM: Partial<Record<LineId, ParamKey>> = {
  'wage-firm': 'wage',
  tax: 'tax',
  transfer: 'transfer',
  consumption: 'consumption',
  'government-purchase': 'governmentPurchase',
  investment: 'investment',
  export: 'export',
  import: 'import',
}

export function lineById(id: LineId): Line {
  const line = LINES.find((l) => l.id === id)
  if (!line) throw new Error(`unknown line ${id}`)
  return line
}

/**
 * 第 slotIndex 個時段(週期內,0 起算)在目前狀態下會結算的金額。
 * 支付:min(參數或市場手上的全部, 付款方貨幣量)。
 */
export function slotAmount(sim: SimState, slotIndex: number, params: Params): number {
  const slot = SLOTS[slotIndex]
  if (slot.phase !== 'pay') return 0
  const line = lineById(slot.line)
  const key = PAYMENT_PARAM[line.id]
  const wanted = key ? params[key] : sim.money[line.from]
  return Math.max(0, Math.min(wanted, sim.money[line.from]))
}

// ── 圖面:時段進度與圓點 ─────────────────────────────────────────

/** 有實體往來的支付:商品或要素圓點沿支付的反方向移動(不記數量,ADR 0001)。 */
export const PHYSICAL_FLOW: Partial<Record<LineId, 'goods' | 'factor'>> = {
  'wage-firm': 'factor',
  'wage-household': 'factor',
  consumption: 'goods',
  'government-purchase': 'goods',
  investment: 'goods',
  export: 'goods',
  import: 'goods',
  gdp: 'goods',
}

/** 目前時段(週期內 0 起算)。 */
export function slotIndexOf(timeMs: number): number {
  return Math.floor(timeMs / SLOT_MS) % SLOTS_PER_CYCLE
}

export function phaseOf(timeMs: number): Phase {
  return SLOTS[slotIndexOf(timeMs)].phase
}

/** 正在進行的一筆:圓點走的線、金錢方向的進度 0–1、金額與標示。 */
export interface ActiveFlow {
  slotIndex: number
  line: LineId
  phase: Phase
  /** 沿線路徑(LINE_PATHS 方向)的進度;② 還款的錢反向走,為 1 − 時段內進度。 */
  progress: number
  amount: number
  label: string
}

/** 目前時段的錢流;金額 0 時回傳 null(不顯示圓點)。 */
export function activeFlow(sim: SimState, params: Params): ActiveFlow | null {
  const slotIndex = slotIndexOf(sim.timeMs)
  const slot = SLOTS[slotIndex]
  const amount = slotAmount(sim, slotIndex, params)
  if (amount === 0) return null
  const p = (sim.timeMs % SLOT_MS) / SLOT_MS
  return {
    slotIndex,
    line: slot.line,
    phase: slot.phase,
    progress: slot.phase === 'repay' ? 1 - p : p,
    amount,
    label: `${lineById(slot.line).name} ${amount}`,
  }
}

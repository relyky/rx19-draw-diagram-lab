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

/**
 * 最近紀錄的一筆;kind 區分支付、存款、借款、付息、還本與逾期。
 * from → to 為這筆錢實際的流向(② 還款時與線的方向相反);
 * 逾期時 from 為付不出的一方、amount 為本期應付而未付的金額(不移動錢)。
 */
export type LogKind = 'payment' | 'deposit' | 'loan' | 'interest' | 'principal' | 'overdue'

export type LogEntry = {
  id: number
  cycle: number
  kind: LogKind
  line: LineId
  from: UnitName
  to: UnitName
  amount: number
}

// ── 借貸(spec §5、§6) ─────────────────────────────────────────────

/** 借貸線 id;每條借貸線對應一個存款人或借款人。 */
export type LendingLineId =
  | 'deposit-household'
  | 'deposit-rest-of-world'
  | 'loan-government'
  | 'loan-firm'
  | 'loan-rest-of-world'

export type LendingKind = 'deposit' | 'loan'

/**
 * 一筆未清的存款或借款。principal、rate、term 在存入或借出當下固定;
 * balance 為存款餘額或負債餘額;remainingCycles 為含本期在內還剩幾期(1 表示本期 ② 到期)。
 * overdue:付不出全額即逾期,未付利息併入 balance,之後每期應付利息 + 全部餘額,直到還清。
 */
export interface Lending {
  line: LendingLineId
  kind: LendingKind
  /** 存款人或借款人。 */
  holder: UnitName
  principal: number
  /** 每週期 %。 */
  rate: number
  /** 期限 T(週期)。 */
  term: number
  remainingCycles: number
  balance: number
  overdue: boolean
  /** 存入或借出的週期(0 起算)。 */
  startCycle: number
}

/** 未清的存款與借款,依借貸線;每個存款人、借款人同時最多一筆。 */
export type Lendings = Partial<Record<LendingLineId, Lending>>

/** 借貸線的種類與本金、利率參數。 */
const LENDING_PARAMS: Record<
  LendingLineId,
  { kind: LendingKind; amount: ParamKey; rate: ParamKey }
> = {
  'deposit-household': { kind: 'deposit', amount: 'depositHousehold', rate: 'depositRate' },
  'deposit-rest-of-world': { kind: 'deposit', amount: 'depositRestOfWorld', rate: 'depositRate' },
  'loan-government': { kind: 'loan', amount: 'loanGovernment', rate: 'loanRate' },
  'loan-firm': { kind: 'loan', amount: 'loanFirm', rate: 'loanRate' },
  'loan-rest-of-world': { kind: 'loan', amount: 'loanRestOfWorld', rate: 'loanRate' },
}

function isLendingLine(id: LineId): id is LendingLineId {
  return id in LENDING_PARAMS
}

/** 存款人或借款人:存款線的 from、借款線的 to。 */
function holderOf(line: Line): UnitName {
  return LENDING_PARAMS[line.id as LendingLineId].kind === 'deposit' ? line.from : line.to
}

/**
 * 一筆借貸本期 ② 應付的利息與本金;利息 = ceil(餘額 × 利率 ÷ 100),
 * 到期或逾期時再加全部餘額。
 */
export function amountDue(lending: Lending): { interest: number; principal: number } {
  return {
    interest: Math.ceil((lending.balance * lending.rate) / 100),
    principal: lending.remainingCycles <= 1 || lending.overdue ? lending.balance : 0,
  }
}

/**
 * 本期 ② 實際付出的利息與本金:先付利息再還本金,付款方(線的 to)的錢不夠時付到 0。
 * 沒有未清的這一筆時皆為 0。
 */
export function repayment(
  sim: SimState,
  line: LendingLineId,
): { interest: number; principal: number } {
  const lending = sim.lendings[line]
  if (!lending) return { interest: 0, principal: 0 }
  const due = amountDue(lending)
  const cash = sim.money[lineById(line).to]
  const interest = Math.min(due.interest, cash)
  return { interest, principal: Math.min(due.principal, cash - interest) }
}

/** 某經濟單位目前未清的存款與借款(經濟單位卡片、徽章讀這裡)。 */
export function lendingsOf(lendings: Lendings, unit: UnitName): Lending[] {
  return Object.values(lendings).filter((l) => l.holder === unit)
}

/** 徽章上屬於某經濟單位的借貸:金融市場為全部,其餘為自己是存款人或借款人的。 */
function badgeLendings(lendings: Lendings, unit: UnitName): Lending[] {
  const all = Object.values(lendings)
  return unit === '金融市場' ? all : all.filter((l) => l.holder === unit)
}

/** 徽章用的餘額合計:負債(借款人)、存款(存款人);金融市場為放款與存款餘額總和。 */
export function lendingTotals(
  lendings: Lendings,
  unit: UnitName,
): { loan: number; deposit: number } {
  const mine = badgeLendings(lendings, unit)
  const sum = (kind: LendingKind) =>
    mine.filter((l) => l.kind === kind).reduce((a, l) => a + l.balance, 0)
  return { loan: sum('loan'), deposit: sum('deposit') }
}

/** 徽章上的負債(放款)、存款是否含逾期的一筆(逾期項目紅字)。 */
export function lendingOverdue(
  lendings: Lendings,
  unit: UnitName,
): Record<LendingKind, boolean> {
  const mine = badgeLendings(lendings, unit)
  const any = (kind: LendingKind) => mine.some((l) => l.kind === kind && l.overdue)
  return { loan: any('loan'), deposit: any('deposit') }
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
  /** 未清的存款與借款,依借貸線;每個存款人、借款人同時最多一筆。 */
  lendings: Lendings
  /** 金融市場在借貸上的累計收到(存款、借款人還本付息)與累計付出(放款、付存款人)。 */
  financialMarket: { received: number; paid: number }
}

export function initialMoney(): Money {
  return Object.fromEntries(UNITS.map((u) => [u.name, u.endowment])) as Money
}

/** 建立初始模擬狀態:貨幣量為稟賦、紀錄清空、週期歸零。 */
export function initialSim(): SimState {
  return {
    timeMs: 0,
    settledSlots: 0,
    money: initialMoney(),
    log: [],
    nextLogId: 1,
    lendings: {},
    financialMarket: { received: 0, paid: 0 },
  }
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

/** 一筆錢的移動與它的紀錄種類。 */
interface Transfer {
  kind: LogKind
  from: UnitName
  to: UnitName
  amount: number
}

/** 結算全域第 slotNo 個時段(0 起算),回傳新狀態。 */
function settleSlot(sim: SimState, slotNo: number, params: Params): SimState {
  const slotIndex = slotNo % SLOTS_PER_CYCLE
  const slot = SLOTS[slotIndex]
  const cycle = cycleOf(slotNo * SLOT_MS)
  const line = lineById(slot.line)
  let next: SimState = { ...sim, settledSlots: slotNo + 1 }

  if (slot.phase === 'pay') {
    const amount = slotAmount(sim, slotIndex, params)
    return transfer(next, line.id, cycle, { kind: 'payment', from: line.from, to: line.to, amount })
  }

  if (!isLendingLine(line.id)) return next
  const lineId = line.id
  const spec = LENDING_PARAMS[lineId]

  if (slot.phase === 'lend') {
    const amount = slotAmount(sim, slotIndex, params)
    if (amount === 0) return next
    const lending: Lending = {
      line: lineId,
      kind: spec.kind,
      holder: holderOf(line),
      principal: amount,
      rate: params[spec.rate],
      term: params.term,
      remainingCycles: params.term,
      balance: amount,
      overdue: false,
      startCycle: cycle,
    }
    next = { ...next, lendings: { ...next.lendings, [lineId]: lending } }
    return transfer(next, lineId, cycle, { kind: spec.kind, from: line.from, to: line.to, amount })
  }

  // ② 還款:錢沿線反向;先付利息再還本金
  const lending = sim.lendings[lineId]
  if (!lending) return next
  const { interest, principal } = repayment(sim, lineId)
  const payer = line.to
  const payee = line.from
  next = transfer(next, lineId, cycle, { kind: 'interest', from: payer, to: payee, amount: interest })
  next = transfer(next, lineId, cycle, {
    kind: 'principal',
    from: payer,
    to: payee,
    amount: principal,
  })
  // 付不出全額即逾期:未付利息併入餘額,記一筆逾期(應付而未付的金額,不移動錢)
  const due = amountDue(lending)
  const shortfall = due.interest + due.principal - interest - principal
  if (shortfall > 0) {
    next = appendLog(next, {
      cycle,
      kind: 'overdue',
      line: lineId,
      from: payer,
      to: payee,
      amount: shortfall,
    })
  }
  const balance = lending.balance + (due.interest - interest) - principal
  const lendings = { ...next.lendings }
  if (balance === 0) delete lendings[lineId]
  else
    lendings[lineId] = {
      ...lending,
      balance,
      remainingCycles: Math.max(1, lending.remainingCycles - 1),
      overdue: lending.overdue || shortfall > 0,
    }
  return { ...next, lendings }
}

/** 把一筆紀錄放到最近紀錄最上面(最多 LOG_LIMIT 筆)。 */
function appendLog(sim: SimState, entry: Omit<LogEntry, 'id'>): SimState {
  return {
    ...sim,
    log: [{ id: sim.nextLogId, ...entry }, ...sim.log].slice(0, LOG_LIMIT),
    nextLogId: sim.nextLogId + 1,
  }
}

/** 移動一筆錢、記紀錄並累計金融市場的收付;金額 0 不移動、不記錄。 */
function transfer(sim: SimState, line: LineId, cycle: number, t: Transfer): SimState {
  if (t.amount === 0) return sim
  const money = { ...sim.money }
  money[t.from] -= t.amount
  money[t.to] += t.amount
  const fm = sim.financialMarket
  const financialMarket = {
    received: fm.received + (t.to === '金融市場' ? t.amount : 0),
    paid: fm.paid + (t.from === '金融市場' ? t.amount : 0),
  }
  return appendLog({ ...sim, money, financialMarket }, { cycle, line, ...t })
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
  const line = lineById(slot.line)
  if (slot.phase !== 'pay') {
    if (!isLendingLine(line.id)) return 0
    const lending = sim.lendings[line.id]
    if (slot.phase === 'lend') {
      // 已有未清的同一筆時不再存入或借出
      if (lending) return 0
      return Math.max(0, Math.min(params[LENDING_PARAMS[line.id].amount], sim.money[line.from]))
    }
    const { interest, principal } = repayment(sim, line.id)
    return interest + principal
  }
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
  /** 金錢圓點的標示(如「稅收 6」「借款 20」「本金 20」);null 時不顯示金錢圓點。 */
  label: string | null
  /** ② 還款的利息硬幣標示(如「利息 2」);null 時不顯示硬幣。 */
  coinLabel: string | null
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
    ...flowLabels(sim, slot, amount),
  }
}

function flowLabels(
  sim: SimState,
  slot: Slot,
  amount: number,
): { label: string | null; coinLabel: string | null } {
  const line = slot.line
  if (slot.phase === 'pay' || !isLendingLine(line)) {
    return { label: `${lineById(line).name} ${amount}`, coinLabel: null }
  }
  if (slot.phase === 'lend') {
    const kind = LENDING_PARAMS[line].kind === 'deposit' ? '存款' : '借款'
    return { label: `${kind} ${amount}`, coinLabel: null }
  }
  const { interest, principal } = repayment(sim, line)
  return {
    label: principal > 0 ? `本金 ${principal}` : null,
    coinLabel: interest > 0 ? `利息 ${interest}` : null,
  }
}

// ── 模型資料(模型檢查的輸入) ─────────────────────────────────────

/** 模型資料:經濟單位、15 條線與 20 個時段;模型檢查以此為輸入。 */
export interface OpenEconomyModel {
  units: readonly EconomicUnit[]
  lines: readonly Line[]
  slots: readonly Slot[]
}

export const OPEN_ECONOMY_MODEL: OpenEconomyModel = { units: UNITS, lines: LINES, slots: SLOTS }

// ── 守恆檢查(spec §9) ─────────────────────────────────────────────

/** 一項檢查的結果(守恆檢查列、模型檢查卡片共用)。 */
export interface CheckResult {
  ok: boolean
  label: string
  /** 守恆檢查列顯示的目前數值。 */
  detail?: string
}

/** 基準:全系統貨幣量總和 = 稟賦總和(120)。 */
export const MONEY_BASELINE = UNITS.reduce((a, u) => a + u.endowment, 0)

/**
 * 守恆檢查列的三項:Σ 貨幣量 = 基準;金融市場的帳;
 * 各借款人負債 = 金融市場放款餘額、各存款人存款 = 金融市場存款餘額。
 */
export function conservation(
  sim: Pick<SimState, 'money' | 'lendings' | 'financialMarket'>,
): CheckResult[] {
  const total = Object.values(sim.money).reduce((a, b) => a + b, 0)
  const fmEndowment = UNITS.find((u) => u.name === '金融市場')?.endowment ?? 0
  const { received, paid } = sim.financialMarket
  const fmGain = sim.money['金融市場'] - fmEndowment
  const fm = lendingTotals(sim.lendings, '金融市場')
  const holders = UNITS.filter((u) => u.name !== '金融市場').map((u) =>
    lendingTotals(sim.lendings, u.name),
  )
  const sum = (k: 'loan' | 'deposit') => holders.reduce((a, t) => a + t[k], 0)
  return [
    {
      ok: total === MONEY_BASELINE,
      label: `Σ 貨幣量 = ${MONEY_BASELINE}`,
      detail: `${total}`,
    },
    {
      ok: fmGain === received - paid,
      label: '金融市場:貨幣量 − 稟賦 = 累計收到 − 累計付出',
      detail: `${fmGain} = ${received} − ${paid}`,
    },
    {
      ok: sum('loan') === fm.loan && sum('deposit') === fm.deposit,
      label: '負債餘額總和 = 放款餘額;存款餘額總和 = 存款餘額',
      detail: `負債 ${sum('loan')} / 放款 ${fm.loan};存款 ${sum('deposit')} / 存款 ${fm.deposit}`,
    },
  ]
}

// 模型檢查(spec §9):純函式,輸入模型、圖面上的線 id 與參數,回傳 7 項結果。
// 任一項未通過時模擬 actor 停在「模型檢查未通過」,動畫不啟動。
import {
  LENDING_HOLDERS,
  PARAM_SPECS,
  initialSim,
  isValidParam,
  lendingRole,
  settleFlow,
  type CheckResult,
  type Lending,
  type LendingLineId,
  type Line,
  type Money,
  type OpenEconomyModel,
  type Params,
  type Phase,
  type SettleFlow,
  type SimState,
  type UnitRole,
} from './openEconomyModel'

export type { CheckResult }

const ROLES: readonly UnitRole[] = ['經濟主體', '市場']
const LINE_COUNT = 15
/** 代表狀態中每個經濟單位的貨幣量:夠付任何一筆,讓每筆都實際移動錢。 */
const REPRESENTATIVE_MONEY = 100

const count = <T>(xs: readonly T[], pred: (x: T) => boolean) => xs.filter(pred).length

/**
 * 結算一筆前的代表狀態:每個單位都有錢;② 還款時這條線有一筆到期的未清借貸。
 */
function representativeSim(model: OpenEconomyModel, phase: Phase, line: Line): SimState {
  const money = Object.fromEntries(
    model.units.map((u) => [u.name, REPRESENTATIVE_MONEY]),
  ) as Money
  const sim: SimState = { ...initialSim(), money }
  const role = lendingRole(line)
  if (phase !== 'repay' || !role) return sim
  const lending: Lending = {
    line: line.id as LendingLineId,
    kind: role.kind,
    holder: role.holder,
    principal: 10,
    rate: 10,
    term: 1,
    remainingCycles: 1,
    balance: 10,
    overdue: false,
    startCycle: 0,
  }
  return { ...sim, lendings: { [line.id]: lending } }
}

/**
 * 以結算規則實際結算一筆:兩端的貨幣量增減相加為 0,其他經濟單位不變。
 */
function settlesBalanced(
  model: OpenEconomyModel,
  phase: Phase,
  line: Line,
  params: Params,
  settle: SettleFlow,
): boolean {
  const before = representativeSim(model, phase, line)
  const after = settle(before, phase, line, params)
  const delta = (name: keyof Money) => after.money[name] - before.money[name]
  const others = model.units.filter((u) => u.name !== line.from && u.name !== line.to)
  return delta(line.from) + delta(line.to) === 0 && others.every((u) => delta(u.name) === 0)
}

/** 一條線會結算的階段:支付在 pay;借貸在 ① lend 與 ② repay。 */
const phasesOf = (line: Line): Phase[] => (line.kind === 'payment' ? ['pay'] : ['lend', 'repay'])

export function validateModel(
  model: OpenEconomyModel,
  diagramLineIds: readonly string[],
  params: Params,
  settle: SettleFlow = settleFlow,
): CheckResult[] {
  const { units, lines, slots } = model
  const unitNames = new Set<string>(units.map((u) => u.name))
  const lendingLines = lines.filter((l) => l.kind === 'lending')
  const roles = lendingLines.map(lendingRole)

  const fieldsComplete = units.every(
    (u) =>
      typeof u.name === 'string' &&
      (u.name as string) !== '' &&
      ROLES.includes(u.role) &&
      typeof u.endowment === 'number' &&
      Number.isFinite(u.endowment),
  )

  // 支付在 pay 時段恰好一次;借貸在 ① lend 與 ② repay 時段各恰好一次;時段不引用不存在的線
  const drawn = new Set(diagramLineIds)
  const lineIds = new Set(lines.map((l) => l.id))
  const slotsOf = (l: Line, phase: Phase) =>
    count(slots, (s) => s.line === l.id && s.phase === phase)
  const oneEach =
    lines.length === LINE_COUNT &&
    lineIds.size === LINE_COUNT &&
    lines.every((l) =>
      l.kind === 'payment'
        ? slotsOf(l, 'pay') === 1 && slotsOf(l, 'lend') + slotsOf(l, 'repay') === 0
        : l.kind === 'lending' &&
          slotsOf(l, 'lend') === 1 &&
          slotsOf(l, 'repay') === 1 &&
          slotsOf(l, 'pay') === 0,
    ) &&
    slots.every((s) => lineIds.has(s.line)) &&
    lines.every((l) => drawn.has(l.id))

  // 兩端是模型中不同的經濟單位,且以結算規則實際結算每一筆時兩端增減相加為 0
  const balanced = lines.every(
    (l) =>
      unitNames.has(l.from) &&
      unitNames.has(l.to) &&
      l.from !== l.to &&
      phasesOf(l).every((phase) => settlesBalanced(model, phase, l, params, settle)),
  )

  const rolesAllowed = roles.every(
    (r) => r !== null && LENDING_HOLDERS[r.kind].includes(r.holder),
  )

  const known = roles.filter((r) => r !== null)
  const atMostOne = known.every(
    (r) => count(known, (o) => o.kind === r.kind && o.holder === r.holder) === 1,
  )

  const paramsValid = PARAM_SPECS.every((s) => isValidParam(s.key, params[s.key]))

  const endowmentsNonNegative = units.every(
    (u) => typeof u.endowment === 'number' && u.endowment >= 0,
  )

  return [
    { ok: fieldsComplete, label: '每個經濟單位欄位齊全(名稱、角色、稟賦)' },
    { ok: oneEach, label: '15 條線各自恰好對應一筆支付或借貸,且都存在於圖面' },
    { ok: balanced, label: '每筆支付、借貸兩端的貨幣量增減相加為 0' },
    {
      ok: rolesAllowed,
      label: '只有家戶、世界其他地區有存款;只有政府、企業、世界其他地區有借款',
    },
    { ok: atMostOne, label: '每個存款人、借款人同時最多一筆未清' },
    { ok: paramsValid, label: '參數皆在範圍內' },
    { ok: endowmentsNonNegative, label: '稟賦皆非負' },
  ]
}

/** 7 項是否全部通過。 */
export const allPassed = (results: readonly CheckResult[]) => results.every((r) => r.ok)

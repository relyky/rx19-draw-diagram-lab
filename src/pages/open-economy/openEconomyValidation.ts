// 模型檢查(spec §9):純函式,輸入模型、圖面上的線 id 與參數,回傳 7 項結果。
// 任一項未通過時模擬 actor 停在「模型檢查未通過」,動畫不啟動。
import {
  PARAM_SPECS,
  isValidParam,
  type CheckResult,
  type Line,
  type OpenEconomyModel,
  type Params,
  type UnitName,
} from './openEconomyModel'

export type { CheckResult }

const ROLES = ['經濟主體', '市場']
const FINANCIAL_MARKET: UnitName = '金融市場'
const DEPOSITORS: readonly string[] = ['家戶', '世界其他地區']
const BORROWERS: readonly string[] = ['政府', '企業', '世界其他地區']
const LINE_COUNT = 15

/** 借貸線的種類與存款人或借款人:錢流向金融市場為存款、從金融市場流出為借款。 */
function lendingRole(line: Line): { kind: 'deposit' | 'loan'; holder: string } | null {
  if (line.to === FINANCIAL_MARKET && line.from !== FINANCIAL_MARKET)
    return { kind: 'deposit', holder: line.from }
  if (line.from === FINANCIAL_MARKET && line.to !== FINANCIAL_MARKET)
    return { kind: 'loan', holder: line.to }
  return null
}

const count = <T>(xs: readonly T[], pred: (x: T) => boolean) => xs.filter(pred).length

export function validateModel(
  model: OpenEconomyModel,
  diagramLineIds: readonly string[],
  params: Params,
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
  const slotsOf = (l: Line, phase: string) =>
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

  // 每筆都是同一金額從一端移到另一端:兩端是不同的經濟單位時增減相加為 0
  const balanced = lines.every(
    (l) => unitNames.has(l.from) && unitNames.has(l.to) && l.from !== l.to,
  )

  const rolesAllowed = roles.every(
    (r) =>
      r !== null &&
      (r.kind === 'deposit' ? DEPOSITORS.includes(r.holder) : BORROWERS.includes(r.holder)),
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

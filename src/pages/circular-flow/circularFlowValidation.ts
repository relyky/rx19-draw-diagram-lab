import { PARAM_SPECS, endowments, isValidParam } from './circularFlowModel'
import type {
  CircularFlowModel,
  Flow,
  FlowKind,
  RealKind,
  SimParams,
  SimParamKey,
  TransformationKey,
  UnitName,
} from './circularFlowModel'

export interface CheckResult {
  ok: boolean
  label: string
}

const REQUIRED_FIELDS = [
  'name',
  'role',
  'factor',
  'goods',
  'currency',
  'flows',
  'transformations',
] as const

/** 每種轉化應屬的經濟單位與投入、產出的實體量。 */
const TRANSFORMATION_RULES: {
  key: TransformationKey
  label: string
  owner: UnitName
  input: RealKind
  output: RealKind
}[] = [
  { key: 'produce', label: '生產', owner: '企業', input: 'factor', output: 'goods' },
  { key: 'consume', label: '消費', owner: '家戶', input: 'goods', output: 'factor' },
]

interface PairFlow {
  unit: UnitName
  flow: Flow
}

/** 實體流的方向:取有在搬的那種實體量。 */
const realDir = (f: Flow) => (f.factor_dir !== 0 ? f.factor_dir : f.goods_dir)

/** 路徑方向(付出 → 收到)是否與交易表一致:方向為負者付出、為正者收到。 */
function directionMatches(
  model: CircularFlowModel,
  pathId: string,
  kind: FlowKind,
  items: PairFlow[],
  dir: (f: Flow) => number,
): boolean {
  const path = model.paths[pathId]
  const giver = items.find((x) => dir(x.flow) < 0)
  const receiver = items.find((x) => dir(x.flow) > 0)
  return (
    !!path &&
    !!giver &&
    !!receiver &&
    path.kind === kind &&
    path.from === giver.unit &&
    path.to === receiver.unit
  )
}

/**
 * 檢查模型資料、模擬參數與圖面路徑是否一致;任一項未通過時不應啟動動畫。
 * diagramPathIds:圖面上實際繪出的路徑 id。
 */
export function validateModel(
  model: CircularFlowModel,
  diagramPathIds: readonly string[],
  params: SimParams,
): CheckResult[] {
  const results: CheckResult[] = []
  const check = (ok: boolean, label: string) => results.push({ ok, label })

  for (const u of model.units) {
    check(
      REQUIRED_FIELDS.every((k) => k in u),
      `${u.name}：欄位 ${REQUIRED_FIELDS.join(' / ')} 齊全`,
    )
  }

  const unitOf = new Map(model.units.map((u) => [u.name, u]))
  const usedPaths: string[] = []
  for (const tx of model.transactions) {
    usedPaths.push(tx.realPath, tx.moneyPath)

    const items = tx.pairs.map(([unit, key]) => ({ unit, flow: unitOf.get(unit)?.flows?.[key] }))
    const exists = items.every((x) => x.flow !== undefined)
    check(exists, `${tx.name}：引用的 flow 鍵都存在`)
    if (exists) {
      const pairFlows = items as PairFlow[]

      const movesFactor = pairFlows.some((x) => x.flow.factor_dir !== 0)
      const movesGoods = pairFlows.some((x) => x.flow.goods_dir !== 0)
      check(movesFactor !== movesGoods, `${tx.name}：實體流恰好搬一種實體量`)

      // 兩端以同一數量結算,方向相加為 0 即任何數量下增減相加為 0。
      const sumsToZero = (['factor_dir', 'goods_dir', 'currency_dir'] as const).every(
        (k) => pairFlows.reduce((a, x) => a + x.flow[k], 0) === 0,
      )
      check(sumsToZero, `${tx.name}：factor、goods、currency 兩端增減各自相加為 0`)

      check(
        directionMatches(model, tx.realPath, 'real', pairFlows, realDir),
        `${tx.name}：實體流箭頭方向與交易表一致`,
      )
      check(
        directionMatches(model, tx.moneyPath, 'money', pairFlows, (f) => f.currency_dir),
        `${tx.name}：貨幣流箭頭方向與交易表一致`,
      )
    }

    if (tx.then) {
      const [unit, key] = tx.then
      check(
        unitOf.get(unit)?.transformations?.[key] !== undefined,
        `${tx.name}：後續轉化鍵存在`,
      )
    }
  }

  for (const rule of TRANSFORMATION_RULES) {
    const owners = model.units.filter((u) => u.transformations?.[rule.key] !== undefined)
    const t = owners[0]?.transformations[rule.key]
    const ok =
      owners.length === 1 &&
      owners[0].name === rule.owner &&
      !!t &&
      t[`${rule.input}_dir`] === -1 &&
      t[`${rule.output}_dir`] === 1
    check(ok, `${rule.label}：只屬於${rule.owner}，${rule.input} → ${rule.output}`)
  }

  check(
    // 檢查實際稟賦:家戶 factor 取當下的上限 L,而非模型資料上的值
    Object.values(endowments(model, params)).every(
      (h) => h.factor >= 0 && h.goods >= 0 && h.currency >= 0,
    ),
    '經濟單位稟賦皆非負',
  )

  for (const key of Object.keys(PARAM_SPECS) as SimParamKey[]) {
    const { name, symbol, min, max } = PARAM_SPECS[key]
    check(isValidParam(key, params[key]), `${name} ${symbol} 為 ${min}–${max} 的整數`)
  }

  const pathIds = Object.keys(model.paths)
  const onePerPath =
    usedPaths.length === pathIds.length &&
    new Set(usedPaths).size === pathIds.length &&
    usedPaths.every((id) => id in model.paths)
  check(onePerPath, `${pathIds.length} 條路徑各自恰好對應一筆交易`)

  const drawn = new Set(diagramPathIds)
  check(
    pathIds.every((id) => drawn.has(id)),
    '路徑皆存在於圖面',
  )
  return results
}

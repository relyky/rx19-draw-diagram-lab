import type { CircularFlowModel, Flow, FlowKind, UnitName } from './circularFlowModel'

export interface CheckResult {
  ok: boolean
  label: string
}

const REQUIRED_FIELDS = ['name', 'role', 'goods_count', 'currency', 'flows'] as const

interface PairFlow {
  unit: UnitName
  flow: Flow
}

/** 路徑方向(付出 → 收到)是否與交易表一致:delta 為負者付出、為正者收到。 */
function directionMatches(
  model: CircularFlowModel,
  pathId: string,
  kind: FlowKind,
  items: PairFlow[],
  delta: (f: Flow) => number,
): boolean {
  const path = model.paths[pathId]
  const giver = items.find((x) => delta(x.flow) < 0)
  const receiver = items.find((x) => delta(x.flow) > 0)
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
 * 檢查模型資料與圖面路徑是否一致;任一項未通過時不應啟動動畫。
 * diagramPathIds:圖面上實際繪出的路徑 id。
 */
export function validateModel(
  model: CircularFlowModel,
  diagramPathIds: readonly string[],
): CheckResult[] {
  const results: CheckResult[] = []
  const check = (ok: boolean, label: string) => results.push({ ok, label })

  for (const u of model.units) {
    check(
      REQUIRED_FIELDS.every((k) => k in u),
      `${u.name}：欄位 name / role / goods_count / currency / flows 齊全`,
    )
  }

  const flowsOf = new Map(model.units.map((u) => [u.name, u.flows]))
  const usedPaths: string[] = []
  for (const tx of model.transactions) {
    usedPaths.push(tx.goodsPath, tx.moneyPath)

    const items = tx.pairs.map(([unit, key]) => ({ unit, flow: flowsOf.get(unit)?.[key] }))
    const exists = items.every((x) => x.flow !== undefined)
    check(exists, `${tx.name}：引用的 flow 鍵都存在`)
    if (!exists) continue
    const pairFlows = items as PairFlow[]

    const goodsSum = pairFlows.reduce((a, x) => a + x.flow.goods_delta, 0)
    const currencySum = pairFlows.reduce((a, x) => a + x.flow.currency_delta, 0)
    check(goodsSum === 0 && currencySum === 0, `${tx.name}：goods 與 currency 兩端增減各自相加為 0`)

    check(
      directionMatches(model, tx.goodsPath, 'goods', pairFlows, (f) => f.goods_delta),
      `${tx.name}：實體流箭頭方向與交易表一致`,
    )
    check(
      directionMatches(model, tx.moneyPath, 'money', pairFlows, (f) => f.currency_delta),
      `${tx.name}：貨幣流箭頭方向與交易表一致`,
    )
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

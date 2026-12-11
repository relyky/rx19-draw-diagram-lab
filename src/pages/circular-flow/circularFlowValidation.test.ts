import { describe, expect, it } from 'vitest'
import { CIRCULAR_FLOW_MODEL, DEFAULT_PARAMS } from './circularFlowModel'
import type { CircularFlowModel, SimParams } from './circularFlowModel'
import { validateModel } from './circularFlowValidation'

const DIAGRAM_PATHS = [
  'path-goods-1',
  'path-goods-2',
  'path-goods-3',
  'path-goods-4',
  'path-money-1',
  'path-money-2',
  'path-money-3',
  'path-money-4',
]

const cloneModel = (): CircularFlowModel => structuredClone(CIRCULAR_FLOW_MODEL)
const failed = (
  model: CircularFlowModel,
  paths = DIAGRAM_PATHS,
  params: SimParams = DEFAULT_PARAMS,
) =>
  validateModel(model, paths, params)
    .filter((r) => !r.ok)
    .map((r) => r.label)

describe('validateModel', () => {
  it('正式模型全部通過', () => {
    const results = validateModel(CIRCULAR_FLOW_MODEL, DIAGRAM_PATHS, DEFAULT_PARAMS)
    expect(results.length).toBeGreaterThan(0)
    expect(results.filter((r) => !r.ok)).toEqual([])
  })

  it('逐項列出每個經濟單位、每筆交易、轉化與模擬參數的檢查', () => {
    const labels = validateModel(CIRCULAR_FLOW_MODEL, DIAGRAM_PATHS, DEFAULT_PARAMS).map(
      (r) => r.label,
    )
    expect(labels).toContain(
      '家戶：欄位 name / role / factor / goods / currency / flows / transformations 齊全',
    )
    expect(labels).toContain('勞動與土地：引用的 flow 鍵都存在')
    expect(labels).toContain('勞動與土地：實體流恰好搬一種實體量')
    expect(labels).toContain('勞動與土地：factor、goods、currency 兩端增減各自相加為 0')
    expect(labels).toContain('勞動與土地：實體流箭頭方向與交易表一致')
    expect(labels).toContain('勞動與土地：貨幣流箭頭方向與交易表一致')
    expect(labels).toContain('生產要素：後續轉化鍵存在')
    expect(labels).toContain('買回商品：後續轉化鍵存在')
    expect(labels).not.toContain('勞動與土地：後續轉化鍵存在')
    expect(labels).toContain('生產：只屬於企業，factor → goods')
    expect(labels).toContain('消費：只屬於家戶，goods → factor')
    expect(labels).toContain('經濟單位稟賦皆非負')
    expect(labels).toContain('生產力 P 為 1–5 的整數')
    expect(labels).toContain('生活耗用 U 為 1–5 的整數')
    expect(labels).toContain('上限 L 為 1–20 的整數')
    expect(labels).toContain('8 條路徑各自恰好對應一筆交易')
    expect(labels).toContain('路徑皆存在於圖面')
  })

  it('經濟單位缺欄位時不通過', () => {
    const model = cloneModel()
    delete (model.units[1] as Partial<(typeof model.units)[number]>).transformations
    expect(failed(model)).toEqual([
      '企業：欄位 name / role / factor / goods / currency / flows / transformations 齊全',
      '生產要素：後續轉化鍵存在',
      '生產：只屬於企業，factor → goods',
    ])
  })

  it('交易引用不存在的 flow 鍵時不通過', () => {
    const model = cloneModel()
    model.transactions[2].pairs[0] = ['企業', 'to_nowhere']
    expect(failed(model)).toEqual(['產出商品：引用的 flow 鍵都存在'])
  })

  it('實體流同時搬 factor 與 goods 時不通過', () => {
    const model = cloneModel()
    model.units[0].flows.to_factor_market.goods_dir = -1
    model.units[3].flows.from_household.goods_dir = 1
    expect(failed(model)).toEqual(['勞動與土地：實體流恰好搬一種實體量'])
  })

  it('實體流什麼都沒搬時不通過', () => {
    const model = cloneModel()
    model.units[0].flows.to_factor_market.factor_dir = 0
    model.units[3].flows.from_household.factor_dir = 0
    expect(failed(model)).toContain('勞動與土地：實體流恰好搬一種實體量')
  })

  it('改壞一筆 delta 使兩端不相加為 0 時不通過', () => {
    const model = cloneModel()
    model.units[0].flows.to_factor_market.currency_dir = -1
    expect(failed(model)).toContain('勞動與土地：factor、goods、currency 兩端增減各自相加為 0')
  })

  it('實體流路徑方向與交易表相反時不通過', () => {
    const model = cloneModel()
    model.paths['path-goods-1'] = { kind: 'real', from: '生產要素市場', to: '家戶' }
    expect(failed(model)).toEqual(['勞動與土地：實體流箭頭方向與交易表一致'])
  })

  it('貨幣流路徑方向與交易表相反時不通過', () => {
    const model = cloneModel()
    model.paths['path-money-4'] = { kind: 'money', from: '家戶', to: '生產要素市場' }
    expect(failed(model)).toEqual(['勞動與土地：貨幣流箭頭方向與交易表一致'])
  })

  it('交易指定的後續轉化鍵不存在時不通過', () => {
    const model = cloneModel()
    model.transactions[3].then = ['企業', 'consume']
    expect(failed(model)).toEqual(['買回商品：後續轉化鍵存在'])
  })

  it('生產放在家戶時不通過', () => {
    const model = cloneModel()
    model.units[0].transformations.produce = { factor_dir: -1, goods_dir: 1 }
    expect(failed(model)).toEqual(['生產：只屬於企業，factor → goods'])
  })

  it('生產方向相反時不通過', () => {
    const model = cloneModel()
    model.units[1].transformations.produce = { factor_dir: 1, goods_dir: -1 }
    expect(failed(model)).toEqual(['生產：只屬於企業，factor → goods'])
  })

  it('消費放在市場時不通過', () => {
    const model = cloneModel()
    model.units[2].transformations.consume = { factor_dir: 1, goods_dir: -1 }
    expect(failed(model)).toEqual(['消費：只屬於家戶，goods → factor'])
  })

  it('經濟單位稟賦為負時不通過', () => {
    const model = cloneModel()
    model.units[2].currency = -1
    expect(failed(model)).toEqual(['經濟單位稟賦皆非負'])
  })

  it('稟賦檢查以實際稟賦為準:家戶 factor 取上限 L,不看模型資料上的值', () => {
    const model = cloneModel()
    model.units[0].factor = -1
    expect(failed(model)).toEqual([])
  })

  it.each([0, 6, 1.5, Number.NaN])('生產力 P 為 %s 時不通過', (bad) => {
    expect(
      failed(CIRCULAR_FLOW_MODEL, DIAGRAM_PATHS, { ...DEFAULT_PARAMS, productivity: bad }),
    ).toEqual(['生產力 P 為 1–5 的整數'])
  })

  it.each([0, 6, 1.5])('生活耗用 U 為 %s 時不通過', (bad) => {
    expect(failed(CIRCULAR_FLOW_MODEL, DIAGRAM_PATHS, { ...DEFAULT_PARAMS, upkeep: bad })).toEqual(
      ['生活耗用 U 為 1–5 的整數'],
    )
  })

  it.each([0, 21, 2.5])('上限 L 為 %s 時不通過', (bad) => {
    expect(
      failed(CIRCULAR_FLOW_MODEL, DIAGRAM_PATHS, { ...DEFAULT_PARAMS, laborCap: bad }),
    ).toEqual(['上限 L 為 1–20 的整數'])
  })

  it('上限 L 為 20 時通過', () => {
    expect(failed(CIRCULAR_FLOW_MODEL, DIAGRAM_PATHS, { ...DEFAULT_PARAMS, laborCap: 20 })).toEqual(
      [],
    )
  })

  it('同一路徑被兩筆交易共用時不通過', () => {
    const model = cloneModel()
    model.transactions[3].moneyPath = 'path-money-4'
    expect(failed(model)).toContain('8 條路徑各自恰好對應一筆交易')
  })

  it('路徑不存在於圖面時不通過', () => {
    expect(failed(CIRCULAR_FLOW_MODEL, DIAGRAM_PATHS.slice(1))).toEqual(['路徑皆存在於圖面'])
  })
})

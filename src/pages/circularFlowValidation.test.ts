import { describe, expect, it } from 'vitest'
import { CIRCULAR_FLOW_MODEL } from './circularFlowModel'
import type { CircularFlowModel } from './circularFlowModel'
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
const failed = (model: CircularFlowModel, paths = DIAGRAM_PATHS) =>
  validateModel(model, paths)
    .filter((r) => !r.ok)
    .map((r) => r.label)

describe('validateModel', () => {
  it('正常資料全部通過', () => {
    const results = validateModel(CIRCULAR_FLOW_MODEL, DIAGRAM_PATHS)
    expect(results.length).toBeGreaterThan(0)
    expect(results.filter((r) => !r.ok)).toEqual([])
  })

  it('逐項列出每個經濟單位、每筆交易的檢查', () => {
    const labels = validateModel(CIRCULAR_FLOW_MODEL, DIAGRAM_PATHS).map((r) => r.label)
    expect(labels).toContain('家戶：欄位 name / role / goods_count / currency / flows 齊全')
    expect(labels).toContain('勞動與土地：引用的 flow 鍵都存在')
    expect(labels).toContain('勞動與土地：goods 與 currency 兩端增減各自相加為 0')
    expect(labels).toContain('勞動與土地：實體流箭頭方向與交易表一致')
    expect(labels).toContain('勞動與土地：貨幣流箭頭方向與交易表一致')
    expect(labels).toContain('8 條路徑各自恰好對應一筆交易')
    expect(labels).toContain('路徑皆存在於圖面')
  })

  it('經濟單位缺欄位時不通過', () => {
    const model = cloneModel()
    delete (model.units[1] as Partial<(typeof model.units)[number]>).role
    expect(failed(model)).toEqual(['企業：欄位 name / role / goods_count / currency / flows 齊全'])
  })

  it('交易引用不存在的 flow 鍵時不通過', () => {
    const model = cloneModel()
    model.transactions[2].pairs[0] = ['企業', 'to_nowhere']
    expect(failed(model)).toEqual(['產出商品：引用的 flow 鍵都存在'])
  })

  it('改壞一筆 delta 使兩端不相加為 0 時不通過', () => {
    const model = cloneModel()
    model.units[0].flows.to_factor_market.currency_delta = 2
    expect(failed(model)).toContain('勞動與土地：goods 與 currency 兩端增減各自相加為 0')
  })

  it('實體流路徑方向與交易表相反時不通過', () => {
    const model = cloneModel()
    model.paths['path-goods-1'] = { kind: 'goods', from: '生產要素市場', to: '家戶' }
    expect(failed(model)).toEqual(['勞動與土地：實體流箭頭方向與交易表一致'])
  })

  it('貨幣流路徑方向與交易表相反時不通過', () => {
    const model = cloneModel()
    model.paths['path-money-4'] = { kind: 'money', from: '家戶', to: '生產要素市場' }
    expect(failed(model)).toEqual(['勞動與土地：貨幣流箭頭方向與交易表一致'])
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

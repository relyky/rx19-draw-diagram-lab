import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PARAMS,
  OPEN_ECONOMY_MODEL,
  settleFlow,
  type OpenEconomyModel,
  type Params,
  type SettleFlow,
} from './openEconomyModel'
import { validateModel } from './openEconomyValidation'

const DIAGRAM_LINE_IDS = [
  'wage-firm',
  'wage-household',
  'tax',
  'transfer',
  'consumption',
  'government-purchase',
  'investment',
  'export',
  'import',
  'gdp',
  'deposit-household',
  'deposit-rest-of-world',
  'loan-government',
  'loan-firm',
  'loan-rest-of-world',
]

const LABELS = [
  '每個經濟單位欄位齊全(名稱、角色、稟賦)',
  '15 條線各自恰好對應一筆支付或借貸,且都存在於圖面',
  '每筆支付、借貸兩端的貨幣量增減相加為 0',
  '只有家戶、世界其他地區有存款;只有政府、企業、世界其他地區有借款',
  '每個存款人、借款人同時最多一筆未清',
  '參數皆在範圍內',
  '稟賦皆非負',
]

const clone = (): OpenEconomyModel => structuredClone(OPEN_ECONOMY_MODEL) as OpenEconomyModel

/** 未通過的項目(以規格的項次 1–7 表示)。 */
function failedItems(
  model: OpenEconomyModel = OPEN_ECONOMY_MODEL,
  lineIds: readonly string[] = DIAGRAM_LINE_IDS,
  params: Params = DEFAULT_PARAMS,
  settle?: SettleFlow,
): number[] {
  return validateModel(model, lineIds, params, settle)
    .map((r, i) => (r.ok ? 0 : i + 1))
    .filter((n) => n > 0)
}

describe('模型檢查', () => {
  it('正式模型、完整圖面與預設參數下 7 項依規格順序全部通過', () => {
    const results = validateModel(OPEN_ECONOMY_MODEL, DIAGRAM_LINE_IDS, DEFAULT_PARAMS)
    expect(results.map((r) => r.label)).toEqual(LABELS)
    expect(results.every((r) => r.ok)).toBe(true)
  })

  describe('1. 經濟單位欄位齊全', () => {
    it('✗ 缺稟賦', () => {
      const model = clone()
      delete (model.units[0] as Partial<(typeof model.units)[0]>).endowment
      expect(failedItems(model)).toContain(1)
    })

    it('✗ 角色不是經濟主體或市場', () => {
      const model = clone()
      ;(model.units[1] as { role: string }).role = '銀行'
      expect(failedItems(model)).toEqual([1])
    })

    it('✗ 名稱空白', () => {
      const model = clone()
      ;(model.units[2] as { name: string }).name = ''
      expect(failedItems(model)).toContain(1)
    })
  })

  describe('2. 15 條線各自恰好對應一筆支付或借貸,且都存在於圖面', () => {
    it('✓ 圖面線 id 順序不同也通過', () => {
      expect(failedItems(OPEN_ECONOMY_MODEL, [...DIAGRAM_LINE_IDS].reverse())).toEqual([])
    })

    it('✗ 圖面少一條線', () => {
      expect(failedItems(OPEN_ECONOMY_MODEL, DIAGRAM_LINE_IDS.slice(1))).toEqual([2])
    })

    it('✗ 模型少一條線', () => {
      const model = clone()
      model.lines = model.lines.filter((l) => l.id !== 'tax')
      model.slots = model.slots.filter((s) => s.line !== 'tax')
      expect(failedItems(model)).toEqual([2])
    })

    it('✗ 一條支付線在時段中出現兩次', () => {
      const model = clone()
      model.slots = model.slots.map((s) => (s.line === 'gdp' ? { ...s, line: 'tax' } : s))
      expect(failedItems(model)).toEqual([2])
    })

    it('✗ 借貸線沒有 ② 還款時段', () => {
      const model = clone()
      model.slots = model.slots.filter((s) => !(s.line === 'loan-firm' && s.phase === 'repay'))
      expect(failedItems(model)).toEqual([2])
    })
  })

  describe('3. 每筆支付、借貸兩端的貨幣量增減相加為 0', () => {
    /** 以實際的結算規則結算,再對指定的線竄改結果。 */
    const faulty =
      (lineId: string, phase: string, tamper: (m: Record<string, number>) => void): SettleFlow =>
      (sim, p, line, params) => {
        const next = settleFlow(sim, p, line, params)
        if (line.id !== lineId || p !== phase) return next
        const money = { ...next.money }
        tamper(money)
        return { ...next, money }
      }
    const failedWith = (settle: SettleFlow) =>
      failedItems(OPEN_ECONOMY_MODEL, DIAGRAM_LINE_IDS, DEFAULT_PARAMS, settle)

    it('✓ 以實際結算規則結算每筆支付、① 借貸與 ② 還款', () => {
      expect(failedWith(settleFlow)).toEqual([])
    })

    it('✗ 支付只加給收款方、沒扣付款方', () => {
      expect(failedWith(faulty('tax', 'pay', (m) => (m.家戶 += 6)))).toEqual([3])
    })

    it('✗ ① 借出時金融市場多扣一元', () => {
      expect(failedWith(faulty('loan-firm', 'lend', (m) => (m.金融市場 -= 1)))).toEqual([3])
    })

    it('✗ ② 還款時錢流到第三個經濟單位(兩端相加為 0,但動到其他單位)', () => {
      expect(
        failedWith(
          faulty('deposit-household', 'repay', (m) => {
            m.世界其他地區 -= 1
            m.企業 += 1
          }),
        ),
      ).toEqual([3])
    })

    it('✗ 付款方與收款方是同一個經濟單位', () => {
      const model = clone()
      model.lines = model.lines.map((l) => (l.id === 'tax' ? { ...l, to: '家戶' } : l))
      expect(failedItems(model)).toContain(3)
    })

    it('✗ 收款方不是模型中的經濟單位', () => {
      const model = clone()
      model.lines = model.lines.map((l) =>
        l.id === 'import' ? { ...l, to: '火星' as (typeof l)['to'] } : l,
      )
      expect(failedItems(model)).toContain(3)
    })
  })

  describe('4. 存款人與借款人', () => {
    it('✗ 企業有存款', () => {
      const model = clone()
      model.lines = model.lines.map((l) =>
        l.id === 'deposit-household' ? { ...l, from: '企業' } : l,
      )
      expect(failedItems(model)).toContain(4)
    })

    it('✗ 家戶有借款', () => {
      const model = clone()
      model.lines = model.lines.map((l) =>
        l.id === 'loan-government' ? { ...l, to: '家戶' } : l,
      )
      expect(failedItems(model)).toContain(4)
    })

    it('✗ 借貸線沒有經過金融市場', () => {
      const model = clone()
      model.lines = model.lines.map((l) =>
        l.id === 'loan-firm' ? { ...l, from: '家戶' } : l,
      )
      expect(failedItems(model)).toContain(4)
    })
  })

  describe('5. 每個存款人、借款人同時最多一筆未清', () => {
    it('✗ 政府有兩條借款線', () => {
      const model = clone()
      model.lines = model.lines.map((l) =>
        l.id === 'loan-firm' ? { ...l, to: '政府' } : l,
      )
      expect(failedItems(model)).toEqual([5])
    })

    it('✓ 世界其他地區同時有一筆存款與一筆借款', () => {
      const holders = OPEN_ECONOMY_MODEL.lines.filter(
        (l) => l.kind === 'lending' && (l.from === '世界其他地區' || l.to === '世界其他地區'),
      )
      expect(holders).toHaveLength(2)
      expect(failedItems()).not.toContain(5)
    })
  })

  describe('6. 參數皆在範圍內', () => {
    it.each([
      ['wage', 51],
      ['term', 0],
      ['loanRate', 2.5],
      ['depositHousehold', -1],
    ] as const)('✗ %s = %s', (key, value) => {
      expect(failedItems(OPEN_ECONOMY_MODEL, DIAGRAM_LINE_IDS, { ...DEFAULT_PARAMS, [key]: value })).toEqual([6])
    })

    it('✓ 範圍的上下限', () => {
      expect(
        failedItems(OPEN_ECONOMY_MODEL, DIAGRAM_LINE_IDS, { ...DEFAULT_PARAMS, wage: 50, term: 1 }),
      ).toEqual([])
    })
  })

  describe('7. 稟賦皆非負', () => {
    it('✗ 稟賦為負', () => {
      const model = clone()
      model.units = model.units.map((u) => (u.name === '金融市場' ? { ...u, endowment: -1 } : u))
      expect(failedItems(model)).toEqual([7])
    })

    it('✓ 稟賦為 0', () => {
      const model = clone()
      model.units = model.units.map((u) => (u.name === '金融市場' ? { ...u, endowment: 0 } : u))
      expect(failedItems(model)).toEqual([])
    })
  })
})

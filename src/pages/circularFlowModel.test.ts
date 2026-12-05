import { describe, expect, it } from 'vitest'
import { CIRCULAR_FLOW_MODEL, advance, initialSim, totals } from './circularFlowModel'

const model = CIRCULAR_FLOW_MODEL

describe('initialSim', () => {
  it('經濟單位從稟賦開始,無交易紀錄', () => {
    const sim = initialSim(model)
    expect(sim.timeMs).toBe(0)
    expect(sim.holdings).toEqual({
      家戶: { goods_count: 10, currency: 10 },
      企業: { goods_count: 0, currency: 30 },
      商品與服務市場: { goods_count: 0, currency: 0 },
      生產要素市場: { goods_count: 0, currency: 0 },
    })
    expect(sim.log).toEqual([])
  })
})

describe('advance', () => {
  it('第 3 秒「勞動與土地」交易抵達,兩端同時結算,市場可暫時為負', () => {
    const sim = advance(model, initialSim(model), 3000)
    expect(sim.holdings['家戶']).toEqual({ goods_count: 9, currency: 11 })
    expect(sim.holdings['生產要素市場']).toEqual({ goods_count: 1, currency: -1 })
    expect(sim.holdings['企業']).toEqual({ goods_count: 0, currency: 30 })
  })
})

describe('advance:交易時序', () => {
  it('四筆交易依序錯開 0.75 秒,各以 3 秒為一週期', () => {
    let sim = advance(model, initialSim(model), 2999)
    expect(sim.log).toEqual([])
    sim = advance(model, sim, 1) // 3.00 秒
    expect(sim.log.map((e) => e.transaction)).toEqual(['勞動與土地'])
    sim = advance(model, sim, 750) // 3.75 秒
    expect(sim.log.map((e) => e.transaction)).toEqual(['生產要素', '勞動與土地'])
    sim = advance(model, sim, 1500) // 5.25 秒
    expect(sim.log.map((e) => e.transaction)).toEqual([
      '買回商品',
      '產出商品',
      '生產要素',
      '勞動與土地',
    ])
    sim = advance(model, sim, 750) // 6.00 秒:勞動與土地第二輪
    expect(sim.log[0].transaction).toBe('勞動與土地')
  })

  it('一次推進跨越多次抵達時,依抵達先後全部結算', () => {
    const stepped = [750, 750, 750, 750, 750, 750, 750, 750].reduce(
      (s, dt) => advance(model, s, dt),
      initialSim(model),
    )
    const jumped = advance(model, initialSim(model), 6000)
    expect(jumped.holdings).toEqual(stepped.holdings)
    expect(jumped.log.map((e) => e.transaction)).toEqual(
      stepped.log.map((e) => e.transaction),
    )
  })

  it('沒有交易抵達時,持有量物件保留原參照', () => {
    const sim = initialSim(model)
    expect(advance(model, sim, 100).holdings).toBe(sim.holdings)
  })
})

describe('advance:交易紀錄', () => {
  it('紀錄交易名稱與兩端增減', () => {
    const sim = advance(model, initialSim(model), 3000)
    expect(sim.log[0]).toMatchObject({
      transaction: '勞動與土地',
      changes: [
        { unit: '家戶', goods_delta: -1, currency_delta: 1 },
        { unit: '生產要素市場', goods_delta: 1, currency_delta: -1 },
      ],
    })
  })

  it('最新在上,最多保留 8 筆', () => {
    const sim = advance(model, initialSim(model), 9000) // 3,3.75,…,8.25 共 8 筆,9.00 第 9 筆
    expect(sim.log).toHaveLength(8)
    expect(sim.log[0].transaction).toBe('勞動與土地')
    expect(sim.log[7].transaction).toBe('生產要素')
  })

  it('每筆紀錄有唯一 id', () => {
    const sim = advance(model, initialSim(model), 9000)
    expect(new Set(sim.log.map((e) => e.id)).size).toBe(8)
  })
})

describe('totals', () => {
  it('交易進行中總量始終等於稟賦總和(goods 10、currency 40)', () => {
    let sim = initialSim(model)
    for (let i = 0; i < 40; i++) {
      sim = advance(model, sim, 250)
      expect(totals(sim.holdings)).toEqual({ goods_count: 10, currency: 40 })
    }
  })
})

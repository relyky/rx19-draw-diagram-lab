import { describe, expect, it } from 'vitest'
import {
  CIRCULAR_FLOW_MODEL,
  DEFAULT_PARAMS,
  DEFAULT_RATIOS,
  advance,
  checkConservation,
  initialSim,
  totals,
} from './circularFlowModel'
import type { SimState, TransformationRatios } from './circularFlowModel'

const model = CIRCULAR_FLOW_MODEL

/** 以 250ms 步進推進 totalMs,可在指定時刻改變比率。 */
function run(
  totalMs: number,
  ratiosAt: (timeMs: number) => TransformationRatios = () => DEFAULT_RATIOS,
  sim: SimState = initialSim(model),
  onStep?: (sim: SimState) => void,
): SimState {
  for (let t = 0; t < totalMs; t += 250) {
    sim = advance(model, sim, 250, { ratios: ratiosAt(sim.timeMs) })
    onStep?.(sim)
  }
  return sim
}

describe('initialSim', () => {
  it('經濟單位從稟賦開始,累計值為 0,無交易紀錄', () => {
    const sim = initialSim(model)
    expect(sim.timeMs).toBe(0)
    expect(sim.holdings).toEqual({
      家戶: { factor: 10, goods: 0, currency: 10 },
      企業: { factor: 0, goods: 0, currency: 30 },
      商品與服務市場: { factor: 0, goods: 0, currency: 0 },
      生產要素市場: { factor: 0, goods: 0, currency: 0 },
    })
    expect(sim.transformed).toEqual({
      produce: { input: 0, output: 0 },
      consume: { input: 0, output: 0 },
    })
    expect(sim.log).toEqual([])
  })
})

describe('advance:交易結算', () => {
  it('第 3 秒「勞動與土地」只搬 factor,兩端同時結算,市場可暫時為負', () => {
    const sim = advance(model, initialSim(model), 3000, DEFAULT_PARAMS)
    expect(sim.holdings['家戶']).toEqual({ factor: 9, goods: 0, currency: 11 })
    expect(sim.holdings['生產要素市場']).toEqual({ factor: 1, goods: 0, currency: -1 })
    expect(sim.holdings['企業']).toEqual({ factor: 0, goods: 0, currency: 30 })
  })

  it('「生產要素」結算後企業立即生產:factor −1、goods +1', () => {
    const sim = advance(model, initialSim(model), 3750, DEFAULT_PARAMS)
    expect(sim.holdings['生產要素市場']).toEqual({ factor: 0, goods: 0, currency: 0 })
    expect(sim.holdings['企業']).toEqual({ factor: 0, goods: 1, currency: 29 })
    expect(sim.transformed.produce).toEqual({ input: 1, output: 1 })
  })

  it('「產出商品」搬 goods 到商品與服務市場', () => {
    const sim = advance(model, initialSim(model), 4500, DEFAULT_PARAMS)
    expect(sim.holdings['企業']).toEqual({ factor: 0, goods: 0, currency: 30 })
    expect(sim.holdings['商品與服務市場']).toEqual({ factor: 0, goods: 1, currency: -1 })
  })

  it('「買回商品」結算後家戶立即消費:goods −1、factor +1', () => {
    const sim = advance(model, initialSim(model), 5250, DEFAULT_PARAMS)
    expect(sim.holdings['家戶']).toEqual({ factor: 10, goods: 0, currency: 10 })
    expect(sim.holdings['商品與服務市場']).toEqual({ factor: 0, goods: 0, currency: 0 })
    expect(sim.transformed.consume).toEqual({ input: 1, output: 1 })
  })
})

describe('advance:交易時序', () => {
  it('四筆交易依序錯開 0.75 秒,各以 3 秒為一週期;轉化緊跟在指定交易之後', () => {
    let sim = advance(model, initialSim(model), 2999, DEFAULT_PARAMS)
    expect(sim.log).toEqual([])
    sim = advance(model, sim, 1, DEFAULT_PARAMS) // 3.00 秒
    expect(sim.log.map((e) => e.name)).toEqual(['勞動與土地'])
    sim = advance(model, sim, 750, DEFAULT_PARAMS) // 3.75 秒
    expect(sim.log.map((e) => e.name)).toEqual(['生產', '生產要素', '勞動與土地'])
    sim = advance(model, sim, 1500, DEFAULT_PARAMS) // 5.25 秒
    expect(sim.log.map((e) => e.name)).toEqual([
      '消費',
      '買回商品',
      '產出商品',
      '生產',
      '生產要素',
      '勞動與土地',
    ])
    sim = advance(model, sim, 750, DEFAULT_PARAMS) // 6.00 秒:勞動與土地第二輪
    expect(sim.log[0].name).toBe('勞動與土地')
  })

  it('一次推進跨越多次抵達時,依抵達先後全部結算', () => {
    const stepped = [750, 750, 750, 750, 750, 750, 750, 750].reduce(
      (s, dt) => advance(model, s, dt, DEFAULT_PARAMS),
      initialSim(model),
    )
    const jumped = advance(model, initialSim(model), 6000, DEFAULT_PARAMS)
    expect(jumped.holdings).toEqual(stepped.holdings)
    expect(jumped.transformed).toEqual(stepped.transformed)
    expect(jumped.log.map((e) => e.name)).toEqual(stepped.log.map((e) => e.name))
  })

  it('沒有交易抵達時,持有量物件保留原參照', () => {
    const sim = initialSim(model)
    expect(advance(model, sim, 100, DEFAULT_PARAMS).holdings).toBe(sim.holdings)
  })
})

describe('advance:交易紀錄', () => {
  it('交易紀錄名稱與兩端增減', () => {
    const sim = advance(model, initialSim(model), 3000, DEFAULT_PARAMS)
    expect(sim.log[0]).toMatchObject({
      name: '勞動與土地',
      changes: [
        { unit: '家戶', factor_delta: -1, goods_delta: 0, currency_delta: 1 },
        { unit: '生產要素市場', factor_delta: 1, goods_delta: 0, currency_delta: -1 },
      ],
    })
  })

  it('轉化各記一筆,只有所屬經濟單位', () => {
    const sim = advance(model, initialSim(model), 3750, DEFAULT_PARAMS)
    expect(sim.log[0]).toMatchObject({
      name: '生產',
      changes: [{ unit: '企業', factor_delta: -1, goods_delta: 1, currency_delta: 0 }],
    })
  })

  it('最新在上,最多保留 8 筆,id 唯一', () => {
    const sim = advance(model, initialSim(model), 9000, DEFAULT_PARAMS)
    expect(sim.log).toHaveLength(8)
    expect(sim.log[0].name).toBe('勞動與土地')
    expect(new Set(sim.log.map((e) => e.id)).size).toBe(8)
  })
})

describe('advance:轉化比率', () => {
  it('生產比率 2:每次生產 goods +2,企業 goods 隨週期累積', () => {
    const ratios = { produce: 2, consume: 1 }
    let sim = advance(model, initialSim(model), 3750, { ratios })
    expect(sim.holdings['企業'].goods).toBe(2)
    expect(sim.log[0].changes).toEqual([
      { unit: '企業', factor_delta: -1, goods_delta: 2, currency_delta: 0 },
    ])
    sim = advance(model, sim, 6000, { ratios }) // 9.75 秒:第三次生產剛結算
    expect(sim.holdings['企業'].goods).toBe(4)
    expect(sim.transformed.produce).toEqual({ input: 3, output: 6 })
  })

  it('消費比率 3:家戶 factor 隨週期成長', () => {
    const sim = run(12000, () => ({ produce: 1, consume: 3 }))
    expect(sim.holdings['家戶'].factor).toBeGreaterThan(10)
    expect(sim.transformed.consume.output).toBe(sim.transformed.consume.input * 3)
  })

  it('比率中途改變後立即生效,累計值記實際量', () => {
    const sim = run(9000, (t) => (t < 4500 ? DEFAULT_RATIOS : { produce: 4, consume: 2 }))
    // 生產:3.75(×1)、6.75(×4);消費:5.25(×2)、8.25(×2)
    expect(sim.transformed).toEqual({
      produce: { input: 2, output: 5 },
      consume: { input: 2, output: 4 },
    })
  })
})

describe('不變量', () => {
  it('比率 1 時,經濟主體不為負;家戶 factor 在 9–10、goods 為 0', () => {
    run(60000, undefined, undefined, (sim) => {
      for (const name of ['家戶', '企業']) {
        const h = sim.holdings[name]
        expect(Math.min(h.factor, h.goods, h.currency)).toBeGreaterThanOrEqual(0)
      }
      expect(sim.holdings['家戶'].factor).toBeGreaterThanOrEqual(9)
      expect(sim.holdings['家戶'].factor).toBeLessThanOrEqual(10)
      expect(sim.holdings['家戶'].goods).toBe(0)
    })
  })

  it('比率 >1 且中途改變時,經濟主體仍不為負', () => {
    run(
      60000,
      (t) => ({ produce: 1 + (Math.floor(t / 7000) % 5), consume: 5 - (Math.floor(t / 5000) % 5) }),
      undefined,
      (sim) => {
        for (const name of ['家戶', '企業']) {
          const h = sim.holdings[name]
          expect(Math.min(h.factor, h.goods, h.currency)).toBeGreaterThanOrEqual(0)
        }
      },
    )
  })
})

describe('checkConservation', () => {
  it('稟賦時:Σ currency 40、Σ factor 10、Σ goods 0,全部通過', () => {
    const c = checkConservation(model, initialSim(model))
    expect(c.base).toEqual({ factor: 10, goods: 0, currency: 40 })
    expect(c.current).toEqual({ factor: 10, goods: 0, currency: 40 })
    expect(c).toMatchObject({ currencyOk: true, factorOk: true, goodsOk: true, ok: true })
  })

  it('比率中途改變時,每一步的 currency 不變量與 factor / goods 帳務式皆成立', () => {
    run(
      30000,
      (t) => ({ produce: 1 + (Math.floor(t / 4000) % 5), consume: 1 + (Math.floor(t / 6000) % 5) }),
      undefined,
      (sim) => {
        expect(checkConservation(model, sim).ok).toBe(true)
        expect(totals(sim.holdings).currency).toBe(40)
      },
    )
  })

  it('持有量被竄改時,帳務式不通過', () => {
    const sim = advance(model, initialSim(model), 3750, DEFAULT_PARAMS)
    const tampered: SimState = {
      ...sim,
      holdings: { ...sim.holdings, 企業: { ...sim.holdings['企業'], goods: 5 } },
    }
    expect(checkConservation(model, tampered)).toMatchObject({
      currencyOk: true,
      factorOk: true,
      goodsOk: false,
      ok: false,
    })
  })
})

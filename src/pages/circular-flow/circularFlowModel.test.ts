import { describe, expect, it } from 'vitest'
import {
  CIRCULAR_FLOW_MODEL,
  DEFAULT_PARAMS,
  advance,
  checkConservation,
  initialSim,
  pendingQuantities,
  totals,
} from './circularFlowModel'
import type { SimParams, SimState } from './circularFlowModel'

const model = CIRCULAR_FLOW_MODEL
const params = (p: Partial<SimParams> = {}): SimParams => ({ ...DEFAULT_PARAMS, ...p })

/** 以 250ms 步進推進 totalMs,可在指定時刻改變模擬參數。 */
function run(
  totalMs: number,
  paramsAt: (timeMs: number) => SimParams = () => DEFAULT_PARAMS,
  sim: SimState = initialSim(model, paramsAt(0)),
  onStep?: (sim: SimState) => void,
): SimState {
  for (let t = 0; t < totalMs; t += 250) {
    sim = advance(model, sim, 250, paramsAt(sim.timeMs))
    onStep?.(sim)
  }
  return sim
}

describe('initialSim', () => {
  it('預設參數:家戶 factor = L = 10,兩個市場各 400 元,累計值為 0,無紀錄', () => {
    const sim = initialSim(model, DEFAULT_PARAMS)
    expect(DEFAULT_PARAMS).toEqual({ productivity: 1, upkeep: 1, laborCap: 10, goodsPerCurrency: 1 })
    expect(sim.timeMs).toBe(0)
    expect(sim.holdings).toEqual({
      家戶: { factor: 10, goods: 0, currency: 10 },
      企業: { factor: 0, goods: 0, currency: 30 },
      商品與服務市場: { factor: 0, goods: 0, currency: 400 },
      生產要素市場: { factor: 0, goods: 0, currency: 400 },
    })
    expect(sim.transformed).toEqual({
      produce: { input: 0, output: 0 },
      consume: { input: 0, output: 0 },
    })
    expect(sim.idleDepleted).toBe(0)
    expect(sim.log).toEqual([])
  })

  it('家戶 factor 稟賦取當下的 L', () => {
    const sim = initialSim(model, params({ laborCap: 4 }))
    expect(sim.holdings['家戶']).toEqual({ factor: 4, goods: 0, currency: 10 })
    expect(sim.endowment['家戶']).toEqual({ factor: 4, goods: 0, currency: 10 })
  })
})

describe('advance:P = U = 1、L = 10 的交易結算', () => {
  it('第 3 秒「勞動與土地」:家戶賣出 L 個 factor,生產要素市場以現金買下', () => {
    const sim = advance(model, initialSim(model, DEFAULT_PARAMS), 3000, DEFAULT_PARAMS)
    expect(sim.holdings['家戶']).toEqual({ factor: 0, goods: 0, currency: 20 })
    expect(sim.holdings['生產要素市場']).toEqual({ factor: 10, goods: 0, currency: 390 })
    expect(sim.log[0]).toMatchObject({
      name: '勞動與土地',
      changes: [
        { unit: '家戶', factor_delta: -10, goods_delta: 0, currency_delta: 10 },
        { unit: '生產要素市場', factor_delta: 10, goods_delta: 0, currency_delta: -10 },
      ],
    })
  })

  it('「生產要素」:市場把 factor 全部賣給企業,企業立即生產', () => {
    const sim = advance(model, initialSim(model, DEFAULT_PARAMS), 3750, DEFAULT_PARAMS)
    expect(sim.holdings['生產要素市場']).toEqual({ factor: 0, goods: 0, currency: 400 })
    expect(sim.holdings['企業']).toEqual({ factor: 0, goods: 10, currency: 20 })
    expect(sim.transformed.produce).toEqual({ input: 10, output: 10 })
    expect(sim.log[0]).toMatchObject({
      name: '生產',
      changes: [{ unit: '企業', factor_delta: -10, goods_delta: 10, currency_delta: 0 }],
    })
  })

  it('「產出商品」:商品與服務市場依家戶需求向企業買', () => {
    const sim = advance(model, initialSim(model, DEFAULT_PARAMS), 4500, DEFAULT_PARAMS)
    expect(sim.holdings['企業']).toEqual({ factor: 0, goods: 0, currency: 30 })
    expect(sim.holdings['商品與服務市場']).toEqual({ factor: 0, goods: 10, currency: 390 })
  })

  it('「買回商品」:家戶買回並消費,恢復到 L', () => {
    const sim = advance(model, initialSim(model, DEFAULT_PARAMS), 5250, DEFAULT_PARAMS)
    expect(sim.holdings['家戶']).toEqual({ factor: 10, goods: 0, currency: 10 })
    expect(sim.holdings['商品與服務市場']).toEqual({ factor: 0, goods: 0, currency: 400 })
    expect(sim.transformed.consume).toEqual({ input: 10, output: 10 })
  })

  it('數個週期保持穩定,守恆三式每一步都通過,Σ currency 恆為 840', () => {
    const sim = run(30000, undefined, undefined, (s) => {
      expect(checkConservation(s).ok).toBe(true)
      expect(totals(s.holdings).currency).toBe(840)
    })
    // 30 秒:第 10 次「勞動與土地」剛結算
    expect(sim.holdings).toEqual({
      家戶: { factor: 0, goods: 0, currency: 20 },
      企業: { factor: 0, goods: 0, currency: 30 },
      商品與服務市場: { factor: 0, goods: 0, currency: 400 },
      生產要素市場: { factor: 10, goods: 0, currency: 390 },
    })
    expect(sim.idleDepleted).toBe(0)
  })
})

describe('advance:閒置耗盡', () => {
  // 企業只有 6 元,只能僱 6 個 factor
  const poorFirm = structuredClone(model)
  poorFirm.units.find((u) => u.name === '企業')!.currency = 6

  it('企業僱用少於家戶 factor 時,剩下的 factor 在「勞動與土地」結算時耗盡,記入累計值與紀錄', () => {
    const sim = advance(poorFirm, initialSim(poorFirm, DEFAULT_PARAMS), 3000, DEFAULT_PARAMS)
    expect(sim.holdings['家戶']).toEqual({ factor: 0, goods: 0, currency: 16 })
    expect(sim.holdings['生產要素市場']).toEqual({ factor: 6, goods: 0, currency: 394 })
    expect(sim.idleDepleted).toBe(4)
    expect(sim.log.map((e) => e.name)).toEqual(['閒置耗盡', '勞動與土地'])
    expect(sim.log[0]).toMatchObject({
      kind: 'depletion',
      changes: [{ unit: '家戶', factor_delta: -4, goods_delta: 0, currency_delta: 0 }],
    })
    expect(checkConservation(sim)).toMatchObject({ factorOk: true, ok: true })
  })

  it('企業沒有現金時「勞動與土地」數量為 0,不記交易;家戶 factor 全數閒置耗盡照記', () => {
    const brokeFirm = structuredClone(model)
    brokeFirm.units.find((u) => u.name === '企業')!.currency = 0
    const sim = advance(brokeFirm, initialSim(brokeFirm, DEFAULT_PARAMS), 3000, DEFAULT_PARAMS)
    expect(sim.log.map((e) => e.name)).toEqual(['閒置耗盡'])
    expect(sim.log[0].changes).toEqual([
      { unit: '家戶', factor_delta: -10, goods_delta: 0, currency_delta: 0 },
    ])
  })

  it('沒有剩餘 factor 時不記閒置耗盡', () => {
    const sim = advance(model, initialSim(model, DEFAULT_PARAMS), 3000, DEFAULT_PARAMS)
    expect(sim.idleDepleted).toBe(0)
    expect(sim.log.map((e) => e.name)).toEqual(['勞動與土地'])
  })
})

describe('advance:家戶只買需要的,整數消費', () => {
  it('P = 2:市場只依家戶需求 (L − factor) × U − goods 向企業買,企業留下賣不掉的 goods', () => {
    const p = params({ productivity: 2 })
    const sim = advance(model, initialSim(model, p), 5250, p)
    expect(sim.transformed.produce).toEqual({ input: 10, output: 20 })
    expect(sim.holdings['企業']).toEqual({ factor: 0, goods: 10, currency: 30 })
    expect(sim.holdings['商品與服務市場']).toEqual({ factor: 0, goods: 0, currency: 400 })
    expect(sim.holdings['家戶']).toEqual({ factor: 10, goods: 0, currency: 10 })
  })

  it('P = U = 3:家戶購買受現金限制;每 3 個 goods 恢復 1 factor,不足 3 個的餘數留在家戶', () => {
    const p = params({ productivity: 3, upkeep: 3 })
    const sim = advance(model, initialSim(model, p), 5250, p)
    // 企業產出 30;家戶需求 30,只有 20 元
    expect(sim.log[1]).toMatchObject({
      name: '買回商品',
      changes: [
        { unit: '商品與服務市場', goods_delta: -20, currency_delta: 20 },
        { unit: '家戶', goods_delta: 20, currency_delta: -20 },
      ],
    })
    expect(sim.log[0]).toMatchObject({
      name: '消費',
      changes: [{ unit: '家戶', factor_delta: 6, goods_delta: -18, currency_delta: 0 }],
    })
    expect(sim.holdings['家戶']).toEqual({ factor: 6, goods: 2, currency: 0 })
    // 市場只向企業買家戶付得起的 20 個,不囤貨;賣不掉的 10 個留在企業
    expect(sim.holdings['商品與服務市場']).toEqual({ factor: 0, goods: 0, currency: 400 })
    expect(sim.holdings['企業']).toEqual({ factor: 0, goods: 10, currency: 40 })
    expect(sim.transformed.consume).toEqual({ input: 18, output: 6 })
  })

  it('goods 不足 U 個時不消費,也不記消費', () => {
    // U = 5:第一期家戶買 10 個,恢復 2
    const p = params({ upkeep: 5 })
    let sim = advance(model, initialSim(model, p), 5250, p)
    expect(sim.holdings['家戶']).toEqual({ factor: 2, goods: 0, currency: 10 })
    // 第二期家戶只賣得出 2 個 factor,市場只有 2 個 goods 可賣,不足 5 個
    sim = advance(model, sim, 3000, p)
    expect(sim.holdings['家戶']).toEqual({ factor: 0, goods: 2, currency: 10 })
    expect(sim.log[0].name).toBe('買回商品')
  })
})

describe('advance:市場只買下游接得住的量,不囤貨', () => {
  it('商品與服務市場已有存貨時,「產出商品」扣掉存貨,只補到家戶買得起且需要的量', () => {
    const stocked = structuredClone(model)
    stocked.units.find((u) => u.name === '商品與服務市場')!.goods = 4
    const sim = advance(stocked, initialSim(stocked, DEFAULT_PARAMS), 4500, DEFAULT_PARAMS)
    // 家戶需求 10、現金 20 → 下游接得住 10,市場已有 4,只再買 6
    expect(sim.log[0]).toMatchObject({
      name: '產出商品',
      changes: [
        { unit: '企業', goods_delta: -6, currency_delta: 6 },
        { unit: '商品與服務市場', goods_delta: 6, currency_delta: -6 },
      ],
    })
    expect(sim.lastSales).toBe(6)
    const bought = advance(stocked, sim, 750, DEFAULT_PARAMS)
    expect(bought.holdings['商品與服務市場'].goods).toBe(0)
  })

  it('家戶現金不足需求時,市場只買家戶付得起的量', () => {
    // P = U = 3:企業產出 30,家戶需求 30,只有 20 元
    const p = params({ productivity: 3, upkeep: 3 })
    const sim = advance(model, initialSim(model, p), 4500, p)
    expect(sim.log[0]).toMatchObject({
      name: '產出商品',
      changes: [{ unit: '企業', goods_delta: -20 }, { unit: '商品與服務市場', goods_delta: 20 }],
    })
  })

  it('§8.4 範例 P = 5、U = 1、L = 10:第 3 週期四筆交易全為 0 而停擺,企業留 30 goods 與 40 元', () => {
    const p = params({ productivity: 5 })
    let sim = initialSim(model, p)
    let stalledAt: number | null = null
    for (let c = 1; c <= 6 && stalledAt === null; c++) {
      // 第 c 週期:「勞動與土地」於 c × 3 秒抵達,其餘三筆依序錯開 0.75 秒
      sim = advance(model, sim, c * 3000 - 250 - sim.timeMs, p)
      const before = sim.loggedCount
      sim = advance(model, sim, 3000, p)
      const trades = sim.log.filter((e) => e.id >= before && e.kind === 'transaction')
      if (trades.length === 0) stalledAt = c
    }
    expect(stalledAt).toBe(3)
    expect(sim.holdings).toEqual({
      家戶: { factor: 0, goods: 0, currency: 0 },
      企業: { factor: 0, goods: 30, currency: 40 },
      商品與服務市場: { factor: 0, goods: 0, currency: 400 },
      生產要素市場: { factor: 0, goods: 0, currency: 400 },
    })
    expect(pendingQuantities(model, sim, p).map((q) => q.real)).toEqual([0, 0, 0, 0])
  })
})

describe('advance:循環停擺', () => {
  it('P = 5、U = 1、L = 10:第 3 週期最後一筆交易結算時回報停擺', () => {
    const p = params({ productivity: 5 })
    // 第 3 週期:「勞動與土地」於 9 秒抵達,「買回商品」於 11.25 秒抵達
    const before = advance(model, initialSim(model, p), 11000, p)
    expect(before.stalled).toBe(false)
    const after = advance(model, before, 250, p)
    expect(after.stalled).toBe(true)
  })

  it('停擺後每個零交易週期都再回報一次', () => {
    const p = params({ productivity: 5 })
    const sim = run(11250, () => p)
    expect(sim.stallCount).toBe(1)
    expect(run(3000, () => p, sim).stallCount).toBe(2)
    expect(run(6000, () => p, sim).stallCount).toBe(3)
  })

  it('U = 2 同樣會停擺', () => {
    const p = params({ upkeep: 2 })
    expect(run(30000, () => p).stalled).toBe(true)
  })

  it('P = U = 1 永不停擺', () => {
    let stalled = false
    run(60000, () => DEFAULT_PARAMS, undefined, (s) => {
      stalled ||= s.stalled || s.stallCount > 0
    })
    expect(stalled).toBe(false)
  })

  it('有交易成交即取消停擺標示', () => {
    const p = params({ productivity: 5 })
    const stalled = run(11250, () => p)
    // 外力讓家戶重新有現金,下一週期「產出商品」(13.5 秒)便有成交
    const revived: SimState = {
      ...stalled,
      holdings: { ...stalled.holdings, 家戶: { factor: 0, goods: 0, currency: 10 } },
    }
    const next = advance(model, revived, 13500 - revived.timeMs, p)
    expect(next.stalled).toBe(false)
    expect(next.stallCount).toBe(1)
  })

  it('初始狀態未停擺', () => {
    const sim = initialSim(model, DEFAULT_PARAMS)
    expect(sim.stalled).toBe(false)
    expect(sim.stallCount).toBe(0)
  })
})

describe('advance:企業以銷定產', () => {
  /** 各週期「勞動與土地」結算的數量(以生產要素市場收到的 factor 計)。 */
  function hiresPerCycle(p: SimParams, cycles: number): number[] {
    const hires: number[] = []
    let sim = initialSim(model, p)
    for (let c = 1; c <= cycles; c++) {
      const before = sim.holdings['生產要素市場'].factor
      sim = advance(model, sim, c * 3000 - sim.timeMs, p)
      hires.push(sim.holdings['生產要素市場'].factor - before)
      sim = advance(model, sim, 750, p) // 「生產要素」把 factor 清空
    }
    return hires
  }

  it('第一期僱滿 L', () => {
    expect(hiresPerCycle(params({ productivity: 5, laborCap: 10 }), 1)).toEqual([10])
  })

  it('P = 5:第一期賣不完的存貨足以支應上期銷量,第二期起不再僱人', () => {
    expect(hiresPerCycle(params({ productivity: 5 }), 3)).toEqual([10, 0, 0])
  })

  it('P = 2:存貨賣完後,依 ceil((上期銷量 − 存貨) ÷ P) 僱用', () => {
    // 第一期產出 20 賣 10;第二期不僱,賣掉剩下 10;第三期 ceil((10 − 0) ÷ 2) = 5
    expect(hiresPerCycle(params({ productivity: 2 }), 3)).toEqual([10, 0, 5])
  })

  it('P = U = 1:每期都僱滿 L', () => {
    expect(hiresPerCycle(DEFAULT_PARAMS, 6)).toEqual([10, 10, 10, 10, 10, 10])
  })

  it('重設(initialSim)後重新從第一期開始,僱滿 L', () => {
    const p = params({ productivity: 5 })
    const stalled = run(12000, () => p)
    expect(stalled.holdings['企業'].goods).toBeGreaterThan(0)
    const reset = advance(model, initialSim(model, p), 3000, p)
    expect(reset.holdings['生產要素市場'].factor).toBe(10)
  })

  it('pendingQuantities 依上期銷量估算「勞動與土地」,與結算一致', () => {
    const p = params({ productivity: 5 })
    const labor = model.transactions.findIndex((t) => t.name === '勞動與土地')
    expect(pendingQuantities(model, initialSim(model, p), p)[labor].real).toBe(10)
    const sim = advance(model, initialSim(model, p), 5750, p)
    expect(sim.lastSales).toBe(10)
    expect(pendingQuantities(model, sim, p)[labor].real).toBe(0)
    const settled = advance(model, sim, 250, p)
    expect(settled.holdings['生產要素市場'].factor).toBe(sim.holdings['生產要素市場'].factor)
  })
})

describe('advance:物價 N(1 元買 N 個 goods)', () => {
  it('P = U = N = 5、L = 10:每期僱 10、賣 50 goods 收 10 元,循環穩定且守恆', () => {
    const p = params({ productivity: 5, upkeep: 5, goodsPerCurrency: 5 })
    const sim = run(30000, () => p, undefined, (s) => {
      expect(checkConservation(s).ok).toBe(true)
      expect(s.stalled).toBe(false)
    })
    // 30 秒:第 10 次「勞動與土地」剛結算,與第一期同一刻的狀態相同
    expect(sim.holdings).toEqual({
      家戶: { factor: 0, goods: 0, currency: 20 },
      企業: { factor: 0, goods: 0, currency: 30 },
      商品與服務市場: { factor: 0, goods: 0, currency: 400 },
      生產要素市場: { factor: 10, goods: 0, currency: 390 },
    })
    expect(sim.lastSales).toBe(50)
    expect(sim.idleDepleted).toBe(0)
  })

  it('goods 交易的實體流與貨幣流數量不同:「產出商品」50 goods 對 10 元', () => {
    const p = params({ productivity: 5, upkeep: 5, goodsPerCurrency: 5 })
    const sim = advance(model, initialSim(model, p), 4500, p)
    expect(sim.log[0]).toMatchObject({
      name: '產出商品',
      changes: [
        { unit: '企業', goods_delta: -50, currency_delta: 10 },
        { unit: '商品與服務市場', goods_delta: 50, currency_delta: -10 },
      ],
    })
  })

  it('需求不是 N 的倍數時無條件進位:多買的 goods 留在家戶,下期需求扣掉', () => {
    // P = 2、U = 1、N = 3、L = 10:企業產出 20;家戶需求 10 個 → 4 組 = 12 個 4 元
    const p = params({ productivity: 2, goodsPerCurrency: 3 })
    let sim = advance(model, initialSim(model, p), 5250, p)
    expect(sim.log[1]).toMatchObject({
      name: '買回商品',
      changes: [
        { unit: '商品與服務市場', goods_delta: -12, currency_delta: 4 },
        { unit: '家戶', goods_delta: 12, currency_delta: -4 },
      ],
    })
    // 恢復到 L = 10,多出的 2 個留在家戶;市場不囤貨
    expect(sim.holdings['家戶']).toEqual({ factor: 10, goods: 2, currency: 16 })
    expect(sim.holdings['商品與服務市場'].goods).toBe(0)
    // 下期需求 10 − 2 = 8 → 3 組 = 9 個
    sim = advance(model, sim, 3000, p)
    expect(sim.log[1]).toMatchObject({
      name: '買回商品',
      changes: [{ goods_delta: -9, currency_delta: 3 }, { goods_delta: 9, currency_delta: -3 }],
    })
    // 本期只僱 2 人(家戶賣 2 個 factor 得 2 元),消費恢復到 10 後剩 1 個
    expect(sim.holdings['家戶']).toEqual({ factor: 10, goods: 1, currency: 15 })
  })

  it('企業 goods 不足一組(N 個)時,「產出商品」無法成交', () => {
    // P = 1、N = 5、L = 3:企業只產出 3 個 goods,不足 5 個
    const p = params({ goodsPerCurrency: 5, laborCap: 3 })
    const sim = advance(model, initialSim(model, p), 5250, p)
    expect(sim.holdings['企業'].goods).toBe(3)
    expect(sim.log.some((e) => e.name === '產出商品')).toBe(false)
  })

  it('中途改 N 從下一筆 goods 交易起生效,守恆仍通過', () => {
    const p1 = params({ productivity: 5, upkeep: 5 })
    const p5 = params({ productivity: 5, upkeep: 5, goodsPerCurrency: 5 })
    // 「生產要素」(3.75 秒)之後、「產出商品」(4.5 秒)之前改 N
    const sim = run(4500, (t) => (t < 4000 ? p1 : p5))
    expect(sim.log[0]).toMatchObject({
      name: '產出商品',
      changes: [{ goods_delta: -50, currency_delta: 10 }, { goods_delta: 50, currency_delta: -10 }],
    })
    expect(checkConservation(sim).ok).toBe(true)
  })

  it('pendingQuantities 的實體數量與金額與實際結算一致', () => {
    const p = params({ productivity: 5, upkeep: 5, goodsPerCurrency: 5 })
    const sales = model.transactions.findIndex((t) => t.name === '產出商品')
    const before = advance(model, initialSim(model, p), 4250, p)
    expect(pendingQuantities(model, before, p)[sales]).toEqual({ real: 50, money: 10 })
    const after = advance(model, before, 250, p)
    expect(after.holdings['企業']).toMatchObject({ goods: 0, currency: 30 })
  })
})

describe('advance:中途改變模擬參數', () => {
  it('改 L 不扣既有 factor,第一期「勞動與土地」以新 L 僱用,剩下的閒置耗盡', () => {
    const sim = run(3000, (t) => (t < 2500 ? DEFAULT_PARAMS : params({ laborCap: 4 })), undefined, (s) => {
      if (s.timeMs === 2750) expect(s.holdings['家戶'].factor).toBe(10)
    })
    expect(sim.log[1]).toMatchObject({
      name: '勞動與土地',
      changes: [{ unit: '家戶', factor_delta: -4 }, { unit: '生產要素市場', factor_delta: 4 }],
    })
    expect(sim.log[0]).toMatchObject({
      name: '閒置耗盡',
      changes: [{ unit: '家戶', factor_delta: -6 }],
    })
    expect(checkConservation(sim).ok).toBe(true)
  })

  it('改 P 從下一次生產生效', () => {
    const sim = run(6750, (t) => (t < 4000 ? DEFAULT_PARAMS : params({ productivity: 4 })))
    // 3.75 秒僱 10、生產 ×1;6.75 秒以銷定產僱 ceil(10 ÷ 4) = 3、生產 ×4
    expect(sim.transformed.produce).toEqual({ input: 13, output: 22 })
  })
})

describe('不變量', () => {
  const varying = (t: number): SimParams => ({
    productivity: 1 + (Math.floor(t / 7000) % 5),
    upkeep: 1 + (Math.floor(t / 5000) % 5),
    laborCap: 10,
    goodsPerCurrency: 1 + (Math.floor(t / 11000) % 5),
  })

  it('P、U、N 中途改變時:所有經濟單位永不為負,家戶 factor 不超過 L,Σ currency 恆為 840,守恆三式通過', () => {
    run(90000, varying, undefined, (sim) => {
      for (const h of Object.values(sim.holdings)) {
        expect(Math.min(h.factor, h.goods, h.currency)).toBeGreaterThanOrEqual(0)
      }
      expect(sim.holdings['家戶'].factor).toBeLessThanOrEqual(10)
      expect(totals(sim.holdings).currency).toBe(840)
      expect(checkConservation(sim).ok).toBe(true)
    })
  })

  it('L 中途改變時仍不為負且守恆', () => {
    run(
      60000,
      (t) => ({ ...varying(t), laborCap: 1 + (Math.floor(t / 4000) % 20) }),
      undefined,
      (sim) => {
        for (const h of Object.values(sim.holdings)) {
          expect(Math.min(h.factor, h.goods, h.currency)).toBeGreaterThanOrEqual(0)
        }
        expect(checkConservation(sim).ok).toBe(true)
      },
    )
  })
})

describe('advance:交易時序與紀錄', () => {
  const start = () => initialSim(model, DEFAULT_PARAMS)

  it('四筆交易依序錯開 0.75 秒,各以 3 秒為一週期;轉化緊跟在指定交易之後', () => {
    let sim = advance(model, start(), 2999, DEFAULT_PARAMS)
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
    const stepped = run(12000)
    const jumped = advance(model, start(), 12000, DEFAULT_PARAMS)
    expect(jumped.holdings).toEqual(stepped.holdings)
    expect(jumped.transformed).toEqual(stepped.transformed)
    expect(jumped.log.map((e) => e.name)).toEqual(stepped.log.map((e) => e.name))
  })

  it('沒有交易抵達時,持有量物件保留原參照', () => {
    const sim = start()
    expect(advance(model, sim, 100, DEFAULT_PARAMS).holdings).toBe(sim.holdings)
  })

  it('最新在上,最多保留 8 筆,id 唯一', () => {
    const sim = advance(model, start(), 9000, DEFAULT_PARAMS)
    expect(sim.log).toHaveLength(8)
    expect(sim.log[0].name).toBe('勞動與土地')
    expect(new Set(sim.log.map((e) => e.id)).size).toBe(8)
  })
})

describe('checkConservation', () => {
  it('稟賦時:Σ currency 840、Σ factor = L、Σ goods 0,全部通過', () => {
    const c = checkConservation(initialSim(model, params({ laborCap: 7 })))
    expect(c.base).toEqual({ factor: 7, goods: 0, currency: 840 })
    expect(c.current).toEqual({ factor: 7, goods: 0, currency: 840 })
    expect(c).toMatchObject({ currencyOk: true, factorOk: true, goodsOk: true, ok: true })
  })

  it('持有量被竄改時,帳務式不通過', () => {
    const sim = advance(model, initialSim(model, DEFAULT_PARAMS), 3750, DEFAULT_PARAMS)
    const tampered: SimState = {
      ...sim,
      holdings: { ...sim.holdings, 企業: { ...sim.holdings['企業'], goods: 5 } },
    }
    expect(checkConservation(tampered)).toMatchObject({
      currencyOk: true,
      factorOk: true,
      goodsOk: false,
      ok: false,
    })
  })

  it('閒置耗盡未記入累計值時,factor 帳務式不通過', () => {
    const poorFirm = structuredClone(model)
    poorFirm.units.find((u) => u.name === '企業')!.currency = 6
    const sim = advance(poorFirm, initialSim(poorFirm, DEFAULT_PARAMS), 3000, DEFAULT_PARAMS)
    expect(checkConservation({ ...sim, idleDepleted: 0 }).factorOk).toBe(false)
  })
})

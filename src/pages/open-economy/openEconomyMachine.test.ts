import { describe, expect, it } from 'vitest'
import { createActor } from 'xstate'
import { MAX_TICK_MS, openEconomyMachine, type SimInput } from './openEconomyMachine'
import { DEFAULT_PARAMS, type Params } from './openEconomyModel'

const SLOT_MS = 400
const CYCLE_MS = 8000

function start(input: SimInput = {}) {
  return createActor(openEconomyMachine, { input }).start()
}

type Actor = ReturnType<typeof start>

/** 以 MAX_TICK_MS 以內的步長推進模擬時間 ms(1 倍速)。 */
function run(actor: Actor, ms: number) {
  for (let left = ms; left > 0; left -= 50) actor.send({ type: 'TICK', dt: Math.min(50, left) })
}

const money = (actor: Actor) => actor.getSnapshot().context.sim.money
const sim = (actor: Actor) => actor.getSnapshot().context.sim
const total = (m: Record<string, number>) => Object.values(m).reduce((a, b) => a + b, 0)

const ENDOWMENT = {
  家戶: 30,
  企業: 30,
  政府: 20,
  世界其他地區: 20,
  金融市場: 20,
  商品與服務市場: 0,
  生產要素市場: 0,
}

describe('模擬 actor:時間', () => {
  it('啟動後進入運行中,TICK 推進模擬時間', () => {
    const actor = start()
    expect(actor.getSnapshot().matches('running')).toBe(true)
    actor.send({ type: 'TICK', dt: 50 })
    expect(sim(actor).timeMs).toBe(50)
  })

  it('暫停時 TICK 不推進;RESUME 後繼續', () => {
    const actor = start()
    actor.send({ type: 'TICK', dt: 50 })
    actor.send({ type: 'PAUSE' })
    expect(actor.getSnapshot().matches('paused')).toBe(true)
    actor.send({ type: 'TICK', dt: 50 })
    expect(sim(actor).timeMs).toBe(50)
    actor.send({ type: 'RESUME' })
    actor.send({ type: 'TICK', dt: 30 })
    expect(sim(actor).timeMs).toBe(80)
  })

  it('每次 TICK 的 dt 有上限', () => {
    const actor = start()
    actor.send({ type: 'TICK', dt: 5000 })
    expect(sim(actor).timeMs).toBe(MAX_TICK_MS)
    expect(MAX_TICK_MS).toBeLessThan(SLOT_MS)
  })

  it('倍速 2 時推進兩倍;倍速範圍外不採用', () => {
    const actor = start()
    actor.send({ type: 'SET_SPEED', speed: 2 })
    actor.send({ type: 'TICK', dt: 50 })
    expect(sim(actor).timeMs).toBe(100)
    actor.send({ type: 'SET_SPEED', speed: 3 })
    actor.send({ type: 'SET_SPEED', speed: 1.25 })
    expect(actor.getSnapshot().context.speed).toBe(2)
    actor.send({ type: 'SET_SPEED', speed: 0.5 })
    actor.send({ type: 'TICK', dt: 50 })
    expect(sim(actor).timeMs).toBe(125)
  })
})

describe('模擬 actor:重設', () => {
  it('回到稟賦、紀錄清空、週期歸零,倍速與運行中不變', () => {
    const actor = start()
    actor.send({ type: 'SET_SPEED', speed: 1.5 })
    run(actor, CYCLE_MS + 5 * SLOT_MS + 2 * SLOT_MS)
    expect(sim(actor).log.length).toBeGreaterThan(0)
    actor.send({ type: 'RESET' })
    expect(money(actor)).toEqual(ENDOWMENT)
    expect(sim(actor).log).toEqual([])
    expect(sim(actor).timeMs).toBe(0)
    expect(actor.getSnapshot().context.speed).toBe(1.5)
    expect(actor.getSnapshot().matches('running')).toBe(true)
  })

  it('暫停中重設後仍是已暫停,參數保留', () => {
    const actor = start()
    actor.send({ type: 'SET_PARAM', key: 'tax', value: 9 })
    run(actor, 8 * SLOT_MS)
    actor.send({ type: 'PAUSE' })
    actor.send({ type: 'RESET' })
    expect(actor.getSnapshot().matches('paused')).toBe(true)
    expect(money(actor)).toEqual(ENDOWMENT)
    expect(actor.getSnapshot().context.params.tax).toBe(9)
  })
})

describe('模擬 actor:支付', () => {
  it('時段 1–5 沒有結算;時段 6 起依序結算 10 筆支付', () => {
    const actor = start()
    run(actor, 5 * SLOT_MS)
    expect(money(actor)).toEqual(ENDOWMENT)
    expect(sim(actor).log).toEqual([])
    run(actor, 10 * SLOT_MS)
    const log = sim(actor).log
    // 最新在上、保留 8 筆
    expect(log.map((e) => [e.line, e.amount])).toEqual([
      ['gdp', 12],
      ['import', 3],
      ['export', 3],
      ['investment', 2],
      ['government-purchase', 4],
      ['consumption', 6],
      ['transfer', 2],
      ['tax', 6],
    ])
  })

  it('時段 6 結算工資(企業),時段 7 生產要素市場把收到的全部轉給家戶', () => {
    const actor = start()
    run(actor, 6 * SLOT_MS)
    expect(money(actor)).toMatchObject({ 企業: 20, 生產要素市場: 10, 家戶: 30 })
    run(actor, SLOT_MS)
    expect(money(actor)).toMatchObject({ 企業: 20, 生產要素市場: 0, 家戶: 40 })
  })

  it('付款方錢不夠時付到 0,市場收多少轉多少,進口後剩下的全部給企業', () => {
    const params: Params = { ...DEFAULT_PARAMS, wage: 50, consumption: 50, import: 50 }
    const actor = start({ params })
    run(actor, 15 * SLOT_MS)
    // 企業付工資 30(全部);家戶 30+30−6+2=56,消費 50;商品市場收 50+4+2… 企業已 0,投資 0
    expect(money(actor)).toMatchObject({
      企業: 0 + (50 + 4 + 0 + 3 - 50),
      生產要素市場: 0,
      商品與服務市場: 0,
      家戶: 6,
      世界其他地區: 20 - 3 + 50,
    })
    const amounts = Object.fromEntries(sim(actor).log.map((e) => [e.line, e.amount]))
    expect(amounts).toMatchObject({ consumption: 50, import: 50, gdp: 7 })
    expect(amounts.investment).toBeUndefined() // 金額 0 不記紀錄
  })

  it('支付金額改變後,下一次該筆支付就採用;範圍外的參數不採用', () => {
    const actor = start()
    actor.send({ type: 'SET_PARAM', key: 'tax', value: 51 })
    actor.send({ type: 'SET_PARAM', key: 'tax', value: 2.5 })
    expect(actor.getSnapshot().context.params.tax).toBe(6)
    actor.send({ type: 'SET_PARAM', key: 'tax', value: 1 })
    run(actor, 8 * SLOT_MS)
    expect(sim(actor).log[0]).toMatchObject({ line: 'tax', amount: 1 })
  })

  it('預設參數下,一個週期後每個經濟單位的貨幣量回到原值', () => {
    const actor = start()
    run(actor, CYCLE_MS)
    expect(money(actor)).toEqual(ENDOWMENT)
  })

  it('連跑 100 個週期,Σ 貨幣量恆為 120', () => {
    const actor = start({ params: { ...DEFAULT_PARAMS, wage: 37, import: 40, tax: 13 } })
    for (let i = 0; i < 100 * 20; i++) {
      run(actor, SLOT_MS)
      expect(total(money(actor))).toBe(120)
      expect(Math.min(...Object.values(money(actor)))).toBeGreaterThanOrEqual(0)
    }
    expect(Math.floor(sim(actor).timeMs / CYCLE_MS)).toBe(100)
  })
})

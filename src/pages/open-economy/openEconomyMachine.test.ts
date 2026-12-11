import { describe, expect, it } from 'vitest'
import { createActor } from 'xstate'
import { MAX_TICK_MS, openEconomyMachine, type SimInput } from './openEconomyMachine'
import { DEFAULT_PARAMS, conservation, type Params } from './openEconomyModel'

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

/** 不存不借:只看支付。 */
const NO_LENDING: Params = {
  ...DEFAULT_PARAMS,
  depositHousehold: 0,
  depositRestOfWorld: 0,
  loanGovernment: 0,
  loanFirm: 0,
  loanRestOfWorld: 0,
}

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
  it('不存不借時,時段 1–5 沒有結算;時段 6 起依序結算 10 筆支付', () => {
    const actor = start({ params: NO_LENDING })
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
    const actor = start({ params: NO_LENDING })
    run(actor, 6 * SLOT_MS)
    expect(money(actor)).toMatchObject({ 企業: 20, 生產要素市場: 10, 家戶: 30 })
    run(actor, SLOT_MS)
    expect(money(actor)).toMatchObject({ 企業: 20, 生產要素市場: 0, 家戶: 40 })
  })

  it('付款方錢不夠時付到 0,市場收多少轉多少,進口後剩下的全部給企業', () => {
    const params: Params = { ...NO_LENDING, wage: 50, consumption: 50, import: 50 }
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
    const actor = start({ params: NO_LENDING })
    actor.send({ type: 'SET_PARAM', key: 'tax', value: 51 })
    actor.send({ type: 'SET_PARAM', key: 'tax', value: 2.5 })
    expect(actor.getSnapshot().context.params.tax).toBe(6)
    actor.send({ type: 'SET_PARAM', key: 'tax', value: 1 })
    run(actor, 8 * SLOT_MS)
    expect(sim(actor).log[0]).toMatchObject({ line: 'tax', amount: 1 })
  })

  it('不存不借時,一個週期後每個經濟單位的貨幣量回到原值', () => {
    const actor = start({ params: NO_LENDING })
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

describe('模擬 actor:借貸', () => {
  it('T = 1:① 存入與借出,本金、利率、期限固定在該筆', () => {
    const actor = start()
    run(actor, 5 * SLOT_MS)
    expect(money(actor)).toMatchObject({
      家戶: 10,
      世界其他地區: 20 - 10 + 10,
      政府: 30,
      企業: 50,
      金融市場: 20 + 30 - 40,
    })
    expect(sim(actor).lendings['loan-firm']).toMatchObject({
      kind: 'loan',
      holder: '企業',
      principal: 20,
      balance: 20,
      rate: 10,
      term: 1,
      remainingCycles: 1,
      overdue: false,
    })
    expect(sim(actor).lendings['deposit-household']).toMatchObject({
      kind: 'deposit',
      holder: '家戶',
      principal: 20,
      rate: 5,
    })
    expect(sim(actor).log.map((e) => [e.kind, e.line, e.amount])).toEqual([
      ['loan', 'loan-rest-of-world', 10],
      ['loan', 'loan-firm', 20],
      ['loan', 'loan-government', 10],
      ['deposit', 'deposit-rest-of-world', 10],
      ['deposit', 'deposit-household', 20],
    ])
  })

  it('T = 1:同週期 ② 先付利息再還本金,錢沿線反向;還清後下一週期可再借', () => {
    const actor = start()
    run(actor, 16 * SLOT_MS)
    // 政府借 10、利率 10%:利息 1、本金 10
    expect(sim(actor).log.slice(0, 2).map((e) => [e.kind, e.from, e.to, e.amount])).toEqual([
      ['principal', '政府', '金融市場', 10],
      ['interest', '政府', '金融市場', 1],
    ])
    run(actor, 4 * SLOT_MS)
    expect(sim(actor).lendings).toEqual({})
    // 金融市場付世界其他地區:存款 10、利率 5% → 利息 ceil(0.5) = 1
    expect(sim(actor).log.slice(0, 2).map((e) => [e.kind, e.from, e.to, e.amount])).toEqual([
      ['principal', '金融市場', '世界其他地區', 10],
      ['interest', '金融市場', '世界其他地區', 1],
    ])
    run(actor, 4 * SLOT_MS)
    expect(sim(actor).lendings['loan-government']).toMatchObject({ principal: 10, startCycle: 1 })
  })

  it('預設參數下每週期淨變化:政府 −1、企業 −2、世界其他地區 0、家戶 +1、金融市場 +2(利差)', () => {
    const actor = start()
    for (let c = 1; c <= 3; c++) {
      run(actor, CYCLE_MS)
      expect(money(actor)).toEqual({
        ...ENDOWMENT,
        政府: 20 - c,
        企業: 30 - 2 * c,
        家戶: 30 + c,
        金融市場: 20 + 2 * c,
      })
    }
    // 金融市場的帳:貨幣量 − 稟賦 = 累計收到 − 累計付出
    const fm = sim(actor).financialMarket
    expect(fm.received - fm.paid).toBe(6)
    expect(fm.received).toBe(3 * (30 + 40 + 4))
  })

  it('T = 3:連付 3 期利息、第 3 期加還本金;期間不能再借或再存;還清後下一週期可再借', () => {
    const actor = start({ params: { ...DEFAULT_PARAMS, term: 3 } })
    run(actor, CYCLE_MS)
    expect(sim(actor).lendings['loan-government']).toMatchObject({
      balance: 10,
      remainingCycles: 2,
    })
    expect(sim(actor).lendings['deposit-household']).toMatchObject({
      balance: 20,
      remainingCycles: 2,
    })
    // 第 2 週期 ①:已有未清的,不再借、不再存
    run(actor, 5 * SLOT_MS)
    expect(sim(actor).log).toHaveLength(8)
    expect(sim(actor).log[0].cycle).toBe(0)
    expect(money(actor)).toMatchObject({ 政府: 29, 家戶: 11 })
    run(actor, 2 * CYCLE_MS - 5 * SLOT_MS)
    expect(sim(actor).lendings).toEqual({})
    // 3 期利息:政府 3、企業 6、世界其他地區付 3 收 3、家戶收 3;本金都已還
    expect(money(actor)).toEqual({
      ...ENDOWMENT,
      政府: 17,
      企業: 24,
      世界其他地區: 20,
      家戶: 33,
      金融市場: 26,
    })
    run(actor, 5 * SLOT_MS)
    expect(sim(actor).lendings['loan-government']).toMatchObject({ startCycle: 3, principal: 10 })
    expect(sim(actor).lendings['deposit-household']).toMatchObject({ startCycle: 3 })
  })

  it('利息 = ceil(餘額 × 利率 ÷ 100)', () => {
    const actor = start({ params: { ...DEFAULT_PARAMS, loanFirm: 15, loanRate: 7 } })
    run(actor, 17 * SLOT_MS)
    // 15 × 7% = 1.05 → 2
    expect(sim(actor).log[1]).toMatchObject({ kind: 'interest', line: 'loan-firm', amount: 2 })
  })

  it('借出後改金額、利率、期限,不影響該筆;下一筆才採用', () => {
    const actor = start()
    run(actor, 5 * SLOT_MS)
    actor.send({ type: 'SET_PARAM', key: 'loanGovernment', value: 30 })
    actor.send({ type: 'SET_PARAM', key: 'loanRate', value: 50 })
    actor.send({ type: 'SET_PARAM', key: 'term', value: 5 })
    run(actor, 11 * SLOT_MS)
    expect(sim(actor).log.slice(0, 2).map((e) => [e.kind, e.amount])).toEqual([
      ['principal', 10],
      ['interest', 1],
    ])
    run(actor, 4 * SLOT_MS + 3 * SLOT_MS)
    expect(sim(actor).lendings['loan-government']).toMatchObject({
      principal: 30,
      rate: 50,
      term: 5,
      remainingCycles: 5,
    })
  })

  it('金融市場錢不夠時借出多少算多少;金額 0 不成立、不記錄', () => {
    const actor = start({
      params: { ...DEFAULT_PARAMS, depositHousehold: 0, loanGovernment: 100 },
    })
    run(actor, 5 * SLOT_MS)
    // 金融市場 20 + 存款 10 = 30,全部借給政府;企業、世界其他地區借不到
    expect(money(actor)).toMatchObject({ 金融市場: 0, 政府: 50 })
    expect(sim(actor).lendings).toEqual({
      'deposit-rest-of-world': expect.objectContaining({ principal: 10 }),
      'loan-government': expect.objectContaining({ principal: 30, balance: 30 }),
    })
    expect(sim(actor).log.map((e) => [e.kind, e.line])).toEqual([
      ['loan', 'loan-government'],
      ['deposit', 'deposit-rest-of-world'],
    ])
  })

  it('預設參數連跑 15 個週期,Σ 貨幣量恆為 120、貨幣量不為負', () => {
    const actor = start()
    for (let i = 0; i < 15 * 20; i++) {
      run(actor, SLOT_MS)
      expect(total(money(actor))).toBe(120)
      expect(Math.min(...Object.values(money(actor)))).toBeGreaterThanOrEqual(0)
    }
    const fm = sim(actor).financialMarket
    expect(money(actor).金融市場 - 20).toBe(fm.received - fm.paid)
  })
})

describe('模擬 actor:逾期', () => {
  it('借款人付不出全額:先息後本,記一筆逾期;還清前不能再借,還清後下一週期可再借', () => {
    // 工資 50:企業借 20 後全數發工資,② 時只有 GDP 10,應付 2 + 20
    const actor = start({ params: { ...DEFAULT_PARAMS, wage: 50 } })
    run(actor, 17 * SLOT_MS)
    expect(sim(actor).log.slice(0, 3).map((e) => [e.kind, e.from, e.to, e.amount])).toEqual([
      ['overdue', '企業', '金融市場', 12],
      ['principal', '企業', '金融市場', 8],
      ['interest', '企業', '金融市場', 2],
    ])
    expect(money(actor).企業).toBe(0)
    expect(sim(actor).lendings['loan-firm']).toMatchObject({ balance: 12, overdue: true })
    // 第 2 週期 ①:逾期中不能再借
    actor.send({ type: 'SET_PARAM', key: 'wage', value: 0 })
    actor.send({ type: 'SET_PARAM', key: 'consumption', value: 50 })
    run(actor, 3 * SLOT_MS + 5 * SLOT_MS)
    expect(sim(actor).lendings['loan-firm']).toMatchObject({ startCycle: 0, balance: 12 })
    // 第 2 週期 ②:應付 ceil(1.2) + 12 = 14,還清
    run(actor, 12 * SLOT_MS)
    expect(sim(actor).lendings['loan-firm']).toBeUndefined()
    run(actor, 3 * SLOT_MS + 4 * SLOT_MS)
    expect(sim(actor).lendings['loan-firm']).toMatchObject({ startCycle: 2, overdue: false })
  })

  it('未付利息併入負債餘額;逾期後即使未到期,每期應付 = 利息 + 全部餘額', () => {
    // T = 5、利率 100%:企業借到金融市場全部的 50
    const actor = start({
      params: {
        ...DEFAULT_PARAMS,
        term: 5,
        loanRate: 100,
        loanFirm: 100,
        loanGovernment: 0,
        loanRestOfWorld: 0,
      },
    })
    run(actor, CYCLE_MS)
    expect(sim(actor).lendings['loan-firm']).toMatchObject({ balance: 50, overdue: false })
    // 第 2 週期:應付利息 50,只付得出 30;未付 20 併入餘額
    run(actor, CYCLE_MS)
    expect(sim(actor).lendings['loan-firm']).toMatchObject({
      balance: 70,
      overdue: true,
      remainingCycles: 3,
    })
    expect(sim(actor).log.find((e) => e.kind === 'overdue')).toMatchObject({
      cycle: 1,
      line: 'loan-firm',
      amount: 20,
    })
    // 第 3 週期:應付 70 + 70,只付得出利息 10;未付利息 60 併入餘額
    run(actor, CYCLE_MS)
    expect(sim(actor).lendings['loan-firm']).toMatchObject({ balance: 130, overdue: true })
    expect(sim(actor).log.find((e) => e.kind === 'overdue')).toMatchObject({
      cycle: 2,
      amount: 130,
    })
  })

  it('金融市場付不出存款人:未付部分併入存款餘額;存款人領回全額前不能再存', () => {
    // 不借款、存款利率 100%:金融市場 70,付家戶 30 + 30 後只剩 10 給世界其他地區
    const actor = start({
      params: {
        ...DEFAULT_PARAMS,
        depositRate: 100,
        depositHousehold: 100,
        depositRestOfWorld: 20,
        loanGovernment: 0,
        loanFirm: 0,
        loanRestOfWorld: 0,
      },
    })
    run(actor, CYCLE_MS)
    expect(sim(actor).log.slice(0, 2).map((e) => [e.kind, e.from, e.to, e.amount])).toEqual([
      ['overdue', '金融市場', '世界其他地區', 30],
      ['interest', '金融市場', '世界其他地區', 10],
    ])
    expect(money(actor).金融市場).toBe(0)
    expect(sim(actor).lendings['deposit-rest-of-world']).toMatchObject({
      balance: 30,
      overdue: true,
    })
    // 第 2 週期 ①:世界其他地區不能再存;家戶已領回,可再存
    run(actor, 5 * SLOT_MS)
    expect(sim(actor).lendings['deposit-rest-of-world']).toMatchObject({ startCycle: 0 })
    expect(sim(actor).lendings['deposit-household']).toMatchObject({ startCycle: 1 })
    expect(sim(actor).log[0]).toMatchObject({ kind: 'deposit', line: 'deposit-household' })
  })

  it('回歸:預設參數下企業第 16 週期、政府第 21 週期首次逾期', () => {
    const actor = start()
    const firstOverdue: Partial<Record<string, number>> = {}
    for (let i = 0; i < 25 * 20; i++) {
      run(actor, SLOT_MS)
      const e = sim(actor).log[0]
      if (e?.kind === 'overdue' && firstOverdue[e.from] === undefined) {
        firstOverdue[e.from] = e.cycle + 1
      }
    }
    expect(firstOverdue.企業).toBe(16)
    expect(firstOverdue.政府).toBe(21)
  })

  it('預設參數連跑 100 個週期(含逾期),Σ 貨幣量恆為 120、貨幣量不為負、守恆檢查皆通過', () => {
    const actor = start()
    for (let i = 0; i < 100 * 20; i++) {
      run(actor, SLOT_MS)
      expect(total(money(actor))).toBe(120)
      // 未付利息同時併入借款人(存款人)餘額與金融市場放款(存款)餘額
      expect(conservation(sim(actor)).filter((r) => !r.ok)).toEqual([])
      expect(Math.min(...Object.values(money(actor)))).toBeGreaterThanOrEqual(0)
    }
    expect(Object.values(sim(actor).lendings).some((l) => l.overdue)).toBe(true)
  })
})

describe('模擬 actor:模型檢查', () => {
  it('預設模型、圖面與參數下 7 項通過,進入運行中', () => {
    const actor = start()
    const checks = actor.getSnapshot().context.checks
    expect(checks).toHaveLength(7)
    expect(checks.every((c) => c.ok)).toBe(true)
    expect(actor.getSnapshot().matches('running')).toBe(true)
  })

  it('圖面少一條線時停在模型檢查未通過:TICK 不推進,RESUME、RESET 無作用', () => {
    const actor = start({
      diagramLineIds: ['wage-firm', 'wage-household', 'tax'],
    })
    expect(actor.getSnapshot().matches('checkFailed')).toBe(true)
    expect(actor.getSnapshot().context.checks[1].ok).toBe(false)
    actor.send({ type: 'TICK', dt: 50 })
    actor.send({ type: 'RESUME' })
    actor.send({ type: 'TICK', dt: 50 })
    expect(sim(actor).timeMs).toBe(0)
    expect(actor.getSnapshot().matches('checkFailed')).toBe(true)
  })

  it('參數範圍外時不進入運行中', () => {
    const actor = start({ params: { ...DEFAULT_PARAMS, term: 0 } })
    expect(actor.getSnapshot().matches('checkFailed')).toBe(true)
  })
})

describe('模擬 actor:守恆檢查', () => {
  const allOk = (actor: Actor) => conservation(sim(actor)).every((c) => c.ok)

  it('預設參數下三項守恆檢查一開始就通過', () => {
    const actor = start()
    expect(conservation(sim(actor)).map((c) => c.label)).toEqual([
      'Σ 貨幣量 = 120',
      '金融市場:貨幣量 − 稟賦 = 累計收到 − 累計付出',
      '負債餘額總和 = 放款餘額;存款餘額總和 = 存款餘額',
    ])
    expect(allOk(actor)).toBe(true)
  })

  it('連跑 5 個週期(含借貸、利息、到期還本)每個時段三項都通過', () => {
    const actor = start({ params: { ...DEFAULT_PARAMS, term: 3 } })
    for (let i = 0; i < 5 * 20; i++) {
      run(actor, SLOT_MS)
      expect(allOk(actor)).toBe(true)
    }
  })

  it('逾期(未付利息併入餘額)連跑 4 個週期,每個時段三項都通過', () => {
    const actor = start({
      params: { ...DEFAULT_PARAMS, term: 5, loanRate: 100, loanFirm: 100, depositRate: 100 },
    })
    for (let i = 0; i < 4 * 20; i++) {
      run(actor, SLOT_MS)
      expect(allOk(actor)).toBe(true)
    }
    expect(Object.values(sim(actor).lendings).some((l) => l.overdue)).toBe(true)
  })

  it('金融市場的放款餘額、存款餘額隨 ① 借貸更新', () => {
    const actor = start()
    run(actor, 5 * SLOT_MS)
    expect(sim(actor).financialMarket).toMatchObject({ loanBalance: 40, depositBalance: 30 })
  })

  it('狀態被竄改時對應的項目不守恆', () => {
    const s = sim(start())
    const fail = (x: typeof s) =>
      conservation(x)
        .map((c, i) => (c.ok ? 0 : i + 1))
        .filter((n) => n > 0)
    expect(fail({ ...s, money: { ...s.money, 家戶: 31 } })).toEqual([1])
    expect(fail({ ...s, money: { ...s.money, 金融市場: 21, 家戶: 29 } })).toEqual([2])
    expect(fail({ ...s, financialMarket: { ...s.financialMarket, received: 5 } })).toEqual([2])
    // 守恆列 3 比對借款人、存款人的紀錄與金融市場自己的帳;竄改任一邊都不守恆
    const fm = s.financialMarket
    expect(fail({ ...s, financialMarket: { ...fm, loanBalance: fm.loanBalance + 1 } })).toEqual([3])
    expect(
      fail({ ...s, financialMarket: { ...fm, depositBalance: fm.depositBalance + 1 } }),
    ).toEqual([3])
    expect(
      fail({
        ...s,
        lendings: {
          'loan-firm': {
            line: 'loan-firm',
            kind: 'loan',
            holder: '企業',
            principal: 1,
            rate: 0,
            term: 1,
            remainingCycles: 1,
            balance: 1,
            overdue: false,
            startCycle: 0,
          },
        },
      }),
    ).toEqual([3])
  })
})

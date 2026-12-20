/**
 * 頁面生命週期:執行中、暫停、死亡、重新開始。
 * 時鐘由外部以 TICK 推進;帳目只在週期結束時由 stepCycle 結算。
 */
import { assign, setup } from 'xstate'
import { LEG_MS } from './simpleEconomyDiagram'
import { DEFAULT_PARAMS, initialState, stepCycle } from './simulation'
import { moneyPoint, recordMoney } from './moneyDistribution'
import type { MoneyPoint } from './moneyDistribution'
import { pricePoint, recordPrices } from './priceTrend'
import type { PricePoint } from './priceTrend'
import { recordFood } from './foodTrend'
import type { FoodPoint } from './foodTrend'
import { goodsPoint, recordGoods } from './goodsTrend'
import type { GoodsPoint } from './goodsTrend'
import type { SimParams, SimState } from './simulation'

/** 1× 速度下一個交易週期(往 + 返)的毫秒數。 */
export const CYCLE_MS = 2 * LEG_MS

export const SPEEDS = [0.5, 1, 2] as const
export type Speed = (typeof SPEEDS)[number]

export interface PageContext {
  /** 本輪模擬採用的參數(重新開始才更換)。 */
  params: SimParams
  /** 最近一次結算後的狀態。 */
  sim: SimState
  /** 上一次結算後的狀態,用來比較升降。 */
  prev: SimState
  /** 目前週期已經過的模擬毫秒數(已乘上速度)。 */
  elapsed: number
  speed: Speed
  /** 貨幣分布:每週結算後記一點,保留最近 5 年。 */
  moneyHistory: MoneyPoint[]
  /** 價格走勢:每週結算後記一點,保留最近 5 年。 */
  priceHistory: PricePoint[]
  /** 糧食與人口走勢:每週結算後記一點,保留最近 5 年。 */
  foodHistory: FoodPoint[]
  /** 商品生產與消耗走勢:每週結算後記一點,保留最近 5 年。 */
  goodsHistory: GoodsPoint[]
}

export type PageEvent =
  | { type: 'TICK'; dt: number }
  | { type: 'TOGGLE' }
  | { type: 'STEP' }
  | { type: 'SET_SPEED'; speed: Speed }
  | { type: 'RESTART'; params: SimParams }

function fresh(params: SimParams): Omit<PageContext, 'speed'> {
  const sim = initialState(params)
  return {
    params,
    sim,
    prev: sim,
    elapsed: 0,
    moneyHistory: [moneyPoint(sim)],
    priceHistory: [pricePoint(sim)],
    foodHistory: recordFood([], sim),
    goodsHistory: [goodsPoint(sim)],
  }
}

export const pageMachine = setup({
  types: {} as { context: PageContext; events: PageEvent },
  guards: {
    isDead: ({ context }) => context.sim.dead,
  },
  actions: {
    advance: assign(({ context, event }) => {
      if (event.type !== 'TICK') return {}
      let { sim, prev, elapsed, moneyHistory, priceHistory, foodHistory, goodsHistory } = context
      elapsed += event.dt * context.speed
      while (elapsed >= CYCLE_MS && !sim.dead) {
        prev = sim
        sim = stepCycle(sim, context.params)
        moneyHistory = recordMoney(moneyHistory, sim)
        priceHistory = recordPrices(priceHistory, sim)
        foodHistory = recordFood(foodHistory, sim)
        goodsHistory = recordGoods(goodsHistory, sim)
        elapsed -= CYCLE_MS
      }
      if (sim.dead) elapsed = 0
      return { sim, prev, elapsed, moneyHistory, priceHistory, foodHistory, goodsHistory }
    }),
    stepOnce: assign(({ context }) => {
      const sim = stepCycle(context.sim, context.params)
      return {
        prev: context.sim,
        sim,
        elapsed: 0,
        moneyHistory: recordMoney(context.moneyHistory, sim),
        priceHistory: recordPrices(context.priceHistory, sim),
        foodHistory: recordFood(context.foodHistory, sim),
        goodsHistory: recordGoods(context.goodsHistory, sim),
      }
    }),
    restart: assign(({ event }) => (event.type === 'RESTART' ? fresh(event.params) : {})),
  },
}).createMachine({
  id: 'simpleEconomyPage',
  context: { ...fresh(DEFAULT_PARAMS), speed: 1 },
  initial: 'running',
  on: {
    SET_SPEED: { actions: assign({ speed: ({ event }) => event.speed }) },
    RESTART: { target: '.running', actions: 'restart' },
  },
  states: {
    running: {
      always: { guard: 'isDead', target: 'dead' },
      on: {
        TICK: { actions: 'advance' },
        TOGGLE: 'paused',
      },
    },
    paused: {
      always: { guard: 'isDead', target: 'dead' },
      on: {
        TOGGLE: 'running',
        STEP: { actions: 'stepOnce' },
      },
    },
    dead: {},
  },
})

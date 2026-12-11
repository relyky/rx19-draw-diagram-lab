// 模擬 actor(ADR 0002):本頁的模擬時鐘。時間只由 TICK 推進,
// 結算規則是開放經濟模型的純函式,由 action 呼叫。
import { assign, setup } from 'xstate'
import {
  DEFAULT_PARAMS,
  SPEED_RANGE,
  advance,
  initialSim,
  isValidParam,
  isValidSpeed,
  type ParamKey,
  type Params,
  type SimState,
} from './openEconomyModel'

/** 每次 TICK 的實際經過時間上限(毫秒,乘上倍速前);避免分頁切回時一次跳太多。 */
export const MAX_TICK_MS = 100

export interface SimContext {
  sim: SimState
  params: Params
  speed: number
}

export type SimEvent =
  | { type: 'TICK'; dt: number }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'RESET' }
  | { type: 'SET_PARAM'; key: ParamKey; value: number }
  | { type: 'SET_SPEED'; speed: number }

export interface SimInput {
  params?: Params
  speed?: number
}

export const openEconomyMachine = setup({
  types: {
    context: {} as SimContext,
    events: {} as SimEvent,
    input: {} as SimInput,
  },
  guards: {
    // 模型檢查(#24 補上);目前一律通過
    modelCheckPassed: () => true,
  },
  actions: {
    tick: assign(({ context, event }) => {
      if (event.type !== 'TICK') return {}
      const dt = Math.min(Math.max(event.dt, 0), MAX_TICK_MS) * context.speed
      return { sim: advance(context.sim, dt, context.params) }
    }),
    reset: assign({ sim: () => initialSim() }),
    setParam: assign(({ context, event }) => {
      if (event.type !== 'SET_PARAM' || !isValidParam(event.key, event.value)) return {}
      return { params: { ...context.params, [event.key]: event.value } }
    }),
    setSpeed: assign(({ event }) => {
      if (event.type !== 'SET_SPEED' || !isValidSpeed(event.speed)) return {}
      return { speed: event.speed }
    }),
  },
}).createMachine({
  id: 'openEconomy',
  context: ({ input }) => ({
    sim: initialSim(),
    params: input.params ?? DEFAULT_PARAMS,
    speed: input.speed ?? SPEED_RANGE.default,
  }),
  initial: 'checking',
  on: {
    SET_PARAM: { actions: 'setParam' },
    SET_SPEED: { actions: 'setSpeed' },
  },
  states: {
    checking: {
      always: [{ guard: 'modelCheckPassed', target: 'running' }, { target: 'checkFailed' }],
    },
    checkFailed: {},
    running: {
      on: {
        TICK: { actions: 'tick' },
        PAUSE: { target: 'paused' },
        RESET: { actions: 'reset' },
      },
    },
    paused: {
      on: {
        RESUME: { target: 'running' },
        RESET: { actions: 'reset' },
      },
    },
  },
})

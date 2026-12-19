/**
 * 數字計數動畫:依本週期已過的模擬時間,從舊值上數/下數到新值。
 * 只是畫面,不影響帳目(spec §7、§8)。時間軸與往返粒子相同,暫停與變速自動同步。
 */
import { LEG_MS } from './simpleEconomyDiagram'
import { dealPriceOf } from './simulation'
import type { Deal, MarketDeals, StaminaSteps } from './simulation'

/** 計數中的顯示值與方向:1 上數、-1 下數、0 不在計數。 */
export interface Counted {
  value: number
  dir: -1 | 0 | 1
}

interface Segment {
  /** 開始的毫秒數(週期內)。 */
  start: number
  end: number
  delta: number
}

/** easeOut(三次方),與 countup.js 的預設手感相近。 */
export function easeOut(t: number): number {
  return 1 - (1 - t) ** 3
}

/** 依序套用各段變化;正在進行的那段以 easeOut 內插。 */
function run(from: number, segments: readonly Segment[], elapsedMs: number): Counted {
  let value = from
  for (const seg of segments) {
    if (elapsedMs >= seg.end) {
      value += seg.delta
      continue
    }
    if (elapsedMs < seg.start || seg.delta === 0 || !Number.isFinite(seg.delta)) break
    const t = (elapsedMs - seg.start) / (seg.end - seg.start)
    return { value: value + seg.delta * easeOut(t), dir: seg.delta > 0 ? 1 : -1 }
  }
  return { value, dir: 0 }
}

/** 返的那段(週期後半)從 from 數到 to。 */
export function countOnReturn(from: number, to: number, elapsedMs: number): Counted {
  return run(from, [{ start: LEG_MS, end: 2 * LEG_MS, delta: to - from }], elapsedMs)
}

/**
 * 家戶體力分四段:自然消耗、補充、送出(往)、退回(返)。
 * 1× 下:0–0.25 秒、0.25–0.5 秒、0.5–1 秒、1–2 秒。
 */
export function countStamina(from: number, steps: StaminaSteps, elapsedMs: number): Counted {
  const q = LEG_MS / 4
  return run(
    from,
    [
      { start: 0, end: q, delta: -steps.decay },
      { start: q, end: 2 * q, delta: steps.refill },
      { start: 2 * q, end: LEG_MS, delta: -steps.sent },
      { start: LEG_MS, end: 2 * LEG_MS, delta: steps.returned },
    ],
    elapsedMs,
  )
}

/** 成交列的顯示值;prior 是目前顯示的那次成交之前的成交,供漲跌色比較。 */
export interface DealShown {
  price: Counted
  qty: Counted
  prior: Deal | null
}

function dirOf(delta: number): Counted['dir'] {
  return delta > 0 ? 1 : delta < 0 ? -1 : 0
}

/** 以 easeOut 從 from 往 to 內插,並標示方向。 */
function easeToward(from: number, to: number, t: number): Counted {
  return { value: from + (to - from) * easeOut(t), dir: dirOf(to - from) }
}

/**
 * 最後一次成交的計數:返的前半段數到本週期的賣出、後半段數到買入;未成交的段落跳過。
 * settled 是已結算的紀錄,pending 是本週期結束時的紀錄。尚無任何成交時為 null;
 * 第一次成交沒有可數的起點,直接顯示。
 */
export function countDeal(settled: MarketDeals, pending: MarketDeals, elapsedMs: number): DealShown | null {
  const half = LEG_MS / 2
  const steps = [
    { start: LEG_MS, end: LEG_MS + half, deal: pending.sale },
    { start: LEG_MS + half, end: 2 * LEG_MS, deal: pending.buy },
  ].filter((s) => s.deal.qty > 0)

  let cur = settled.last
  let prior = settled.prior
  for (const step of steps) {
    if (elapsedMs < step.start) break
    if (elapsedMs >= step.end || cur === null) {
      prior = cur
      cur = step.deal
      if (elapsedMs >= step.end) continue
      break
    }
    const t = (elapsedMs - step.start) / (step.end - step.start)
    return {
      price: easeToward(dealPriceOf(cur), dealPriceOf(step.deal), t),
      qty: easeToward(cur.qty, step.deal.qty, t),
      prior: cur,
    }
  }
  if (cur === null) return null
  return { price: { value: dealPriceOf(cur), dir: 0 }, qty: { value: cur.qty, dir: 0 }, prior }
}

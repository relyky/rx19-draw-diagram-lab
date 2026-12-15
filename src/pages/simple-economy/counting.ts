/**
 * 數字計數動畫:依本週期已過的模擬時間,從舊值上數/下數到新值。
 * 只是畫面,不影響帳目(spec §7、§8)。時間軸與往返粒子相同,暫停與變速自動同步。
 */
import { LEG_MS } from './simpleEconomyDiagram'
import type { StaminaSteps } from './simulation'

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

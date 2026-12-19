/**
 * 流線粗細:依該交易週期的成交流量,只在同一種流線(商品流、勞動力流、貨幣流)內比較(spec「流線粗細」)。
 * 貨幣流依成交金額、商品流與勞動力流依成交量;不含未賣出或找零而退回的部分。詞彙見 GLOSSARY.md。
 */
import { FLOWS, TRANSACTIONS } from './simpleEconomyDiagram'
import type { DiagramFlow, FlowId, FlowKind, Point } from './simpleEconomyDiagram'
import type { Deal, SimState, TxKind } from './simulation'

/** 沒有成交時的粗細:仍看得見、可點選。 */
export const MIN_FLOW_WIDTH = 1.2
/** 當週同類流量最大者的粗細。 */
export const MAX_FLOW_WIDTH = 5
/** 選取時在當下粗細上再加粗的量。 */
export const SELECTED_BOOST = 1.2
/** 原大小箭頭從箭尖到底邊的長度。 */
const ARROW_LENGTH = 9
/** 箭頭開始放大的線寬:原大小箭頭底邊約為此線寬的 2.6 倍。 */
const ARROW_BASE_WIDTH = 3.4

type Deals = SimState['deals']

/** 每筆交易的成交紀錄:市場的 sale 是銷售/勞動力出售,buy 是消費/勞動力雇用。 */
const DEAL_OF: Record<TxKind, (d: Deals) => Deal> = {
  consume: (d) => d.goodsMarket.buy,
  sale: (d) => d.goodsMarket.sale,
  laborSale: (d) => d.laborMarket.sale,
  hire: (d) => d.laborMarket.buy,
}

/** 流線所屬的交易(往或返皆同一筆)。 */
const TX_OF = Object.fromEntries(
  TRANSACTIONS.flatMap((tx) => [
    [tx.forward, tx.kind],
    [tx.back, tx.kind],
  ]),
) as Record<FlowId, TxKind>

/** 該流線當週的流量:貨幣流取成交金額,其餘取成交量。 */
function volumeOf(flow: DiagramFlow, deals: Deals): number {
  const deal = DEAL_OF[TX_OF[flow.id]](deals)
  return Math.max(0, flow.kind === 'money' ? deal.amount : deal.qty)
}

/** 各流線粗細:同類中最大者最粗,其他依比例;無成交(或同類全無成交)為最細。 */
export function flowWidths(deals: Deals): Record<FlowId, number> {
  const max: Record<FlowKind, number> = { goods: 0, labor: 0, money: 0 }
  for (const f of FLOWS) max[f.kind] = Math.max(max[f.kind], volumeOf(f, deals))
  const widths = {} as Record<FlowId, number>
  for (const f of FLOWS) {
    const ratio = max[f.kind] > 0 ? volumeOf(f, deals) / max[f.kind] : 0
    widths[f.id] = MIN_FLOW_WIDTH + (MAX_FLOW_WIDTH - MIN_FLOW_WIDTH) * ratio
  }
  return widths
}

/** 箭頭縮放倍數:線寬 3.4 以下維持原大小,以上依線寬等比放大。 */
export function arrowScale(width: number): number {
  return Math.max(1, width / ARROW_BASE_WIDTH)
}

/** 一條流線在某個粗細下的畫法:箭頭以箭尖為中心縮放,線尾縮到箭頭中段。 */
export interface FlowStroke {
  curve: DiagramFlow['curve']
  arrowTransform: string
}

export function flowStroke(flow: DiagramFlow, width: number): FlowStroke {
  const scale = arrowScale(width)
  // 箭頭的第一個點是箭尖
  const [tx, ty] = flow.arrow.split(' ')[0].split(',').map(Number)
  const [start, control, end] = flow.curve
  // 線尾沿終點切線(往控制點)縮回半個箭頭長,粗線就不會從箭尖兩側露出
  const back = (ARROW_LENGTH * scale) / 2
  const dx = control[0] - end[0]
  const dy = control[1] - end[1]
  const len = Math.hypot(dx, dy)
  const trimmed: Point = len > 0 ? [end[0] + (dx / len) * back, end[1] + (dy / len) * back] : end
  return {
    curve: [start, control, trimmed],
    arrowTransform: `translate(${tx} ${ty}) scale(${scale}) translate(${-tx} ${-ty})`,
  }
}

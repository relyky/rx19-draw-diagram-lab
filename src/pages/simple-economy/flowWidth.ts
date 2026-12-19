/**
 * 流線粗細:依該交易週期的成交流量,只在同一種流線(商品流、勞動力流、貨幣流)內比較(spec「流線粗細」)。
 * 貨幣流依成交金額、商品流與勞動力流依成交量;不含未賣出或找零而退回的部分。詞彙見 GLOSSARY.md。
 */
import { FLOWS, TRANSACTIONS } from './simpleEconomyDiagram'
import type { DiagramFlow, FlowId, FlowKind } from './simpleEconomyDiagram'
import type { Deal, SimState, TxKind } from './simulation'

/** 沒有成交時的粗細:仍看得見、可點選。 */
export const MIN_FLOW_WIDTH = 1.2
/** 當週同類流量最大者的粗細。 */
export const MAX_FLOW_WIDTH = 5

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

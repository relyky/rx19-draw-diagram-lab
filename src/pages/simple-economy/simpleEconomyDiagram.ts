/**
 * 簡化模型的靜態圖面資料:節點、流線、交易配對與說明文字。
 * 座標與文字照設計稿「經濟循環簡化模型圖」。
 */
import type { TxKind } from './simulation'

export type Point = readonly [number, number]

export type FlowKind = 'goods' | 'labor' | 'money'

export type NodeId = 'hh' | 'firm' | 'goods' | 'factor'
export type FlowId = 'r1' | 'r2' | 'r3' | 'r4' | 'm1' | 'm2' | 'm3' | 'm4'
export type ItemId = NodeId | FlowId

export const VIEWBOX = '0 0 600 380'

/** 每段往或返流線走完的毫秒數(1× 速度);往 + 返 = 1 個交易週期。 */
export const LEG_MS = 1000

export const FLOW_KIND_NAME: Record<FlowKind, string> = {
  goods: '商品流',
  labor: '勞動力流',
  money: '貨幣流',
}

export interface DiagramFlow {
  id: FlowId
  kind: FlowKind
  /** 二次貝茲曲線:起點、控制點、終點。 */
  curve: readonly [Point, Point, Point]
  arrow: string
  label: { x: number; y: number; text: string }
  from: string
  to: string
}

export const FLOWS: readonly DiagramFlow[] = [
  {
    id: 'r1',
    kind: 'goods',
    curve: [[225, 45], [65, 45], [65, 163]],
    arrow: '65,164 60.5,155 69.5,155',
    label: { x: 160, y: 36, text: '買回家的商品' },
    from: '商品市場',
    to: '家戶',
  },
  {
    id: 'r2',
    kind: 'goods',
    curve: [[535, 163], [535, 45], [375, 45]],
    arrow: '374,45 383,40.5 383,49.5',
    label: { x: 440, y: 36, text: '產出的商品服務' },
    from: '企業',
    to: '商品市場',
  },
  {
    id: 'r3',
    kind: 'labor',
    curve: [[65, 227], [65, 345], [225, 345]],
    arrow: '226,345 217,340.5 217,349.5',
    label: { x: 155, y: 368, text: '提供勞動力' },
    from: '家戶',
    to: '勞動力市場',
  },
  {
    id: 'r4',
    kind: 'labor',
    curve: [[375, 345], [535, 345], [535, 227]],
    arrow: '535,226 530.5,235 539.5,235',
    label: { x: 445, y: 368, text: '投入的勞動力' },
    from: '勞動力市場',
    to: '企業',
  },
  {
    id: 'm1',
    kind: 'money',
    curve: [[110, 163], [110, 70], [225, 70]],
    arrow: '226,70 217,65.5 217,74.5',
    label: { x: 180, y: 96, text: '消費支出' },
    from: '家戶',
    to: '商品市場',
  },
  {
    id: 'm2',
    kind: 'money',
    curve: [[375, 70], [490, 70], [490, 163]],
    arrow: '490,164 485.5,155 494.5,155',
    label: { x: 420, y: 96, text: '銷貨收入' },
    from: '商品市場',
    to: '企業',
  },
  {
    id: 'm3',
    kind: 'money',
    curve: [[490, 227], [490, 320], [375, 320]],
    arrow: '374,320 383,315.5 383,324.5',
    label: { x: 420, y: 290, text: '工資、租金、利潤' },
    from: '企業',
    to: '勞動力市場',
  },
  {
    id: 'm4',
    kind: 'money',
    curve: [[225, 320], [110, 320], [110, 227]],
    arrow: '110,226 105.5,235 114.5,235',
    label: { x: 180, y: 290, text: '家戶的所得' },
    from: '勞動力市場',
    to: '家戶',
  },
]

export interface DiagramNode {
  id: NodeId
  title: string
  sub: string
  x: number
  y: number
  width: number
  height: number
  titleSize: number
}

export const NODES: readonly DiagramNode[] = [
  { id: 'hh', title: '家戶', sub: '你和你的鄰居', x: 20, y: 163, width: 130, height: 64, titleSize: 13.5 },
  { id: 'firm', title: '企業', sub: '你和你的對手', x: 450, y: 163, width: 130, height: 64, titleSize: 13.5 },
  { id: 'goods', title: '商品市場', sub: '你買單的地方', x: 225, y: 30, width: 150, height: 56, titleSize: 12.5 },
  { id: 'factor', title: '勞動力市場', sub: '你上班的地方', x: 225, y: 304, width: 150, height: 56, titleSize: 12.5 },
]

export interface Transaction {
  kind: TxKind
  name: string
  forward: FlowId
  back: FlowId
}

/** 四筆交易:往先出發,抵達時返才出發。 */
export const TRANSACTIONS: readonly Transaction[] = [
  { kind: 'consume', name: '消費', forward: 'm1', back: 'r1' },
  { kind: 'sale', name: '銷售', forward: 'r2', back: 'm2' },
  { kind: 'laborSale', name: '勞動力出售', forward: 'r3', back: 'm4' },
  { kind: 'hire', name: '勞動力雇用', forward: 'm3', back: 'r4' },
]

export interface Detail {
  kind: string
  title: string
  sub: string
  desc: string
  rows: readonly { k: string; v: string }[]
}

export const DETAILS: Record<ItemId, Detail> = {
  hh: {
    kind: '節點・家戶',
    title: '家戶',
    sub: '你和你的鄰居',
    desc: '家戶擁有人口與每人體力，把勞動力（人口 × 交易體力）交給勞動力市場，再以所得購買商品。',
    rows: [
      { k: '屬性', v: '人口、體力、商品、貨幣' },
      { k: '提供給市場', v: '勞動力' },
      { k: '收入來源', v: '家戶的所得（工資、租金、利潤）' },
      { k: '主要支出', v: '消費支出，流向商品市場' },
    ],
  },
  firm: {
    kind: '節點・企業',
    title: '企業',
    sub: '你和你的對手',
    desc: '企業雇用勞動力，產出商品賣給商品市場，並以銷貨收入支付工資、租金與利潤。',
    rows: [
      { k: '屬性', v: '貨幣、勞動力、商品' },
      { k: '投入', v: '勞動力（來自勞動力市場）' },
      { k: '產出', v: '商品' },
      { k: '收入', v: '銷貨收入' },
      { k: '支出', v: '工資、租金、利潤，經勞動力市場流回家戶' },
    ],
  },
  goods: {
    kind: '市場・商品',
    title: '商品市場',
    sub: '你買單的地方',
    desc: '家戶在此用貨幣購買企業產出的商品，錢從家戶流向企業。',
    rows: [
      { k: '屬性', v: '商品、貨幣' },
      { k: '買方', v: '家戶' },
      { k: '賣方', v: '企業' },
      { k: '商品流', v: '產出的商品服務 → 買回家的商品' },
      { k: '貨幣流', v: '消費支出 → 銷貨收入' },
    ],
  },
  factor: {
    kind: '市場・勞動力',
    title: '勞動力市場',
    sub: '你上班的地方',
    desc: '家戶在此提供勞動力，企業在此雇用，錢從企業流向家戶。',
    rows: [
      { k: '屬性', v: '勞動力、貨幣' },
      { k: '賣方', v: '家戶' },
      { k: '買方', v: '企業' },
      { k: '勞動力流', v: '提供勞動力 → 投入的勞動力' },
      { k: '貨幣流', v: '工資、租金、利潤 → 家戶的所得' },
    ],
  },
  r1: {
    kind: '商品流',
    title: '買回家的商品',
    sub: '商品市場 → 家戶',
    desc: '家戶買到的商品，從商品市場流到家戶，方向與貨幣流相反。',
    rows: [
      { k: '從', v: '商品市場' },
      { k: '到', v: '家戶' },
      { k: '相反方向的貨幣流', v: '消費支出' },
    ],
  },
  r2: {
    kind: '商品流',
    title: '產出的商品服務',
    sub: '企業 → 商品市場',
    desc: '企業生產的商品送往商品市場販售。',
    rows: [
      { k: '從', v: '企業' },
      { k: '到', v: '商品市場' },
      { k: '相反方向的貨幣流', v: '銷貨收入' },
    ],
  },
  r3: {
    kind: '勞動力流',
    title: '提供勞動力',
    sub: '家戶 → 勞動力市場',
    desc: '家戶把勞動力提供給勞動力市場，這是家戶取得所得的來源。',
    rows: [
      { k: '從', v: '家戶' },
      { k: '到', v: '勞動力市場' },
      { k: '相反方向的貨幣流', v: '家戶的所得' },
    ],
  },
  r4: {
    kind: '勞動力流',
    title: '投入的勞動力',
    sub: '勞動力市場 → 企業',
    desc: '勞動力從市場進入企業，成為生產商品的投入。',
    rows: [
      { k: '從', v: '勞動力市場' },
      { k: '到', v: '企業' },
      { k: '相反方向的貨幣流', v: '工資、租金、利潤' },
    ],
  },
  m1: {
    kind: '貨幣流',
    title: '消費支出',
    sub: '家戶 → 商品市場',
    desc: '家戶為購買商品而付出的錢。',
    rows: [
      { k: '從', v: '家戶' },
      { k: '到', v: '商品市場' },
      { k: '相反方向的商品流', v: '買回家的商品' },
    ],
  },
  m2: {
    kind: '貨幣流',
    title: '銷貨收入',
    sub: '商品市場 → 企業',
    desc: '企業賣出商品所得到的收入。',
    rows: [
      { k: '從', v: '商品市場' },
      { k: '到', v: '企業' },
      { k: '相反方向的商品流', v: '產出的商品服務' },
    ],
  },
  m3: {
    kind: '貨幣流',
    title: '工資、租金、利潤',
    sub: '企業 → 勞動力市場',
    desc: '企業為取得勞動力而支付的工資、租金與利潤。',
    rows: [
      { k: '從', v: '企業' },
      { k: '到', v: '勞動力市場' },
      { k: '相反方向的勞動力流', v: '投入的勞動力' },
    ],
  },
  m4: {
    kind: '貨幣流',
    title: '家戶的所得',
    sub: '勞動力市場 → 家戶',
    desc: '家戶因提供勞動力而獲得的所得。',
    rows: [
      { k: '從', v: '勞動力市場' },
      { k: '到', v: '家戶' },
      { k: '相反方向的勞動力流', v: '提供勞動力' },
    ],
  },
}

export function pathD([a, c, b]: readonly [Point, Point, Point]): string {
  return `M ${a[0]},${a[1]} Q ${c[0]},${c[1]} ${b[0]},${b[1]}`
}

/** 二次貝茲曲線上 t(0–1)處的座標。 */
export function pointOnCurve([a, c, b]: readonly [Point, Point, Point], t: number): Point {
  const u = 1 - t
  return [
    u * u * a[0] + 2 * u * t * c[0] + t * t * b[0],
    u * u * a[1] + 2 * u * t * c[1] + t * t * b[1],
  ]
}

export interface Token {
  flow: FlowId
  kind: FlowKind
  at: Point
}

const flowById = Object.fromEntries(FLOWS.map((f) => [f.id, f])) as Record<FlowId, DiagramFlow>

/** 週期內經過 elapsedMs 時,active 中各筆交易正在移動的那顆標記(往或返)。 */
export function tokensAt(elapsedMs: number, active: readonly TxKind[]): Token[] {
  const s = (elapsedMs / LEG_MS) % 2
  const forward = s < 1
  const progress = forward ? s : s - 1
  return TRANSACTIONS.filter((tx) => active.includes(tx.kind)).map((tx) => {
    const flow = flowById[forward ? tx.forward : tx.back]
    return { flow: flow.id, kind: flow.kind, at: pointOnCurve(flow.curve, progress) }
  })
}

// 圖面版面:設計稿 1320×1120 座標系下的經濟單位方塊、15 條線的路徑與標籤。
// 圓點動畫沿 LINE_PATHS 的路徑移動(路徑方向 = 支付的錢流方向 / 借貸 ① 的方向)。
import type { LineId, UnitName } from './openEconomyModel'

export const VIEWBOX = { width: 1320, height: 1120 } as const

export interface UnitBox {
  x: number
  y: number
  width: number
  height: number
}

/** 經濟單位方塊(左上角與尺寸);徽章畫在方塊內底部。 */
export const UNIT_BOXES: Record<UnitName, UnitBox> = {
  商品與服務市場: { x: 510, y: 140, width: 300, height: 90 },
  生產要素市場: { x: 510, y: 920, width: 300, height: 90 },
  家戶: { x: 40, y: 500, width: 240, height: 90 },
  企業: { x: 1040, y: 500, width: 240, height: 90 },
  政府: { x: 390, y: 330, width: 240, height: 90 },
  世界其他地區: { x: 690, y: 330, width: 240, height: 90 },
  金融市場: { x: 530, y: 680, width: 260, height: 90 },
}

/**
 * 每條線的 SVG path d;起點為付款方(借貸為 ① 的出錢方)、終點為收款方。
 * 圖面上 path 的 id 即線的 id。
 */
export const LINE_PATHS: Record<LineId, string> = {
  'wage-firm': 'M 1160 592 Q 1160 965 812 965',
  'wage-household': 'M 508 965 Q 160 965 160 592',
  tax: 'M 282 515 Q 330 380 388 370',
  transfer: 'M 388 405 Q 350 545 282 550',
  consumption: 'M 160 498 Q 160 185 508 185',
  'government-purchase': 'M 570 328 L 570 232',
  investment: 'M 1120 498 Q 1120 205 812 205',
  export: 'M 720 328 L 720 232',
  import: 'M 780 232 L 780 328',
  gdp: 'M 812 165 Q 1200 165 1200 498',
  'deposit-household': 'M 282 570 Q 300 725 528 725',
  'deposit-rest-of-world': 'M 900 422 Q 900 705 792 705',
  'loan-government': 'M 580 678 L 580 422',
  'loan-firm': 'M 792 745 Q 1080 745 1080 592',
  'loan-rest-of-world': 'M 740 678 L 740 422',
}

export interface LineLabel {
  line: LineId
  text: string
  x: number
  y: number
  anchor: 'start' | 'middle' | 'end'
}

/** 線的標籤(照設計稿;家戶 → 金融市場改為「資本」)。 */
export const LINE_LABELS: readonly LineLabel[] = [
  { line: 'wage-firm', text: '工資、利潤、租金', x: 980, y: 1000, anchor: 'middle' },
  { line: 'wage-household', text: '工資、利潤、租金', x: 340, y: 1000, anchor: 'middle' },
  { line: 'tax', text: '稅收', x: 312, y: 425, anchor: 'end' },
  { line: 'transfer', text: '政府轉移支付', x: 355, y: 532, anchor: 'start' },
  { line: 'consumption', text: '消費支出', x: 240, y: 290, anchor: 'start' },
  { line: 'government-purchase', text: '政府採購貨物與服務', x: 562, y: 290, anchor: 'end' },
  { line: 'investment', text: '投資支出', x: 960, y: 236, anchor: 'start' },
  { line: 'export', text: '出口', x: 728, y: 290, anchor: 'start' },
  { line: 'import', text: '進口', x: 788, y: 290, anchor: 'start' },
  { line: 'gdp', text: '國內生產總值/產品', x: 900, y: 152, anchor: 'start' },
  { line: 'deposit-household', text: '資本', x: 420, y: 758, anchor: 'start' },
  { line: 'deposit-rest-of-world', text: '外國借貸和股票購買', x: 905, y: 640, anchor: 'start' },
  { line: 'loan-government', text: '政府借款', x: 572, y: 560, anchor: 'end' },
  { line: 'loan-firm', text: '公司的借貸和股票發行', x: 900, y: 782, anchor: 'start' },
  { line: 'loan-rest-of-world', text: '對外借入和出售股票', x: 732, y: 600, anchor: 'end' },
]

/** 圖例、階段標示、說明文字與註腳的位置。 */
export const LEGEND_ORIGIN = { x: 40, y: 40 } as const
export const PHASE_MARKS = [
  { key: 'lend', text: '① 借款', x: 1010, y: 40 },
  { key: 'repay', text: '② 到期還款', x: 1130, y: 40 },
] as const
export const CAPTION = { x: 660, y: 1062 } as const
export const FOOTNOTE = { x: 660, y: 1098 } as const

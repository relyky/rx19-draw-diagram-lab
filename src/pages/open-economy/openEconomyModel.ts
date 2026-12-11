// 開放經濟模型:七個固定的經濟單位只以貨幣量往來,
// 金融市場的借款到期還本付息(詞彙見 GLOSSARY.md,規格見 docs/spec.md)。

export type UnitName =
  | '家戶'
  | '企業'
  | '政府'
  | '世界其他地區'
  | '金融市場'
  | '商品與服務市場'
  | '生產要素市場'

export type UnitRole = '經濟主體' | '市場'

/** 經濟單位;endowment 為稟賦(貨幣量)。 */
export interface EconomicUnit {
  name: UnitName
  role: UnitRole
  endowment: number
}

/** 七個經濟單位與稟賦(spec §2)。 */
export const UNITS: readonly EconomicUnit[] = [
  { name: '家戶', role: '經濟主體', endowment: 30 },
  { name: '企業', role: '經濟主體', endowment: 30 },
  { name: '政府', role: '經濟主體', endowment: 20 },
  { name: '世界其他地區', role: '經濟主體', endowment: 20 },
  { name: '金融市場', role: '市場', endowment: 20 },
  { name: '商品與服務市場', role: '市場', endowment: 0 },
  { name: '生產要素市場', role: '市場', endowment: 0 },
]

/** 線的種類:支付(實線)、借貸(虛線)。 */
export type LineKind = 'payment' | 'lending'

/** 線的 id;圖面上對應的 SVG path 以同一個 id 命名。 */
export type LineId =
  | 'wage-firm'
  | 'wage-household'
  | 'tax'
  | 'transfer'
  | 'consumption'
  | 'government-purchase'
  | 'investment'
  | 'export'
  | 'import'
  | 'gdp'
  | 'deposit-household'
  | 'deposit-rest-of-world'
  | 'loan-government'
  | 'loan-firm'
  | 'loan-rest-of-world'

/**
 * 一條線:支付時 from 付款、to 收款;
 * 借貸時 from → to 為 ① 借貸的錢流方向,② 還款時反向。
 */
export interface Line {
  id: LineId
  name: string
  kind: LineKind
  from: UnitName
  to: UnitName
}

/** 15 條線:10 筆支付依結算順序、5 筆借貸依 ① 的順序(spec §3、§5)。 */
export const LINES: readonly Line[] = [
  { id: 'wage-firm', name: '工資(企業)', kind: 'payment', from: '企業', to: '生產要素市場' },
  { id: 'wage-household', name: '工資(家戶)', kind: 'payment', from: '生產要素市場', to: '家戶' },
  { id: 'tax', name: '稅收', kind: 'payment', from: '家戶', to: '政府' },
  { id: 'transfer', name: '轉移支付', kind: 'payment', from: '政府', to: '家戶' },
  { id: 'consumption', name: '消費支出', kind: 'payment', from: '家戶', to: '商品與服務市場' },
  { id: 'government-purchase', name: '政府採購', kind: 'payment', from: '政府', to: '商品與服務市場' },
  { id: 'investment', name: '投資支出', kind: 'payment', from: '企業', to: '商品與服務市場' },
  { id: 'export', name: '出口', kind: 'payment', from: '世界其他地區', to: '商品與服務市場' },
  { id: 'import', name: '進口', kind: 'payment', from: '商品與服務市場', to: '世界其他地區' },
  { id: 'gdp', name: 'GDP', kind: 'payment', from: '商品與服務市場', to: '企業' },
  { id: 'deposit-household', name: '家戶存款', kind: 'lending', from: '家戶', to: '金融市場' },
  {
    id: 'deposit-rest-of-world',
    name: '世界其他地區存款',
    kind: 'lending',
    from: '世界其他地區',
    to: '金融市場',
  },
  { id: 'loan-government', name: '政府借款', kind: 'lending', from: '金融市場', to: '政府' },
  { id: 'loan-firm', name: '企業借款', kind: 'lending', from: '金融市場', to: '企業' },
  {
    id: 'loan-rest-of-world',
    name: '世界其他地區借款',
    kind: 'lending',
    from: '金融市場',
    to: '世界其他地區',
  },
]

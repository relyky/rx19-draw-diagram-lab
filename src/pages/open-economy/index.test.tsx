import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import OpenEconomyPage from './index'
import { LINES } from './openEconomyModel'

const diagram = () => screen.getByRole('img', { name: '開放經濟循環流程圖' })
const diagramUnit = (name: string) => within(diagram()).getByRole('group', { name })

describe('OpenEconomyPage 靜態圖', () => {
  it.each([
    ['家戶', 30],
    ['企業', 30],
    ['政府', 20],
    ['世界其他地區', 20],
    ['金融市場', 20],
    ['商品與服務市場', 0],
    ['生產要素市場', 0],
  ])('%s 的徽章顯示稟賦貨幣量 %i', (name, amount) => {
    render(<OpenEconomyPage />)
    expect(within(diagramUnit(name)).getByText(`貨幣量 ${amount}`)).toBeInTheDocument()
  })

  it('圖面有 15 條線:10 條支付實線、5 條借貸虛線,id 各對應模型中的一條線', () => {
    render(<OpenEconomyPage />)
    const paths = Array.from(diagram().querySelectorAll<SVGPathElement>('path[data-line]'))
    expect(paths).toHaveLength(15)
    expect(paths.map((p) => p.id).sort()).toEqual(LINES.map((l) => l.id).sort())
    expect(diagram().querySelectorAll('path.oe-line-payment')).toHaveLength(10)
    expect(diagram().querySelectorAll('path.oe-line-lending')).toHaveLength(5)
  })

  it('模型的 15 條線照規格的付款方與收款方', () => {
    const byName = Object.fromEntries(LINES.map((l) => [l.name, [l.from, l.to, l.kind]]))
    expect(byName).toEqual({
      '工資(企業)': ['企業', '生產要素市場', 'payment'],
      '工資(家戶)': ['生產要素市場', '家戶', 'payment'],
      稅收: ['家戶', '政府', 'payment'],
      轉移支付: ['政府', '家戶', 'payment'],
      消費支出: ['家戶', '商品與服務市場', 'payment'],
      政府採購: ['政府', '商品與服務市場', 'payment'],
      投資支出: ['企業', '商品與服務市場', 'payment'],
      出口: ['世界其他地區', '商品與服務市場', 'payment'],
      進口: ['商品與服務市場', '世界其他地區', 'payment'],
      GDP: ['商品與服務市場', '企業', 'payment'],
      家戶存款: ['家戶', '金融市場', 'lending'],
      世界其他地區存款: ['世界其他地區', '金融市場', 'lending'],
      政府借款: ['金融市場', '政府', 'lending'],
      企業借款: ['金融市場', '企業', 'lending'],
      世界其他地區借款: ['金融市場', '世界其他地區', 'lending'],
    })
  })

  it('線的標籤照設計稿,家戶 → 金融市場為「資本」', () => {
    render(<OpenEconomyPage />)
    const d = diagram()
    for (const label of [
      '消費支出',
      '政府採購貨物與服務',
      '投資支出',
      '出口',
      '進口',
      '國內生產總值/產品',
      '稅收',
      '政府轉移支付',
      '資本',
      '外國借貸和股票購買',
      '政府借款',
      '公司的借貸和股票發行',
      '對外借入和出售股票',
    ]) {
      expect(within(d).getByText(label)).toBeInTheDocument()
    }
    expect(within(d).getAllByText('工資、利潤、租金')).toHaveLength(2)
    expect(within(d).queryByText(/私房/)).not.toBeInTheDocument()
  })

  it('圖面有圖例、階段標示與新註腳', () => {
    render(<OpenEconomyPage />)
    const d = diagram()
    expect(within(d).getByText('① 借款')).toBeInTheDocument()
    expect(within(d).getByText('② 到期還款')).toBeInTheDocument()
    expect(within(d).getByText('利息')).toBeInTheDocument()
    expect(
      within(d).getByText('註:本模擬把股票發行一併當借貸處理,股息以利息表示。'),
    ).toBeInTheDocument()
  })

  it('工具列已畫出但先停用', () => {
    render(<OpenEconomyPage />)
    expect(screen.getByRole('button', { name: '播放' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '重設' })).toBeDisabled()
    expect(screen.getByRole('spinbutton', { name: '倍速' })).toBeDisabled()
  })

  it('圖下方預留四張卡片', () => {
    render(<OpenEconomyPage />)
    for (const name of ['模擬參數', '經濟單位', '最近紀錄', '模型檢查']) {
      expect(screen.getByRole('region', { name })).toBeInTheDocument()
    }
  })
})

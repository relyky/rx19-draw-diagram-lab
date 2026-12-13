import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import SimpleEconomyPage from './index'
import { LEG_MS, TRANSACTIONS, tokensAt } from './simpleEconomyDiagram'

const diagram = () => screen.getByRole('img', { name: '簡化經濟循環流量模型圖' })
const panel = () => screen.getByRole('complementary', { name: '資訊面板' })

describe('SimpleEconomyPage', () => {
  it('預設顯示全圖資訊', () => {
    render(<SimpleEconomyPage />)
    expect(within(panel()).getByRole('heading', { name: '簡化經濟循環模型' })).toBeInTheDocument()
  })

  it('圖面有 4 個節點與 8 條流線', () => {
    render(<SimpleEconomyPage />)
    const buttons = within(diagram()).getAllByRole('button')
    expect(buttons.filter((b) => b.getAttribute('aria-label')?.endsWith('：節點'))).toHaveLength(4)
    expect(diagram().querySelectorAll('g.se-flow')).toHaveLength(8)
  })

  it('點選節點後面板顯示該節點說明,點空白處回到全圖資訊', async () => {
    const user = userEvent.setup()
    render(<SimpleEconomyPage />)
    await user.click(within(diagram()).getByRole('button', { name: '企業：節點' }))
    expect(within(panel()).getByRole('heading', { name: '企業' })).toBeInTheDocument()
    expect(within(panel()).getByText('節點・企業')).toBeInTheDocument()

    await user.click(diagram())
    expect(within(panel()).getByRole('heading', { name: '簡化經濟循環模型' })).toBeInTheDocument()
  })

  it('點選流線後面板顯示該流線說明,按返回回到全圖資訊', async () => {
    const user = userEvent.setup()
    render(<SimpleEconomyPage />)
    await user.click(within(diagram()).getByRole('button', { name: /^消費支出：貨幣流/ }))
    expect(within(panel()).getByRole('heading', { name: '消費支出' })).toBeInTheDocument()
    expect(within(panel()).getByText('家戶 → 商品市場')).toBeInTheDocument()

    await user.click(within(panel()).getByRole('button', { name: '← 返回全圖資訊' }))
    expect(within(panel()).getByRole('heading', { name: '簡化經濟循環模型' })).toBeInTheDocument()
  })

  it('鍵盤 Enter 可選取節點', async () => {
    const user = userEvent.setup()
    render(<SimpleEconomyPage />)
    within(diagram()).getByRole('button', { name: '家戶：節點' }).focus()
    await user.keyboard('{Enter}')
    expect(within(panel()).getByRole('heading', { name: '家戶' })).toBeInTheDocument()
  })

  it('播放／暫停按鈕切換文字與狀態', async () => {
    const user = userEvent.setup()
    render(<SimpleEconomyPage />)
    expect(screen.getByText('模擬進行中')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '暫停' }))
    expect(screen.getByRole('button', { name: '播放' })).toBeInTheDocument()
    expect(screen.getByText('已暫停')).toBeInTheDocument()
  })

  it('速度按鈕一次只有一個被按下', async () => {
    const user = userEvent.setup()
    render(<SimpleEconomyPage />)
    expect(screen.getByRole('button', { name: '1×' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: '2×' }))
    expect(screen.getByRole('button', { name: '2×' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '1×' })).toHaveAttribute('aria-pressed', 'false')
  })
})

describe('tokensAt', () => {
  it('前半週期走往流線,後半週期走返流線', () => {
    expect(tokensAt(LEG_MS * 0.5).map((t) => t.flow)).toEqual(TRANSACTIONS.map((tx) => tx.forward))
    expect(tokensAt(LEG_MS * 1.5).map((t) => t.flow)).toEqual(TRANSACTIONS.map((tx) => tx.back))
  })
})

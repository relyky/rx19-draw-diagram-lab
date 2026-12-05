import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { CIRCULAR_FLOW_MODEL } from './circularFlowModel'
import { CircularFlowView } from './CircularFlowPage'

const diagram = () => screen.getByRole('img', { name: '經濟循環流量圖' })
const diagramUnit = (name: string) => within(diagram()).getByRole('button', { name })
const card = (name: string) =>
  within(screen.getByRole('region', { name: '經濟單位' })).getByRole('button', { name })

describe('CircularFlowView', () => {
  it('圖面徽章顯示各經濟單位稟賦', () => {
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    expect(within(diagramUnit('家戶')).getByText('goods 10 · currency 10')).toBeInTheDocument()
    expect(within(diagramUnit('企業')).getByText('goods 0 · currency 30')).toBeInTheDocument()
    expect(
      within(diagramUnit('商品與服務市場')).getByText('goods 0 · currency 0'),
    ).toBeInTheDocument()
  })

  it('卡片列出角色、目前持有量、稟賦與 flows(正數帶 +)', () => {
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    const household = card('家戶')
    expect(household).toHaveTextContent('經濟主體')
    expect(household).toHaveTextContent('目前：goods_count 10 ｜ currency 10')
    expect(household).toHaveTextContent('稟賦：goods_count 10 ｜ currency 10')
    expect(household).toHaveTextContent('to_factor_market：goods_delta -1，currency_delta +1')
    expect(card('生產要素市場')).toHaveTextContent('市場')
  })

  it('點卡片時卡片與圖面同步選取,再點取消,點另一個切換', async () => {
    const user = userEvent.setup()
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)

    await user.click(card('企業'))
    expect(card('企業')).toHaveAttribute('aria-pressed', 'true')
    expect(diagramUnit('企業')).toHaveAttribute('aria-pressed', 'true')

    await user.click(diagramUnit('家戶'))
    expect(card('企業')).toHaveAttribute('aria-pressed', 'false')
    expect(diagramUnit('家戶')).toHaveAttribute('aria-pressed', 'true')
    expect(card('家戶')).toHaveAttribute('aria-pressed', 'true')

    await user.click(diagramUnit('家戶'))
    expect(card('家戶')).toHaveAttribute('aria-pressed', 'false')
    expect(diagramUnit('家戶')).toHaveAttribute('aria-pressed', 'false')
  })

  it('模型檢查全部通過時動畫運行,尚無交易', () => {
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    expect(screen.getByRole('status')).toHaveTextContent('運行中')
    expect(screen.getByText('尚無交易')).toBeInTheDocument()
    expect(screen.queryByText(/^✗/)).not.toBeInTheDocument()
  })

  it('暫停與繼續切換狀態', async () => {
    const user = userEvent.setup()
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    await user.click(screen.getByRole('button', { name: '暫停' }))
    expect(screen.getByRole('status')).toHaveTextContent('已暫停')
    await user.click(screen.getByRole('button', { name: '繼續' }))
    expect(screen.getByRole('status')).toHaveTextContent('運行中')
  })

  it('模型檢查未通過時顯示 ✗ 且動畫不啟動', () => {
    const broken = structuredClone(CIRCULAR_FLOW_MODEL)
    broken.units[0].flows.to_factor_market.goods_delta = -2
    render(<CircularFlowView model={broken} />)
    expect(
      screen.getByText('✗ 勞動與土地：goods 與 currency 兩端增減各自相加為 0'),
    ).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('模型檢查未通過，動畫未啟動')
    expect(screen.getByRole('button', { name: '暫停' })).toBeDisabled()
  })
})

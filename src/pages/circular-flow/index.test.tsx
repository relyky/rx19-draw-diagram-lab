import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { CIRCULAR_FLOW_MODEL } from './circularFlowModel'
import { CircularFlowView } from './index'

const diagram = () => screen.getByRole('img', { name: '經濟循環流量圖' })
const diagramUnit = (name: string) => within(diagram()).getByRole('button', { name })
const card = (name: string) =>
  within(screen.getByRole('region', { name: '經濟單位' })).getByRole('button', { name })
const ratioInput = (name: RegExp) =>
  within(screen.getByRole('region', { name: '轉化比率' })).getByRole('spinbutton', { name })

describe('CircularFlowView', () => {
  it('圖面徽章顯示各經濟單位稟賦的三種持有量', () => {
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    expect(
      within(diagramUnit('家戶')).getByText('factor 10 · goods 0 · currency 10'),
    ).toBeInTheDocument()
    expect(
      within(diagramUnit('企業')).getByText('factor 0 · goods 0 · currency 30'),
    ).toBeInTheDocument()
    expect(
      within(diagramUnit('商品與服務市場')).getByText('factor 0 · goods 0 · currency 0'),
    ).toBeInTheDocument()
  })

  it('卡片列出角色、三欄持有量、稟賦、flows 與 transformations', () => {
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    const household = card('家戶')
    expect(household).toHaveTextContent('經濟主體')
    expect(household).toHaveTextContent('目前：factor 10 ｜ goods 0 ｜ currency 10')
    expect(household).toHaveTextContent('稟賦：factor 10 ｜ goods 0 ｜ currency 10')
    expect(household).toHaveTextContent(
      'to_factor_market：factor_delta -1，goods_delta 0，currency_delta +1',
    )
    expect(household).toHaveTextContent('consume（消費）：goods -1 → factor +n')
    expect(card('企業')).toHaveTextContent('produce（生產）：factor -1 → goods +n')
    expect(card('生產要素市場')).toHaveTextContent('市場')
  })

  it('守恆檢查列顯示 currency 不變量、factor / goods 帳務式與 Σ 實體量', () => {
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    const note = screen.getByText(/守恆檢查/)
    expect(note).toHaveTextContent('Σ currency 40（基準 40）')
    expect(note).toHaveTextContent('factor：Σ 10 − 稟賦 10 = 消費產出 0 − 生產投入 0')
    expect(note).toHaveTextContent('goods：Σ 0 − 稟賦 0 = 生產產出 0 − 消費投入 0')
    expect(note).toHaveTextContent('Σ 實體量 10（factor 10 + goods 0，僅供參考）')
    expect(note).toHaveTextContent('通過 ✓')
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
    expect(screen.getByText('✓ 轉化比率為 1–5 的整數')).toBeInTheDocument()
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

  it('轉化比率卡片位於經濟單位與模型檢查之間,預設皆為 1', () => {
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings.slice(-3)).toEqual(['經濟單位', '轉化比率', '模型檢查'])
    expect(ratioInput(/生產/)).toHaveValue(1)
    expect(ratioInput(/消費/)).toHaveValue(1)
    expect(ratioInput(/生產/)).toHaveAttribute('min', '1')
    expect(ratioInput(/生產/)).toHaveAttribute('max', '5')
  })

  it('輸入 1–5 以外的值不採用,離開欄位後回到目前比率', async () => {
    const user = userEvent.setup()
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    const produce = ratioInput(/生產/)
    await user.clear(produce)
    await user.type(produce, '9')
    await user.tab()
    expect(produce).toHaveValue(1)
    expect(screen.queryByText(/^✗/)).not.toBeInTheDocument()
  })

  it('重設保留目前比率;重新進頁面回到預設 1', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    await user.clear(ratioInput(/生產/))
    await user.type(ratioInput(/生產/), '3')
    await user.click(screen.getByRole('button', { name: '重設' }))
    expect(ratioInput(/生產/)).toHaveValue(3)
    expect(screen.getByText('尚無交易')).toBeInTheDocument()

    unmount()
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    expect(ratioInput(/生產/)).toHaveValue(1)
  })

  it('模型檢查未通過時顯示 ✗ 且動畫不啟動', () => {
    const broken = structuredClone(CIRCULAR_FLOW_MODEL)
    broken.transactions[1].then = ['企業', 'consume']
    render(<CircularFlowView model={broken} />)
    expect(screen.getByText('✗ 生產要素：後續轉化鍵存在')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('模型檢查未通過，動畫未啟動')
    expect(screen.getByRole('button', { name: '暫停' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '重設' })).toBeDisabled()
  })
})

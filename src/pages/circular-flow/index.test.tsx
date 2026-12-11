import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CIRCULAR_FLOW_MODEL } from './circularFlowModel'
import { CircularFlowView } from './index'

const diagram = () => screen.getByRole('img', { name: '經濟循環流量圖' })
const diagramUnit = (name: string) => within(diagram()).getByRole('button', { name })
const card = (name: string) =>
  within(screen.getByRole('region', { name: '經濟單位' })).getByRole('button', { name })
const dot = (name: string) => within(diagram()).getByRole('group', { name })
const queryDot = (name: string) => within(diagram()).queryByRole('group', { name })
const paramInput = (name: RegExp) =>
  within(screen.getByRole('region', { name: '模擬參數' })).getByRole('spinbutton', { name })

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
      within(diagramUnit('商品與服務市場')).getByText('factor 0 · goods 0 · currency 400'),
    ).toBeInTheDocument()
  })

  it('卡片列出角色、三欄持有量、稟賦、家戶上限 L、flows 方向與 transformations', () => {
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    const household = card('家戶')
    expect(household).toHaveTextContent('經濟主體')
    expect(household).toHaveTextContent('目前：factor 10 ｜ goods 0 ｜ currency 10')
    expect(household).toHaveTextContent('稟賦：factor 10 ｜ goods 0 ｜ currency 10')
    expect(household).toHaveTextContent('上限 L：10')
    expect(household).toHaveTextContent('to_factor_market：付出 factor，收到 currency')
    expect(household).toHaveTextContent('consume（消費）：U goods → 1 factor')
    expect(card('企業')).toHaveTextContent('produce（生產）：1 factor → P goods')
    expect(card('企業')).not.toHaveTextContent('上限 L')
    expect(card('生產要素市場')).toHaveTextContent('市場')
    expect(card('生產要素市場')).toHaveTextContent('稟賦：factor 0 ｜ goods 0 ｜ currency 400')
  })

  it('守恆檢查列顯示 currency 不變量、factor / goods 帳務式與 Σ 實體量', () => {
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    const note = screen.getByText(/守恆檢查/)
    expect(note).toHaveTextContent('Σ currency 840（基準 840）')
    expect(note).toHaveTextContent(
      'factor：Σ 10 − 稟賦 10 = 消費恢復 0 − 生產投入 0 − 閒置耗盡 0',
    )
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
    expect(screen.getByText('✓ 上限 L 為 1–20 的整數')).toBeInTheDocument()
    expect(screen.queryByText(/^✗/)).not.toBeInTheDocument()
  })

  it('數量大於 0 的交易顯示實體流與貨幣流圓點及本筆數量;數量為 0 的交易不顯示圓點', () => {
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    // 稟賦時:家戶可賣 L = 10 個 factor;其餘三筆交易的賣方尚無存量
    expect(dot('勞動與土地 實體流')).toHaveTextContent('10')
    expect(dot('勞動與土地 貨幣流')).toHaveTextContent('10')
    for (const name of ['生產要素', '產出商品', '買回商品']) {
      expect(queryDot(`${name} 實體流`)).not.toBeInTheDocument()
      expect(queryDot(`${name} 貨幣流`)).not.toBeInTheDocument()
    }
  })

  it('企業沒有現金時「勞動與土地」數量為 0,不顯示圓點', () => {
    const brokeFirm = structuredClone(CIRCULAR_FLOW_MODEL)
    brokeFirm.units.find((u) => u.name === '企業')!.currency = 0
    render(<CircularFlowView model={brokeFirm} />)
    expect(queryDot('勞動與土地 實體流')).not.toBeInTheDocument()
    expect(queryDot('勞動與土地 貨幣流')).not.toBeInTheDocument()
  })

  it('暫停與繼續切換狀態', async () => {
    const user = userEvent.setup()
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    await user.click(screen.getByRole('button', { name: '暫停' }))
    expect(screen.getByRole('status')).toHaveTextContent('已暫停')
    await user.click(screen.getByRole('button', { name: '繼續' }))
    expect(screen.getByRole('status')).toHaveTextContent('運行中')
  })

  it('模擬參數卡片位於側欄第一塊,預設 P = 1、U = 1、L = 10、N = 1', () => {
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings.slice(-3)).toEqual(['模擬參數', '經濟單位', '模型檢查'])
    expect(paramInput(/生產力 P/)).toHaveValue(1)
    expect(paramInput(/生活耗用 U/)).toHaveValue(1)
    expect(paramInput(/上限 L/)).toHaveValue(10)
    expect(paramInput(/生產力 P/)).toHaveAttribute('min', '1')
    expect(paramInput(/生產力 P/)).toHaveAttribute('max', '5')
    expect(paramInput(/上限 L/)).toHaveAttribute('min', '1')
    expect(paramInput(/上限 L/)).toHaveAttribute('max', '20')
    expect(paramInput(/物價 N/)).toHaveValue(1)
    expect(paramInput(/物價 N/)).toHaveAttribute('min', '1')
    expect(paramInput(/物價 N/)).toHaveAttribute('max', '5')
  })

  it.each([
    [/生產力 P/, '9', 1],
    [/生活耗用 U/, '0', 1],
    [/上限 L/, '0', 10],
    [/物價 N/, '9', 1],
  ])('輸入範圍外的值不採用,離開欄位後回到目前的值(%s)', async (name, bad, kept) => {
    const user = userEvent.setup()
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    const input = paramInput(name)
    await user.clear(input)
    await user.type(input, bad)
    await user.tab()
    expect(input).toHaveValue(kept)
    expect(screen.queryByText(/^✗/)).not.toBeInTheDocument()
  })

  it('重設保留 P、U、L,家戶 factor 稟賦跟著 L;重新進頁面回到預設', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    await user.clear(paramInput(/生產力 P/))
    await user.type(paramInput(/生產力 P/), '3')
    await user.clear(paramInput(/上限 L/))
    await user.type(paramInput(/上限 L/), '6')
    await user.clear(paramInput(/物價 N/))
    await user.type(paramInput(/物價 N/), '4')
    expect(card('家戶')).toHaveTextContent('上限 L：6')
    await user.click(screen.getByRole('button', { name: '重設' }))
    expect(paramInput(/生產力 P/)).toHaveValue(3)
    expect(paramInput(/上限 L/)).toHaveValue(6)
    expect(paramInput(/物價 N/)).toHaveValue(4)
    expect(screen.getByText('尚無交易')).toBeInTheDocument()
    expect(card('家戶')).toHaveTextContent('稟賦：factor 6 ｜ goods 0 ｜ currency 10')
    expect(
      within(diagramUnit('家戶')).getByText('factor 6 · goods 0 · currency 10'),
    ).toBeInTheDocument()
    expect(screen.getByText(/守恆檢查/)).toHaveTextContent('factor：Σ 6 − 稟賦 6')

    unmount()
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    expect(paramInput(/生產力 P/)).toHaveValue(1)
    expect(paramInput(/上限 L/)).toHaveValue(10)
    expect(paramInput(/物價 N/)).toHaveValue(1)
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

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  /** 接管 requestAnimationFrame,回傳以 100ms 一幀推進模擬時間 ms 的函式。 */
  function stubFrames() {
    const pending = new Map<number, FrameRequestCallback>()
    let nextId = 1
    let ts = 0
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      pending.set(nextId, cb)
      return nextId++
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => pending.delete(id))
    return (ms: number) =>
      act(() => {
        // 第一幀 dt 為 0,多推一幀
        for (let t = 0; t <= ms; t += 100) {
          const callbacks = [...pending.values()]
          pending.clear()
          ts += 100
          callbacks.forEach((cb) => cb(ts))
        }
      })
  }

  it('0 量交易結算後改變其他交易的數量時,圓點標示跟著更新', () => {
    // 把「產出商品」排到最前:它以 0 量結算、不留紀錄,但把企業上期銷量記為 0,
    // 「勞動與土地」的僱用需求因此由 L 變成 0,圓點應隨之消失
    const salesFirst = structuredClone(CIRCULAR_FLOW_MODEL)
    const [labor, factors, sales, buyBack] = salesFirst.transactions
    salesFirst.transactions = [sales, labor, factors, buyBack]
    const step = stubFrames()
    render(<CircularFlowView model={salesFirst} />)
    step(2800)
    expect(dot('勞動與土地 實體流')).toHaveTextContent('10')
    step(300)
    expect(screen.getByText('尚無交易')).toBeInTheDocument()
    expect(queryDot('勞動與土地 實體流')).not.toBeInTheDocument()
  })

  it('物價 N > 1 時,goods 交易的實體流圓點標 goods 數、貨幣流圓點標金額', async () => {
    const user = userEvent.setup()
    const step = stubFrames()
    render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
    for (const name of [/生產力 P/, /生活耗用 U/, /物價 N/]) {
      await user.clear(paramInput(name))
      await user.type(paramInput(name), '5')
    }
    // 4 秒:「生產要素」已結算,企業產出 50 goods,「產出商品」預計 50 goods 對 10 元
    step(4000)
    expect(dot('產出商品 實體流')).toHaveTextContent('50')
    expect(dot('產出商品 貨幣流')).toHaveTextContent('10')
  })

  describe('循環停擺', () => {
    // 企業沒有現金:四筆交易全為 0,第 1 週期結束(5.25 秒)即停擺,之後每週期都是零交易
    const stuckModel = () => {
      const m = structuredClone(CIRCULAR_FLOW_MODEL)
      m.units.find((u) => u.name === '企業')!.currency = 0
      return m
    }

    it('零交易週期結束時自動暫停,狀態列顯示「循環停擺，請重設」', () => {
      const step = stubFrames()
      render(<CircularFlowView model={stuckModel()} />)
      step(5000)
      expect(screen.getByRole('status')).toHaveTextContent('運行中')
      expect(screen.getByRole('status')).not.toHaveTextContent('循環停擺')
      step(300)
      expect(screen.getByRole('status')).toHaveTextContent('循環停擺，請重設')
      expect(screen.getByRole('status')).toHaveTextContent('已暫停')
      expect(screen.getByRole('button', { name: '繼續' })).toBeInTheDocument()
    })

    it('按繼續後,下一個零交易週期再次自動暫停', async () => {
      const step = stubFrames()
      render(<CircularFlowView model={stuckModel()} />)
      step(5300)
      await userEvent.click(screen.getByRole('button', { name: '繼續' }))
      expect(screen.getByRole('status')).toHaveTextContent('運行中')
      step(2500)
      expect(screen.getByRole('status')).toHaveTextContent('運行中')
      step(600)
      expect(screen.getByRole('status')).toHaveTextContent('已暫停')
      expect(screen.getByRole('status')).toHaveTextContent('循環停擺，請重設')
    })

    it('重設後取消停擺標示', async () => {
      const step = stubFrames()
      render(<CircularFlowView model={stuckModel()} />)
      step(5300)
      await userEvent.click(screen.getByRole('button', { name: '重設' }))
      expect(screen.getByRole('status')).not.toHaveTextContent('循環停擺')
    })

    it('P = U = 1 時持續運行不暫停', () => {
      const step = stubFrames()
      render(<CircularFlowView model={CIRCULAR_FLOW_MODEL} />)
      step(20000)
      expect(screen.getByRole('status')).toHaveTextContent('運行中')
      expect(screen.getByRole('status')).not.toHaveTextContent('循環停擺')
    })
  })
})
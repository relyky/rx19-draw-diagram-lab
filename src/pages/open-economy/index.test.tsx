import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import OpenEconomyPage from './index'
import { LINES } from './openEconomyModel'

const diagram = () => screen.getByRole('img', { name: '開放經濟循環流程圖' })
const diagramUnit = (name: string) => within(diagram()).getByRole('group', { name })
/** 借貸徽章的完整文字(各項目分段標示)。 */
const lendingBadge = (name: string) =>
  diagramUnit(name).querySelector('.oe-badge-lending')?.textContent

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

  it('圖下方預留四張卡片', () => {
    render(<OpenEconomyPage />)
    for (const name of ['模擬參數', '經濟單位', '最近紀錄', '模型檢查']) {
      expect(screen.getByRole('region', { name })).toBeInTheDocument()
    }
  })
})

/** 接管 requestAnimationFrame,回傳以 100ms 一幀推進實際時間 ms 的函式。 */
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

const status = () => screen.getByRole('status')
const logItems = () =>
  within(screen.getByRole('region', { name: '最近紀錄' }))
    .queryAllByRole('listitem')
    .map((li) => li.textContent)

describe('OpenEconomyPage 模擬', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('一進頁面就運行,狀態列顯示「運行中 ・ 第 1 週期」', () => {
    stubFrames()
    render(<OpenEconomyPage />)
    expect(status()).toHaveTextContent('運行中 ・ 第 1 週期')
    expect(screen.getByRole('button', { name: '暫停' })).toBeEnabled()
  })

  it('結算後徽章與最近紀錄更新,最新在上、最多 8 筆', () => {
    const tick = stubFrames()
    render(<OpenEconomyPage />)
    tick(6 * 400)
    expect(within(diagramUnit('企業')).getByText('貨幣量 40')).toBeInTheDocument()
    expect(logItems()).toEqual([
      '第 1 週期 工資(企業) 10(企業 → 生產要素市場)',
      '第 1 週期 借款 10(金融市場 → 世界其他地區)',
      '第 1 週期 借款 20(金融市場 → 企業)',
      '第 1 週期 借款 10(金融市場 → 政府)',
      '第 1 週期 存款 10(世界其他地區 → 金融市場)',
      '第 1 週期 存款 20(家戶 → 金融市場)',
    ])
    tick(9 * 400)
    const items = logItems()
    expect(items).toHaveLength(8)
    expect(items[0]).toBe('第 1 週期 GDP 12(商品與服務市場 → 企業)')
    expect(items[7]).toBe('第 1 週期 稅收 6(家戶 → 政府)')
  })

  it('借貸後徽章顯示負債、存款、放款 · 存款;② 還款記付息與還本', () => {
    const tick = stubFrames()
    render(<OpenEconomyPage />)
    expect(within(diagramUnit('政府')).getByText('負債 0')).toBeInTheDocument()
    tick(5 * 400)
    expect(within(diagramUnit('政府')).getByText('負債 10')).toBeInTheDocument()
    expect(within(diagramUnit('企業')).getByText('負債 20')).toBeInTheDocument()
    expect(within(diagramUnit('家戶')).getByText('存款 20')).toBeInTheDocument()
    expect(lendingBadge('世界其他地區')).toBe('負債 10 · 存款 10')
    expect(lendingBadge('金融市場')).toBe('放款 40 · 存款 30')
    tick(11 * 400)
    expect(logItems().slice(0, 2)).toEqual([
      '第 1 週期 還本 10(政府 → 金融市場)',
      '第 1 週期 付息 1(政府 → 金融市場)',
    ])
    expect(within(diagramUnit('政府')).getByText('負債 0')).toBeInTheDocument()
  })

  it('一個週期後狀態列進入第 2 週期', () => {
    const tick = stubFrames()
    render(<OpenEconomyPage />)
    tick(8000)
    expect(status()).toHaveTextContent('運行中 ・ 第 2 週期')
  })

  it('暫停後時間不推進,按播放繼續', async () => {
    const tick = stubFrames()
    const user = userEvent.setup()
    render(<OpenEconomyPage />)
    await user.click(screen.getByRole('button', { name: '暫停' }))
    expect(status()).toHaveTextContent('已暫停 ・ 第 1 週期')
    tick(6 * 400)
    expect(logItems()).toEqual([])
    await user.click(screen.getByRole('button', { name: '播放' }))
    tick(6 * 400)
    expect(logItems()).toHaveLength(6)
  })

  it('重設後回到稟賦、清空紀錄,維持原本的播放或暫停狀態', async () => {
    const tick = stubFrames()
    const user = userEvent.setup()
    render(<OpenEconomyPage />)
    tick(8000 + 7 * 400)
    await user.click(screen.getByRole('button', { name: '暫停' }))
    await user.click(screen.getByRole('button', { name: '重設' }))
    expect(status()).toHaveTextContent('已暫停 ・ 第 1 週期')
    expect(logItems()).toEqual([])
    expect(within(diagramUnit('家戶')).getByText('貨幣量 30')).toBeInTheDocument()
  })

  it('倍速 2 時推進兩倍;範圍外的倍速不採用,離開欄位後回到目前值', () => {
    const tick = stubFrames()
    render(<OpenEconomyPage />)
    const speed = screen.getByRole('spinbutton', { name: '倍速' })
    fireEvent.change(speed, { target: { value: '2' } })
    tick(3 * 400)
    expect(logItems()).toHaveLength(6)
    fireEvent.change(speed, { target: { value: '5' } })
    fireEvent.blur(speed)
    expect(speed).toHaveValue(2)
  })

  it('階段標示依時段切換:① 借貸時「① 借款」亮,支付時兩者都暗', () => {
    const tick = stubFrames()
    render(<OpenEconomyPage />)
    const lend = () => within(diagram()).getByText('① 借款').closest('g')
    const repay = () => within(diagram()).getByText('② 到期還款').closest('g')
    expect(lend()).toHaveClass('active')
    expect(repay()).not.toHaveClass('active')
    tick(6 * 400)
    expect(lend()).not.toHaveClass('active')
    expect(repay()).not.toHaveClass('active')
    tick(10 * 400)
    expect(repay()).toHaveClass('active')
  })
})

const paramsCard = () => screen.getByRole('region', { name: '模擬參數' })
const param = (name: string) => within(paramsCard()).getByRole('spinbutton', { name })

describe('OpenEconomyPage 模擬參數卡片', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('顯示 16 個參數與規格的預設值', () => {
    render(<OpenEconomyPage />)
    expect(within(paramsCard()).getAllByRole('spinbutton')).toHaveLength(16)
    const expected: [string, number][] = [
      ['政府採購', 4],
      ['轉移支付', 2],
      ['稅收', 6],
      ['消費支出', 6],
      ['工資', 10],
      ['投資支出', 2],
      ['出口', 3],
      ['進口', 3],
      ['家戶存款', 20],
      ['世界其他地區存款', 10],
      ['政府借款', 10],
      ['企業借款', 20],
      ['世界其他地區借款', 10],
      ['存款利率(%)', 5],
      ['借款利率(%)', 10],
      ['期限 T(週期)', 1],
    ]
    for (const [name, value] of expected) expect(param(name)).toHaveValue(value)
  })

  it.each([
    ['工資', '51'],
    ['工資', '-1'],
    ['工資', '2.5'],
    ['期限 T(週期)', '0'],
    ['借款利率(%)', '101'],
  ])('%s 輸入範圍外的 %s 不採用,離開欄位後回到目前值', (name, text) => {
    render(<OpenEconomyPage />)
    const before = Number((param(name) as HTMLInputElement).value)
    fireEvent.change(param(name), { target: { value: text } })
    fireEvent.blur(param(name))
    expect(param(name)).toHaveValue(before)
  })

  it('範圍外的工資不採用,下一次工資仍付原本的金額', () => {
    const tick = stubFrames()
    render(<OpenEconomyPage />)
    fireEvent.change(param('工資'), { target: { value: '51' } })
    tick(6 * 400)
    expect(logItems()[0]).toBe('第 1 週期 工資(企業) 10(企業 → 生產要素市場)')
  })

  it('改支付金額後,下一次該筆支付採用新值', () => {
    const tick = stubFrames()
    render(<OpenEconomyPage />)
    tick(6 * 400)
    expect(logItems()[0]).toBe('第 1 週期 工資(企業) 10(企業 → 生產要素市場)')
    fireEvent.change(param('工資'), { target: { value: '7' } })
    fireEvent.blur(param('工資'))
    expect(param('工資')).toHaveValue(7)
    tick(8000)
    expect(logItems()).toContain('第 2 週期 工資(企業) 7(企業 → 生產要素市場)')
  })

  it('重設後參數保留', async () => {
    stubFrames()
    const user = userEvent.setup()
    render(<OpenEconomyPage />)
    fireEvent.change(param('稅收'), { target: { value: '9' } })
    fireEvent.change(param('期限 T(週期)'), { target: { value: '3' } })
    await user.click(screen.getByRole('button', { name: '重設' }))
    expect(param('稅收')).toHaveValue(9)
    expect(param('期限 T(週期)')).toHaveValue(3)
  })

  it('重新進入頁面參數回到預設', () => {
    stubFrames()
    const { unmount } = render(<OpenEconomyPage />)
    fireEvent.change(param('稅收'), { target: { value: '9' } })
    unmount()
    render(<OpenEconomyPage />)
    expect(param('稅收')).toHaveValue(6)
  })
})

const unitsCard = () => screen.getByRole('region', { name: '經濟單位' })
const cardUnit = (name: string) => within(unitsCard()).getByRole('article', { name })

describe('OpenEconomyPage 經濟單位卡片', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.each([
    ['家戶', '經濟主體', 30],
    ['企業', '經濟主體', 30],
    ['政府', '經濟主體', 20],
    ['世界其他地區', '經濟主體', 20],
    ['金融市場', '市場', 20],
    ['商品與服務市場', '市場', 0],
    ['生產要素市場', '市場', 0],
  ])('%s 顯示角色 %s、貨幣量與稟賦 %i', (name, role, endowment) => {
    render(<OpenEconomyPage />)
    const unit = cardUnit(name)
    expect(within(unit).getByText(role)).toBeInTheDocument()
    expect(within(unit).getByText(`貨幣量 ${endowment}`)).toBeInTheDocument()
    expect(within(unit).getByText(`稟賦 ${endowment}`)).toBeInTheDocument()
  })

  it('支付結算後貨幣量更新,稟賦不變', () => {
    const tick = stubFrames()
    render(<OpenEconomyPage />)
    tick(6 * 400)
    // 企業 30 + 借款 20 − 工資 10
    const firm = cardUnit('企業')
    expect(within(firm).getByText('貨幣量 40')).toBeInTheDocument()
    expect(within(firm).getByText('稟賦 30')).toBeInTheDocument()
  })
})

describe('OpenEconomyPage 借貸', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('經濟單位卡片顯示存款與借款明細:本金、利率、剩餘週期、餘額、是否逾期', () => {
    const tick = stubFrames()
    render(<OpenEconomyPage />)
    fireEvent.change(param('期限 T(週期)'), { target: { value: '3' } })
    expect(within(cardUnit('政府')).queryByText(/借款:/)).toBeNull()
    tick(5 * 400)
    expect(
      within(cardUnit('政府')).getByText('借款:本金 10、利率 10%、剩餘 3 週期、餘額 10'),
    ).toBeInTheDocument()
    expect(
      within(cardUnit('家戶')).getByText('存款:本金 20、利率 5%、剩餘 3 週期、餘額 20'),
    ).toBeInTheDocument()
    const row = within(cardUnit('世界其他地區'))
    expect(row.getByText('借款:本金 10、利率 10%、剩餘 3 週期、餘額 10')).toBeInTheDocument()
    expect(row.getByText('存款:本金 10、利率 5%、剩餘 3 週期、餘額 10')).toBeInTheDocument()
    expect(within(cardUnit('金融市場')).queryByText(/本金/)).toBeNull()
    tick(15 * 400)
    expect(
      within(cardUnit('政府')).getByText('借款:本金 10、利率 10%、剩餘 2 週期、餘額 10'),
    ).toBeInTheDocument()
  })

  it('借出後改借款利率與期限,不影響該筆;下一筆才採用', () => {
    const tick = stubFrames()
    render(<OpenEconomyPage />)
    tick(5 * 400)
    fireEvent.change(param('借款利率(%)'), { target: { value: '50' } })
    fireEvent.change(param('期限 T(週期)'), { target: { value: '2' } })
    tick(11 * 400)
    // 政府借 10:仍是 10% 利息 1,T = 1 同週期還本
    expect(logItems().slice(0, 2)).toEqual([
      '第 1 週期 還本 10(政府 → 金融市場)',
      '第 1 週期 付息 1(政府 → 金融市場)',
    ])
    tick(7 * 400)
    expect(
      within(cardUnit('政府')).getByText('借款:本金 10、利率 50%、剩餘 2 週期、餘額 10'),
    ).toBeInTheDocument()
  })

  it('付不出全額時最近紀錄記「逾期」,逾期項目的徽章與卡片明細紅字', () => {
    const tick = stubFrames()
    render(<OpenEconomyPage />)
    // 工資 50:企業借 20 後全數發工資,② 只付得出 10(利息 2、本金 8)
    fireEvent.change(param('工資'), { target: { value: '50' } })
    tick(17 * 400)
    expect(logItems()[0]).toBe('第 1 週期 逾期 12(企業 → 金融市場)')
    const badge = within(diagramUnit('企業')).getByText('負債 12')
    expect(badge).toHaveClass('overdue')
    expect(within(diagramUnit('政府')).getByText('負債 0')).not.toHaveClass('overdue')
    // 金融市場:只有放款含逾期,存款不紅
    expect(within(diagramUnit('金融市場')).getByText('放款 22')).toHaveClass('overdue')
    expect(within(diagramUnit('金融市場')).getByText('存款 30')).not.toHaveClass('overdue')
    const row = within(cardUnit('企業')).getByText(/借款:本金 20.*逾期/)
    expect(row).toHaveClass('overdue')
  })

  it('逾期且已過期限的借款,卡片剩餘週期顯示 0', () => {
    const tick = stubFrames()
    render(<OpenEconomyPage />)
    // T = 1:企業借 20 後全數發工資,② 付不出全額,期限已過仍未還清
    fireEvent.change(param('工資'), { target: { value: '50' } })
    tick(17 * 400)
    expect(
      within(cardUnit('企業')).getByText('借款:本金 20、利率 10%、剩餘 0 週期、餘額 12、逾期'),
    ).toBeInTheDocument()
  })
})

const conservationItems = () =>
  within(screen.getByRole('list', { name: '守恆檢查' }))
    .getAllByRole('listitem')
    .map((li) => li.textContent)

describe('OpenEconomyPage 守恆檢查與模型檢查', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('守恆檢查列在預設參數下三項都通過', () => {
    stubFrames()
    render(<OpenEconomyPage />)
    expect(conservationItems()).toEqual([
      '✓ Σ 貨幣量 = 120:120 通過',
      '✓ 金融市場:貨幣量 − 稟賦 = 累計收到 − 累計付出:0 = 0 − 0 通過',
      '✓ 負債餘額總和 = 放款餘額;存款餘額總和 = 存款餘額:負債 0 / 放款 0;存款 0 / 存款 0 通過',
    ])
  })

  it('守恆檢查列隨模擬更新:① 借貸後金融市場的帳與餘額', () => {
    const tick = stubFrames()
    render(<OpenEconomyPage />)
    tick(5 * 400)
    expect(conservationItems()).toEqual([
      '✓ Σ 貨幣量 = 120:120 通過',
      '✓ 金融市場:貨幣量 − 稟賦 = 累計收到 − 累計付出:-10 = 30 − 40 通過',
      '✓ 負債餘額總和 = 放款餘額;存款餘額總和 = 存款餘額:負債 40 / 放款 40;存款 30 / 存款 30 通過',
    ])
  })

  it('模型檢查卡片逐項列出 7 項,預設下都是 ✓', () => {
    stubFrames()
    render(<OpenEconomyPage />)
    const items = within(screen.getByRole('region', { name: '模型檢查' })).getAllByRole(
      'listitem',
    )
    expect(items).toHaveLength(7)
    expect(items.map((li) => li.textContent)).toEqual([
      '✓ 每個經濟單位欄位齊全(名稱、角色、稟賦)',
      '✓ 15 條線各自恰好對應一筆支付或借貸,且都存在於圖面',
      '✓ 每筆支付、借貸兩端的貨幣量增減相加為 0',
      '✓ 只有家戶、世界其他地區有存款;只有政府、企業、世界其他地區有借款',
      '✓ 每個存款人、借款人同時最多一筆未清',
      '✓ 參數皆在範圍內',
      '✓ 稟賦皆非負',
    ])
  })
})

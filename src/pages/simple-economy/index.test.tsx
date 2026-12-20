import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SimpleEconomyPage from './index'
import { FLOWS, LEG_MS, TRANSACTIONS, tokensAt } from './simpleEconomyDiagram'

const diagram = () => screen.getByRole('img', { name: '簡化經濟循環流量模型圖' })
const drawer = () => screen.getByRole('complementary', { name: '詳細說明' })
const queryDrawer = () => screen.queryByRole('complementary', { name: '詳細說明' })
const modelCard = () => screen.getByRole('region', { name: '模型說明' })

describe('SimpleEconomyPage', () => {
  it('預設沒有 drawer;模型說明卡片位於模擬參數之後', () => {
    render(<SimpleEconomyPage />)
    expect(queryDrawer()).not.toBeInTheDocument()
    expect(within(modelCard()).getByRole('heading', { name: '簡化經濟循環模型' })).toBeInTheDocument()
    const params = screen.getByRole('region', { name: '模擬參數' })
    expect(params.compareDocumentPosition(modelCard()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('圖面有 4 個節點與 8 條流線', () => {
    render(<SimpleEconomyPage />)
    const buttons = within(diagram()).getAllByRole('button')
    expect(buttons.filter((b) => b.getAttribute('aria-label')?.endsWith('：節點'))).toHaveLength(4)
    expect(diagram().querySelectorAll('g.se-flow')).toHaveLength(8)
  })

  it('點選節點開啟 drawer 顯示說明,開著時點另一個流線就地換內容', async () => {
    const user = userEvent.setup()
    render(<SimpleEconomyPage />)
    await user.click(within(diagram()).getByRole('button', { name: '企業：節點' }))
    expect(within(drawer()).getByRole('heading', { name: '企業' })).toBeInTheDocument()
    expect(within(drawer()).getByText('節點・企業')).toBeInTheDocument()

    await user.click(within(diagram()).getByRole('button', { name: /^消費支出：貨幣流/ }))
    expect(within(drawer()).getByRole('heading', { name: '消費支出' })).toBeInTheDocument()
    expect(within(drawer()).getByText('家戶 → 商品市場')).toBeInTheDocument()
    expect(screen.getAllByRole('complementary', { name: '詳細說明' })).toHaveLength(1)
    expect(within(drawer()).queryByRole('button', { name: '← 返回全圖資訊' })).not.toBeInTheDocument()
  })

  it('按 ✕ 關閉 drawer', async () => {
    const user = userEvent.setup()
    render(<SimpleEconomyPage />)
    await user.click(within(diagram()).getByRole('button', { name: '企業：節點' }))
    await user.click(within(drawer()).getByRole('button', { name: '關閉說明' }))
    expect(queryDrawer()).not.toBeInTheDocument()
  })

  it('點圖的空白處關閉 drawer', async () => {
    const user = userEvent.setup()
    render(<SimpleEconomyPage />)
    await user.click(within(diagram()).getByRole('button', { name: '企業：節點' }))
    await user.click(diagram())
    expect(queryDrawer()).not.toBeInTheDocument()
  })

  it('按 Esc 關閉 drawer', async () => {
    const user = userEvent.setup()
    render(<SimpleEconomyPage />)
    await user.click(within(diagram()).getByRole('button', { name: '企業：節點' }))
    await user.keyboard('{Escape}')
    expect(queryDrawer()).not.toBeInTheDocument()
  })

  it('模型說明卡片在 drawer 開關時都一直顯示', async () => {
    const user = userEvent.setup()
    render(<SimpleEconomyPage />)
    await user.click(within(diagram()).getByRole('button', { name: '企業：節點' }))
    expect(modelCard()).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(modelCard()).toBeInTheDocument()
  })

  it('鍵盤 Enter 可選取節點', async () => {
    const user = userEvent.setup()
    render(<SimpleEconomyPage />)
    within(diagram()).getByRole('button', { name: '家戶：節點' }).focus()
    await user.keyboard('{Enter}')
    expect(within(drawer()).getByRole('heading', { name: '家戶' })).toBeInTheDocument()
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

const status = () => screen.getByRole('region', { name: '即時狀態' })
const nodeState = (title: string) => screen.getByRole('group', { name: `${title}狀態` })
const value = (scope: HTMLElement, label: string) => within(scope).getByText(label).nextElementSibling as HTMLElement

/** 以假時鐘推進 requestAnimationFrame。 */
function useFakeClock() {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
}
function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

describe('SimpleEconomyPage 數量模擬', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('初始值與規格一致,商品牌價 10.0000、勞動力牌價 100.0000', () => {
    render(<SimpleEconomyPage />)
    expect(value(status(), '時間')).toHaveTextContent('第 1 年 Q1 第 1 週')
    expect(value(status(), '商品牌價')).toHaveTextContent('10.0000')
    expect(value(status(), '勞動力牌價')).toHaveTextContent('100.0000')
    expect(value(status(), '貨幣總量')).toHaveTextContent(/^200000$/)
    expect(value(status(), '商品總量')).toHaveTextContent(/^20000$/)
    expect(value(status(), '家戶平均商品')).toHaveTextContent(/^0\.0000$/)
    expect(value(nodeState('家戶'), '人口')).toHaveTextContent(/^100$/)
    expect(value(nodeState('家戶'), '體力')).toHaveTextContent('24')
    expect(value(nodeState('企業'), '商品')).toHaveTextContent(/^10000$/)
    expect(value(nodeState('商品市場'), '商品')).toHaveTextContent(/^10000$/)
    expect(value(nodeState('商品市場'), '貨幣')).toHaveTextContent(/^100000$/)
    expect(value(nodeState('勞動力市場'), '勞動力')).toHaveTextContent(/^1000$/)
    expect(value(nodeState('勞動力市場'), '貨幣')).toHaveTextContent(/^100000$/)
  })

  it('一個週期後結算,上升為綠、下降為紅', () => {
    useFakeClock()
    render(<SimpleEconomyPage />)
    advance(2100)
    expect(value(status(), '時間')).toHaveTextContent('第 1 年 Q1 第 2 週')
    const hhMoney = value(nodeState('家戶'), '貨幣')
    expect(hhMoney).toHaveTextContent(/^44444$/)
    expect(hhMoney).toHaveClass('se-up')
    expect(value(nodeState('家戶'), '體力')).toHaveClass('se-down')
    expect(value(status(), '貨幣總量')).not.toHaveClass('se-up')
    expect(value(status(), '貨幣總量')).not.toHaveClass('se-down')
  })

  it('數字在返的階段依模擬時鐘計數,暫停時停在當下的值', async () => {
    useFakeClock()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<SimpleEconomyPage />)
    advance(1000)
    expect(value(nodeState('家戶'), '貨幣')).toHaveTextContent(/^0$/)
    advance(500)
    // 返進行約一半:0 → 44444 之間(假時鐘以畫格推進,不是剛好 1500 毫秒)
    const hhMoney = value(nodeState('家戶'), '貨幣')
    const mid = Number(hhMoney.textContent)
    expect(mid).toBeGreaterThan(30000)
    expect(mid).toBeLessThan(44444)
    expect(hhMoney).toHaveClass('se-up')
    await user.click(screen.getByRole('button', { name: '暫停' }))
    const frozen = value(nodeState('家戶'), '貨幣').textContent
    advance(1000)
    expect(value(nodeState('家戶'), '貨幣')).toHaveTextContent(frozen!)
  })

  it('家戶平均商品 = 家戶商品 ÷ 人口,顯示到小數點後 4 位', () => {
    useFakeClock()
    render(<SimpleEconomyPage />)
    advance(2100)
    const goods = Number(value(nodeState('家戶'), '商品').textContent)
    const pop = Number(value(nodeState('家戶'), '人口').textContent)
    expect(value(status(), '家戶平均商品')).toHaveTextContent((goods / pop).toFixed(4))
  })

  it('體力分段計數:消耗時下數,送出後停在出售後的值', () => {
    useFakeClock()
    render(<SimpleEconomyPage />)
    advance(100)
    expect(value(nodeState('家戶'), '體力')).toHaveClass('se-down')
    advance(1400)
    // 24 − 1 − min(固定工時 8, 23 − 門檻 3)=8,全數成交,沒有退回
    expect(value(nodeState('家戶'), '體力')).toHaveTextContent(/^15$/)
  })

  it('家戶節點有體力條,初始為滿', () => {
    render(<SimpleEconomyPage />)
    const bar = within(diagram()).getByRole('button', { name: '家戶：節點' }).querySelector('.se-stamina-bar')
    expect(bar).toHaveAttribute('data-ratio', '1.000')
  })

  it('結算週的頂部本期糧食充足率與走勢圖最新一點一致,不歸零', async () => {
    const user = userEvent.setup()
    render(<SimpleEconomyPage />)
    await user.click(screen.getByRole('button', { name: '暫停' }))
    for (let i = 0; i < 4; i++) await user.click(screen.getByRole('button', { name: '步進' }))
    // 第 1～3 週家戶缺糧,第 4 週結算時本期累計不到 100%;頂部不因結算歸零,與走勢圖的最新一點一致
    const shown = value(status(), '本期糧食充足率').textContent
    expect(shown).not.toBe('100.0%')
    const chart = screen.getByLabelText(/^糧食與人口走勢:/)
    expect(chart.getAttribute('aria-label')).toContain(`本期累計充足率 ${shown}`)
  })

  it('頂部顯示今年與本期糧食充足率;年度表格有年末人口與糧食充足率欄', () => {
    render(<SimpleEconomyPage />)
    expect(value(status(), '今年糧食充足率')).toHaveTextContent('100.0%')
    expect(value(status(), '本期糧食充足率')).toHaveTextContent('100.0%')
    const table = screen.getByRole('table', { name: 'GDP 與 GTV' })
    expect(within(table).getByRole('columnheader', { name: '年末人口' })).toBeInTheDocument()
    expect(within(table).getByRole('columnheader', { name: '糧食充足率' })).toBeInTheDocument()
  })

  it('GDP / GTV 表格有今年累計中的一列', () => {
    render(<SimpleEconomyPage />)
    const table = screen.getByRole('table', { name: 'GDP 與 GTV' })
    expect(within(table).getByRole('row', { name: /今年累計/ })).toBeInTheDocument()
  })

  it('家戶死亡時自動暫停並顯示死亡時間,重新開始套用最新參數', async () => {
    useFakeClock()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<SimpleEconomyPage />)

    const maxStamina = screen.getByLabelText('最大體力')
    await user.clear(maxStamina)
    await user.type(maxStamina, '1')
    // 人口 1:體力歸零即全數死亡,第 1 週就死
    await user.clear(screen.getByLabelText('初始人口'))
    await user.type(screen.getByLabelText('初始人口'), '1')
    expect(value(nodeState('家戶'), '體力')).toHaveTextContent('24')
    await user.click(screen.getByRole('button', { name: '重新開始' }))
    expect(value(nodeState('家戶'), '體力')).toHaveTextContent('1')

    advance(2100)
    expect(screen.getByRole('alert')).toHaveTextContent('家戶於第 1 年第 1 週死亡')
    expect(screen.getByRole('button', { name: '播放' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '步進' })).toBeDisabled()

    await user.clear(maxStamina)
    await user.type(maxStamina, '30')
    await user.click(screen.getByRole('button', { name: '重新開始' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(value(nodeState('家戶'), '體力')).toHaveTextContent('30')
  })

  it('初始人口可調整,重新開始後生效', async () => {
    const user = userEvent.setup()
    render(<SimpleEconomyPage />)
    const population = screen.getByLabelText('初始人口')
    await user.clear(population)
    await user.type(population, '7')
    expect(value(nodeState('家戶'), '人口')).toHaveTextContent(/^100$/)
    await user.click(screen.getByRole('button', { name: '重新開始' }))
    expect(value(nodeState('家戶'), '人口')).toHaveTextContent(/^7$/)
  })

  it('永續規則一組兩個欄位:土地承載 K 預設 70、存貨腐壞預設 0', () => {
    render(<SimpleEconomyPage />)
    const sustain = screen.getByRole('group', { name: '永續規則' })
    const fields = within(sustain).getAllByRole('spinbutton')
    expect(fields).toHaveLength(2)
    expect(fields.map((f) => (f as HTMLInputElement).valueAsNumber)).toEqual([70, 0])
    expect(within(sustain).getByLabelText('土地承載 K')).toBeInTheDocument()
    expect(within(sustain).getByLabelText('存貨每週腐壞 %')).toBeInTheDocument()
    expect(sustain).toHaveTextContent('建議值:土地承載 150、存貨腐壞 10')
  })

  it('規則組在賣體力門檻之後有固定工時,預設 8、下限 1', () => {
    render(<SimpleEconomyPage />)
    const rule = screen.getByRole('group', { name: '規則' })
    const fields = within(rule).getAllByRole('spinbutton')
    const threshold = within(rule).getByLabelText('賣體力門檻')
    const fixed = within(rule).getByLabelText('固定工時(每週每人出售體力)') as HTMLInputElement
    expect(fields.indexOf(fixed)).toBe(fields.indexOf(threshold) + 1)
    expect(fixed.valueAsNumber).toBe(8)
    expect(fixed.min).toBe('1')
  })

  it('模擬參數分成初始值與規則兩組', () => {
    render(<SimpleEconomyPage />)
    const initial = screen.getByRole('group', { name: '初始值' })
    const rule = screen.getByRole('group', { name: '規則' })
    expect(within(initial).getByLabelText('初始人口')).toBeInTheDocument()
    expect(within(initial).getByLabelText('勞動力市場初始貨幣')).toBeInTheDocument()
    expect(within(rule).getByLabelText('最大體力')).toBeInTheDocument()
    expect(within(rule).getByLabelText('勞動力產出比')).toBeInTheDocument()
    expect(within(initial).getAllByRole('spinbutton')).toHaveLength(6)
    expect(within(rule).getAllByRole('spinbutton')).toHaveLength(5)
  })

  it('企業初始商品可調整,重新開始後生效', async () => {
    const user = userEvent.setup()
    render(<SimpleEconomyPage />)
    const firmGoods = screen.getByLabelText('企業初始商品')
    await user.clear(firmGoods)
    await user.type(firmGoods, '5')
    await user.click(screen.getByRole('button', { name: '重新開始' }))
    expect(value(nodeState('企業'), '商品')).toHaveTextContent(/^5$/)
  })

  it('drawer 開著時模擬持續進行,工具列仍可操作', async () => {
    useFakeClock()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<SimpleEconomyPage />)
    await user.click(within(diagram()).getByRole('button', { name: '企業：節點' }))
    advance(2100)
    expect(drawer()).toBeInTheDocument()
    expect(value(status(), '時間')).toHaveTextContent('第 1 年 Q1 第 2 週')
    await user.click(screen.getByRole('button', { name: '暫停' }))
    expect(screen.getByText('已暫停')).toBeInTheDocument()
    expect(drawer()).toBeInTheDocument()
  })

  it('步進只在暫停時可按,每按一次前進一週', async () => {
    const user = userEvent.setup()
    render(<SimpleEconomyPage />)
    const step = screen.getByRole('button', { name: '步進' })
    expect(step).toBeDisabled()

    await user.click(screen.getByRole('button', { name: '暫停' }))
    expect(step).toBeEnabled()
    await user.click(step)
    expect(value(status(), '時間')).toHaveTextContent('第 1 年 Q1 第 2 週')
    expect(value(nodeState('家戶'), '貨幣')).toHaveTextContent(/^44444$/)
    await user.click(step)
    expect(value(status(), '時間')).toHaveTextContent('第 1 年 Q1 第 3 週')
  })
})

describe('tokensAt', () => {
  it('前半週期走往流線,後半週期走返流線', () => {
    const all = TRANSACTIONS.map((tx) => tx.kind)
    expect(tokensAt(LEG_MS * 0.5, all).map((t) => t.flow)).toEqual(TRANSACTIONS.map((tx) => tx.forward))
    expect(tokensAt(LEG_MS * 1.5, all).map((t) => t.flow)).toEqual(TRANSACTIONS.map((tx) => tx.back))
  })

  it('每筆交易的往都由經濟主體發出,返流向該經濟主體(spec §4)', () => {
    const flow = (id: string) => FLOWS.find((f) => f.id === id)!
    const expected = {
      consume: { agent: '家戶', forwardKind: 'money' },
      sale: { agent: '企業', forwardKind: 'goods' },
      laborSale: { agent: '家戶', forwardKind: 'labor' },
      hire: { agent: '企業', forwardKind: 'money' },
    }
    for (const tx of TRANSACTIONS) {
      const { agent, forwardKind } = expected[tx.kind]
      expect(flow(tx.forward), tx.name).toMatchObject({ from: agent, kind: forwardKind })
      expect(flow(tx.back).to, tx.name).toBe(agent)
    }
  })

  it('只畫本週期有發起的交易', () => {
    expect(tokensAt(LEG_MS * 0.5, ['sale']).map((t) => t.flow)).toEqual(['r2'])
  })
})

describe('SimpleEconomyPage 貨幣分布', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const card = () => screen.getByRole('region', { name: '貨幣分布' })
  const chart = () => within(card()).getByRole('img')
  /** jsdom 沒有版面:讓圖的螢幕寬度等於 viewBox 寬度,clientX 即 viewBox x。 */
  function layoutChart() {
    vi.spyOn(chart(), 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ x: 0, y: 0, width: 720, height: 220 }))
  }

  it('貨幣分布卡片位於 GDP 與 GTV 卡片之前', () => {
    render(<SimpleEconomyPage />)
    const table = screen.getByRole('table', { name: 'GDP 與 GTV' })
    expect(card().compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('圖例與 aria-label 列出各節點目前占比到小數點後 1 位', () => {
    render(<SimpleEconomyPage />)
    const summary = '家戶 0.0%、企業 0.0%、勞動力市場 50.0%、商品市場 50.0%'
    expect(chart()).toHaveAccessibleName(`貨幣分布:${summary}`)
    const legend = within(card()).getByRole('list', { name: '圖例' })
    expect(within(legend).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '家戶 0.0%',
      '企業 0.0%',
      '勞動力市場 50.0%',
      '商品市場 50.0%',
    ])
  })

  it('四層堆疊面積,年度刻度標「第 Y 年」', () => {
    render(<SimpleEconomyPage />)
    expect(chart().querySelectorAll('path.se-money-area')).toHaveLength(4)
    expect(within(chart()).getByText('第 1 年')).toBeInTheDocument()
    expect(within(chart()).getByText('第 5 年')).toBeInTheDocument()
  })

  it('hover 顯示參考線與該週金額、占比;移出後消失', () => {
    render(<SimpleEconomyPage />)
    layoutChart()
    fireEvent.mouseMove(chart(), { clientX: 44, clientY: 100 })
    const tip = within(card()).getByRole('tooltip')
    expect(tip).toHaveTextContent('開局')
    expect(tip).toHaveTextContent('家戶 0(0.0%)')
    expect(tip).toHaveTextContent('勞動力市場 100,000(50.0%)')
    expect(chart().querySelector('.se-money-cursor')).not.toBeNull()

    fireEvent.mouseLeave(chart())
    expect(within(card()).queryByRole('tooltip')).not.toBeInTheDocument()
    expect(chart().querySelector('.se-money-cursor')).toBeNull()
  })

  it('游標不動時,提示隨模擬前進更新為游標下的那一週;暫停後仍可 hover', async () => {
    useFakeClock()
    render(<SimpleEconomyPage />)
    layoutChart()
    fireEvent.mouseMove(chart(), { clientX: 700, clientY: 100 })
    expect(within(card()).getByRole('tooltip')).toHaveTextContent('開局')
    advance(2100)
    expect(within(card()).getByRole('tooltip')).toHaveTextContent('第 1 年第 1 週')
    expect(within(card()).getByRole('tooltip')).toHaveTextContent('家戶 44,444')

    fireEvent.click(screen.getByRole('button', { name: '暫停' }))
    fireEvent.mouseMove(chart(), { clientX: 44, clientY: 100 })
    expect(within(card()).getByRole('tooltip')).toHaveTextContent('開局')
  })

  it('家戶死亡後仍可 hover,最後一點標示死亡那一週', async () => {
    useFakeClock()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<SimpleEconomyPage />)
    const maxStamina = screen.getByLabelText('最大體力')
    await user.clear(maxStamina)
    await user.type(maxStamina, '1')
    // 人口 1:體力歸零即全數死亡,第 1 週就死
    await user.clear(screen.getByLabelText('初始人口'))
    await user.type(screen.getByLabelText('初始人口'), '1')
    await user.click(screen.getByRole('button', { name: '重新開始' }))
    advance(2100)
    expect(screen.getByRole('alert')).toHaveTextContent('家戶於第 1 年第 1 週死亡')

    layoutChart()
    fireEvent.mouseMove(chart(), { clientX: 700, clientY: 100 })
    expect(within(card()).getByRole('tooltip')).toHaveTextContent('第 1 年第 1 週')
  })
})

describe('SimpleEconomyPage 價格走勢', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const card = () => screen.getByRole('region', { name: '價格走勢' })
  const chart = () => within(card()).getByRole('img')
  const tip = () => within(card()).getByRole('tooltip')
  /** jsdom 沒有版面:讓圖的螢幕寬度等於 viewBox 寬度,clientX 即 viewBox x。 */
  function layoutChart() {
    vi.spyOn(chart(), 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ x: 0, y: 0, width: 720, height: 240 }))
  }

  it('價格走勢卡片位於貨幣分布卡片之前', () => {
    render(<SimpleEconomyPage />)
    const money = screen.getByRole('region', { name: '貨幣分布' })
    expect(card().compareDocumentPosition(money) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('四條線;圖例與 aria-label 列出目前值,開局尚無成交價', () => {
    render(<SimpleEconomyPage />)
    expect(chart().querySelectorAll('path.se-price-line')).toHaveLength(4)
    const summary = '商品牌價 10.0000、商品成交價 —、勞動力牌價 100.0000、勞動力成交價 —'
    expect(chart()).toHaveAccessibleName(`價格走勢:${summary}`)
    const legend = within(card()).getByRole('list', { name: '圖例' })
    expect(within(legend).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '商品牌價 10.0000',
      '商品成交價 —',
      '勞動力牌價 100.0000',
      '勞動力成交價 —',
    ])
  })

  it('hover 顯示參考線與該週兩個市場的牌價、成交價;移出後消失', () => {
    render(<SimpleEconomyPage />)
    layoutChart()
    fireEvent.mouseMove(chart(), { clientX: 52, clientY: 100 })
    expect(tip()).toHaveTextContent('開局')
    expect(tip()).toHaveTextContent('商品 牌價 10.0000|成交 —')
    expect(tip()).toHaveTextContent('勞動力 牌價 100.0000|成交 —')
    expect(chart().querySelector('.se-price-cursor')).not.toBeNull()

    fireEvent.mouseLeave(chart())
    expect(within(card()).queryByRole('tooltip')).not.toBeInTheDocument()
    expect(chart().querySelector('.se-price-cursor')).toBeNull()
  })

  it('每週記一點:游標不動時提示更新為新的一週;重新開始後只剩開局', async () => {
    useFakeClock()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<SimpleEconomyPage />)
    layoutChart()
    fireEvent.mouseMove(chart(), { clientX: 700, clientY: 100 })
    advance(2100)
    // 銷售 10000 得 50000 → 商品市場 50,000 ÷ 20,000;勞動力出售 800 得 44444 → 55,556 ÷ 1,800
    expect(tip()).toHaveTextContent('第 1 年第 1 週')
    expect(tip()).toHaveTextContent('商品 牌價 2.5000|成交 5.0000|10000')
    expect(tip()).toHaveTextContent('勞動力 牌價 30.8644|成交 55.5550|800')

    await user.click(screen.getByRole('button', { name: '重新開始' }))
    layoutChart()
    fireEvent.mouseMove(chart(), { clientX: 700, clientY: 100 })
    expect(tip()).toHaveTextContent('開局')
  })

  it('暫停後仍可 hover;游標超出資料範圍時貼齊最新一週', () => {
    useFakeClock()
    render(<SimpleEconomyPage />)
    advance(4100)
    fireEvent.click(screen.getByRole('button', { name: '暫停' }))
    layoutChart()
    fireEvent.mouseMove(chart(), { clientX: 700, clientY: 100 })
    expect(tip()).toHaveTextContent('第 1 年第 2 週')
    fireEvent.mouseMove(chart(), { clientX: 0, clientY: 100 })
    expect(tip()).toHaveTextContent('開局')
  })
})

describe('SimpleEconomyPage 糧食與人口走勢', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const card = () => screen.getByRole('region', { name: '糧食與人口走勢' })
  const chart = () => within(card()).getByRole('img')
  const tip = () => within(card()).getByRole('tooltip')
  /** jsdom 沒有版面:讓圖的螢幕寬度等於 viewBox 寬度,clientX 即 viewBox x。 */
  function layoutChart() {
    vi.spyOn(chart(), 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ x: 0, y: 0, width: 720, height: 240 }))
  }

  it('卡片位於價格走勢之前;三條線與 60%/70% 參考線', () => {
    render(<SimpleEconomyPage />)
    const price = screen.getByRole('region', { name: '價格走勢' })
    expect(card().compareDocumentPosition(price) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(chart().querySelectorAll('path.se-food-line')).toHaveLength(3)
    expect(Array.from(chart().querySelectorAll('.se-food-ref text')).map((t) => t.textContent)).toEqual(['60%', '70%'])
  })

  it('圖例與 aria-label 列出目前值', () => {
    render(<SimpleEconomyPage />)
    const summary = '本期累計充足率 100.0%、今年累計充足率 100.0%、人口 100'
    expect(chart()).toHaveAccessibleName(`糧食與人口走勢:${summary}`)
    const legend = within(card()).getByRole('list', { name: '圖例' })
    expect(within(legend).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '本期累計充足率 100.0%',
      '今年累計充足率 100.0%',
      '人口 100',
    ])
  })

  it('hover 顯示參考線與該週 Σ實得/Σ需求、充足率、人口;每週記一點;移出後消失', () => {
    useFakeClock()
    render(<SimpleEconomyPage />)
    layoutChart()
    fireEvent.mouseMove(chart(), { clientX: 52, clientY: 100 })
    expect(tip()).toHaveTextContent('開局')
    advance(2100)
    fireEvent.mouseMove(chart(), { clientX: 700, clientY: 100 })
    // 第 1 週:體力 24−1=23,需求 1,家戶沒有商品,實得 0
    expect(tip()).toHaveTextContent('第 1 年第 1 週')
    expect(tip()).toHaveTextContent('本期 Σ0/1 = 0.0%')
    expect(tip()).toHaveTextContent('今年 Σ0/1 = 0.0%')
    expect(tip()).toHaveTextContent('人口 100')
    expect(chart().querySelector('.se-food-cursor')).not.toBeNull()

    fireEvent.mouseLeave(chart())
    expect(within(card()).queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('家戶死亡時死亡那週畫紅線,死亡後仍可 hover', async () => {
    useFakeClock()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<SimpleEconomyPage />)
    expect(chart().querySelector('.se-food-death')).toBeNull()
    const maxStamina = screen.getByLabelText('最大體力')
    await user.clear(maxStamina)
    await user.type(maxStamina, '1')
    // 人口 1:體力歸零即全數死亡,第 1 週就死
    await user.clear(screen.getByLabelText('初始人口'))
    await user.type(screen.getByLabelText('初始人口'), '1')
    await user.click(screen.getByRole('button', { name: '重新開始' }))
    advance(2100)
    expect(screen.getByRole('alert')).toHaveTextContent('家戶於第 1 年第 1 週死亡')
    expect(chart().querySelectorAll('.se-food-death')).toHaveLength(1)

    layoutChart()
    fireEvent.mouseMove(chart(), { clientX: 700, clientY: 100 })
    expect(tip()).toHaveTextContent('第 1 年第 1 週')
    expect(tip()).toHaveTextContent('本期 Σ0/0 = 100.0%')
  })
})

describe('SimpleEconomyPage 商品生產與消耗走勢', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const card = () => screen.getByRole('region', { name: '商品生產與消耗走勢' })
  const chart = () => within(card()).getByRole('img')
  const tip = () => within(card()).getByRole('tooltip')
  const nodeLine = (title: string) =>
    within(diagram()).getByRole('button', { name: `${title}：節點` }).querySelector('.se-node-sub')?.textContent ?? ''
  /** jsdom 沒有版面:讓圖的螢幕寬度等於 viewBox 寬度,clientX 即 viewBox x。 */
  function layoutChart() {
    vi.spyOn(chart(), 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ x: 0, y: 0, width: 720, height: 240 }))
  }

  it('卡片位於糧食與人口走勢之後、價格走勢之前;兩條線、Y 軸從 0 開始', () => {
    render(<SimpleEconomyPage />)
    expect(within(card()).getByRole('heading', { name: '商品生產與消耗走勢' })).toBeInTheDocument()
    const food = screen.getByRole('region', { name: '糧食與人口走勢' })
    const price = screen.getByRole('region', { name: '價格走勢' })
    expect(food.compareDocumentPosition(card()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(card().compareDocumentPosition(price) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(chart().querySelectorAll('path.se-goods-line')).toHaveLength(2)
    expect(chart().querySelector('.se-money-axis text')?.textContent).toBe('0')
  })

  it('圖例與 aria-label 列出最新一週的生產與消耗', () => {
    render(<SimpleEconomyPage />)
    expect(chart()).toHaveAccessibleName('商品生產與消耗走勢:企業生產 0、家戶消耗 0')
    const legend = within(card()).getByRole('list', { name: '圖例' })
    expect(within(legend).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['企業生產 0', '家戶消耗 0'])
  })

  it('hover 顯示參考線與該週的生產、消耗,與節點顯示一致;移出後消失', () => {
    useFakeClock()
    render(<SimpleEconomyPage />)
    layoutChart()
    fireEvent.mouseMove(chart(), { clientX: 52, clientY: 100 })
    expect(tip()).toHaveTextContent('開局')
    expect(tip()).toHaveTextContent('生產 0')
    expect(tip()).toHaveTextContent('消耗 0')
    expect(tip()).not.toHaveTextContent('腐壞')
    expect(chart().querySelector('.se-goods-cursor')).not.toBeNull()

    advance(6100)
    fireEvent.mouseMove(chart(), { clientX: 700, clientY: 100 })
    expect(tip()).toHaveTextContent('第 1 年第 3 週')
    const produced = nodeLine('企業').replace('生產 ', '')
    const consumed = nodeLine('家戶').match(/消耗 (\d+)/)?.[1]
    expect(Number(produced)).toBeGreaterThan(0)
    expect(tip()).toHaveTextContent(`生產 ${produced}`)
    expect(tip()).toHaveTextContent(`消耗 ${consumed}`)
    expect(chart()).toHaveAccessibleName(`商品生產與消耗走勢:企業生產 ${produced}、家戶消耗 ${consumed}`)

    fireEvent.mouseLeave(chart())
    expect(within(card()).queryByRole('tooltip')).not.toBeInTheDocument()
    expect(chart().querySelector('.se-goods-cursor')).toBeNull()
  })

  it('開啟存貨腐壞時,提示框在消耗後附註腐壞;暫停後仍可 hover', async () => {
    useFakeClock()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<SimpleEconomyPage />)
    const spoilage = screen.getByLabelText('存貨每週腐壞 %')
    await user.clear(spoilage)
    await user.type(spoilage, '10')
    await user.click(screen.getByRole('button', { name: '重新開始' }))
    advance(6100)
    fireEvent.click(screen.getByRole('button', { name: '暫停' }))
    layoutChart()
    fireEvent.mouseMove(chart(), { clientX: 700, clientY: 100 })
    expect(tip()).toHaveTextContent('第 1 年第 3 週')
    const consumed = nodeLine('家戶').match(/消耗 (\d+)/)?.[1]
    expect(tip().textContent).toMatch(new RegExp(`消耗 ${consumed}\\(腐壞 [1-9]\\d*\\)`))
  })
})

describe('SimpleEconomyPage 節點每週數值', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  const node = (title: string) => within(diagram()).getByRole('button', { name: `${title}：節點` })
  const lines = (title: string) => Array.from(node(title).querySelectorAll('.se-node-sub')).map((t) => t.textContent)

  it('初始狀態(第 1 週前)全部顯示 0', () => {
    render(<SimpleEconomyPage />)
    expect(lines('家戶')).toEqual(['消耗 0｜補後 0'])
    expect(lines('企業')).toEqual(['生產 0'])
    expect(lines('商品市場')).toEqual(['買 0｜付 0', '賣 0｜收 0'])
    expect(lines('勞動力市場')).toEqual(['買 0｜付 0', '賣 0｜收 0'])
  })

  it('市場以市場角度顯示成交:商品市場買入企業的銷售,勞動力市場買入家戶的勞動力出售', () => {
    useFakeClock()
    render(<SimpleEconomyPage />)
    advance(1000)
    // 往的階段還沒入帳
    expect(lines('商品市場')).toEqual(['買 0｜付 0', '賣 0｜收 0'])
    advance(1100)
    // 企業賣 10000 商品得 50000;家戶賣 8 體力 × 100 人 = 800 勞動力得 round(100000 × 800 ÷ 1800) = 44444
    expect(lines('商品市場')).toEqual(['買 10000｜付 50000', '賣 0｜收 0'])
    expect(lines('勞動力市場')).toEqual(['買 800｜付 44444', '賣 0｜收 0'])
  })

  it('家戶顯示商品消耗數、企業顯示商品生產數', () => {
    useFakeClock()
    render(<SimpleEconomyPage />)
    advance(6100)
    // 第 3 週:體力 6→5,商品 9411 夠補 31 份,只需 19 → 補到 24,用 19 × 3 × 100 人 = 5700 商品;
    // 1024 勞動力 × 8 × 70 ÷ 170 = 3373
    // 企業第 2 週沒有勞動力、產出 0,第 3 週沒有商品可賣,商品市場只有家戶的消費:
    // 市場 10589 商品 / 94438 貨幣,家戶送 17100 → floor(10589 × 17100 ÷ 111538) = 1623,
    // 付 銀行家捨入(94438 × 1623 ÷ 8966) = 17095
    expect(lines('家戶')).toEqual(['消耗 5700｜補後 24'])
    expect(lines('企業')).toEqual(['生產 3373'])
    expect(lines('商品市場')).toEqual(['買 0｜付 0', '賣 1623｜收 17095'])
    // 勞動力市場 1576 / 63453:買入 800 付 銀行家捨入(63453 × 800 ÷ 2376) = 21365;
    // 企業送工資 12505 → floor(2376 × 12505 ÷ 54593) = 544,收 銀行家捨入(42088 × 544 ÷ 1832) = 12498,找零 7
    expect(lines('勞動力市場')).toEqual(['買 800｜付 21365', '賣 544｜收 12498'])
  })

  it('家戶死亡後停在死亡那週的值', async () => {
    useFakeClock()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<SimpleEconomyPage />)
    const maxStamina = screen.getByLabelText('最大體力')
    await user.clear(maxStamina)
    await user.type(maxStamina, '1')
    // 人口 1:體力歸零即全數死亡,第 1 週就死
    await user.clear(screen.getByLabelText('初始人口'))
    await user.type(screen.getByLabelText('初始人口'), '1')
    await user.click(screen.getByRole('button', { name: '重新開始' }))
    advance(2100)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    advance(4000)
    expect(lines('家戶')).toEqual(['消耗 0｜補後 0'])
    expect(lines('企業')).toEqual(['生產 0'])
    expect(lines('商品市場')).toEqual(['買 10000｜付 50000', '賣 0｜收 0'])
    expect(lines('勞動力市場')).toEqual(['買 0｜付 0', '賣 0｜收 0'])
  })

  it('返進行中維持上一週的值,入帳時一次跳到本週的值', () => {
    useFakeClock()
    render(<SimpleEconomyPage />)
    advance(1500)
    // 返進行約一半:不出現 0 與 10000 之間的過渡值
    expect(lines('商品市場')).toEqual(['買 0｜付 0', '賣 0｜收 0'])
    expect(lines('勞動力市場')).toEqual(['買 0｜付 0', '賣 0｜收 0'])
    advance(600)
    expect(lines('商品市場')).toEqual(['買 10000｜付 50000', '賣 0｜收 0'])
  })

  it('跳值的時點跟著模擬時鐘:暫停時不入帳', async () => {
    useFakeClock()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<SimpleEconomyPage />)
    advance(1500)
    await user.click(screen.getByRole('button', { name: '暫停' }))
    advance(3000)
    expect(lines('商品市場')).toEqual(['買 0｜付 0', '賣 0｜收 0'])
    await user.click(screen.getByRole('button', { name: '播放' }))
    advance(600)
    expect(lines('商品市場')).toEqual(['買 10000｜付 50000', '賣 0｜收 0'])
  })

  /** 每個數字與上一週比較:+ 綠、- 紅、= 原色。 */
  const trends = (title: string) =>
    Array.from(node(title).querySelectorAll('.se-node-num')).map((n) =>
      n.classList.contains('se-up') ? '+' : n.classList.contains('se-down') ? '-' : '=',
    )

  it('每個數字與上一週比較:上升綠、下降紅、不變原色;第 1 週前不著色', () => {
    useFakeClock()
    render(<SimpleEconomyPage />)
    expect(trends('家戶')).toEqual(['=', '='])
    expect(trends('商品市場')).toEqual(['=', '=', '=', '='])
    advance(2100)
    // 第 1 週:商品市場 買 0→10000、付 0→50000;賣、收仍為 0
    expect(trends('商品市場')).toEqual(['+', '+', '=', '='])
    advance(4000)
    // 第 2 週 → 第 3 週:消耗 0→5700、補後 14→24、生產 0→3373
    expect(trends('家戶')).toEqual(['+', '+'])
    expect(trends('企業')).toEqual(['+'])
    // 商品市場 買 0→0、付 0→0、賣 9411→1623、收 44438→17095
    expect(trends('商品市場')).toEqual(['=', '=', '-', '-'])
    // 勞動力市場 買 800→800、付 17094→21365、賣 1024→544、收 24991→12498
    expect(trends('勞動力市場')).toEqual(['=', '+', '-', '-'])
  })

  it('家戶死亡後停在死亡那週的顏色', async () => {
    useFakeClock()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<SimpleEconomyPage />)
    const maxStamina = screen.getByLabelText('最大體力')
    await user.clear(maxStamina)
    await user.type(maxStamina, '1')
    // 人口 1:體力歸零即全數死亡,第 1 週就死
    await user.clear(screen.getByLabelText('初始人口'))
    await user.type(screen.getByLabelText('初始人口'), '1')
    await user.click(screen.getByRole('button', { name: '重新開始' }))
    advance(2100)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(trends('商品市場')).toEqual(['+', '+', '=', '='])
    advance(4000)
    expect(trends('商品市場')).toEqual(['+', '+', '=', '='])
  })

  it('詳情面板的副標不變', async () => {
    const user = userEvent.setup()
    render(<SimpleEconomyPage />)
    await user.click(node('家戶'))
    expect(within(drawer()).getByText('你和你的鄰居')).toBeInTheDocument()
    await user.click(node('勞動力市場'))
    expect(within(drawer()).getByText('你上班的地方')).toBeInTheDocument()
  })
})

describe('SimpleEconomyPage 流線粗細', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  const flow = (id: string) => diagram().querySelector<SVGGElement>(`g.se-flow[data-flow="${id}"]`)!
  const width = (id: string) => Number(flow(id).style.getPropertyValue('--se-flow-w'))

  it('第 1 週前全部最細;返進行中維持上一週,入帳時依當週成交更新', () => {
    useFakeClock()
    render(<SimpleEconomyPage />)
    for (const f of FLOWS) expect(width(f.id)).toBe(1.2)
    advance(1500)
    for (const f of FLOWS) expect(width(f.id)).toBe(1.2)
    advance(600)
    // 第 1 週:銷售 10000 商品得 50000;勞動力出售 800 得 44444;沒有消費與雇用
    expect(width('r2')).toBe(5)
    expect(width('r1')).toBe(1.2)
    expect(width('r3')).toBe(5)
    expect(width('r4')).toBe(1.2)
    expect(width('m2')).toBe(5)
    expect(width('m4')).toBeCloseTo(1.2 + 3.8 * (44444 / 50000), 3)
    expect(width('m1')).toBe(1.2)
    expect(width('m3')).toBe(1.2)
    advance(2000)
    // 第 2 週:企業沒有商品可賣、家戶消費 9411 商品,銷售由最粗變最細、消費由最細變最粗
    expect(width('r2')).toBe(1.2)
    expect(width('r1')).toBe(5)
  })

  it('無成交的最細流線仍可點選與鍵盤選取', async () => {
    const user = userEvent.setup()
    render(<SimpleEconomyPage />)
    await user.click(within(diagram()).getByRole('button', { name: /^消費支出：貨幣流/ }))
    expect(within(drawer()).getByRole('heading', { name: '消費支出' })).toBeInTheDocument()
    flow('r1').focus()
    await user.keyboard('{Enter}')
    expect(within(drawer()).getByRole('heading', { name: '買回家的商品' })).toBeInTheDocument()
  })

  it('家戶死亡後停在死亡那週的粗細', async () => {
    useFakeClock()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<SimpleEconomyPage />)
    const maxStamina = screen.getByLabelText('最大體力')
    await user.clear(maxStamina)
    await user.type(maxStamina, '1')
    // 人口 1:體力歸零即全數死亡,第 1 週就死
    await user.clear(screen.getByLabelText('初始人口'))
    await user.type(screen.getByLabelText('初始人口'), '1')
    await user.click(screen.getByRole('button', { name: '重新開始' }))
    advance(2100)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    const atDeath = FLOWS.map((f) => width(f.id))
    // 死亡那週只有銷售成交
    expect(width('r2')).toBe(5)
    expect(width('m2')).toBe(5)
    expect(width('r3')).toBe(1.2)
    advance(4000)
    expect(FLOWS.map((f) => width(f.id))).toEqual(atDeath)
  })
})

describe('SimpleEconomyPage 箭頭隨線寬放大', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  const flow = (id: string) => diagram().querySelector<SVGGElement>(`g.se-flow[data-flow="${id}"]`)!
  const arrow = (id: string) => flow(id).querySelector('.se-arrow')!.getAttribute('transform')

  it('細線維持原大小;最粗的流線箭頭放大,選取時再隨加粗放大', () => {
    useFakeClock()
    render(<SimpleEconomyPage />)
    advance(2100)
    // 第 1 週:銷貨收入(m2)最粗 5,工資(m3)無成交最細
    expect(arrow('m3')).toBe('translate(374 320) scale(1) translate(-374 -320)')
    expect(arrow('m2')).toMatch(/scale\(1\.47\d*\)/)
    fireEvent.click(within(diagram()).getByRole('button', { name: /^銷貨收入：貨幣流/ }))
    // 選取後線寬 6.2,6.2 ÷ 3.4 ≈ 1.82
    expect(arrow('m2')).toMatch(/scale\(1\.82\d*\)/)
    expect(flow('m2').style.getPropertyValue('--se-flow-w')).toBe('6.2')
  })
})

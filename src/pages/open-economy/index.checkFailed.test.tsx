import { act, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import OpenEconomyPage from './index'

// 版面少畫一條線(稅收):圖面上的線與模型不符,模型檢查第 2 項不通過
vi.mock('./openEconomyLayout', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./openEconomyLayout')>()
  const LINE_PATHS: Partial<typeof actual.LINE_PATHS> = { ...actual.LINE_PATHS }
  delete LINE_PATHS.tax
  return { ...actual, LINE_PATHS }
})

describe('OpenEconomyPage 模型檢查未通過', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('動畫不啟動:播放/暫停與重設停用,狀態列提示,卡片標出未通過的項目', () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    render(<OpenEconomyPage />)

    expect(screen.getByRole('status')).toHaveTextContent('模型檢查未通過,動畫未啟動')
    expect(screen.getByRole('button', { name: '播放' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '重設' })).toBeDisabled()

    const card = within(screen.getByRole('region', { name: '模型檢查' }))
    expect(
      card.getByText('✗ 15 條線各自恰好對應一筆支付或借貸,且都存在於圖面'),
    ).toBeInTheDocument()
    expect(card.getByText('✓ 參數皆在範圍內')).toBeInTheDocument()

    // 送幀也不推進
    act(() => {
      for (let ts = 100; ts <= 2000; ts += 100) frames.splice(0).forEach((cb) => cb(ts))
    })
    expect(screen.getByRole('status')).toHaveTextContent('模型檢查未通過,動畫未啟動')
    expect(screen.queryByText(/借款 \d+\(/)).toBeNull()
  })
})

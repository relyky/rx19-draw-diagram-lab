import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'

// 移轉線頁用 ResizeObserver 追蹤畫布尺寸,jsdom 沒有,給一個空實作
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})

afterEach(() => {
  window.location.hash = ''
  vi.unstubAllGlobals()
})

describe('App 路由', () => {
  it('直接開啟 #/open-economy 顯示開放經濟頁', () => {
    window.location.hash = '#/open-economy'
    render(<App />)
    expect(screen.getByRole('heading', { name: '循環流程圖:借款與還款' })).toBeInTheDocument()
  })

  it('導覽列 Open Economy 連結可進入開放經濟頁', async () => {
    const user = userEvent.setup()
    window.location.hash = '#/'
    render(<App />)
    await user.click(screen.getByRole('link', { name: 'Open Economy' }))
    expect(window.location.hash).toBe('#/open-economy')
    expect(screen.getByRole('heading', { name: '循環流程圖:借款與還款' })).toBeInTheDocument()
  })

  it('直接開啟 #/circular-flow 顯示循環流量頁', () => {
    window.location.hash = '#/circular-flow'
    render(<App />)
    expect(screen.getByRole('heading', { name: '經濟循環流量模型' })).toBeInTheDocument()
  })

  it('導覽列 Circular Flow 連結可進入循環流量頁', async () => {
    const user = userEvent.setup()
    window.location.hash = '#/'
    render(<App />)
    await user.click(screen.getByRole('link', { name: 'Circular Flow' }))
    expect(window.location.hash).toBe('#/circular-flow')
    expect(screen.getByRole('heading', { name: '經濟循環流量模型' })).toBeInTheDocument()
  })

  it('導覽列 Transfer Line 連結可進入移轉線頁', async () => {
    const user = userEvent.setup()
    window.location.hash = '#/'
    render(<App />)
    await user.click(screen.getByRole('link', { name: 'Transfer Line' }))
    expect(window.location.hash).toBe('#/transfer-line')
    expect(screen.getByRole('heading', { name: 'Diagram Lab' })).toBeInTheDocument()
  })

  it('舊網址 #/diagram 轉到 #/transfer-line', async () => {
    window.location.hash = '#/diagram'
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Diagram Lab' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#/transfer-line')
  })
})

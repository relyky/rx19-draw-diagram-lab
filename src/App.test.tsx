import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App'

afterEach(() => {
  window.location.hash = ''
})

describe('App 路由', () => {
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
})

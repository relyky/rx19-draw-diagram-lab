import { describe, expect, it } from 'vitest'
import { settleTick } from './transferLineModel'
import type { DiagramNode, TransferLine } from './transferLineModel'

const node = (id: string, value: number): DiagramNode => ({ id, name: id, value, x: 0, y: 0 })
const line = (sourceId: string, targetId: string): TransferLine => ({
  id: `${sourceId}-${targetId}`,
  sourceId,
  targetId,
})

describe('settleTick', () => {
  it('每條移轉線讓來源 -1、目標 +1', () => {
    const result = settleTick([node('A', 10), node('B', 0)], [line('A', 'B')])
    expect(result.map((n) => n.value)).toEqual([9, 1])
  })

  it('來源為 0 時略過該條,數值不為負', () => {
    const result = settleTick([node('A', 0), node('B', 5)], [line('A', 'B')])
    expect(result.map((n) => n.value)).toEqual([0, 5])
  })

  it('依移轉線建立順序逐條結算', () => {
    // A=1 → B,B 收到後同 tick 再傳給 C
    const result = settleTick(
      [node('A', 1), node('B', 0), node('C', 0)],
      [line('A', 'B'), line('B', 'C')],
    )
    expect(result.map((n) => n.value)).toEqual([0, 0, 1])
  })

  it('數值未變的節點保留原物件參照', () => {
    const c = node('C', 3)
    const result = settleTick([node('A', 1), node('B', 0), c], [line('A', 'B')])
    expect(result[2]).toBe(c)
  })
})

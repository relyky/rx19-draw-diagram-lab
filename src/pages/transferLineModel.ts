export interface DiagramNode {
  id: string
  name: string
  value: number
  x: number
  y: number
}

export interface TransferLine {
  id: string
  sourceId: string
  targetId: string
}

/** 同一 tick 依移轉線建立順序逐條結算;來源為 0 該條略過,數值不為負。 */
export function settleTick(nodes: DiagramNode[], lines: TransferLine[]): DiagramNode[] {
  const values = new Map(nodes.map((n) => [n.id, n.value]))
  for (const line of lines) {
    const src = values.get(line.sourceId)
    const dst = values.get(line.targetId)
    if (src === undefined || dst === undefined || src <= 0) continue
    values.set(line.sourceId, src - 1)
    values.set(line.targetId, dst + 1)
  }
  return nodes.map((n) => (values.get(n.id) === n.value ? n : { ...n, value: values.get(n.id)! }))
}

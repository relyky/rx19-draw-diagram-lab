import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react'
import {
  DETAILS,
  FLOWS,
  FLOW_KIND_NAME,
  NODES,
  VIEWBOX,
  pathD,
  tokensAt,
} from './simpleEconomyDiagram'
import type { FlowKind, ItemId, Token } from './simpleEconomyDiagram'
import './index.css'

const SPEEDS = [0.5, 1, 2] as const
type Speed = (typeof SPEEDS)[number]

const FOOTNOTE = '圓點＝貨幣　方塊＝商品　菱形＝勞動力　｜　點選空白處可回到全圖資訊'

/** 分頁切回來時,單一畫格最多推進的毫秒數。 */
const MAX_FRAME_MS = 100

function useElapsed(playing: boolean, speed: Speed): number {
  const [elapsed, setElapsed] = useState(0)
  const live = useRef({ playing, speed })
  live.current = { playing, speed }

  useEffect(() => {
    let last: number | null = null
    let raf = requestAnimationFrame(function step(ts: number) {
      if (last !== null && live.current.playing) {
        const dt = Math.min(ts - last, MAX_FRAME_MS)
        setElapsed((e) => e + dt * live.current.speed)
      }
      last = ts
      raf = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(raf)
  }, [])

  return elapsed
}

function TokenMark({ token }: { token: Token }) {
  const transform = `translate(${token.at[0].toFixed(1)},${token.at[1].toFixed(1)})`
  const shape: Record<FlowKind, ReactNode> = {
    money: <circle r={5.5} />,
    goods: <rect x={-5} y={-5} width={10} height={10} />,
    labor: <polygon points="0,-7 6,0 0,7 -6,0" />,
  }
  return (
    <g className={`se-token se-${token.kind}`} transform={transform} data-flow={token.flow}>
      {shape[token.kind]}
    </g>
  )
}

function Overview() {
  return (
    <>
      <div className="se-kicker">全圖資訊</div>
      <h2>簡化經濟循環模型</h2>
      <p className="se-desc">家戶與企業透過商品市場、勞動力市場交換，形成商品流、勞動力流與貨幣流。</p>

      <div className="se-stats">
        <div><b>4</b><span>節點</span></div>
        <div><b>8</b><span>流線（商品 2、勞動力 2、貨幣 4）</span></div>
        <div><b>4</b><span>同時進行的交易</span></div>
        <div><b>3</b><span>流動類型</span></div>
      </div>

      <section className="se-section">
        <h3>四筆交易（先往後返）</h3>
        <p><span className="se-sub">消費</span>{'\u3000'}貨幣往（家戶→商品市場），商品返（商品市場→家戶）</p>
        <p><span className="se-sub">銷售</span>{'\u3000'}商品往（企業→商品市場），貨幣返（商品市場→企業）</p>
        <p><span className="se-sub">勞動力出售</span>{'\u3000'}勞動力往（家戶→勞動力市場），所得返（勞動力市場→家戶）</p>
        <p><span className="se-sub">勞動力雇用</span>{'\u3000'}勞動力往（勞動力市場→企業），工資返（企業→勞動力市場）</p>
      </section>

      <section className="se-section">
        <h3>節點屬性</h3>
        <dl className="se-kv">
          <div><dt>家戶</dt><dd>體力、商品、貨幣</dd></div>
          <div><dt>企業</dt><dd>貨幣、勞動力、商品</dd></div>
          <div><dt>勞動力市場</dt><dd>勞動力、貨幣</dd></div>
          <div><dt>商品市場</dt><dd>商品、貨幣</dd></div>
        </dl>
      </section>
    </>
  )
}

function DetailPanel({ id, onBack }: { id: ItemId; onBack: () => void }) {
  const d = DETAILS[id]
  return (
    <>
      <button type="button" className="se-btn" onClick={onBack}>
        ← 返回全圖資訊
      </button>
      <div className="se-kicker se-kicker-gap">{d.kind}</div>
      <h2 className="se-detail-title">{d.title}</h2>
      <div className="se-sub">{d.sub}</div>
      <p className="se-desc se-desc-gap">{d.desc}</p>
      <dl className="se-kv se-kv-lined">
        {d.rows.map((row) => (
          <div key={row.k}>
            <dt>{row.k}</dt>
            <dd>{row.v}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}

function SimpleEconomyPage() {
  const [selected, setSelected] = useState<ItemId | null>(null)
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState<Speed>(1)
  const elapsed = useElapsed(playing, speed)

  const pick = (id: ItemId) => ({
    onClick: (e: MouseEvent) => {
      e.stopPropagation()
      setSelected(id)
    },
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      e.stopPropagation()
      setSelected(id)
    },
  })
  const clear = () => setSelected(null)
  const dimmed = (id: ItemId) => selected !== null && selected !== id

  return (
    <div className="se-page">
      <header className="se-header">
        <div>
          <h1>經濟循環模擬｜簡化模型</h1>
          <div className="se-sub">四個節點、八條流線（商品流、勞動力流、貨幣流）；四筆交易同時進行</div>
        </div>
        <div className="se-hint">點選圖中的節點或流線，右側查看詳細資訊</div>
      </header>

      <div className="se-body">
        <main className="se-main">
          <div className="se-card">
            <div className="se-toolbar">
              <div className="se-toolbar-group">
                <button type="button" className="se-btn se-btn-primary" onClick={() => setPlaying((p) => !p)}>
                  {playing ? '暫停' : '播放'}
                </button>
                <span className="se-sub">{playing ? '模擬進行中' : '已暫停'}</span>
              </div>
              <div className="se-toolbar-group se-speed">
                <span className="se-sub">速度</span>
                {SPEEDS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    className="se-btn se-btn-speed"
                    aria-pressed={speed === v}
                    onClick={() => setSpeed(v)}
                  >
                    {v}×
                  </button>
                ))}
              </div>
            </div>

            <svg viewBox={VIEWBOX} role="img" aria-label="簡化經濟循環流量模型圖" className="se-diagram" onClick={clear}>
              <g className="se-legend" aria-hidden="true">
                <line x1={20} y1={11} x2={50} y2={11} className="se-stroke-goods" />
                <text x={56} y={15}>商品流</text>
                <line x1={110} y1={11} x2={140} y2={11} className="se-stroke-labor" />
                <text x={146} y={15}>勞動力流</text>
                <line x1={230} y1={11} x2={260} y2={11} className="se-stroke-money" />
                <text x={266} y={15}>貨幣流：錢的方向</text>
              </g>

              {FLOWS.map((f) => {
                const d = pathD(f.curve)
                return (
                  <g
                    key={f.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${f.label.text}：${FLOW_KIND_NAME[f.kind]}，${f.from}到${f.to}`}
                    aria-pressed={selected === f.id}
                    className={`se-flow se-${f.kind}${selected === f.id ? ' is-selected' : ''}${dimmed(f.id) ? ' is-dimmed' : ''}`}
                    data-flow={f.id}
                    {...pick(f.id)}
                  >
                    <path d={d} className="se-hit" />
                    <path d={d} className={`se-line se-stroke-${f.kind}`} />
                    <polygon points={f.arrow} className="se-arrow" />
                    <text x={f.label.x} y={f.label.y} textAnchor="middle" className="se-flow-label">
                      {f.label.text}
                    </text>
                  </g>
                )
              })}

              {tokensAt(elapsed).map((t) => (
                <TokenMark key={t.flow} token={t} />
              ))}

              {NODES.map((n) => {
                const cx = n.x + n.width / 2
                const tall = n.height === 64
                return (
                  <g
                    key={n.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${n.title}：節點`}
                    aria-pressed={selected === n.id}
                    className={`se-node${selected === n.id ? ' is-selected' : ''}`}
                    {...pick(n.id)}
                  >
                    <rect x={n.x} y={n.y} width={n.width} height={n.height} rx={10} />
                    <text x={cx} y={n.y + (tall ? 27 : 24)} textAnchor="middle" className="se-node-title" fontSize={n.titleSize}>
                      {n.title}
                    </text>
                    <text x={cx} y={n.y + (tall ? 46 : 42)} textAnchor="middle" className="se-node-sub">
                      {n.sub}
                    </text>
                  </g>
                )
              })}
            </svg>
            <div className="se-sub se-footnote">{FOOTNOTE}</div>
          </div>
        </main>

        <aside className="se-aside" aria-label="資訊面板">
          {selected === null ? <Overview /> : <DetailPanel id={selected} onBack={clear} />}
        </aside>
      </div>
    </div>
  )
}

export default SimpleEconomyPage

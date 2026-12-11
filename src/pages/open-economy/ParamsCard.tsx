import { useState } from 'react'
import { PARAM_SPECS, isValidParam, type ParamKey, type ParamSpec, type Params } from './openEconomyModel'

/** 一個參數輸入:只採用範圍內的整數,離開欄位時回到目前的值。 */
function ParamInput({
  spec,
  value,
  onChange,
}: {
  spec: ParamSpec
  value: number
  onChange: (n: number) => void
}) {
  const [draft, setDraft] = useState(String(value))
  return (
    <label className="oe-param">
      <span>{spec.label}</span>
      <input
        type="number"
        min={spec.min}
        max={spec.max}
        step={1}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value)
          const n = Number(e.target.value)
          if (e.target.value.trim() !== '' && isValidParam(spec.key, n)) onChange(n)
        }}
        onBlur={() => setDraft(String(value))}
      />
    </label>
  )
}

/** 模擬參數卡片(spec §4):16 個參數,改變透過 onChange 送給模擬 actor。 */
export function ParamsCard({
  params,
  onChange,
}: {
  params: Params
  onChange: (key: ParamKey, value: number) => void
}) {
  return (
    <section className="oe-card" aria-labelledby="oe-params-heading">
      <h2 id="oe-params-heading">模擬參數</h2>
      <div className="oe-params">
        {PARAM_SPECS.map((spec) => (
          <ParamInput
            key={spec.key}
            spec={spec}
            value={params[spec.key]}
            onChange={(n) => onChange(spec.key, n)}
          />
        ))}
      </div>
    </section>
  )
}

import { PARAM_SPECS, isValidParam, type ParamKey, type Params } from './openEconomyModel'
import { ValidatedNumberInput } from './ValidatedNumberInput'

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
          // 只採用範圍內的整數
          <ValidatedNumberInput
            key={spec.key}
            label={spec.label}
            className="oe-param"
            value={params[spec.key]}
            min={spec.min}
            max={spec.max}
            step={1}
            isValid={(n) => isValidParam(spec.key, n)}
            onChange={(n) => onChange(spec.key, n)}
          />
        ))}
      </div>
    </section>
  )
}

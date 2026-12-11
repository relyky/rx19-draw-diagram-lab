import { useState } from 'react'

/**
 * 數字輸入:輸入中的文字先留在欄位上,只有通過 isValid 的值才透過 onChange 送出;
 * 離開欄位時回到目前採用的值(模擬參數、倍速共用)。
 */
export function ValidatedNumberInput({
  label,
  className,
  value,
  min,
  max,
  step,
  isValid,
  onChange,
}: {
  label: string
  className: string
  value: number
  min: number
  max: number
  step: number
  isValid: (n: number) => boolean
  onChange: (n: number) => void
}) {
  const [draft, setDraft] = useState(String(value))
  return (
    <label className={className}>
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value)
          const n = Number(e.target.value)
          if (e.target.value.trim() !== '' && isValid(n)) onChange(n)
        }}
        onBlur={() => setDraft(String(value))}
      />
    </label>
  )
}

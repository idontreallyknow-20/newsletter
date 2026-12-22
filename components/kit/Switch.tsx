'use client'

/** An on/off switch. The knob squashes while it is held and stretches as it crosses. */
export default function Switch({ checked, onChange, label, lang, name, value = 'on', disabled }: {
  checked: boolean; onChange?: (on: boolean) => void; label: string; lang?: string; name?: string; value?: string; disabled?: boolean
}) {
  return (
    <label className="k-switch" lang={lang}>
      <input type="checkbox" role="switch" name={name} value={value} checked={checked} disabled={disabled} onChange={e => onChange?.(e.target.checked)} />
      <span className="k-switch-track" aria-hidden="true"><span className="k-switch-knob" /></span>
      <span className="k-switch-label">{label}</span>
    </label>
  )
}

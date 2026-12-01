import { useState } from 'react'
import { getTheme, setTheme, type Theme } from './lib/theme'

const OPTIONS: [Theme, string][] = [
  ['light', 'Sáng'],
  ['dark', 'Tối'],
  ['auto', 'Theo máy'],
]

export function ThemeCard() {
  const [theme, setState] = useState<Theme>(getTheme)
  return (
    <section className="card">
      <h2 className="theme-title">Giao diện</h2>
      <div className="seg theme-seg" role="tablist" aria-label="Giao diện">
        {OPTIONS.map(([value, label]) => (
          <button
            key={value}
            role="tab"
            aria-selected={theme === value}
            className={theme === value ? 'on' : ''}
            onClick={() => {
              setTheme(value)
              setState(value)
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  )
}

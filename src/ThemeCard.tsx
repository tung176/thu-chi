import { useState } from 'react'
import { getTheme, setTheme, THEME_LABELS, type Theme } from './lib/theme'

const OPTIONS: Theme[] = ['light', 'dark', 'auto']

export function ThemeCard() {
  const [theme, setState] = useState<Theme>(getTheme)
  return (
    <ul className="set-list theme-list" role="radiogroup" aria-label="Giao diện">
      {OPTIONS.map((value) => (
        <li key={value}>
          <button
            role="radio"
            aria-checked={theme === value}
            onClick={() => {
              setTheme(value)
              setState(value)
            }}
          >
            <span className="set-row">
              <span className="set-name">{THEME_LABELS[value]}</span>
              {theme === value && (
                <span className="set-check" aria-hidden="true">
                  ✓
                </span>
              )}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

// Chọn giao diện Sáng, Tối hoặc theo máy. Mặc định là Sáng. Đoạn chạy sớm trong index.html dùng cùng khóa này.
export type Theme = 'light' | 'dark' | 'auto'

export const THEME_LABELS: Record<Theme, string> = { light: 'Sáng', dark: 'Tối', auto: 'Theo máy' }

const KEY = 'thu-chi-theme'

export function getTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'dark' || v === 'auto' ? v : 'light'
  } catch {
    return 'light'
  }
}

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)')

export function applyTheme(theme: Theme = getTheme()) {
  const dark = theme === 'dark' || (theme === 'auto' && darkQuery().matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  // Màu thanh trạng thái của điện thoại đi theo nền.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#141416' : '#f2f2f7')
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // trình duyệt chặn lưu: vẫn đổi cho lần mở này
  }
  applyTheme(theme)
}

/** Đang chọn "Theo máy" thì đổi ngay khi máy đổi sáng tối. */
export function watchSystemTheme() {
  darkQuery().addEventListener('change', () => applyTheme())
}

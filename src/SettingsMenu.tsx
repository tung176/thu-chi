// Trang đầu của tab Cài đặt: các mục chia nhóm, mỗi mục một dòng, chạm vào thì mở màn riêng.
import { getKey, isEnabled } from './lib/ai'
import { getMeterConfig } from './lib/meter'
import { syncReady, type SyncStatus } from './lib/sync'
import { getTheme, THEME_LABELS } from './lib/theme'
import { SECTION_TITLES, type SettingsSection } from './lib/settings'

/** Nét vẽ trong khung 24 x 24 và màu ô biểu tượng. */
const LOOK: Record<SettingsSection, [string, string]> = {
  fee: ['#e8912d', 'M13 3 5 14h6l-1 7 8-11h-6l1-7z'],
  ai: ['#6d6ce8', 'M11 4l1.800 5.200L18 11l-5.200 1.800L11 18l-1.800-5.200L4 11l5.200-1.800L11 4zM18 16v4M16 18h4'],
  sheets: ['#1f9d57', 'M4 5h16v14H4V5zm0 5h16M4 14.5h16M10 10v9'],
  file: ['#2f86e0', 'M12 4v11M7.500 11 12 15.500 16.500 11M5 20h14'],
  theme: ['#5b63d6', 'M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z'],
  privacy: ['#e0566b', 'M12 3l8 3v6c0 4.500-3.200 7.600-8 9-4.800-1.400-8-4.500-8-9V6l8-3zM12 10v4'],
}

const GROUPS: [string, SettingsSection[]][] = [
  ['Công cụ', ['fee', 'ai']],
  ['Sao lưu', ['sheets', 'file']],
  ['Tùy chọn', ['theme', 'privacy']],
]

const hhmm = (ms: number) => {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Trạng thái hiện bên phải mỗi dòng. */
function valueOf(section: SettingsSection, sync: SyncStatus): string {
  if (section === 'fee') return getMeterConfig().account.trim() ? 'Đã có tài khoản' : 'Chưa có tài khoản'
  if (section === 'ai') return !getKey() ? 'Chưa có key' : isEnabled() ? 'Đang bật' : 'Đang tắt'
  if (section === 'theme') return THEME_LABELS[getTheme()]
  if (section !== 'sheets') return ''
  if (!syncReady()) return 'Chưa cấu hình'
  if (sync.phase === 'error') return 'Lỗi sao lưu'
  if (sync.phase === 'syncing') return 'Đang sao lưu…'
  if (sync.pending > 0) return `Chờ sao lưu ${sync.pending}`
  return sync.at ? `Đã sao lưu ${hhmm(sync.at)}` : 'Chưa sao lưu'
}

export function SettingsMenu({ sync, onOpen }: { sync: SyncStatus; onOpen: (s: SettingsSection) => void }) {
  return (
    <>
      {GROUPS.map(([title, sections]) => (
        <section key={title}>
          <h2 className="set-head">{title}</h2>
          <ul className="set-list">
            {sections.map((s) => (
              <li key={s}>
                <button onClick={() => onOpen(s)}>
                  <span className="set-ico" style={{ background: LOOK[s][0] }}>
                    <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                      <path
                        d={LOOK[s][1]}
                        fill="none"
                        stroke="#fff"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <span className="set-row">
                    <span className="set-name">{SECTION_TITLES[s]}</span>
                    <span className={`set-value ${valueOf(s, sync) === 'Lỗi sao lưu' ? 'chi' : ''}`}>
                      {valueOf(s, sync)}
                    </span>
                    <span className="set-go" aria-hidden="true">
                      ›
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}

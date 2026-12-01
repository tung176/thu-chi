export type SettingsSection = 'fee' | 'ai' | 'sheets' | 'file' | 'theme' | 'privacy'

export const SECTION_TITLES: Record<SettingsSection, string> = {
  fee: 'Phí dịch vụ',
  ai: 'AI xếp danh mục',
  sheets: 'Google Sheets',
  file: 'Sao lưu ra file',
  theme: 'Giao diện',
  privacy: 'Quyền riêng tư',
}

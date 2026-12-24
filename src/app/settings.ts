export type Language = 'zh-CN' | 'en';
export type ThemeName = 'midnight' | 'paper';

export interface AppSettings {
  language: Language;
  theme: ThemeName;
  notifications: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'zh-CN',
  theme: 'midnight',
  notifications: true,
};

export function normalizeSettings(
  raw: Record<string, string> | null | undefined,
): AppSettings {
  const language: Language = raw?.language === 'en' ? 'en' : 'zh-CN';
  const theme: ThemeName = raw?.theme === 'paper' ? 'paper' : 'midnight';
  const notifications =
    raw?.notifications === undefined
      ? DEFAULT_SETTINGS.notifications
      : raw.notifications !== 'off';
  return { language, theme, notifications };
}

export function serializeSettingValue(value: string | boolean): string {
  if (typeof value === 'boolean') return value ? 'on' : 'off';
  return value;
}

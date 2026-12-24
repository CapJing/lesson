import { t } from '../shared/i18n';
import type { AppSettings } from './settings';

export interface DailyReminderText {
  title: string;
  body: string;
}

export interface ReminderDailyInfo {
  titleKey: string;
}

/**
 * 生成每日挑战提醒文案；未开启通知或没有今日挑战时返回 null。
 * 纯函数便于测试，主进程只负责在系统支持时弹出 Notification。
 */
export function buildDailyReminder(
  settings: AppSettings,
  daily: ReminderDailyInfo | null | undefined,
): DailyReminderText | null {
  if (!settings.notifications || !daily) return null;
  const language = settings.language;
  return {
    title: t(language, 'notify.daily.title'),
    body: t(language, 'notify.daily.body', {
      level: t(language, daily.titleKey),
    }),
  };
}

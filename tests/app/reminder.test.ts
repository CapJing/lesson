import { describe, expect, it } from 'vitest';
import { buildDailyReminder } from '../../src/app/reminder';
import type { AppSettings } from '../../src/app/settings';

const base: AppSettings = {
  language: 'zh-CN',
  theme: 'midnight',
  notifications: true,
  alwaysOnTop: false,
};

describe('每日挑战提醒文案生成', () => {
  it('关闭通知时不生成提醒', () => {
    expect(
      buildDailyReminder(
        { ...base, notifications: false },
        { titleKey: 'level.7.title' },
      ),
    ).toBeNull();
  });

  it('没有今日挑战数据时不生成提醒', () => {
    expect(buildDailyReminder(base, null)).toBeNull();
    expect(buildDailyReminder(base, undefined)).toBeNull();
  });

  it('中文开启通知时使用中文标题、关卡名与正文', () => {
    expect(
      buildDailyReminder(base, { titleKey: 'level.7.title' }),
    ).toEqual({
      title: '今日挑战已刷新',
      body: '今天挑战《三窗连廊》，来试试吧！',
    });
  });

  it('英文设置下使用对应英文文案', () => {
    expect(
      buildDailyReminder(
        { ...base, language: 'en' },
        { titleKey: 'level.7.title' },
      ),
    ).toEqual({
      title: 'Daily Challenge Ready',
      body: "Today's puzzle: Three-Room Hall. Give it a try!",
    });
  });
});

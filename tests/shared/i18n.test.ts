import { describe, expect, it } from 'vitest';
import { t } from '../../src/shared/i18n';
import { loadLevels } from '../helpers/game';

const ACHIEVEMENT_KEYS = [
  'firstClear',
  'noUndo',
  'quickClear',
  'windowMaster',
  'allClear',
].flatMap((name) => [
  `achievement.${name}.title`,
  `achievement.${name}.desc`,
]);

describe('中英文多语言资源', () => {
  it('12 关标题/提示与 5 项成就文案在中英文中均存在', () => {
    const levelKeys = loadLevels().flatMap((level, index) => [
      level.titleKey,
      `level.${index + 1}.hint`,
    ]);
    for (const language of ['zh-CN', 'en'] as const) {
      for (const key of [...levelKeys, ...ACHIEVEMENT_KEYS]) {
        const translated = t(language, key);
        expect(translated).not.toBe(key);
        expect(translated.length).toBeGreaterThan(0);
      }
    }
  });

  it('模板变量会被完整替换，未知 key 原样回退', () => {
    expect(t('zh-CN', 'menu.progress', { done: 2, total: 12 })).toBe(
      '已通关 2/12',
    );
    expect(
      t('zh-CN', 'room.result.achievement', { name: '初次开窗' }),
    ).toBe('解锁成就：初次开窗');
    expect(t('en', 'menu.progress', { done: 3, total: 12 })).toBe(
      'Cleared 3/12',
    );
    expect(t('en', 'not.exist.key')).toBe('not.exist.key');
    expect(t('zh-CN', 'not.exist.key')).toBe('not.exist.key');
  });

  it('界面核心文案在两种语言中均可用', () => {
    const keys = [
      'app.title',
      'app.subtitle',
      'menu.levels',
      'menu.achievements',
      'menu.settings',
      'menu.daily',
      'menu.startDaily',
      'menu.language',
      'menu.theme',
      'menu.notifications',
      'menu.notificationsHint',
      'menu.alwaysOnTop',
      'menu.alwaysOnTopHint',
      'menu.help.controls.stealth',
      'room.connected',
      'room.result.title',
      'room.result.next',
      'room.result.retry',
      'room.result.toMenu',
      'notify.daily.title',
      'notify.daily.body',
    ];
    for (const language of ['zh-CN', 'en'] as const) {
      for (const key of keys) {
        expect(t(language, key)).not.toBe(key);
      }
    }
  });
});

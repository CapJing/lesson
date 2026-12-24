import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  serializeSettingValue,
} from '../../src/app/settings';

describe('应用设置规范化', () => {
  it('缺省数据回退到默认设置且返回新对象', () => {
    const fromUndefined = normalizeSettings(undefined);
    expect(fromUndefined).toEqual(DEFAULT_SETTINGS);
    expect(fromUndefined).not.toBe(DEFAULT_SETTINGS);
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);

    fromUndefined.language = 'en';
    expect(DEFAULT_SETTINGS.language).toBe('zh-CN');
    expect(DEFAULT_SETTINGS.notifications).toBe(false);
    expect(DEFAULT_SETTINGS.alwaysOnTop).toBe(false);
  });

  it('合法设置完整保留', () => {
    expect(
      normalizeSettings({
        language: 'en',
        theme: 'paper',
        notifications: 'off',
        alwaysOnTop: 'on',
      }),
    ).toEqual({
      language: 'en',
      theme: 'paper',
      notifications: false,
      alwaysOnTop: true,
    });
    expect(
      normalizeSettings({
        language: 'zh-CN',
        theme: 'midnight',
        notifications: 'on',
        alwaysOnTop: 'off',
      }),
    ).toEqual({
      language: 'zh-CN',
      theme: 'midnight',
      notifications: true,
      alwaysOnTop: false,
    });
  });

  it('未知语言/主题回退，通知与置顶默认关闭，仅 on 视为开启', () => {
    expect(normalizeSettings({ language: 'fr', theme: 'neon' })).toEqual({
      language: 'zh-CN',
      theme: 'midnight',
      notifications: false,
      alwaysOnTop: false,
    });
    expect(
      normalizeSettings({ notifications: 'unexpected', alwaysOnTop: 'yes' }),
    ).toMatchObject({ notifications: false, alwaysOnTop: false });
  });

  it('serializeSettingValue 正确处理布尔值与字符串', () => {
    expect(serializeSettingValue(true)).toBe('on');
    expect(serializeSettingValue(false)).toBe('off');
    expect(serializeSettingValue('zh-CN')).toBe('zh-CN');
    expect(serializeSettingValue('paper')).toBe('paper');
  });
});

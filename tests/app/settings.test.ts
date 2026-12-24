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
  });

  it('合法设置完整保留', () => {
    expect(
      normalizeSettings({
        language: 'en',
        theme: 'paper',
        notifications: 'off',
      }),
    ).toEqual({ language: 'en', theme: 'paper', notifications: false });
    expect(
      normalizeSettings({
        language: 'zh-CN',
        theme: 'midnight',
        notifications: 'on',
      }),
    ).toEqual({ language: 'zh-CN', theme: 'midnight', notifications: true });
  });

  it('未知语言/主题回退，通知缺失默认开启，非 off 视为开启', () => {
    expect(normalizeSettings({ language: 'fr', theme: 'neon' })).toEqual({
      language: 'zh-CN',
      theme: 'midnight',
      notifications: true,
    });
    expect(
      normalizeSettings({ notifications: 'unexpected' }).notifications,
    ).toBe(true);
  });

  it('serializeSettingValue 正确处理布尔值与字符串', () => {
    expect(serializeSettingValue(true)).toBe('on');
    expect(serializeSettingValue(false)).toBe('off');
    expect(serializeSettingValue('zh-CN')).toBe('zh-CN');
    expect(serializeSettingValue('paper')).toBe('paper');
  });
});

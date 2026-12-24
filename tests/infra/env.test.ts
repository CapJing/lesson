import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { getDbConfig, loadEnvFile } from '../../src/infra/env';

const ENV_KEYS = ['ENV_TEST_ALPHA', 'ENV_TEST_BETA'] as const;

describe('环境配置模块', () => {
  const saved = new Map<string, string | undefined>();
  const originalEnv = { ...process.env };

  afterEach(() => {
    for (const key of ENV_KEYS) {
      const previous = saved.get(key);
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    }
    saved.clear();
    for (const key of Object.keys(process.env)) {
      if (!(key in originalEnv)) delete process.env[key];
    }
    Object.assign(process.env, originalEnv);
  });

  it('loadEnvFile 忽略注释与空行，解析引号且不覆盖已有环境变量', () => {
    const dir = mkdtempSync(join(tmpdir(), 'oow-env-'));
    const file = join(dir, '.env');
    try {
      saved.set('ENV_TEST_ALPHA', process.env.ENV_TEST_ALPHA);
      saved.set('ENV_TEST_BETA', process.env.ENV_TEST_BETA);
      process.env.ENV_TEST_ALPHA = 'already-set';
      delete process.env.ENV_TEST_BETA;
      writeFileSync(
        file,
        [
          '# comment line',
          '',
          'ENV_TEST_ALPHA=from-file',
          'ENV_TEST_BETA="quoted value"',
          'INVALID_LINE_WITHOUT_EQUALS',
          'ENV_TEST_GAMMA=\'single-quoted\'',
        ].join('\n'),
        'utf8',
      );

      loadEnvFile(file);

      expect(process.env.ENV_TEST_ALPHA).toBe('already-set');
      expect(process.env.ENV_TEST_BETA).toBe('quoted value');
      expect(process.env.ENV_TEST_GAMMA).toBe('single-quoted');
    } finally {
      delete process.env.ENV_TEST_GAMMA;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('loadEnvFile 遇到不存在的文件时静默跳过', () => {
    expect(() =>
      loadEnvFile(join(tmpdir(), 'definitely-missing-oow-env-file')),
    ).not.toThrow();
  });

  it('getDbConfig 读取默认值并校验端口', () => {
    const config = getDbConfig({
      DB_PASSWORD: 'secret',
    } as unknown as NodeJS.ProcessEnv);
    expect(config).toEqual({
      host: '127.0.0.1',
      port: 3306,
      user: 'mysqlAdmin',
      password: 'secret',
      database: 'window_outside',
    });

    const custom = getDbConfig({
      DB_HOST: 'localhost',
      DB_PORT: '3307',
      DB_NAME: 'custom_db',
      DB_USER: 'tester',
      DB_PASSWORD: 'pw',
    } as unknown as NodeJS.ProcessEnv);
    expect(custom).toEqual({
      host: 'localhost',
      port: 3307,
      user: 'tester',
      password: 'pw',
      database: 'custom_db',
    });

    const invalidPort = getDbConfig({
      DB_PORT: 'not-a-port',
      DB_PASSWORD: 'pw',
    } as unknown as NodeJS.ProcessEnv);
    expect(invalidPort.port).toBe(3306);
  });

  it('getDbConfig 缺少密码时给出明确错误', () => {
    expect(() => getDbConfig({} as unknown as NodeJS.ProcessEnv)).toThrow(
      /缺少数据库密码/,
    );
  });
});

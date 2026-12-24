import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 20000,
    // WSL 磁盘上新建测试库并执行 DDL 较慢，给 beforeAll 留足时间
    hookTimeout: 120000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/core/**/*.ts', 'src/app/**/*.ts'],
      exclude: ['src/**/*.d.ts'],
    },
  },
});

import path from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@gravitas/core/kernel': path.resolve(import.meta.dirname, 'packages/core/src/kernel/index.ts'),
      '@gravitas/core/dependencies': path.resolve(import.meta.dirname, 'packages/core/src/dependencies.ts'),
      '@gravitas/core': path.resolve(import.meta.dirname, 'packages/core/src/index.ts'),
      '@gravitas/gateways': path.resolve(import.meta.dirname, 'packages/gateways/src/index.ts'),
      '@portolan/domain': path.resolve(import.meta.dirname, 'packages/domain/src/index.ts'),
    },
  },
  test: {
    include: [
      'packages/*/src/**/*.test.ts',
      'apps/*/src/**/*.test.ts',
      'apps/*/src/**/*.test.tsx',
    ],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      'packages/core/src/kernel/__tests__/**',
      'apps/desktop/src/continuity.test.ts',
      'apps/desktop/src/repository-binding.test.ts',
      'apps/desktop/src/task-context.test.ts',
      'apps/desktop/src/task-execution.test.ts',
      'apps/desktop/src/task-export.test.ts',
      'apps/desktop/src/task-staging.test.ts',
      'apps/desktop/src/task-verification.test.ts',
      'apps/desktop/src/vault-ipc.test.ts',
    ],
    environment: 'node',
    maxWorkers: 4,
    testTimeout: 30000,
    hookTimeout: 30000,
  },
})


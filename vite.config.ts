/// <reference types="vitest" />
import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'

export default defineConfig(({ mode }) => {
  const isDrizzle = mode === 'drizzle'

  return {
    build: {
      lib: isDrizzle
        ? {
            entry: 'src/drizzle/index.ts',
            name: 'PorthDrizzle',
            fileName: 'drizzle',
            formats: ['es', 'umd']
          }
        : {
            entry: 'src/index.ts',
            name: 'Porth',
            fileName: 'porth',
            formats: ['es', 'umd']
          },
      rollupOptions: {
        output: { globals: { 'porth-core': 'Porth', 'drizzle-orm/sqlite-proxy': 'sqliteProxy' } },
        external: isDrizzle ? ['drizzle-orm', 'drizzle-orm/sqlite-proxy'] : []
      },
      emptyOutDir: !isDrizzle,
      sourcemap: true
    },
    plugins: [
      // The optional adapter imports the consumer's existing Core instance.
      isDrizzle && {
        name: 'porth-shared-runtime',
        enforce: 'pre',
        resolveId(id) {
          if (id === '../db/index') return { id: 'porth-core', external: true }
        }
      },
      dts({ include: ['src'], exclude: ['src/__tests__'] })],
    test: {
      environment: 'node'
    }
  }
})

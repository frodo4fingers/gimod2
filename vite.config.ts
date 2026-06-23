import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: '/gimod2/',
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
})

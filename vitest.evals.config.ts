import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'
import { resolve } from 'path'

/**
 * Product evals: the live demo agent against real free-tier models. Separate from `yarn test`
 * (which is mocked, fast and runs in the Stop hook) because these spend quota and take minutes.
 * Run with `yarn evals`. Needs GROQ_API_KEY (and GOOGLE_GENERATIVE_AI_API_KEY for the Gemini rung).
 */
export default defineConfig(({ mode }) => ({
  resolve: { alias: { '@': resolve(__dirname, '.') } },
  test: {
    environment: 'node',
    include: ['evals/**/*.eval.ts'],
    // .env + .env.local, without the VITE_ prefix filter, so the provider keys reach the route.
    env: loadEnv(mode, process.cwd(), ''),
    // Free tiers meter tokens per minute: one call at a time.
    fileParallelism: false,
    testTimeout: 90_000,
  },
}))

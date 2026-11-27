import { defineConfig, devices } from '@playwright/test'

const supabaseMockUrl = 'http://127.0.0.1:54329'

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:3100',
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 369, height: 560 } },
    },
  ],
  webServer: [
    {
      command: 'node tests/browser/mock-supabase.mjs',
      url: `${supabaseMockUrl}/health`,
      reuseExistingServer: !process.env.CI,
      env: { PORT: '54329' },
    },
    {
      command: 'pnpm exec next dev --hostname 127.0.0.1 --port 3100',
      url: 'http://127.0.0.1:3100',
      reuseExistingServer: !process.env.CI,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: supabaseMockUrl,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'browser-test-publishable-key',
        NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL: 'http://127.0.0.1:3100/auth/callback',
        KV_REST_API_URL: '',
        KV_REST_API_TOKEN: '',
        PAYSTACK_SECRET_KEY: '',
        PAYSTACK_WEBHOOK_SECRET: '',
        PAYMENTS_RELEASED: 'false',
        PLAYWRIGHT_E2E: '1',
        NEXT_TELEMETRY_DISABLED: '1',
      },
    },
  ],
})

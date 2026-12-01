// The editor checks this file outside e2e/tsconfig.json, which has the node types
/// <reference types="node" />
import { defineConfig, devices } from '@playwright/test'

import type { ManualOptions } from './e2e/manual/fixtures'

// See e2e/manual/README.md
const viewport = { width: 1360, height: 860 }
const narrationPass = process.env.MANUAL_PASS === 'narrate'
const checkPass = process.env.MANUAL_PASS === 'check'
const unpaced = narrationPass || checkPass
// The test, the browser and the server all run in the same time zone
process.env.TZ = 'Europe/Helsinki'

const project = (lang: ManualOptions['lang'], locale: string) => ({
  name: lang,
  use: {
    ...devices['Desktop Chrome'],
    viewport,
    lang,
    locale,
    timezoneId: 'Europe/Helsinki',
  },
})

export default defineConfig<ManualOptions>({
  testDir: 'e2e/manual/scenarios',
  testMatch: '*.manual.ts',
  outputDir: 'test-results/manual',
  // Every scenario replaces all data
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // The narration pass waits for the voice service
  timeout: narrationPass ? 0 : checkPass ? 60_000 : 180_000,
  reporter: 'list',
  use: {
    baseURL:
      process.env.BASE_URL ??
      `http://localhost:${process.env.MANUAL_APP_PORT ?? 8010}`,
    actionTimeout: 15_000,
    navigationTimeout: 60_000,
    video: unpaced ? 'off' : { mode: 'retain-on-failure', size: viewport },
    trace: unpaced ? 'retain-on-failure' : 'off',
  },
  projects: [
    project('fi', 'fi-FI'),
    project('sv', 'sv-FI'),
    project('en', 'en-GB'),
  ],
})

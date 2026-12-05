import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    dir: './spec/features',
    globals: true,
    setupFiles: ['luxon-jest-matchers', './spec/features/setup/hooks.js'],
    fileParallelism: false,
    maxConcurrency: 1,
    maxWorkers: 1,
    // Every spec file runs in one shared process, so a file must not leave
    // module, global or env state behind for the next (eslint.config.js forbids
    // vi.mock, vi.doMock and vi.resetModules here). Needs Vitest 5: on Vitest 4
    // the setup file below, listed as .js, would run only for the first file.
    isolate: false,
    // Files run in a new order every time, to surface a file that depends on
    // what an earlier one did. Repeat an order with --sequence.seed=<the seed
    // printed at the start of the run>.
    sequence: { shuffle: { files: true } },
    mockReset: true,
    watch: false,
    printConsoleTrace: true,
    hookTimeout: 10000,
    testTimeout: 10000,

    globalSetup: './spec/features/setup/globalSetup.js',
  },
})

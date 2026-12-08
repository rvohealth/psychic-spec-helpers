import { Dream, DreamApp } from '@rvoh/dream'
import { provideDreamViteMatchers, truncate } from '@rvoh/dream-spec-helpers'
import { PsychicServer } from '@rvoh/psychic'
import { Page } from 'puppeteer'
import { providePuppeteerViteMatchers, resetBrowserState } from '../../../src/index.js'
import initializePsychicApp from '../../../test-app/src/cli/helpers/initializePsychicApp.js'
import getPage from '../helpers/getPage.js'

provideDreamViteMatchers(Dream)
providePuppeteerViteMatchers()

// define global context variable, setting it equal to describe
// eslint-disable-next-line @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-explicit-any
;(global as any).context = describe

// The app and its server boot once per process and run until it exits. With
// isolate: false every spec file runs in this one process, so a server started
// and stopped per file would close the database connections and reopen the port
// for each file, and every start adds SIGINT/SIGTERM listeners to the process.
// This setup file is evaluated again for each spec file, so the boot is kept on
// globalThis, not in a variable here.
const SPEC_SERVER_KEY = Symbol.for('psychic-spec-helpers:featureSpecServer')

function bootSpecServerOnce(): Promise<PsychicServer> {
  const store = globalThis as unknown as Record<symbol, Promise<PsychicServer> | undefined>
  return (store[SPEC_SERVER_KEY] ??= (async () => {
    try {
      await initializePsychicApp()
    } catch (err) {
      console.error(err)
      throw err
    }

    const server = new PsychicServer()
    await server.start(parseInt(process.env.DEV_SERVER_PORT || '7778'))
    return server
  })())
}

// this file's page: a fresh browser context in the process's shared browser
let filePage: Page | undefined

beforeAll(async () => {
  await bootSpecServerOnce()

  filePage = await getPage()
  ;(globalThis as { page?: Page }).page = filePage
})

beforeEach(async () => {
  await truncate(DreamApp)

  await visit('/')
  await expect(page).toMatchTextContent('My div', { timeout: 10000 })
}, 15000)

afterEach(async () => {
  await resetBrowserState()
})

afterAll(async () => {
  await filePage?.browserContext().close()
})

// After every spec example, undo vi.stubGlobal, vi.stubEnv and fake timers, which no config option fully
// undoes: unstubGlobals and unstubEnvs clear stubs only before the next example, so with isolate: false
// the next spec file's imports and beforeAll would still see the last example's, and nothing turns fake
// timers off. Stub, and turn on fake timers, in beforeEach or the example itself, not in beforeAll.
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

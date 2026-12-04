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

let server: PsychicServer
// this file's page: a fresh browser context in the process's shared browser
let filePage: Page | undefined

beforeAll(async () => {
  try {
    await initializePsychicApp()
  } catch (err) {
    console.error(err)
    throw err
  }

  server = new PsychicServer()
  await server.start(parseInt(process.env.DEV_SERVER_PORT || '7778'))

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
  try {
    await filePage?.browserContext().close()
  } finally {
    await server.stop()
  }
})

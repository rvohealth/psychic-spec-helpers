import puppeteer, { Browser, LaunchOptions, Page } from 'puppeteer'
import { type MockInstance } from 'vitest'
import { sharedBrowsers } from '../../src/feature/internal/sharedBrowsers.js'
import { newPageInSharedBrowser } from '../../src/index.js'

// `document` isn't in the Node lib this package is type-checked against; these
// evaluate callbacks run in the browser, so pull it off globalThis with a cast
// (the resetBrowserState spec's idiom).
type DocumentGlobal = { document: { cookie: string } }

const APP_URL = 'http://localhost:3000/'

async function writeStorage(filePage: Page) {
  await filePage.goto(APP_URL)
  await filePage.evaluate(() => {
    const { document } = globalThis as unknown as DocumentGlobal
    localStorage.setItem('token', 'secret')
    document.cookie = 'session=abc; path=/'
  })
}

async function readStorage(filePage: Page) {
  await filePage.goto(APP_URL)
  return await filePage.evaluate(() => {
    const { document } = globalThis as unknown as DocumentGlobal
    return { token: localStorage.getItem('token'), cookie: document.cookie }
  })
}

describe('newPageInSharedBrowser', () => {
  // The setup file has already launched this process's shared Firefox for the
  // global page. Each spec here sets it aside to start from an empty cache, closes
  // only the browsers it launched itself, and puts the shared one back.
  let setAside: [string, Promise<Browser>][]
  let launch: MockInstance<typeof puppeteer.launch>

  beforeEach(() => {
    setAside = [...sharedBrowsers()]
    sharedBrowsers().clear()
    launch = vi.spyOn(puppeteer, 'launch')
  })

  afterEach(async () => {
    // Each result is the promise puppeteer.launch returned (or a stand-in's).
    const launched = await Promise.allSettled(
      launch.mock.results.map(result => result.value as Promise<Browser>)
    )
    vi.restoreAllMocks()

    for (const result of launched) {
      if (result.status === 'fulfilled' && result.value.connected) await result.value.close()
    }

    sharedBrowsers().clear()
    for (const [engine, browser] of setAside) sharedBrowsers().set(engine, browser)
  })

  it('takes optional launch options and resolves to a page', () => {
    expectTypeOf(newPageInSharedBrowser).toEqualTypeOf<(opts?: LaunchOptions) => Promise<Page>>()
  })

  it("gives the feature suite's global page", async () => {
    expect(setAside.map(([engine]) => engine)).toEqual(['firefox'])
    expect(await setAside[0][1]).toBe(page.browser())
    expect(page.browserContext()).not.toBe(page.browser().defaultBrowserContext())
  })

  it('launches Firefox once for every call, ignoring the options of calls after the first', async () => {
    const first = await newPageInSharedBrowser()
    const second = await newPageInSharedBrowser({
      extraPrefsFirefox: { 'ui.prefersReducedMotion': 1 },
    })

    expect(launch).toHaveBeenCalledTimes(1)
    expect(launch).toHaveBeenCalledWith(expect.objectContaining({ browser: 'firefox' }))
    expect(second.browser()).toBe(first.browser())
  })

  it('launches Firefox when `browser` is present but undefined, and shares it with Firefox calls', async () => {
    // An app passing an engine read from an unset env var, e.g.
    // `{ browser: process.env.SPEC_BROWSER as SupportedBrowser | undefined }`.
    const unset = await newPageInSharedBrowser({ browser: undefined })
    const firefox = await newPageInSharedBrowser({ browser: 'firefox' })

    expect(launch).toHaveBeenCalledTimes(1)
    expect(launch).toHaveBeenCalledWith(expect.objectContaining({ browser: 'firefox' }))
    expect(await unset.browser().version()).toMatch(/firefox/i)
    expect(firefox.browser()).toBe(unset.browser())
  })

  it('opens each page in a new browser context, so no cookies or storage carry over', async () => {
    const first = await newPageInSharedBrowser()
    const second = await newPageInSharedBrowser()

    expect(second.browserContext()).not.toBe(first.browserContext())
    expect(first.browserContext()).not.toBe(first.browser().defaultBrowserContext())

    await writeStorage(first)
    const firstStorage = await readStorage(first)
    expect(firstStorage.token).toEqual('secret')
    expect(firstStorage.cookie).toContain('session=abc')

    const secondStorage = await readStorage(second)
    expect(secondStorage.token).toBeNull()
    expect(secondStorage.cookie).not.toContain('session=abc')
  })

  it('shares one launch between calls made while the browser is launching', async () => {
    const pages = await Promise.all([
      newPageInSharedBrowser(),
      newPageInSharedBrowser(),
      newPageInSharedBrowser(),
    ])

    expect(launch).toHaveBeenCalledTimes(1)
    expect(new Set(pages.map(p => p.browser())).size).toBe(1)
    expect(new Set(pages.map(p => p.browserContext())).size).toBe(3)
  })

  it('launches a new browser when the shared one has closed', async () => {
    const first = await newPageInSharedBrowser()
    await first.browser().close()

    const second = await newPageInSharedBrowser()

    expect(launch).toHaveBeenCalledTimes(2)
    expect(second.browser()).not.toBe(first.browser())
    expect(second.browser().connected).toBe(true)
    expect(await newPageInSharedBrowser().then(p => p.browser())).toBe(second.browser())
    expect(launch).toHaveBeenCalledTimes(2)
  })

  it('fails every call waiting on a launch that fails, and launches again at the next call', async () => {
    launch.mockRejectedValueOnce(new Error('Firefox did not start'))

    const waiting = await Promise.allSettled([newPageInSharedBrowser(), newPageInSharedBrowser()])
    expect(waiting).toEqual([
      { status: 'rejected', reason: new Error('Firefox did not start') },
      { status: 'rejected', reason: new Error('Firefox did not start') },
    ])
    expect(launch).toHaveBeenCalledTimes(1)

    const retried = await newPageInSharedBrowser()
    expect(launch).toHaveBeenCalledTimes(2)
    expect(retried.browser().connected).toBe(true)
  })

  it('shares Firefox and Chrome separately', async () => {
    // Chrome is not launched: puppeteer.launch returns a stand-in for it, so this
    // pins only that a Chrome call does not reuse the Firefox browser, and the
    // reverse.
    const chromePage = {} as Page
    const chrome = {
      connected: true,
      createBrowserContext: () => Promise.resolve({ newPage: () => Promise.resolve(chromePage) }),
      close: () => Promise.resolve(),
    } as unknown as Browser

    const firefoxPage = await newPageInSharedBrowser()
    launch.mockResolvedValueOnce(chrome)
    expect(await newPageInSharedBrowser({ browser: 'chrome' })).toBe(chromePage)
    expect(await newPageInSharedBrowser({ browser: 'chrome' })).toBe(chromePage)
    expect((await newPageInSharedBrowser()).browser()).toBe(firefoxPage.browser())

    expect(launch).toHaveBeenCalledTimes(2)
    expect(launch).toHaveBeenLastCalledWith(expect.objectContaining({ browser: 'chrome' }))
  })
})

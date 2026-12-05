import { LaunchOptions, Page } from 'puppeteer'
import sharedBrowser from '../internal/sharedBrowsers.js'

/**
 * Open a page in a new browser context of a browser shared by every call in
 * the process: one browser for many spec files, and a fresh context, so a
 * clean slate, for each. Call it once per spec file, in `beforeAll`, and close
 * the page's context in `afterAll`:
 *
 * ```ts
 * let filePage: Page | undefined
 *
 * beforeAll(async () => {
 *   filePage = await newPageInSharedBrowser()
 *   await filePage.setViewport({ width: 1200, height: 800 })
 *   ;(globalThis as { page?: Page }).page = filePage
 * })
 *
 * afterAll(async () => {
 *   await filePage?.browserContext().close()
 * })
 * ```
 *
 * How long the browser lasts depends on the Vitest `pool` and `isolate`
 * settings, which decide how long the worker's `globalThis` lasts:
 *
 * - Default isolation (`isolate: true`): every spec file runs in a new
 *   worker (a process, or a thread under `threads`), so each file gets its
 *   own browser, as with `launchPage`.
 * - `isolate: false` on the `forks` or `threads` pool: one browser serves
 *   every spec file the worker runs.
 * - The `vmForks` and `vmThreads` pools: each spec file gets a fresh
 *   `globalThis`, so each file launches its own browser and no later file
 *   reuses it. There, close `page.browser()` in `afterAll` as well.
 *
 * On the `forks` pool, Vitest's default, never close `page.browser()`: the
 * next spec file would have to launch a new browser, and the browser closes
 * when its worker exits. On the `threads` pool it does not: a browser left
 * open keeps running after Vitest exits, one per worker with `isolate: false`
 * and one per spec file otherwise. There, use the `forks` pool, or close the
 * browser in `afterAll` as well, at the cost of a new browser for every spec
 * file:
 *
 * ```ts
 * afterAll(async () => {
 *   await filePage?.browserContext().close()
 *   await filePage?.browser().close()
 * })
 * ```
 *
 * A browser that has closed or crashed is replaced at the next call, so one
 * failing file does not fail every file after it.
 *
 * `opts` are `launchBrowser`'s options, and take effect only when a call
 * launches the browser: the first call in the process for that `browser`
 * (Firefox unless `browser: 'chrome'`), or the first after the browser
 * closed. Later calls for the same browser ignore them, so pass the same
 * options everywhere. Firefox and Chrome are shared separately. Calls made
 * while the browser is launching share that launch; a launch that fails is
 * not reused, and the next call tries again.
 *
 * A new context starts with none of another file's cookies or storage, and
 * the new page with none of its viewport, `evaluateOnNewDocument` scripts,
 * listeners or request interception. Between the specs in one file, use
 * `resetBrowserState`.
 */
export default async function newPageInSharedBrowser(opts?: LaunchOptions): Promise<Page> {
  const browser = await sharedBrowser(opts)
  const context = await browser.createBrowserContext()

  try {
    return await context.newPage()
  } catch (err) {
    await context.close().catch(() => undefined)
    throw err
  }
}

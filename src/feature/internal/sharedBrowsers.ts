import { Browser, LaunchOptions } from 'puppeteer'
import launchBrowser from '../helpers/launchBrowser.js'

// One launch per browser engine, kept on `globalThis` rather than in a
// module-scoped variable so that a `vi.resetModules()`, or a second copy of
// this module (inlined source, duplicate installs), finds the same browser
// instead of launching another. `globalThis` lasts as long as the process
// does under the forks and threads pools; the vm pools give each spec file a
// fresh one. The launch promise, not the browser, is cached, so calls made
// while the first launch is still running share it.
const SHARED_BROWSERS_KEY = Symbol.for('@rvoh/psychic-spec-helpers:sharedBrowsers')

type SharedBrowsers = Map<string, Promise<Browser>>

// Not exported from the package: the specs use it to start from an empty cache
// without closing a browser the rest of the suite shares.
export function sharedBrowsers(): SharedBrowsers {
  const store = globalThis as unknown as Record<symbol, SharedBrowsers | undefined>
  return (store[SHARED_BROWSERS_KEY] ??= new Map<string, Promise<Browser>>())
}

export default async function sharedBrowser(opts?: LaunchOptions): Promise<Browser> {
  // launchBrowser's default engine. The launch below is given this engine, so
  // the browser cached under a key is always that engine, even for options
  // with `browser: undefined`, which launchBrowser would otherwise hand to
  // Puppeteer, whose default is Chrome.
  const engine = opts?.browser ?? 'firefox'
  const cache = sharedBrowsers()
  const cached = cache.get(engine)

  if (cached) {
    // A launch that is still running rejects every caller waiting on it; the
    // launching call has already evicted it, so the next call launches again.
    const browser = await cached
    if (browser.connected) return browser

    // Closed or crashed: evict it, unless a concurrent caller already replaced
    // it with a new launch, which this call then shares.
    if (cache.get(engine) === cached) cache.delete(engine)
    return await sharedBrowser(opts)
  }

  const launch = launchBrowser({ ...opts, browser: engine })
  cache.set(engine, launch)

  // Registered before any caller awaits the launch, so a failed launch is
  // evicted before anyone sees the error and is never handed to a later call.
  void launch.catch(() => {
    if (cache.get(engine) === launch) cache.delete(engine)
  })

  return await launch
}

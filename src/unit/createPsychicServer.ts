// The booted spec server is cached so that the specs one worker runs share it,
// instead of each spec booting a brand-new PsychicServer, which re-runs
// application initialization and churns database/websocket connections (a
// significant source of slow suites and flaky, connection-exhaustion-driven
// failures).
//
// The cache lasts as long as the `globalThis` of the worker (a process, or a
// thread under the `threads` pool) running the spec file, which the Vitest
// `pool` and `isolate` settings decide:
// - Default `isolate: true`: every spec file runs in a new worker, so the
//   server boots once per spec file.
// - `isolate: false` on the `forks` or `threads` pool: a worker runs many spec
//   files with one `globalThis`, so the server boots once per worker.
// - The `vmForks` and `vmThreads` pools: each spec file runs in a fresh VM
//   context, with a fresh `globalThis`, so the server boots once per spec file.
//   (On Vitest 4, a vm pool limited to one worker runs every file in one
//   context, so there it boots once.)
//
// Vitest does not reset the module registry between the files a worker runs
// under `isolate: false`, so a module-scoped cache would last as long. The
// cache is on `globalThis`, under a `Symbol.for` key, because that also
// survives `vi.resetModules()` when this module is inlined (this repo's own
// specs, or an app that inlines the package) and is shared with a second copy
// of this module loaded from another path.
//
// Calls that start before the first boot finishes each boot a server; the
// last to finish is the one left in the cache.
const CACHED_SPEC_SERVER_KEY = Symbol.for('@rvoh/psychic-spec-helpers:cachedSpecServer')

/**
 * Boots `PsychicServer` for specs, or returns the server already booted in
 * this worker. `specRequest.init` and an `OpenapiSpecRequest`'s `init` call
 * it, so the specs a worker runs share one booted server.
 *
 * How many spec files share it depends on the Vitest `pool` and `isolate`
 * settings, which decide how long the worker's `globalThis` lasts:
 *
 * - Default isolation (`isolate: true`): every spec file runs in a new
 *   worker (a process, or a thread under `threads`), so the server boots
 *   once per spec file and serves every spec in it.
 * - `isolate: false` on the `forks` or `threads` pool: the server boots once
 *   per worker and serves every spec file that worker runs.
 * - The `vmForks` and `vmThreads` pools: each spec file gets a fresh
 *   `globalThis`, so the server boots once per spec file (on Vitest 4,
 *   unless a single worker runs every file).
 *
 * On Vitest 4, which is outside this package's `vitest` peer range
 * (`^5.0.0`), `isolate: false` runs a setup file listed under a path other
 * than its own, such as `./spec/unit/setup/hooks.js` for a `.ts` file, only
 * for a worker's first spec file, so the hooks it registers (a per-spec
 * database truncate, for example) do not run for the worker's later files
 * (vitest#11073, fixed in Vitest 5.0.0). There, list the setup file by its
 * real path.
 *
 * Calls that start before the first boot finishes each boot their own server.
 */
// eslint-disable-next-line
export default async function createPsychicServer(PsychicServer: any) {
  // eslint-disable-next-line
  const store = globalThis as Record<symbol, any>

  // eslint-disable-next-line
  if (store[CACHED_SPEC_SERVER_KEY]) return store[CACHED_SPEC_SERVER_KEY]

  // eslint-disable-next-line
  const server = new PsychicServer()
  // eslint-disable-next-line
  await server.boot()

  // eslint-disable-next-line
  store[CACHED_SPEC_SERVER_KEY] = server
  // eslint-disable-next-line
  return server
}

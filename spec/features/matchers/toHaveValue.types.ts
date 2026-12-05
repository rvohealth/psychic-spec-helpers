import { Page } from 'puppeteer'
import { expect, expectTypeOf } from 'vitest'
import '../../../src/index.js'
import { CustomMatcherResult } from '../../../src/feature/helpers/providePuppeteerViteMatchers.js'

// vitest's own type for expect(page): Assertion<Page> on vitest 4, Assertion<void, Page> on 5.
type PageAssertion = ReturnType<typeof expect<Page>>

// Compiled by build:test-app; never invoked at runtime.
export async function toHaveValueTypeExamples(page: Page) {
  await expect(page).toHaveValue('#place', 'Corner Cafe')
  await expect(page).toHaveValue('#place', /cafe/i, { timeout: 1000 })
  await expect(page).toNotHaveValue('#place', 'Diner')
  await expect(page).toNotHaveValue('#place', /diner/i, { timeout: 1000 })

  expectTypeOf<PageAssertion['toHaveValue']>().parameters.toEqualTypeOf<
    [cssSelector: string, expected: string | RegExp, opts?: { timeout?: number }]
  >()
  expectTypeOf<PageAssertion['toHaveValue']>().returns.toEqualTypeOf<Promise<CustomMatcherResult>>()
  expectTypeOf<PageAssertion['toNotHaveValue']>().parameters.toEqualTypeOf<
    [cssSelector: string, unexpected: string | RegExp, opts?: { timeout?: number }]
  >()
  expectTypeOf<PageAssertion['toNotHaveValue']>().returns.toEqualTypeOf<
    Promise<CustomMatcherResult>
  >()
}

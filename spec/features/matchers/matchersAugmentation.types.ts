import { Page } from 'puppeteer'
import { expect, expectTypeOf } from 'vitest'
import '../../../src/index.js'
import { CustomMatcherResult } from '../../../src/feature/helpers/providePuppeteerViteMatchers.js'

// Compiled by build:test-app; never invoked at runtime.
// src/index.ts adds the puppeteer matchers to vitest's Matchers. Every one of them
// is async, so a call types as the matcher's own Promise<CustomMatcherResult>.
export function matchersAugmentationTypeExamples(page: Page) {
  expectTypeOf(expect(page).toMatchTextContent('Hello')).toEqualTypeOf<
    Promise<CustomMatcherResult>
  >()
  expectTypeOf(expect(page).not.toMatchTextContent('Hello')).toEqualTypeOf<
    Promise<CustomMatcherResult>
  >()
  expectTypeOf(expect.soft(page).toClickButton('Save')).toEqualTypeOf<
    Promise<CustomMatcherResult>
  >()

  // @ts-expect-error A puppeteer matcher call is a Promise, not a bare CustomMatcherResult.
  expectTypeOf(expect(page).toMatchTextContent('Hello')).toEqualTypeOf<CustomMatcherResult>()
}

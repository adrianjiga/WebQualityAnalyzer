import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import type { AnalysisResult } from '../../src/index';
import { ORIGIN, serveFixtures } from './pages';

declare const WebQualityAnalyzer: {
  analyzePage(): AnalysisResult;
  resolveSelector(selector: string): Element | null;
};

test('the library bundle analyzes a page', async ({ page, browserName }) => {
  await serveFixtures(page.context());
  await page.goto(`${ORIGIN}/`);
  await page.addScriptTag({ path: resolve('dist', 'lib', 'wqa.js') });

  const result = await page.evaluate(() => WebQualityAnalyzer.analyzePage());
  expect(result.pageInfo.url).toBe(`${ORIGIN}/`);
  expect(result.categories.accessibility.issues.map((issue) => issue.ruleId)).toEqual([
    'image-alt',
    'link-name',
  ]);
  expect(result.categories.seo.issues.map((issue) => issue.ruleId)).toContain(
    'meta-description-missing'
  );

  const metrics = result.categories.performance.metrics ?? {};
  expect(metrics.requestCount).toBeGreaterThan(0);
  expect(metrics.ttfbMs).toBeGreaterThanOrEqual(0);
  expect('cls' in metrics).toBe(browserName === 'chromium');

  const selector = result.categories.accessibility.issues[1].selector ?? '';
  expect(selector).toBe('div#host >>> a');
  expect(
    await page.evaluate(
      (reported) => WebQualityAnalyzer.resolveSelector(reported)?.localName,
      selector
    )
  ).toBe('a');
});

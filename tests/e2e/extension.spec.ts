import { readFileSync } from 'node:fs';
import { expect, test } from './extension';
import { ORIGIN } from './pages';

test('analyzes a page and renders every category', async ({ context, openPopup }) => {
  const target = await context.newPage();
  await target.goto(`${ORIGIN}/`);
  const popup = await openPopup(target);

  await popup.click('#analyze-btn');
  await expect(popup.locator('#overview-tab .score-number')).toHaveText(/^\d+$/);
  await expect(popup.locator('#page-url')).toHaveText(`${ORIGIN}/`);
  await expect(popup.locator('#overview-tab .metric-card')).toHaveCount(3);

  await popup.click('[data-tab="accessibility"]');
  const issues = popup.locator('#accessibility-tab .issue-summary');
  await expect(issues).toHaveText([
    /Missing Alt Text: 1 images/,
    /Empty Links: 1 links/,
  ]);
  await issues.first().click();
  await expect(
    popup.locator('#accessibility-tab .issue-selector').first()
  ).toHaveText('img#far');

  await popup.click('[data-tab="seo"]');
  await expect(popup.locator('#seo-tab .score-number')).toBeVisible();
  await popup.click('[data-tab="performance"]');
  await expect(popup.locator('#performance-tab .measurement').first()).toBeVisible();
});

test('shows a reported element on the page, including one in a shadow root', async ({
  context,
  openPopup,
}) => {
  const target = await context.newPage();
  await target.goto(`${ORIGIN}/`);
  const popup = await openPopup(target);
  await popup.click('#analyze-btn');
  await popup.click('[data-tab="accessibility"]');
  for (const summary of await popup.locator('#accessibility-tab .issue-summary').all()) {
    await summary.click();
  }

  const buttons = popup.locator('#accessibility-tab .issue-locate');
  await expect(buttons).toHaveCount(2);
  await buttons.first().click();
  await expect(buttons.first()).toHaveText('Shown on page');
  expect(await target.evaluate(() => window.scrollY)).toBeGreaterThan(1000);
  expect(
    await target.evaluate(() => document.getElementById('far')?.style.outlineStyle)
  ).toBe('solid');

  await buttons.last().click();
  await expect(buttons.last()).toHaveText('Shown on page');
  expect(
    await target.evaluate(
      () =>
        document.getElementById('host')?.shadowRoot?.querySelector('a')?.style
          .outlineStyle
    )
  ).toBe('solid');
});

test('keeps a changed setting after the popup is reopened', async ({
  context,
  openPopup,
}) => {
  const target = await context.newPage();
  await target.goto(`${ORIGIN}/`);
  let popup = await openPopup(target);
  await popup.click('[data-tab="settings"]');
  const input = '#settings-tab input[type="number"]';
  const original = await popup.locator(input).first().inputValue();
  const changed = String(Number(original) + 1);
  await popup.locator(input).first().fill(changed);
  await popup.locator(input).first().blur();
  await popup.close();

  popup = await openPopup(target);
  await expect(popup.locator(input).first()).toHaveValue(changed);
});

test('exports the report as dated JSON', async ({ context, openPopup }) => {
  const target = await context.newPage();
  await target.goto(`${ORIGIN}/`);
  const popup = await openPopup(target);
  await popup.click('#analyze-btn');
  await expect(popup.locator('#export-btn')).toBeEnabled();

  const [download] = await Promise.all([
    popup.waitForEvent('download'),
    popup.click('#export-btn'),
  ]);
  expect(download.suggestedFilename()).toMatch(
    /^quality-analysis-\d{4}-\d{2}-\d{2}\.json$/
  );
  const report = JSON.parse(readFileSync(await download.path(), 'utf8'));
  expect(report.pageInfo.url).toBe(`${ORIGIN}/`);
  expect(typeof report.score).toBe('number');
  expect(Object.keys(report.categories).sort()).toEqual([
    'accessibility',
    'performance',
    'seo',
  ]);
  expect(typeof report.exportedAt).toBe('string');
});

test('leaves the loading state with an error on a restricted page', async ({
  context,
  openPopup,
}) => {
  const target = await context.newPage();
  await target.goto('chrome://version/');
  const popup = await openPopup(target);

  await popup.click('#analyze-btn');
  await expect(popup.locator('#overview-tab .error-title')).toBeVisible();
  await expect(popup.locator('#overview-tab .loading')).toHaveCount(0);
  await expect(popup.locator('#analyze-btn')).toBeEnabled();
});

test('restores the last analysis for the same page only', async ({
  context,
  openPopup,
}) => {
  const target = await context.newPage();
  await target.goto(`${ORIGIN}/`);
  let popup = await openPopup(target);
  await popup.click('#analyze-btn');
  await expect(popup.locator('#overview-tab .score-number')).toBeVisible();
  const score = await popup.locator('#overview-tab .score-number').textContent();
  await popup.close();

  popup = await openPopup(target);
  await expect(popup.locator('#page-restored-note')).toBeVisible();
  await expect(popup.locator('#overview-tab .score-number')).toHaveText(score ?? '');
  await popup.close();

  await target.goto(`${ORIGIN}/second`);
  popup = await openPopup(target);
  await expect(popup.locator('#settings-tab input[type="number"]').first()).not.toHaveValue('');
  await expect(popup.locator('#page-restored-note')).toHaveCount(0);
  await popup.click('#analyze-btn');
  await expect(popup.locator('#page-url')).toHaveText(`${ORIGIN}/second`);
  await popup.click('[data-tab="accessibility"]');
  await expect(popup.locator('#accessibility-tab .issue-summary')).toHaveText([
    /Form Accessibility: 1 form inputs/,
  ]);
});

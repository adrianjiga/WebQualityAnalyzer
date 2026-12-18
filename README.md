<p align="center">
  <img src="src/icons/icon-128.png" alt="" width="96" height="96">
</p>

<h1 align="center">Web Quality Analyzer</h1>

<p align="center">
  Audits a web page for accessibility, SEO and performance problems, and scores it from 0 to 100.
</p>

<p align="center">
  <a href="https://github.com/adrianjiga/WebQualityAnalyzer/actions/workflows/ci.yml"><img src="https://github.com/adrianjiga/WebQualityAnalyzer/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/adrianjiga/WebQualityAnalyzer/actions/workflows/tests.yml"><img src="https://github.com/adrianjiga/WebQualityAnalyzer/actions/workflows/tests.yml/badge.svg" alt="Tests"></a>
  <a href="https://github.com/adrianjiga/WebQualityAnalyzer/releases/latest"><img src="https://img.shields.io/github/v/release/adrianjiga/WebQualityAnalyzer" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/adrianjiga/WebQualityAnalyzer" alt="MIT license"></a>
</p>

<p align="center">
  <img src="docs/screenshots/popup-overview.png" alt="Popup overview: an overall score of 79 with a score and issue count for each category" width="400">
  <img src="docs/screenshots/popup-issue.png" alt="Accessibility tab: a missing alt text issue expanded to show each element's selector, HTML and a Show on page button" width="400">
</p>

One codebase, two ways to use it:

- **Browser extension** for Chrome and Firefox (Manifest V3): open the popup on any page and get a scored report. See [Install the extension](#install-the-extension).
- **Injectable library** (`dist/lib/wqa.js`): the same checks from Playwright, Cypress, a CI script or the browser console. See [Use as a library](#use-as-a-library).

The extension asks for no site access up front and collects no data. It runs only on the page you click Analyze on.

## Features

**What it checks**

- **Accessibility** — page language, alt text, form labels, empty links and buttons, heading order
- **SEO** — title and meta description length, H1, `noindex`, viewport, vague link text, canonical URL, Open Graph tags
- **Performance** — largest contentful paint, layout shift, server response time, page weight and request count as measured on the current load, plus oversized images, missing lazy-loading, external resources and inline styles
- **Web components and frames** — every check looks inside open shadow roots; accessibility checks also cover same-origin iframes

**What you get**

- **A score per category and overall**, with every deduction and threshold adjustable in the Settings tab
- **Every offending element** (the first 25 per issue) with its CSS selector and HTML snippet, and a **Show on page** button that scrolls to it and outlines it
- **The last analysis kept per tab**, so closing the popup does not lose it
- **JSON export** of the full report

## Install the extension

It is not on the stores yet, so build it and load it unpacked. You need Node.js 22.18 or later.

```bash
npm install
npm run build
```

- **Chrome:** open `chrome://extensions`, enable **Developer mode**, click **Load unpacked** and select `dist/chrome/`.
- **Firefox:** open `about:debugging` → **This Firefox**, click **Load Temporary Add-on...** and select `dist/firefox/manifest.json`.

Permissions: `activeTab` and `scripting` to read the tab you click Analyze on, and `storage` for your settings. There are no host permissions, no content scripts and no background script.

## Use as a library

```bash
npm i -D github:adrianjiga/WebQualityAnalyzer
```

```js
// Playwright
await page.addScriptTag({ path: require.resolve('webqualityanalyzer/wqa.js') });

const ruleIds = await page.evaluate(() => {
  const result = WebQualityAnalyzer.analyzePage();
  return WebQualityAnalyzer.collectIssues(result).map((issue) => issue.ruleId);
});
expect(ruleIds).not.toContain('image-alt');
```

Each issue has a stable `ruleId`, a count and the offending elements. The full reference is in [docs/library.md](docs/library.md): the API, every rule id, Cypress and ESM usage, settings overrides, and the performance measurements.

## Development

```bash
npm run dev           # watch mode (Chrome); dev:firefox for Firefox
npm test              # Jest unit tests
npm run test:e2e      # Playwright: the extension in Chromium, the library in Chromium and Firefox
npm run lint          # ESLint
npm run build:lib     # rebuild the committed library bundle in dist/lib/
npm run package       # zip both extensions for the stores → dist/packages/
```

- `npm run test:e2e` needs the browsers once: `npx playwright install chromium firefox`.
- `dist/lib/` is committed so the library installs without a build. After changing an analyzer, run `npm run build:lib` and commit the result; CI fails if it is stale.
- [AGENTS.md](AGENTS.md) covers the architecture, module layout, testing patterns and CI.
- This repository is one of six that behave as a single system; see the [cross-repo architecture notes](https://adrianjiga.github.io/qa/architecture).

## License

[MIT](LICENSE)

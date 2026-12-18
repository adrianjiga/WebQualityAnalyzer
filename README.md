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
  <img src="docs/screenshots/popup-overview.png" alt="Popup overview: an overall score of 79 with a score and issue count for each category" width="270">
  <img src="docs/screenshots/popup-issue.png" alt="Accessibility tab: a missing alt text issue expanded to show each element's selector, HTML and a Show on page button" width="270">
  <img src="docs/screenshots/popup-settings.png" alt="Settings tab: adjustable score deductions for the accessibility checks" width="270">
</p>

One codebase, two ways to use it:

- **Browser extension** for Chrome and Firefox (Manifest V3): open the popup on any page and get a scored report. See [Loading the extension](#loading-the-extension).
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

## Development setup

**Prerequisites:** Node.js 22.18 or later (or 24.11 or later), npm

```bash
npm install           # install dependencies
npm run build         # Chrome, Firefox, browser-global and ESM library bundles, and types
npm run build:chrome  # Chrome extension only     → dist/chrome/
npm run build:firefox # Firefox extension only    → dist/firefox/
npm run build:lib     # injectable library only   → dist/lib/ (bundle + .d.ts)
npm run package       # build both extensions and zip them → dist/packages/
npm run dev           # watch mode (Chrome)
npm run dev:firefox   # watch mode (Firefox)
npm run lint          # ESLint
npm test              # Jest test suite (with coverage)
npm run test:e2e      # Playwright: the built extension in Chromium, the library in Chromium and Firefox
```

`npm run test:e2e` needs the browsers once: `npx playwright install chromium firefox`. It opens the popup as a tab, so two things are still only checked by hand: clicking the toolbar button (the `activeTab` grant) and the extension loaded in Firefox. CI also validates the built manifests and expected extension/package outputs.

> **After changing anything under `src/content/analyzers/`, `src/content/analyze.ts`, `src/content/utils.ts`, `src/shared/settings.ts`, or `src/index.ts`, run `npm run build:lib` and commit the result.** `dist/lib/` is committed (see [Use as a library](#use-as-a-library)) and CI fails if it is stale.

## Loading the extension

### Chrome

1. Run `npm run build:chrome`
2. Open `chrome://extensions`
3. Enable **Developer mode**
4. Click **Load unpacked** and select `dist/chrome/`

### Firefox

1. Run `npm run build:firefox`
2. Open `about:debugging` → **This Firefox**
3. Click **Load Temporary Add-on...**
4. Select `dist/firefox/manifest.json`

### Packaging for the stores

`npm run package` builds both extensions and writes `dist/packages/webqualityanalyzer-<browser>-<version>.zip`, leaving out source maps. It needs the `zip` command. The version comes from the manifest.

Before submitting to addons.mozilla.org, replace the placeholder add-on id (`browser_specific_settings.gecko.id`) in `src/manifest.firefox.json`; it cannot be changed after the first upload. The Firefox manifest declares that the extension collects no data.

The icons in `src/icons/` are rendered from `icon.svg` at 16, 48 and 128 px.

## Use as a library

The analyzers touch nothing but `document` and `window.location` — no `browser.*`, no `chrome.*`, no extension lifecycle. The extension is one consumer of them, not their owner, so anything with a live page can run the same audit.

`npm run build:lib` produces the browser IIFE, an ESM module entry for package imports, and TypeScript declarations in `dist/lib/`:

- `wqa.js` — a self-contained IIFE that assigns `globalThis.WebQualityAnalyzer`
- `wqa.mjs` — an ES module with named exports matching the declarations and package root entry
- `*.d.ts` — type declarations, so a TypeScript consumer can type the result without depending on the bundle at runtime

### Install

```bash
npm i -D github:adrianjiga/WebQualityAnalyzer
```

The bundle is **committed to the repository**, so a git dependency works with no build step on install.

In a browser environment with a live DOM, the package root provides named ESM exports:

```js
import { analyzePage } from 'webqualityanalyzer';

const result = analyzePage();
```

For script injection without module loading, use the `webqualityanalyzer/wqa.js` IIFE entry shown below.

### Playwright

```js
await page.addScriptTag({ path: require.resolve('webqualityanalyzer/wqa.js') });

const result = await page.evaluate(() => WebQualityAnalyzer.analyzePage());
expect(result.categories.accessibility.issues).toEqual([]);
```

### Cypress

```js
cy.readFile('node_modules/webqualityanalyzer/dist/lib/wqa.js').then((src) => {
  cy.window().then((win) => {
    win.eval(src);
    const result = win.WebQualityAnalyzer.analyzePage();
    expect(result.categories.accessibility.issues).to.be.empty;
  });
});
```

### API

| Export | Description |
|---|---|
| `analyzePage(overrides?)` | Runs the enabled analyzers against the current page, returns an `AnalysisResult`. |
| `collectIssues(result)` | Flattens issues across all categories, tagging each with the category it came from. |
| `performQualityAnalysis(settings)` | Lower level — takes a complete `AnalyzerSettings` rather than a partial override. |
| `analyzeAccessibility` / `analyzeSEO` / `analyzePerformance` | Individual analyzers, each returning a `CategoryResult`. |
| `getCssSelector(el)` / `getHtmlSnippet(el)` | DOM helpers used to locate offending elements. |
| `DEFAULT_SETTINGS` | Every default threshold. |
| `resolveSelector(selector)` | Turns a reported selector back into the element, following ` >>> ` into shadow roots and same-origin frames. Returns `null` if it is gone. |
| `NESTED_SELECTOR_SEPARATOR` | The ` >>> ` that joins a shadow host or frame to the path inside it. |
| `MAX_ISSUE_ELEMENTS` | How many elements an issue lists (25). `count` always holds the full total. |

Each issue has a stable `ruleId`. Assert on that rather than on `type` or `message`, which are display text:

```js
const issues = WebQualityAnalyzer.collectIssues(WebQualityAnalyzer.analyzePage());

expect(issues.map((issue) => issue.ruleId)).not.toContain('image-alt');

const emptyLinks = issues.find((issue) => issue.ruleId === 'link-name');
// emptyLinks.count    -> total number of empty links
// emptyLinks.elements -> [{ selector, htmlSnippet }, ...] for the first 25
```

An element inside a shadow root or a same-origin iframe gets a selector made of two parts joined by `NESTED_SELECTOR_SEPARATOR` (` >>> `): the host or frame element, then the path inside it, for example `my-card#promo >>> div.media > img`. It is not a valid CSS selector on its own; pass it to `resolveSelector` to get the element back.

Not covered: closed shadow roots, cross-origin iframes, and (for SEO and performance) any iframe, since a framed document is a separate page.

| Category | Rule ids |
|---|---|
| Accessibility | `html-lang`, `image-alt`, `label`, `link-name`, `button-name`, `heading-order` |
| SEO | `title-missing`, `title-too-short`, `title-too-long`, `meta-description-missing`, `meta-description-too-short`, `meta-description-too-long`, `h1-missing`, `h1-multiple`, `noindex`, `viewport`, `link-text` |
| Performance | `largest-contentful-paint`, `layout-shift`, `time-to-first-byte`, `page-weight`, `request-count`, `image-oversized`, `image-size`, `lazy-loading`, `external-resources`, `inline-styles`, `external-links` |

The performance category also returns the raw measurements, whether or not they breach a threshold:

```js
const { metrics } = WebQualityAnalyzer.analyzePage().categories.performance;
// { lcpMs: 1240, cls: 0.02, ttfbMs: 180, transferKb: 912, requestCount: 47 }
```

They describe **the load that already happened** in that tab, so they vary with network, cache and device; treat them as a lab reading, not field data. A field is absent when the browser does not expose it: Firefox has no layout-shift entries, so `cls` and the `layout-shift` rule are skipped there. `transferKb` is a lower bound, because cached responses and cross-origin resources without `Timing-Allow-Origin` report zero bytes.

Every scoring threshold is data, not a constant, so a caller can tighten or relax the rules without forking the analyzers. Overrides merge **per category** over `DEFAULT_SETTINGS`:

```js
// accessibility only — SEO and performance report a score of 100 and no issues
const a11y = WebQualityAnalyzer.analyzePage({
  seo: { enabled: false },
  performance: { enabled: false },
});

// stricter alt-text penalty; every other accessibility threshold keeps its default
const strict = WebQualityAnalyzer.analyzePage({
  accessibility: { missingAltDeduction: 20 },
});
```

A **disabled category is reported with a score of 100 and no issues**, but is excluded from the overall average so turning off checks cannot increase the score. If all categories are disabled, the overall score is 100 because no checks ran; use the category enabled flags to distinguish that result from a fully audited page.

### Why the bundle is committed

Consumers depend on this repo as a git dependency, which has no publish step and no build-on-install, so the artifact has to be present in the tree.

A build output in git goes stale the moment someone edits an analyzer and forgets to rebuild — and it fails *silently*, because consumers keep asserting against the old logic. CI therefore rebuilds on every push and fails if anything in `dist/lib/` differs from the commit, including a newly emitted file that was never added.

The bundle is deliberately **not minified**. It is injected into a local page rather than fetched over a network, so bytes are the wrong thing to optimise; a minified bundle is a single line with no newlines, which makes every diff unreviewable and defeats git's delta compression. Readable output also keeps real function names in stack traces.

## Running tests

```bash
npm test                                   # run all tests
npm run test:watch                         # watch mode
npx jest tests/unit/content.core.test.ts  # single file
```

Coverage thresholds (all enforced): **80% statements, branches, functions, and lines**. Run `npm test -- --coverage` to see current coverage; `jest.config.ts` is the source of truth for the enforced thresholds.

## Architecture

> **Architecture** — this repository is one of six that behave as a single system.
> The [cross-repo architecture notes](https://adrianjiga.github.io/qa/architecture)
> cover the `data-cy` contract, the coordinated-deploy problem, and the known gaps.

Three Webpack bundles from one source tree — two extension contexts plus the library:

| Source | Bundle | Role |
|--------|--------|------|
| `src/content/content.ts` | `content.bundle.js` | Exposes the injected analyzer, delegates to `analyze.ts` |
| `src/popup/popup.ts` | `popup.bundle.js` | Popup UI — injects and runs the content script, renders results |
| `src/index.ts` | `dist/lib/wqa.js` | Library entry — the same analyzers, no extension dependency |
| `src/shared/browser.ts` | (imported by extension bundles) | Re-exports `webextension-polyfill` for unified `browser.*` API |

**Communication flow:** Popup → `browser.scripting.executeScript` injects `content.bundle.js`, then runs the analyzer it exposes → `AnalysisResult` returned as the injection result → Popup renders

`src/content/` is split into focused modules: `analyze.ts` (`performQualityAnalysis`), `types.ts` (interfaces), `utils.ts` (`getCssSelector`, `getHtmlSnippet`), and `analyzers/` (one file per category). `src/popup/` is split into `popup.ts`, `popup.css`, `utils.ts`, and `settings.ts` (storage load/save/reset). `src/shared/` holds `browser.ts`, `settings.ts` (shared types and defaults used by both popup and content bundles), and `injection.ts` (the bundle file name and global name the popup and content script agree on).

**`analyze.ts` is separate from `content.ts` on purpose.** `content.ts` assigns the injected analyzer to `globalThis` at module scope, so importing it fires that side effect. Keeping the analysis in its own module is what lets `src/index.ts` expose it to callers that have a DOM but no extension. `content.ts` re-exports `performQualityAnalysis`, so existing importers are unaffected.

Shared types (`AnalysisResult`, `CategoryResult`, `Issue`) are defined in `src/content/types.ts`, re-exported from `content.ts`, and consumed via `import type` in `popup.ts` — erased before bundling, zero runtime overhead.

### Browser manifests

| File | Target | Notes |
|------|--------|-------|
| `src/manifest.chrome.json` | Chrome | MV3 |
| `src/manifest.firefox.json` | Firefox | MV3, `browser_specific_settings.gecko` (min Firefox 109) |

Neither manifest declares a background script: the extension has nothing to do until the popup is opened.

Webpack selects the correct manifest via `--env browser=chrome|firefox` and writes the build to `dist/chrome/` or `dist/firefox/`.

The extension requests `activeTab` for user-invoked access to the current tab, `scripting` to inject the content script into that tab when **Analyze Page** is clicked, and `storage` for analyzer settings. It declares no `content_scripts` and no host permissions, so it runs nothing on a page until the user asks for an analysis. The `tabs` permission is omitted because `activeTab` already exposes the active tab's URL once the popup is opened.

## CI

| Workflow | Triggers | Steps |
|----------|----------|-------|
| CI | push (all branches), PR → main | lint, build, package consumer checks, extension output checks, verify committed library artifacts |
| Tests | push (all branches), PR → main | Jest with coverage |

The bundle check rebuilds `dist/lib/` and fails if anything differs from the commit — modified files *or* a newly emitted file that was never added — so a committed artifact can never silently drift from the source it was built from.

All GitHub Actions are pinned to commit SHAs. Dependabot keeps them up to date weekly.

# Using Web Quality Analyzer as a library

The analyzers touch nothing but `document` and `window.location` — no `browser.*`, no `chrome.*`, no extension lifecycle. The extension is one consumer of them, not their owner, so anything with a live page can run the same audit.

`npm run build:lib` produces the browser IIFE, an ESM module entry for package imports, and TypeScript declarations in `dist/lib/`:

- `wqa.js` — a self-contained IIFE that assigns `globalThis.WebQualityAnalyzer`
- `wqa.mjs` — an ES module with named exports matching the declarations and package root entry
- `*.d.ts` — type declarations, so a TypeScript consumer can type the result without depending on the bundle at runtime

## Install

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

## Playwright

```js
await page.addScriptTag({ path: require.resolve('webqualityanalyzer/wqa.js') });

const result = await page.evaluate(() => WebQualityAnalyzer.analyzePage());
expect(result.categories.accessibility.issues).toEqual([]);
```

## Cypress

```js
cy.readFile('node_modules/webqualityanalyzer/dist/lib/wqa.js').then((src) => {
  cy.window().then((win) => {
    win.eval(src);
    const result = win.WebQualityAnalyzer.analyzePage();
    expect(result.categories.accessibility.issues).to.be.empty;
  });
});
```

## API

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

## Rule ids

Each issue has a stable `ruleId`. Assert on that rather than on `type` or `message`, which are display text:

```js
const issues = WebQualityAnalyzer.collectIssues(WebQualityAnalyzer.analyzePage());

expect(issues.map((issue) => issue.ruleId)).not.toContain('image-alt');

const emptyLinks = issues.find((issue) => issue.ruleId === 'link-name');
// emptyLinks.count    -> total number of empty links
// emptyLinks.elements -> [{ selector, htmlSnippet }, ...] for the first 25
```

| Category | Rule ids |
|---|---|
| Accessibility | `html-lang`, `image-alt`, `label`, `link-name`, `button-name`, `heading-order` |
| SEO | `title-missing`, `title-too-short`, `title-too-long`, `meta-description-missing`, `meta-description-too-short`, `meta-description-too-long`, `h1-missing`, `h1-multiple`, `noindex`, `viewport`, `link-text` |
| Performance | `largest-contentful-paint`, `layout-shift`, `time-to-first-byte`, `page-weight`, `request-count`, `image-oversized`, `image-size`, `lazy-loading`, `external-resources`, `inline-styles`, `external-links` |

## Shadow DOM and iframes

An element inside a shadow root or a same-origin iframe gets a selector made of two parts joined by `NESTED_SELECTOR_SEPARATOR` (` >>> `): the host or frame element, then the path inside it, for example `my-card#promo >>> div.media > img`. It is not a valid CSS selector on its own; pass it to `resolveSelector` to get the element back.

Not covered: closed shadow roots, cross-origin iframes, and (for SEO and performance) any iframe, since a framed document is a separate page.

## Performance measurements

The performance category also returns the raw measurements, whether or not they breach a threshold:

```js
const { metrics } = WebQualityAnalyzer.analyzePage().categories.performance;
// { lcpMs: 1240, cls: 0.02, ttfbMs: 180, transferKb: 912, requestCount: 47 }
```

They describe **the load that already happened** in that tab, so they vary with network, cache and device; treat them as a lab reading, not field data. A field is absent when the browser does not expose it: Firefox has no layout-shift entries, so `cls` and the `layout-shift` rule are skipped there. `transferKb` is a lower bound, because cached responses and cross-origin resources without `Timing-Allow-Origin` report zero bytes.

## Settings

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

## Why the bundle is committed

Consumers depend on this repo as a git dependency, which has no publish step and no build-on-install, so the artifact has to be present in the tree.

A build output in git goes stale the moment someone edits an analyzer and forgets to rebuild — and it fails *silently*, because consumers keep asserting against the old logic. CI therefore rebuilds on every push and fails if anything in `dist/lib/` differs from the commit, including a newly emitted file that was never added.

The bundle is deliberately **not minified**. It is injected into a local page rather than fetched over a network, so bytes are the wrong thing to optimise; a minified bundle is a single line with no newlines, which makes every diff unreviewable and defeats git's delta compression. Readable output also keeps real function names in stack traces.

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## IMPORTANT

Always ignore files in the .gitignore file unless specifically asked to read them.

## Commands

```bash
npm run build          # All bundles: Chrome, Firefox, and the library
npm run build:chrome   # Chrome only      → dist/chrome/
npm run build:firefox  # Firefox only     → dist/firefox/
npm run build:lib      # Library only     → dist/lib/ (webpack bundle + tsc .d.ts)
npm run build:types    # Declarations only (tsconfig.lib.json)
npm run package        # Build both extensions and zip them → dist/packages/
npm run dev            # Watch mode (Chrome)
npm run dev:firefox    # Watch mode (Firefox)
npm test               # Run Jest test suite
npm run test:watch     # Jest in watch mode
npm run test:e2e       # Build Chrome, then Playwright (needs `npx playwright install chromium firefox` once)
npm run lint           # ESLint on src/ and tests/
```

To run a single test file:

```bash
npx jest tests/unit/content.core.test.ts
```

## Architecture

WebQualityAnalyzer ships **two products from one source tree**: a Chrome and Firefox Manifest V3 browser extension (two execution contexts: the popup and the injected content script) and an injectable library. Each is a separate Webpack bundle:

| Script                         | Bundle                 | Role                                                         |
| ------------------------------ | ---------------------- | ------------------------------------------------------------ |
| `src/content/content.ts`       | `content.bundle.js`    | Content script — exposes the injected analyzer, delegates to `analyze.ts` |
| `src/index.ts`                 | `dist/lib/wqa.js`, `dist/lib/wqa.mjs` | Library IIFE global and named-export ESM entries |
| `src/popup/popup.ts`           | `popup.bundle.js`      | Popup UI — injects and runs the content script, renders results |
| `src/shared/browser.ts`        | (extension bundles)    | Re-exports `webextension-polyfill` as `browser.*`. **Not in the library bundle** |
| `src/shared/settings.ts`       | (imported by all)      | `AnalyzerSettings` interfaces, `DEFAULT_SETTINGS`, `STORAGE_KEY` |

### Content module layout

`src/content/` is split into focused modules:

- `content.ts` — thin orchestrator: validates settings, exposes `analyzeWithSettings` on `globalThis[ANALYZER_GLOBAL]`, delegates to `analyze.ts`, re-exports types
- `analyze.ts` — `performQualityAnalysis`: runs the enabled analyzers and folds the scores. **Deliberately separate from `content.ts`**, which assigns the injected analyzer to `globalThis` at module scope — importing that outside the extension fires the side effect. Keeping the analysis here is what lets `src/index.ts` expose it to any caller with a DOM
- `highlight.ts` — `highlightElement(selector)`: resolves a reported selector with `resolveSelector`, scrolls to the element and outlines it for 2.5 s, then restores its inline style. Extension-only; not exported from the library
- `types.ts` — `AnalysisResult`, `CategoryResult`, `Issue` interface definitions
- `utils.ts` — DOM helpers used by analyzers: `getCssSelector`, `getHtmlSnippet`, `escapeCssIdentifier`, `isRendered`, `isAriaHidden`, `styleOf`, `describeElements`, and the nested-content pair `createScope` / `queryAll`
- `analyzers/accessibility.ts` — document language, missing alt text (images and image inputs), unlabelled inputs, empty links and buttons, heading hierarchy
- `analyzers/seo.ts` — title length, meta description, H1, `noindex`, viewport, non-descriptive link text, canonical, Open Graph
- `metrics.ts` — `readPageMetrics` (server response, transferred bytes, request count, largest contentful paint, layout shift) and `cumulativeLayoutShift`. Reads only what already happened: Navigation and Resource Timing via `performance.getEntriesByType`, and buffered `largest-contentful-paint` / `layout-shift` entries via `observe({ buffered: true })` followed by a **synchronous `takeRecords()`**. That is what keeps `analyzePage` synchronous; verified in Chromium and Firefox. Entry types missing from `PerformanceObserver.supportedEntryTypes` are skipped (Firefox has no `layout-shift`), and the matching check is not run rather than reported as passing
- `analyzers/performance.ts` — measured checks from `metrics.ts` (largest paint, layout shift, server response, page weight, request count), images larger than displayed, oversized images, lazy-loading, external resources, inline styles

**Analyzers never call `document.querySelectorAll` for page content.** They build a scope once with `createScope(includeFrames)` and query it with `queryAll(scope, selector)`, which also returns elements inside open shadow roots (and, when `includeFrames` is true, same-origin iframes) in tree order. With nothing nested the scope is `{ elements: null }` and `queryAll` falls through to `document.querySelectorAll`, so ordinary pages pay nothing. Accessibility passes `true`; SEO and performance pass nothing, because a framed document is a separate page for those purposes. `<head>` lookups (meta tags, canonical) stay on `document`.

For an element inside a shadow root or frame, `getCssSelector` returns `<host selector> >>> <inner selector>` (`NESTED_SELECTOR_SEPARATOR`). Helpers that look outside the element must respect the boundary: use `el.getRootNode()` for id lookups, `styleOf(el)` rather than the global `getComputedStyle`, and `isAriaHidden(el)` rather than `closest`. A link or button's name is computed over the flattened tree, so content assigned to a `<slot>` counts.

### Popup module layout

`src/popup/` is split into:

- `popup.ts` — UI logic: tab switching, result rendering, expandable issue panels, settings UI wiring (`initSettings`, `populateSettingsUI`, `collectSettings`, `attachSettingsListeners`)
- `popup.css` — all popup styles (no inline CSS). **Every colour is a custom property on `:root`**; rules never use a hex value. Solid colour is reserved for the primary button. A score is passed to CSS as `--score` on `.score-card` and `.metric-count` (from `getScoreColor`: green from 90, amber from 60, red below), which colour the number, the card's top edge and the tinted pill
- `utils.ts` — `el(tag, attrs, ...children)`, `getScoreColor`, `exportResults`. **The popup never assigns `innerHTML`**: results are built with `el` and placed with `replaceChildren`, so page-derived text (selectors, snippets, messages) is only ever a text node or attribute value. Mozilla's add-on linter flags `innerHTML` assignments
- `lastResult.ts` — `saveLastResult` / `loadLastResult` keep the last analysis per tab in `browser.storage.session` (the 20 most recent), keyed by tab id and matched on URL. Does nothing where `storage.session` is missing (Firefox before 115)
- `settings.ts` — `loadSettings`, `saveSettings`, `resetSettings` using `browser.storage.local`; deep-merges stored values with `DEFAULT_SETTINGS` on load to handle schema evolution

### Shared module layout

`src/shared/` is imported by both the popup and content bundles:

- `browser.ts` — re-exports `webextension-polyfill` as `browser.*`
- `settings.ts` — analyzer settings interfaces, frozen `DEFAULT_SETTINGS`, numeric `SETTING_LIMITS`, and `STORAGE_KEY`. Every score deduction is a setting; analyzers contain no numeric deductions.

**Adding a setting** takes three edits: the interface, `DEFAULT_SETTINGS` and `SETTING_LIMITS` in `src/shared/settings.ts`; the analyzer that reads it; and an `<input type="number" id="settings-<a11y|seo|perf>-<key>">` with matching `min`/`max` in `src/popup.html`. `populateSettingsUI`, `collectSettings` and the `setupPopupDOM` fixture iterate `SETTING_LIMITS`, so they need no change. `settings.deductions.test.ts` fails if the limits or the popup input are missing.
- `injection.ts` — `CONTENT_SCRIPT_FILE`, `ANALYZER_GLOBAL`, and the `InjectedAnalyzer` interface (`analyze`, `highlight`) shared by the popup and the content script

### Communication Flow

Popup → `browser.scripting.executeScript({ files: ['content.bundle.js'] })` → second `executeScript({ func, args: [ANALYZER_GLOBAL, settings] })` calls `globalThis[ANALYZER_GLOBAL].analyze(settings)` in the page → `AnalysisResult` comes back as the injection result → Popup renders

"Show on page" uses the same two-step injection, calling `globalThis[ANALYZER_GLOBAL].highlight(selector)`. After a successful analysis the popup stores the result with `saveLastResult`; on open, `restoreLastResult` shows it again if the active tab's id and URL still match.

The popup reads settings from `browser.storage.local` (in parallel with the first injection) and passes them as the function argument. The content script validates settings at runtime, uses defaults for missing or malformed settings, and discards settings after each analysis.

There is no background script: nothing runs until the popup is opened, so neither manifest has a `background` key. There is no manifest `content_scripts` entry: `activeTab` + `scripting` inject on demand, so the extension never runs on a page the user has not clicked Analyze on. There is deliberately **no message listener**: a persistent listener outlives an extension reload in Chrome, and any "already registered" guard flag on `globalThis` can be faked by a page element whose `id` matches (named element access works in the isolated world too). Every click re-injects the bundle, which overwrites the global with a real own property that a named element cannot shadow. The injected `func` is serialized without its module, so it must not reference imports — the global's name is passed in `args`. `tests/extension-build-smoke.mjs` fails if either manifest regains `content_scripts` or `host_permissions`, declares a background script, lacks an icon size, or if the Firefox manifest drops its `data_collection_permissions` declaration.

### Key Interfaces (defined in `src/content/types.ts`, re-exported from `src/content/content.ts`)

```typescript
export interface AnalysisResult {
  score: number; // 0–100 average across enabled categories
  pageInfo: {
    url: string;
    title: string;
    timestamp: string; // ISO 8601
  };
  categories: {
    accessibility: CategoryResult;
    seo: CategoryResult;
    performance: CategoryResult;
  };
}

export interface CategoryResult {
  score: number; // 0–100
  issues: Issue[];
  suggestions: string[];
  metrics?: PageMetrics; // performance only; absent when nothing could be measured
}

export interface PageMetrics { // every field optional: present only if the browser exposes it
  ttfbMs?: number;
  lcpMs?: number;
  cls?: number;
  transferKb?: number;
  requestCount?: number;
}

export interface Issue {
  ruleId: string; // stable identifier, e.g. 'image-alt', 'title-too-short'
  type: string; // display name, e.g. 'Missing Alt Text', 'Page Title'
  message: string;
  severity: 'high' | 'medium' | 'low';
  count?: number;            // total offending elements
  elements?: IssueElement[]; // first MAX_ISSUE_ELEMENTS (25) of them
  selector?: string;         // elements[0].selector
  htmlSnippet?: string;      // elements[0].htmlSnippet
}

export interface IssueElement {
  selector: string;    // CSS path built by getCssSelector()
  htmlSnippet: string; // outer HTML snippet built by getHtmlSnippet()
}
```

`ruleId` is the contract for consumers: assert on it, not on `type` or `message`, which are display text and may be reworded. Renaming a `ruleId` is a breaking change; `tests/unit/issue.elements.test.ts` pins the full list. Element-level issues are built with `describeElements(elements)` from `utils.ts`, which fills `count`, `elements`, `selector` and `htmlSnippet` together; page-level issues (title, viewport, `noindex`, …) carry none of them.

Other bundles consume them with zero runtime cost via `import type { AnalysisResult, CategoryResult } from '../content/content'` — types are erased before bundling.

### Library entry point (`src/index.ts`)

The analyzers depend on nothing but `document` and `window.location`, so the extension is one consumer of them rather than their owner. `src/index.ts` exposes them to anything else with a DOM — a browser test, a CI script, or a console session.

Public surface: `analyzePage(overrides?)`, `collectIssues(result)`, `performQualityAnalysis(settings)`, the three analyzers, `getCssSelector`/`getHtmlSnippet`, `MAX_ISSUE_ELEMENTS`, `DEFAULT_SETTINGS`, and all types.

- `analyzePage` merges a **partial** override per category over `DEFAULT_SETTINGS`, so `{ seo: { enabled: false } }` disables SEO without disturbing any other threshold. It must not mutate `DEFAULT_SETTINGS` — there is a test pinning that.
- A **disabled category is reported as 100 with no issues**, but is excluded from the overall average. If all categories are disabled, the overall score is 100; consumers should check whether categories were enabled before interpreting that score.

The package root resolves to the named-export ESM bundle `dist/lib/wqa.mjs`; `dist/lib/wqa.js` remains the browser IIFE global for script injection.

**When adding an export, update `tsconfig.lib.json`'s `include` if it pulls in a new directory**, or the declaration build will not cover it. `src/content/content.ts` is explicitly excluded there — it would drag `webextension-polyfill` into the library's type graph.

### Build Output

Webpack accepts `--env browser=chrome|firefox` and outputs to `dist/<browser>/`. The correct manifest (`src/manifest.chrome.json` or `src/manifest.firefox.json`) and `src/popup.html` are copied alongside the bundles, with the PNG icons from `src/icons/` (rendered from `icon.svg`; both manifests reference 16, 48 and 128 px). `--env lib` builds the IIFE; `--env esmLib` builds the ESM package entry. `npm run build:lib` runs both builds and generates declarations.

- `dist/chrome/` — load via `chrome://extensions` → Load unpacked
- `dist/firefox/` — load via `about:debugging` → Load Temporary Add-on → select `manifest.json`
- `dist/packages/` — store uploads from `npm run package` (`scripts/package.mjs`, needs the `zip` command; source maps left out). The Firefox add-on id (`browser_specific_settings.gecko.id` in `src/manifest.firefox.json`) is still a placeholder and must be replaced before the first upload to addons.mozilla.org; it cannot be changed afterwards
- `dist/lib/` — **committed to git.** `wqa.js` IIFE, `wqa.mjs` ESM, and `.d.ts` files

`dist/lib/` is the only build output in version control. Consumers install it as a git dependency (`npm i -D github:adrianjiga/WebQualityAnalyzer`), which has no publish step and no build-on-install, so the artifact has to be present in the tree. `.gitignore` uses `dist/*` + `!dist/lib/` — note that a bare `!dist/lib/wqa.js` under a `dist` rule does nothing, because **git will not descend into an ignored directory** to find a negated file.

The library bundle is **not minified** (`mode: 'none'`). It is injected into a local page, never fetched over a network, so bytes are the wrong target; minified output is a single line with no newlines, which makes every diff unreviewable, defeats git's delta compression on a file that is rebuilt constantly, and strips real function names from stack traces.

**After changing any analyzer, `analyze.ts`, `utils.ts`, `shared/settings.ts`, or `index.ts`: run `npm run build:lib` and commit `dist/lib/`.** CI fails otherwise.

### Browser API

All extension API calls use `browser.*` imported from `src/shared/browser.ts`, which re-exports `webextension-polyfill`. This provides a unified Promise-based API across Chrome and Firefox — no `chrome.*` calls appear in source files directly.

`content.ts` does not use `browser.*` at all, so the content bundle does not include `webextension-polyfill`.

## Code Quality

- **TypeScript strict mode** is on — `noImplicitReturns`, `noUnusedLocals`, explicit return types preferred
- **ESLint rules**: `prefer-const`, `no-var`, `@typescript-eslint/no-unused-vars` all set to `error`
- **Prettier**: single quotes, 2-space indent, trailing commas (ES5), 80-char print width
- **Jest coverage threshold**: 80% across branches, functions, lines, and statements

## CI

| Workflow | File                                          | Triggers                       | Steps                                          |
| -------- | --------------------------------------------- | ------------------------------ | ---------------------------------------------- |
| CI       | `.github/workflows/ci.yml`                    | push (all branches), PR → main | lint, build, package consumer checks, extension output checks, verify committed `dist/lib/` |
| Tests    | `.github/workflows/tests.yml`                 | push (all branches), PR → main | `test`: Jest with coverage. `e2e`: install Chromium and Firefox, `npm run test:e2e` |
| Artifact sync | `.github/workflows/dependabot-artifacts.yml` | failed CI on a `dependabot/**` PR | rebuild `dist/lib/`, commit and push it to the PR branch |

The `dist/lib/` check rebuilds and fails on any difference from the commit. It tests **two** conditions — `git diff` for modified files, and `git ls-files --others` for a newly emitted file that was never added, which `git diff` alone would not catch. A stale committed artifact fails silently otherwise, because consumers keep asserting against the old logic.

Dependabot cannot run builds, so a dependency bump that changes webpack's generated output fails that check. The artifact sync workflow rebuilds and pushes `dist/lib/` to the PR branch, which reruns CI. It needs the `ARTIFACT_SYNC_TOKEN` repository secret (a classic PAT with `repo` scope, or `public_repo` for this public repo): pushes made with the built-in `GITHUB_TOKEN` do not trigger a new workflow run. Without the secret the workflow skips with a warning.

Actions are pinned to commit SHAs for supply-chain security. Dependabot is configured to keep them up to date weekly.

## Testing

### Test files

| File                                       | What it covers                                                                                                      |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `tests/unit/content.core.test.ts`          | `performQualityAnalysis`, injected analyzer global, `getCssSelector`, `getHtmlSnippet`                                                                                                |
| `tests/unit/index.test.ts`                 | Library entry — `analyzePage` (defaults, per-category disable, partial-override merge, no `DEFAULT_SETTINGS` mutation) and `collectIssues` (category tagging, empty for a clean page) |
| `tests/unit/content.accessibility.test.ts` | `analyzeAccessibility` — all accessibility checks                                                                   |
| `tests/unit/content.seo.test.ts`           | `analyzeSEO` — all SEO checks                                                                                       |
| `tests/unit/content.performance.test.ts`   | `analyzePerformance` — all performance checks                                                                       |
| `tests/unit/content.highlight.test.ts`     | `resolveSelector` (plain, shadow root, frame, missing, invalid) and `highlightElement`, including the injected global's `highlight` |
| `tests/unit/popup.locate.test.ts`          | Last-result storage (tab and URL match, 20-entry cap, missing `storage.session`), `restoreLastResult`, and the "Show on page" button and `locateElement` |
| `tests/unit/popup.actions.test.ts`         | `runAnalysis`, `exportResults`, `switchTab`                                                                         |
| `tests/unit/popup.display.test.ts`         | `displayResults`, `displayCategoryContent`, `showLoadingState`, `showError`, expandable issue panels                |
| `tests/unit/popup.ui.test.ts`              | `updatePageInfo`, `getScoreColor`, score color thresholds                                                           |
| `tests/unit/settings.storage.test.ts`      | `loadSettings`, `saveSettings`, `resetSettings` — empty storage → defaults, partial merge, save, reset             |
| `tests/unit/content.nested.test.ts`        | `createScope`/`queryAll`, nested selectors, and every analyzer against shadow roots, slotted content and same-origin iframes |
| `tests/unit/content.metrics.test.ts`       | `readPageMetrics`, `cumulativeLayoutShift` session windows, each measured check and its thresholds, images larger than displayed, and the popup measurements card |
| `tests/unit/issue.elements.test.ts`        | The full list of `ruleId`s, `count`/`elements` on element-level issues, the `MAX_ISSUE_ELEMENTS` cap, and the popup's per-element rows and "Showing N of M" note |
| `tests/unit/settings.deductions.test.ts`   | Every deduction setting changes the score; every numeric setting has limits and a labelled popup input with matching bounds; stored settings that predate a setting load with its default |
| `tests/unit/settings.ui.test.ts`           | `populateSettingsUI`, `collectSettings`, `attachSettingsListeners` — populate, collect, auto-save on change, toggle disabled state, stopPropagation on toggle click, reset button |
| `tests/helpers/helpers.ts`                 | Shared DOM helpers for content tests: `appendImg`, `appendInput`, `appendHeading`, `appendMeta`, `appendViewport`, `appendLink`, `appendH1`, `addImageWithDimensions`, `appendImgs`, `appendSpansWithStyle`, `appendExternalScripts`, `appendExternalLinks`, `appendExternalAnchors`, `placeImagesAt` |
| `tests/helpers/popup.ts`                   | Shared popup fixtures: `buildCategory`, `buildResult`, `setupPopupDOM` (includes all settings DOM elements)         |

The enforced coverage threshold is 80% for statements, branches, functions, and lines; run `npm test -- --coverage` for current measurements. `jest.config.ts` is the source of truth.

### Browser tests (`tests/e2e/`, Playwright)

Jest ignores this directory (`testPathIgnorePatterns`); `npm run test:e2e` runs it. `playwright.config.ts` defines three projects: `extension` (Chromium) and `library-chromium` / `library-firefox`.

- `pages.ts` — fixture pages served at `https://fixture.test` through `context.route`; no network or server
- `extension.ts` — the `test` fixture. Copies `dist/chrome/` to a temp directory, adds a generated `key` (which fixes the extension id), `host_permissions` and `tabs`, and launches Chromium with it. `openPopup(target)` opens `popup.html` as a tab and replaces `chrome.tabs.query` so the popup sees `target` as the active tab
- `extension.spec.ts` — analyze, show on page, settings persistence, export, restricted page, restore
- `library.spec.ts` — `dist/lib/wqa.js` in both browsers, including the missing `cls` in Firefox

Playwright cannot click the toolbar button, so the popup runs as a tab and the real `activeTab` grant is not exercised; that and the extension loaded in Firefox are only checked by hand. **ts-loader type-checks everything in `tsconfig.json`, including `tests/e2e/`**, so a type error there fails the extension build.

### Setup

`webextension-polyfill` is intercepted in tests via `moduleNameMapper` in `jest.config.ts`, which redirects it to `tests/__mocks__/webextension-polyfill.ts`. That stub re-exports the global `chrome` mock, so `browser.*` calls in source files resolve to the same `jest.fn()` stubs.

Chrome extension APIs (`chrome.*`) are mocked globally in `tests/setup.ts` (loaded via `setupFilesAfterEnv`). All `chrome.runtime`, `chrome.tabs`, `chrome.storage.local` and `chrome.storage.session` methods are `jest.fn()` so any module that calls them at import time won't throw in jsdom.

### Key patterns

- **Injected analysis in popup tests**: `chrome.scripting.executeScript` is called twice per analysis — once with `files`, once with `func`. `popup.actions.test.ts` routes the `func` call through a queue (`mockAnalysisResponse` / `mockAnalysisRejection`) and resolves the `files` call with `[]`.
- **Settings storage in tests**: `chrome.storage.local.get` must be mocked with `.mockResolvedValue({})` in `beforeEach` for any test that triggers `loadSettings()` (including `runAnalysis` tests). `jest.clearAllMocks()` wipes return values, so set the mock after clearing.
- **Settings UI auto-save**: number inputs fire `saveSettings` on the `change` event; toggle checkboxes fire it on `change` too (plus update the `.disabled` class on the section body). The reset button is async — flush with `await new Promise(resolve => setTimeout(resolve, 0))` to wait for the full chain before asserting.
- **"Perfect Score!" condition**: `displayCategoryContent` shows it only when `issues.length === 0 && suggestions.length === 0`. Every suggestion is tied to a detected condition — no analyzer emits advice unconditionally — so all three category tabs can reach this state.
- **popup.css import**: `popup.ts` imports `./popup.css`; tests mock CSS modules via `moduleNameMapper` in `jest.config.ts` pointing to `tests/__mocks__/style.mock.ts`.
- **DOM helpers**: all reusable DOM-construction functions live in `tests/helpers/helpers.ts`; popup fixtures (`buildCategory`, `buildResult`, `setupPopupDOM`) live in `tests/helpers/popup.ts`. Import from there rather than defining locally.
- **DOM safety in tests**: use `document.createElement` and `appendChild` when constructing test DOM nodes; use `element.replaceChildren()` to clear fixtures.
- **Baseline test page**: `tests/setup.ts` sets `<html lang="en">` before every test, and SEO tests append a viewport meta tag in `beforeEach`, so a page with no other content still scores 100. Remove them explicitly to test the Document Language and Viewport checks.
- **Performance timeline in tests**: jsdom has no `performance.getEntriesByType` data and no `PerformanceObserver`, so the measured checks do nothing unless a test installs fakes. `content.metrics.test.ts` has a `mockTimeline(timeline, observable)` helper that stubs both and restores them in `afterEach`.
- **Integer settings**: the popup truncates every numeric setting to an integer, so `layoutShiftThreshold` is stored as CLS × 100 (default `10` means 0.1).
- **jsdom quirks**:
  - An SVG `<title>` computes to `display: none` (the HTML `title` rule matches it), so a link named only by an SVG title looks empty in jsdom but not in a browser.
  - There is no layout: every `getBoundingClientRect()` is zero, so all images count as inside the first viewport. Use `placeImagesAt(top)` to put them below the fold for the lazy-loading check.
  - `Element.checkVisibility` is not implemented, so `isRendered` takes its `getComputedStyle` fallback; mock `checkVisibility` on the element to cover the browser path.
  - The selector engine does not resolve hex escapes (`#\31 st`), so assert those selectors as strings rather than through `querySelector`.
  - Any head manipulation (`appendChild`, `replaceChildren`) resets `document.title` — always set `document.title` _after_ modifying head children.
  - `img.naturalWidth` / `img.naturalHeight` are always `0` — use `Object.defineProperty` with a getter to simulate large images.
  - `Blob.prototype.text()` is not implemented — spy on `JSON.stringify` to inspect data passed to the Blob constructor.
  - `URL.createObjectURL` / `URL.revokeObjectURL` are not implemented — mock both on `global.URL` before testing `exportResults`.
  - `element.style.background` is normalized to `rgb()` — use `element.getAttribute('style')` to assert raw hex values set via inline styles.

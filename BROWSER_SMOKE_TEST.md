# Browser Extension Smoke Test

`npm run test:e2e` runs the Chrome checks below in a real Chromium with the built extension loaded, and runs the library bundle in Chromium and Firefox. CI runs it on every push.

What it cannot cover is listed under [Manual checks](#manual-checks). Run those before a release.

## Automated (`tests/e2e/`)

- Analyze a normal HTTPS page: the report URL matches the page, the score and all three category panels render, and issue details expand.
- "Show on page" scrolls to and outlines the reported element, including one inside a shadow root.
- A changed setting persists after the popup is closed and reopened.
- Export downloads a dated JSON file containing the page URL, score, categories, and `exportedAt`.
- A restricted page (`chrome://version`) leaves the loading state and shows an error.
- Reopening the popup on the same page restores the last analysis; after navigating, nothing is restored and the next report is for the new page.
- The library bundle (`dist/lib/wqa.js`) analyzes a page in Chromium and Firefox, and Firefox reports no layout-shift value.

The automated run loads a copy of `dist/chrome/` with `host_permissions` and `tabs` added, and opens the popup as a tab pointed at the page under test. Playwright cannot click the toolbar button, so the real `activeTab` grant is never exercised.

## Manual checks

### Chrome

- [ ] Open `chrome://extensions`, enable Developer mode, and load `dist/chrome/` unpacked.
- [ ] Click the toolbar button on a normal HTTPS page and analyze it. This is the only check of the `activeTab` grant.
- [ ] Confirm the toolbar icon and the popup layout look right.

### Firefox

- [ ] Run `npm run build:firefox`, open `about:debugging` → **This Firefox**, and load `dist/firefox/manifest.json` as a temporary add-on.
- [ ] Analyze a normal page; confirm the score and all three category panels render and issue details expand.
- [ ] Use "Show on page" on a reported element.
- [ ] Change a setting, close and reopen the popup, and confirm the setting persists.
- [ ] Reopen the popup on the analyzed page and confirm the last analysis is restored.
- [ ] Export a report and confirm the JSON file downloads.
- [ ] Try `about:config` and confirm the popup leaves the loading state with a clear error.

## Record results

Record browser version, operating system, date, pass/fail for each manual check, and any console or extension errors.

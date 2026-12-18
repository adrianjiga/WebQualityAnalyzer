// Popup script for WebQualityAnalyzer extension
import './popup.css';
import type {
  AnalysisResult,
  CategoryResult,
  Issue,
  PageMetrics,
} from '../content/content';
import { browser } from '../shared/browser';
import { escapeHtml, getScoreColor, exportResults } from './utils';
import { loadSettings, saveSettings, resetSettings } from './settings';
import { loadLastResult, saveLastResult } from './lastResult';
import { AnalyzerSettings, DEFAULT_SETTINGS, SETTING_LIMITS } from '../shared/settings';
import {
  ANALYZER_GLOBAL,
  CONTENT_SCRIPT_FILE,
  InjectedAnalyzer,
} from '../shared/injection';


let currentAnalysis: AnalysisResult | null = null;
const settingsListenersAttached = new WeakSet<EventTarget>();

export function initializePopup(): void {
  const analyzeButton = document.getElementById(
    'analyze-btn'
  ) as HTMLButtonElement;
  const exportButton = document.getElementById(
    'export-btn'
  ) as HTMLButtonElement;
  if (!analyzeButton || !exportButton) return;

  // Tab functionality
  const tabs = document.querySelectorAll('.tab');
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const tabName = tab.getAttribute('data-tab');
      if (tabName) switchTab(tabName);
    });
    tab.addEventListener('keydown', (event) => {
      const keyEvent = event as KeyboardEvent;
      const tabList = Array.from(document.querySelectorAll<HTMLElement>('.tab'));
      const currentIndex = tabList.indexOf(tab as HTMLElement);
      const nextIndex = keyEvent.key === 'ArrowRight'
        ? (currentIndex + 1) % tabList.length
        : keyEvent.key === 'ArrowLeft'
          ? (currentIndex - 1 + tabList.length) % tabList.length
          : keyEvent.key === 'Home'
            ? 0
            : keyEvent.key === 'End'
              ? tabList.length - 1
              : -1;
      if (nextIndex < 0) return;
      keyEvent.preventDefault();
      const nextTab = tabList[nextIndex];
      const tabName = nextTab?.getAttribute('data-tab');
      if (!nextTab || !tabName) return;
      switchTab(tabName);
      nextTab.focus();
    });
  });

  // Analyze button
  analyzeButton.addEventListener('click', async () => {
    await runAnalysis();
  });

  // Export button
  exportButton.addEventListener('click', () => {
    if (currentAnalysis) {
      exportResults(currentAnalysis);
    }
  });

  document.addEventListener('click', (event) => {
    const button = (event.target as Element | null)?.closest?.('.issue-locate');
    if (button) void locateElement(button as HTMLButtonElement);
  });

  // Settings
  initSettings();
  void restoreLastResult();
}

export async function restoreLastResult(): Promise<void> {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url || currentAnalysis) return;
    const stored = await loadLastResult(tab.id, tab.url);
    if (!isAnalysisResult(stored) || currentAnalysis) return;
    currentAnalysis = stored;
    updatePageInfo(tab.url);
    showRestoredNote(stored.pageInfo.timestamp);
    displayResults(stored);
    (document.getElementById('export-btn') as HTMLButtonElement).disabled = false;
  } catch {
    // Nothing to restore.
  }
}

function showRestoredNote(timestamp: string): void {
  const pageInfo = document.getElementById('page-info');
  if (!pageInfo) return;
  const note = document.createElement('div');
  note.id = 'page-restored-note';
  note.className = 'page-restored-note';
  const time = new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  note.textContent = `Showing the analysis from ${time}. Analyze again to refresh.`;
  pageInfo.appendChild(note);
}

export async function locateElement(button: HTMLButtonElement): Promise<void> {
  const selector = button.dataset.selector;
  if (!selector) return;
  let found = false;
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      const target = { tabId: tab.id };
      await browser.scripting.executeScript({
        target,
        files: [CONTENT_SCRIPT_FILE],
      });
      const [injection] = await browser.scripting.executeScript({
        target,
        func: runInjectedHighlight,
        args: [ANALYZER_GLOBAL, selector],
      });
      found = injection?.result === true;
    }
  } catch {
    found = false;
  }
  button.textContent = found ? 'Shown on page' : 'Not found on page';
  window.setTimeout(() => {
    button.textContent = 'Show on page';
  }, 2000);
}

function runInjectedHighlight(globalName: string, selector: string): boolean {
  const scope = globalThis as unknown as Record<string, InjectedAnalyzer>;
  return scope[globalName].highlight(selector);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializePopup, { once: true });
} else {
  initializePopup();
}

export async function runAnalysis(): Promise<void> {
  const analyzeButton = document.getElementById(
    'analyze-btn'
  ) as HTMLButtonElement;
  const exportButton = document.getElementById(
    'export-btn'
  ) as HTMLButtonElement;

  currentAnalysis = null;
  analyzeButton.disabled = true;
  analyzeButton.textContent = 'Analyzing...';
  exportButton.disabled = true;
  const pageInfo = document.getElementById('page-info') as HTMLDivElement;
  const pageUrl = document.getElementById('page-url') as HTMLDivElement;
  pageInfo.style.display = 'none';
  pageUrl.textContent = '';
  document.getElementById('page-restored-note')?.remove();

  // Show loading state
  showLoadingState();

  try {
    const [tab] = await browser.tabs.query({
      active: true,
      currentWindow: true,
    });

    if (tab.id && tab.url) {
      // Update page info
      updatePageInfo(tab.url);

      const target = { tabId: tab.id };
      const [, settings] = await Promise.all([
        browser.scripting.executeScript({
          target,
          files: [CONTENT_SCRIPT_FILE],
        }),
        loadSettings(),
      ]);
      const [injection] = await browser.scripting.executeScript({
        target,
        func: runInjectedAnalyzer,
        args: [ANALYZER_GLOBAL, settings],
      });
      if (
        !injection ||
        injection.error !== undefined ||
        injection.result === undefined
      ) {
        throw new Error('The analysis did not complete in the page.');
      }
      const rawResponse: unknown = injection.result;
      if (!isAnalysisResult(rawResponse)) {
        throw new Error('The page returned an invalid analysis response.');
      }
      const response = rawResponse;
      currentAnalysis = response;
      displayResults(response);
      saveLastResult(tab.id, tab.url, response).catch(() => {});
      exportButton.disabled = false;
    } else {
      throw new Error('The active tab is unavailable.');
    }
  } catch (error) {
    showError(
      error instanceof Error && error.message === 'The page returned an invalid analysis response.'
        ? 'The analysis response was invalid. Reload the extension and try again.'
        : "Could not analyze page. Make sure you're on a valid webpage."
    );
  } finally {
    analyzeButton.disabled = false;
    analyzeButton.textContent = 'Analyze Page';
  }
}

function runInjectedAnalyzer(globalName: string, settings: unknown): unknown {
  const scope = globalThis as unknown as Record<string, InjectedAnalyzer>;
  return scope[globalName].analyze(settings);
}

function isAnalysisResult(value: unknown): value is AnalysisResult {
  if (!isRecord(value) || !isRecord(value.pageInfo) || !isRecord(value.categories)) {
    return false;
  }
  const categories = value.categories;
  if (
    typeof value.score !== 'number' || !Number.isFinite(value.score) ||
    typeof value.pageInfo.url !== 'string' ||
    typeof value.pageInfo.title !== 'string' ||
    typeof value.pageInfo.timestamp !== 'string'
  ) return false;

  return (['accessibility', 'seo', 'performance'] as const).every((name) => {
    const category = categories[name];
    return isRecord(category) &&
      typeof category.score === 'number' && Number.isFinite(category.score) &&
      Array.isArray(category.issues) &&
      category.issues.every((issue: unknown) =>
        isRecord(issue) && typeof issue.ruleId === 'string' &&
        typeof issue.type === 'string' &&
        typeof issue.message === 'string' &&
        ['high', 'medium', 'low'].includes(issue.severity as string) &&
        (issue.selector === undefined || typeof issue.selector === 'string') &&
        (issue.htmlSnippet === undefined || typeof issue.htmlSnippet === 'string') &&
        (issue.count === undefined || typeof issue.count === 'number') &&
        (issue.elements === undefined ||
          (Array.isArray(issue.elements) &&
            issue.elements.every((element: unknown) =>
              isRecord(element) &&
              typeof element.selector === 'string' &&
              typeof element.htmlSnippet === 'string'
            )))
      ) &&
      Array.isArray(category.suggestions) &&
      category.suggestions.every((suggestion: unknown) => typeof suggestion === 'string') &&
      (category.metrics === undefined ||
        (isRecord(category.metrics) &&
          Object.values(category.metrics).every(
            (metric) => typeof metric === 'number' && Number.isFinite(metric)
          )));
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function switchTab(tabName: string): void {
  // Update tab buttons
  document.querySelectorAll('.tab').forEach((tab) => {
    const selected = tab.getAttribute('data-tab') === tabName;
    tab.classList.toggle('active', selected);
    tab.setAttribute('aria-selected', String(selected));
    (tab as HTMLElement).tabIndex = selected ? 0 : -1;
  });
  document.querySelector(`[data-tab="${tabName}"]`)?.classList.add('active');

  // Update tab content
  document.querySelectorAll('.tab-content').forEach((content) => {
    content.classList.remove('active');
  });
  document.getElementById(`${tabName}-tab`)?.classList.add('active');
}

export function updatePageInfo(url: string): void {
  const pageInfo = document.getElementById('page-info') as HTMLDivElement;
  const pageUrl = document.getElementById('page-url') as HTMLDivElement;

  pageUrl.textContent = url;
  pageInfo.style.display = 'block';
}

export function showLoadingState(): void {
  const overviewTab = document.getElementById('overview-tab') as HTMLDivElement;
  overviewTab.innerHTML = `
    <div class="loading">
      <div class="spinner"></div>
      <div>Analyzing page quality...</div>
    </div>
  `;
}

export function showError(message: string): void {
  const overviewTab = document.getElementById('overview-tab') as HTMLDivElement;
  overviewTab.innerHTML = `
    <div class="empty-state">
      <div style="color: #dc2626; margin-bottom: 10px;">❌ Error</div>
      <div>${escapeHtml(message)}</div>
    </div>
  `;
}

export function displayResults(result: AnalysisResult): void {
  displayOverview(result);
  displayAccessibility(result.categories.accessibility);
  displaySEO(result.categories.seo);
  displayPerformance(result.categories.performance);
}

function displayOverview(result: AnalysisResult): void {
  const overviewTab = document.getElementById('overview-tab') as HTMLDivElement;
  const scoreColor = getScoreColor(result.score);

  overviewTab.innerHTML = `
    <div class="score-card" style="background: ${scoreColor};">
      <div class="score-number">${result.score}</div>
      <div class="score-label">Overall Quality Score</div>
    </div>
    
    <div class="metric-card">
      <div class="metric-header">
        <div class="metric-title">🎯 Accessibility</div>
        <div class="metric-count" style="background: ${getScoreColor(result.categories.accessibility.score)};">
          ${result.categories.accessibility.issues.length} issues
        </div>
      </div>
      <div class="metric-score-label">Score: ${
        result.categories.accessibility.score
      }/100</div>
    </div>

    <div class="metric-card">
      <div class="metric-header">
        <div class="metric-title">🔍 SEO</div>
        <div class="metric-count" style="background: ${getScoreColor(result.categories.seo.score)};">
          ${result.categories.seo.issues.length} issues
        </div>
      </div>
      <div class="metric-score-label">Score: ${
        result.categories.seo.score
      }/100</div>
    </div>

    <div class="metric-card">
      <div class="metric-header">
        <div class="metric-title">⚡ Performance</div>
        <div class="metric-count" style="background: ${getScoreColor(result.categories.performance.score)};">
          ${result.categories.performance.issues.length} issues
        </div>
      </div>
      <div class="metric-score-label">Score: ${
        result.categories.performance.score
      }/100</div>
    </div>
  `;
}

function displayAccessibility(category: CategoryResult): void {
  const accessibilityTab = document.getElementById(
    'accessibility-tab'
  ) as HTMLDivElement;
  displayCategoryContent(accessibilityTab, category, '♿');
}

function displaySEO(category: CategoryResult): void {
  const seoTab = document.getElementById('seo-tab') as HTMLDivElement;
  displayCategoryContent(seoTab, category, '🔍');
}

function displayPerformance(category: CategoryResult): void {
  const performanceTab = document.getElementById(
    'performance-tab'
  ) as HTMLDivElement;
  displayCategoryContent(performanceTab, category, '⚡');
}

// ── Settings UI ──────────────────────────────────────────────────────────────

export function initSettings(): void {
  loadSettings()
    .then((settings) => {
      populateSettingsUI(settings);
      attachSettingsListeners();
    })
    .catch(() => {
      populateSettingsUI(DEFAULT_SETTINGS);
      attachSettingsListeners();
    });
}

const SETTINGS_ID_PREFIX = {
  accessibility: 'a11y',
  seo: 'seo',
  performance: 'perf',
} as const;
type CategoryName = keyof AnalyzerSettings;
const CATEGORY_NAMES = Object.keys(SETTINGS_ID_PREFIX) as CategoryName[];

function settingId(category: CategoryName, key: string): string {
  return `settings-${SETTINGS_ID_PREFIX[category]}-${key}`;
}

export function populateSettingsUI(settings: AnalyzerSettings): void {
  for (const category of CATEGORY_NAMES) {
    const values = settings[category] as unknown as Record<string, number | boolean>;
    const toggle = document.getElementById(settingId(category, 'enabled'));
    if (toggle) (toggle as HTMLInputElement).checked = settings[category].enabled;
    for (const key of Object.keys(SETTING_LIMITS[category])) {
      const input = document.getElementById(settingId(category, key));
      if (input) (input as HTMLInputElement).value = String(values[key]);
    }
    updateSectionDisabledState(
      settingId(category, 'body'),
      settings[category].enabled
    );
  }
}

export function collectSettings(): AnalyzerSettings {
  const num = (id: string, fallback: number): number => {
    const input = document.getElementById(id) as HTMLInputElement | null;
    if (!input) return fallback;
    const val = Number(input.value);
    if (!Number.isFinite(val) || input.value.trim() === '') return fallback;
    const min = input.min === '' ? Number.NEGATIVE_INFINITY : Number(input.min);
    const max = input.max === '' ? Number.POSITIVE_INFINITY : Number(input.max);
    return Math.min(max, Math.max(min, Math.trunc(val)));
  };

  const settings: AnalyzerSettings = {
    accessibility: { ...DEFAULT_SETTINGS.accessibility },
    seo: { ...DEFAULT_SETTINGS.seo },
    performance: { ...DEFAULT_SETTINGS.performance },
  };
  for (const category of CATEGORY_NAMES) {
    const values = settings[category] as unknown as Record<string, number | boolean>;
    const defaults = DEFAULT_SETTINGS[category] as unknown as Record<string, number>;
    values.enabled = (
      document.getElementById(settingId(category, 'enabled')) as HTMLInputElement
    ).checked;
    for (const key of Object.keys(SETTING_LIMITS[category])) {
      values[key] = num(settingId(category, key), defaults[key]);
    }
  }
  return sanitizeSettings(settings);
}

function sanitizeSettings(settings: AnalyzerSettings): AnalyzerSettings {
  for (const categoryName of Object.keys(SETTING_LIMITS) as Array<keyof AnalyzerSettings>) {
    const category = settings[categoryName] as unknown as Record<string, unknown>;
    const limits = SETTING_LIMITS[categoryName] as Record<string, readonly [number, number]>;
    for (const [key, [min, max]] of Object.entries(limits)) {
      const value = category[key];
      if (typeof value === 'number' && Number.isFinite(value)) {
        category[key] = Math.min(max, Math.max(min, value));
      }
    }
  }
  if (settings.seo.titleMaxLength <= settings.seo.titleMinLength) {
    settings.seo.titleMaxLength = Math.min(200, settings.seo.titleMinLength + 1);
    settings.seo.titleMinLength = Math.min(settings.seo.titleMinLength, settings.seo.titleMaxLength - 1);
  }
  if (settings.seo.metaDescMaxLength <= settings.seo.metaDescMinLength) {
    settings.seo.metaDescMaxLength = Math.min(500, settings.seo.metaDescMinLength + 1);
    settings.seo.metaDescMinLength = Math.min(settings.seo.metaDescMinLength, settings.seo.metaDescMaxLength - 1);
  }
  return settings;
}

function updateSectionDisabledState(bodyId: string, enabled: boolean): void {
  const body = document.getElementById(bodyId);
  if (!body) return;
  body.classList.toggle('disabled', !enabled);
  body.setAttribute('aria-disabled', String(!enabled));
  body.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
    'input, select, textarea'
  ).forEach((control) => {
    control.disabled = !enabled;
  });
}

export function attachSettingsListeners(): void {
  const toggleConfigs = [
    { toggleId: 'settings-a11y-enabled', bodyId: 'settings-a11y-body' },
    { toggleId: 'settings-seo-enabled', bodyId: 'settings-seo-body' },
    { toggleId: 'settings-perf-enabled', bodyId: 'settings-perf-body' },
  ];

  toggleConfigs.forEach(({ toggleId, bodyId }) => {
    const toggle = document.getElementById(toggleId) as HTMLInputElement;
    if (!toggle || settingsListenersAttached.has(toggle)) return;
    settingsListenersAttached.add(toggle);
    // Prevent the toggle click from also toggling the parent <details>
    toggle.addEventListener('click', (e) => e.stopPropagation());
    toggle.addEventListener('change', () => {
      updateSectionDisabledState(bodyId, toggle.checked);
      saveSettings(collectSettings()).catch(console.error);
    });
  });

  // Auto-save all number inputs on change
  document.querySelectorAll('#settings-tab input[type="number"]').forEach((input) => {
    if (settingsListenersAttached.has(input)) return;
    settingsListenersAttached.add(input);
    input.addEventListener('change', () => {
      saveSettings(collectSettings()).catch(console.error);
    });
  });

  // Reset button
  const resetButton = document.getElementById('settings-reset-btn');
  if (resetButton && !settingsListenersAttached.has(resetButton)) {
    settingsListenersAttached.add(resetButton);
    resetButton.addEventListener('click', async () => {
    const defaults = await resetSettings();
    populateSettingsUI(defaults);
    });
  }
}

const METRIC_LABELS: Array<[keyof PageMetrics, string, string]> = [
  ['lcpMs', 'Largest contentful paint', ' ms'],
  ['cls', 'Cumulative layout shift', ''],
  ['ttfbMs', 'Server response', ' ms'],
  ['transferKb', 'Transferred', ' KB'],
  ['requestCount', 'Requests', ''],
];

function renderMetrics(metrics: PageMetrics | undefined): string {
  if (!metrics) return '';
  const rows = METRIC_LABELS.filter(([key]) => metrics[key] !== undefined)
    .map(
      ([key, label, unit]) => `
        <div class="measurement">
          <dt>${label}</dt>
          <dd>${escapeHtml(String(metrics[key]))}${unit}</dd>
        </div>`
    )
    .join('');
  if (!rows) return '';
  return `
    <div class="metric-card">
      <div class="metric-title">📏 Measured on this load</div>
      <dl class="measurements">${rows}</dl>
    </div>
  `;
}

function renderIssueElements(issue: Issue): string {
  const elements =
    issue.elements ??
    (issue.selector || issue.htmlSnippet
      ? [{ selector: issue.selector ?? '', htmlSnippet: issue.htmlSnippet ?? '' }]
      : []);
  const total = issue.count ?? elements.length;
  const rows = elements
    .map(
      (element) => `
        <li class="issue-element">
          ${element.selector ? `<div class="issue-detail-label">CSS Selector</div><code class="issue-selector">${escapeHtml(element.selector)}</code>` : ''}
          ${element.htmlSnippet ? `<div class="issue-detail-label">Element</div><code class="issue-snippet">${escapeHtml(element.htmlSnippet)}</code>` : ''}
          ${element.selector ? `<button type="button" class="issue-locate" data-selector="${escapeHtml(element.selector)}">Show on page</button>` : ''}
        </li>`
    )
    .join('');
  if (!rows) return '';
  const note =
    total > elements.length
      ? `<div class="issue-elements-note">Showing ${elements.length} of ${total} elements</div>`
      : '';
  return `<ol class="issue-elements">${rows}</ol>${note}`;
}

export function displayCategoryContent(
  container: HTMLDivElement,
  category: CategoryResult,
  icon: string
): void {
  if (category.issues.length === 0 && category.suggestions.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">${icon}</div>
        <div class="empty-state-success">Perfect Score!</div>
        <div>No issues found in this category</div>
      </div>
      ${renderMetrics(category.metrics)}
    `;
    return;
  }

  let content = `
    <div class="score-card" style="background: ${getScoreColor(
      category.score
    )};">
      <div class="score-number">${category.score}</div>
      <div class="score-label">Category Score</div>
    </div>
  `;

  if (category.issues.length > 0) {
    content += `
      <div class="metric-card">
        <div class="metric-title">🚨 Issues Found</div>
        <ul class="issue-list">
          ${category.issues
            .map(
              (issue) => `
            <li class="issue-item issue-item--${escapeHtml(issue.severity)}">
              <details>
                <summary class="issue-summary">
                  <span><strong>${escapeHtml(issue.type)}:</strong> ${escapeHtml(issue.message)}</span>
                </summary>
                <div class="issue-detail">
                  ${renderIssueElements(issue)}
                  <span class="severity-badge severity-badge--${escapeHtml(issue.severity)}">${escapeHtml(issue.severity)}</span>
                </div>
              </details>
            </li>
          `
            )
            .join('')}
        </ul>
      </div>
    `;
  }

  if (category.suggestions.length > 0) {
    content += `
      <div class="metric-card">
        <div class="metric-title">💡 Suggestions</div>
        <ul class="issue-list">
          ${category.suggestions
            .map(
              (suggestion) => `
            <li class="suggestion-item">${escapeHtml(suggestion)}</li>
          `
            )
            .join('')}
        </ul>
      </div>
    `;
  }

  content += renderMetrics(category.metrics);

  container.innerHTML = content;
}


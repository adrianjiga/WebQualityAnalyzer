import type { AnalysisResult, CategoryResult, Issue } from '../../src/content/content';
import { SETTING_LIMITS } from '../../src/shared/settings';

export function buildCategory(
  score: number,
  issues: Issue[] = [],
  suggestions: string[] = []
): CategoryResult {
  return { score, issues, suggestions };
}

export function buildResult(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    score: 85,
    pageInfo: {
      url: 'https://example.com',
      title: 'Example Page',
      timestamp: new Date().toISOString(),
    },
    categories: {
      accessibility: buildCategory(90, [], ['Check focus styles']),
      seo: buildCategory(80, [
        { ruleId: 'test-rule', type: 'Page Title', message: 'Title too short', severity: 'medium' },
      ]),
      performance: buildCategory(85, [], ['Use a CDN']),
    },
    ...overrides,
  };
}

export function setupPopupDOM(): void {
  document.body.replaceChildren();

  const analyzeBtn = document.createElement('button');
  analyzeBtn.id = 'analyze-btn';
  analyzeBtn.textContent = 'Analyze Page';

  const exportBtn = document.createElement('button');
  exportBtn.id = 'export-btn';
  exportBtn.disabled = true;
  exportBtn.textContent = 'Export';

  const pageUrl = document.createElement('div');
  pageUrl.id = 'page-url';

  const pageInfo = document.createElement('div');
  pageInfo.id = 'page-info';
  pageInfo.style.display = 'none';
  pageInfo.appendChild(pageUrl);

  const tabs = [
    { name: 'Overview', tab: 'overview', active: true },
    { name: 'A11y', tab: 'accessibility', active: false },
    { name: 'SEO', tab: 'seo', active: false },
    { name: 'Perf', tab: 'performance', active: false },
    { name: 'Settings', tab: 'settings', active: false },
  ];

  const tabButtons = tabs.map(({ name, tab, active }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = active ? 'tab active' : 'tab';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(active));
    btn.tabIndex = active ? 0 : -1;
    btn.dataset.tab = tab;
    btn.textContent = name;
    return btn;
  });

  const tabPanels = tabs.map(({ tab, active }) => {
    const panel = document.createElement('div');
    panel.id = `${tab}-tab`;
    panel.className = active ? 'tab-content active' : 'tab-content';
    panel.setAttribute('role', 'tabpanel');
    return panel;
  });

  document.body.appendChild(analyzeBtn);
  document.body.appendChild(exportBtn);
  document.body.appendChild(pageInfo);
  tabButtons.forEach(btn => document.body.appendChild(btn));
  tabPanels.forEach(panel => document.body.appendChild(panel));

  // Populate settings tab panel with the settings UI elements
  const settingsPanel = document.getElementById('settings-tab')!;
  const prefixes = { accessibility: 'a11y', seo: 'seo', performance: 'perf' } as const;
  const settingsIds: Array<[string, string, boolean]> = (
    Object.keys(prefixes) as Array<keyof typeof prefixes>
  ).flatMap((category) => [
    [`settings-${prefixes[category]}-enabled`, 'checkbox', true] as [string, string, boolean],
    ...Object.keys(SETTING_LIMITS[category]).map(
      (key) =>
        [`settings-${prefixes[category]}-${key}`, 'number', false] as [string, string, boolean]
    ),
  ]);

  settingsIds.forEach(([id, type]) => {
    const input = document.createElement('input');
    input.type = type;
    input.id = id;
    settingsPanel.appendChild(input);
  });

  // Section bodies for disabled-state toggling
  ['settings-a11y-body', 'settings-seo-body', 'settings-perf-body'].forEach((id) => {
    const div = document.createElement('div');
    div.id = id;
    div.className = 'settings-section-body';
    settingsPanel.appendChild(div);
  });

  const sectionInputs: Array<[string, string]> = [
    ['settings-a11y-body', 'settings-a11y-'],
    ['settings-seo-body', 'settings-seo-'],
    ['settings-perf-body', 'settings-perf-'],
  ];
  sectionInputs.forEach(([bodyId, prefix]) => {
    const body = document.getElementById(bodyId)!;
    settingsIds
      .filter(([id]) => id.startsWith(prefix) && !id.endsWith('-enabled'))
      .forEach(([id]) => body.appendChild(document.getElementById(id)!));
  });

  // Reset button
  const resetBtn = document.createElement('button');
  resetBtn.id = 'settings-reset-btn';
  settingsPanel.appendChild(resetBtn);
}

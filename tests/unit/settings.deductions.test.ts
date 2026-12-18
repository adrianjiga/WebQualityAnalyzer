import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyzeAccessibility } from '../../src/content/analyzers/accessibility';
import { analyzeSEO } from '../../src/content/analyzers/seo';
import { analyzePerformance } from '../../src/content/analyzers/performance';
import { loadSettings } from '../../src/popup/settings';
import {
  DEFAULT_SETTINGS,
  SETTING_LIMITS,
  STORAGE_KEY,
} from '../../src/shared/settings';
import {
  addImageWithDimensions,
  appendExternalAnchors,
  appendH1,
  appendImgs,
  appendMeta,
  appendSpansWithStyle,
  appendViewport,
  placeImagesAt,
} from '../helpers/helpers';

const GOOD_TITLE = 'A Good Page Title Here';

function seoPage(title = GOOD_TITLE, description = 'A'.repeat(130)): void {
  appendMeta({ name: 'description', content: description });
  appendViewport();
  document.title = title;
  appendH1();
}

function appendAnchors(count: number, text: string): void {
  for (let i = 0; i < count; i++) {
    const a = document.createElement('a');
    a.href = `/page-${i}`;
    a.textContent = text;
    document.body.appendChild(a);
  }
}

function appendButtons(count: number): void {
  for (let i = 0; i < count; i++) {
    document.body.appendChild(document.createElement('button'));
  }
}

beforeEach(() => {
  document.head.replaceChildren();
  document.body.replaceChildren();
  document.title = '';
});

afterEach(() => {
  jest.restoreAllMocks();
});

type Case = [key: string, value: number, expectedScore: number, setup: () => void];

describe('configurable accessibility deductions', (): void => {
  const cases: Case[] = [
    ['missingLanguageDeduction', 4, 96, (): void => document.documentElement.removeAttribute('lang')],
    ['emptyLinkDeduction', 5, 90, (): void => appendAnchors(2, '')],
    ['emptyLinkCap', 4, 96, (): void => appendAnchors(5, '')],
    ['emptyButtonDeduction', 5, 90, (): void => appendButtons(2)],
    ['emptyButtonCap', 4, 96, (): void => appendButtons(5)],
  ];

  it.each(cases)('applies %s', (key, value, expectedScore, setup) => {
    setup();
    const result = analyzeAccessibility({
      ...DEFAULT_SETTINGS.accessibility,
      [key]: value,
    });
    expect(result.score).toBe(expectedScore);
  });
});

describe('configurable SEO deductions', (): void => {
  const cases: Case[] = [
    ['shortTitleDeduction', 7, 93, (): void => seoPage('Short')],
    ['longTitleDeduction', 7, 93, (): void => seoPage('T'.repeat(80))],
    ['shortMetaDescDeduction', 7, 93, (): void => seoPage(GOOD_TITLE, 'Too short')],
    ['longMetaDescDeduction', 7, 93, (): void => seoPage(GOOD_TITLE, 'A'.repeat(200))],
    [
      'noindexDeduction',
      7,
      93,
      (): void => {
        appendMeta({ name: 'robots', content: 'noindex' });
        seoPage();
      },
    ],
    [
      'noViewportDeduction',
      7,
      93,
      (): void => {
        seoPage();
        document.querySelector('meta[name="viewport"]')?.remove();
        document.title = GOOD_TITLE;
      },
    ],
    [
      'vagueLinkDeduction',
      3,
      94,
      (): void => {
        seoPage();
        appendAnchors(2, 'click here');
      },
    ],
    [
      'vagueLinkCap',
      4,
      96,
      (): void => {
        seoPage();
        appendAnchors(9, 'read more');
      },
    ],
  ];

  it.each(cases)('applies %s', (key, value, expectedScore, setup) => {
    setup();
    const result = analyzeSEO({ ...DEFAULT_SETTINGS.seo, [key]: value });
    expect(result.score).toBe(expectedScore);
  });
});

describe('configurable performance deductions', (): void => {
  const cases: Case[] = [
    ['largeImageDeduction', 6, 88, (): void => { addImageWithDimensions(3000, 2000); addImageWithDimensions(3000, 2000); }],
    ['largeImageCap', 4, 96, (): void => { for (let i = 0; i < 5; i++) addImageWithDimensions(3000, 2000); }],
    ['lazyLoadDeduction', 7, 93, (): void => { placeImagesAt(window.innerHeight + 1000); appendImgs(4); }],
    ['inlineStylesDeduction', 7, 93, (): void => appendSpansWithStyle(21)],
    ['externalLinkDeduction', 3, 94, (): void => appendExternalAnchors(2)],
  ];

  it.each(cases)('applies %s', (key, value, expectedScore, setup) => {
    setup();
    const result = analyzePerformance({
      ...DEFAULT_SETTINGS.performance,
      [key]: value,
    });
    expect(result.score).toBe(expectedScore);
  });
});

describe('settings schema', (): void => {
  const prefixes = { accessibility: 'a11y', seo: 'seo', performance: 'perf' } as const;
  const categories = Object.keys(prefixes) as Array<keyof typeof prefixes>;
  const html = new DOMParser().parseFromString(
    readFileSync(join(__dirname, '../../src/popup.html'), 'utf8'),
    'text/html'
  );

  it('has limits for every numeric setting, and defaults inside them', (): void => {
    for (const category of categories) {
      const defaults = DEFAULT_SETTINGS[category] as unknown as Record<string, unknown>;
      const limits = SETTING_LIMITS[category] as Record<string, readonly [number, number]>;
      const numericKeys = Object.keys(defaults).filter(
        (key) => typeof defaults[key] === 'number'
      );
      expect(Object.keys(limits).sort()).toEqual(numericKeys.sort());
      for (const key of numericKeys) {
        expect(defaults[key]).toBeGreaterThanOrEqual(limits[key][0]);
        expect(defaults[key]).toBeLessThanOrEqual(limits[key][1]);
      }
    }
  });

  it('has a labelled popup input with matching bounds for every setting', (): void => {
    for (const category of categories) {
      const limits = SETTING_LIMITS[category] as Record<string, readonly [number, number]>;
      for (const [key, [min, max]] of Object.entries(limits)) {
        const id = `settings-${prefixes[category]}-${key}`;
        const input = html.getElementById(id) as HTMLInputElement | null;
        expect({ id, found: input !== null }).toEqual({ id, found: true });
        expect({ id, min: input?.min, max: input?.max }).toEqual({
          id,
          min: String(min),
          max: String(max),
        });
        expect({ id, label: html.querySelector(`label[for="${id}"]`) !== null }).toEqual({
          id,
          label: true,
        });
      }
    }
  });

  it('fills settings added later when stored settings predate them', async () => {
    const stored = {
      accessibility: { enabled: true, missingAltDeduction: 9 },
      seo: { enabled: false, noTitleDeduction: 30 },
      performance: { enabled: true, imageMaxWidth: 1000 },
    };
    (chrome.storage.local.get as jest.Mock).mockResolvedValue({
      [STORAGE_KEY]: stored,
    });
    const settings = await loadSettings();
    expect(settings.accessibility.missingAltDeduction).toBe(9);
    expect(settings.accessibility.emptyLinkCap).toBe(
      DEFAULT_SETTINGS.accessibility.emptyLinkCap
    );
    expect(settings.seo.enabled).toBe(false);
    expect(settings.seo.noindexDeduction).toBe(DEFAULT_SETTINGS.seo.noindexDeduction);
    expect(settings.performance.lazyLoadDeduction).toBe(
      DEFAULT_SETTINGS.performance.lazyLoadDeduction
    );
  });
});

import {
  analyzeWithSettings,
  performQualityAnalysis,
} from '../../src/content/content';
import { ANALYZER_GLOBAL, InjectedAnalyzer } from '../../src/shared/injection';
import {
  escapeCssIdentifier,
  getCssSelector,
  getHtmlSnippet,
} from '../../src/content/utils';

beforeEach(() => {
  document.head.replaceChildren();
  document.body.replaceChildren();
});

// ══════════════════════════════════════════════════════════════════════════════
// performQualityAnalysis
// ══════════════════════════════════════════════════════════════════════════════
describe('performQualityAnalysis', () => {
  it('overall score equals the rounded average of the enabled category scores', () => {
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'description');
    meta.setAttribute('content', 'A'.repeat(130));
    document.head.appendChild(meta);
    document.title = 'A Good Title Here';
    const h1 = document.createElement('h1');
    h1.textContent = 'Main';
    document.body.appendChild(h1);

    const result = performQualityAnalysis();
    const expected = Math.round(
      (result.categories.accessibility.score +
        result.categories.seo.score +
        result.categories.performance.score) /
        3
    );
    expect(result.score).toBe(expected);
  });

  it('pageInfo.url matches window.location.href', () => {
    const result = performQualityAnalysis();
    expect(result.pageInfo.url).toBe(window.location.href);
  });

  it('pageInfo.title matches document.title', () => {
    document.title = 'Test Page Title';
    expect(performQualityAnalysis().pageInfo.title).toBe('Test Page Title');
  });

  it('pageInfo.timestamp is a valid ISO 8601 string', () => {
    const result = performQualityAnalysis();
    expect(new Date(result.pageInfo.timestamp).toISOString()).toBe(
      result.pageInfo.timestamp
    );
  });

  it('returns all three category results', () => {
    const result = performQualityAnalysis();
    expect(result.categories.accessibility).toBeDefined();
    expect(result.categories.seo).toBeDefined();
    expect(result.categories.performance).toBeDefined();
  });

  it('returns a score in the 0-100 range', () => {
    const result = performQualityAnalysis();
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(100);
  });

  it('each category has a numeric score, issues array, and suggestions array', () => {
    const result = performQualityAnalysis();
    for (const key of ['accessibility', 'seo', 'performance'] as const) {
      const cat = result.categories[key];
      expect(typeof cat.score).toBe('number');
      expect(Array.isArray(cat.issues)).toBe(true);
      expect(Array.isArray(cat.suggestions)).toBe(true);
    }
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// Injected analyzer
// ══════════════════════════════════════════════════════════════════════════════
describe('injected analyzer', () => {
  const injected = (): InjectedAnalyzer =>
    (globalThis as unknown as Record<string, InjectedAnalyzer>)[
      ANALYZER_GLOBAL
    ];

  it('exposes analyzeWithSettings on the global the popup calls', () => {
    expect(injected().analyze).toBe(analyzeWithSettings);
  });

  it('returns a full AnalysisResult for valid settings', () => {
    const result = injected().analyze(DEFAULT_SETTINGS);
    expect(result).toHaveProperty('score');
    expect(result).toHaveProperty('pageInfo');
    expect(result).toHaveProperty('categories');
  });

  it('applies the settings it is given', () => {
    const result = analyzeWithSettings({
      ...DEFAULT_SETTINGS,
      seo: { ...DEFAULT_SETTINGS.seo, enabled: false },
    });
    expect(result.categories.seo).toEqual({
      score: 100,
      issues: [],
      suggestions: [],
    });
  });

  it.each([null, undefined, 'analyze', 12, [], {}, { accessibility: null }])(
    'falls back to default settings for malformed settings %p',
    (settings) => {
      expect(analyzeWithSettings(settings)).toEqual(
        expect.objectContaining({
          categories: analyzeWithSettings(DEFAULT_SETTINGS).categories,
        })
      );
    }
  );

  it('cannot be shadowed by a page element named after the global', () => {
    const scope = globalThis as unknown as Record<string, unknown>;
    delete scope[ANALYZER_GLOBAL];
    const decoy = document.createElement('div');
    decoy.id = ANALYZER_GLOBAL;
    document.body.appendChild(decoy);
    expect(scope[ANALYZER_GLOBAL]).toBe(decoy);

    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('../../src/content/content');
    });

    expect(Object.prototype.hasOwnProperty.call(scope, ANALYZER_GLOBAL)).toBe(
      true
    );
    expect(typeof injected().analyze).toBe('function');
  });
});

// ─── getCssSelector ───────────────────────────────────────────────────────────
describe('getCssSelector', () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it('uses id as anchor and stops ascending', () => {
    const div = document.createElement('div');
    div.id = 'hero';
    const img = document.createElement('img');
    img.src = 'a.jpg';
    div.appendChild(img);
    document.body.appendChild(div);
    expect(getCssSelector(img)).toBe('div#hero > img');
  });

  it('includes first class when no id is present', () => {
    const div = document.createElement('div');
    div.className = 'card promo';
    const span = document.createElement('span');
    div.appendChild(span);
    document.body.appendChild(div);
    expect(getCssSelector(span)).toContain('.card');
  });

  it('adds nth-of-type for an element without id among siblings', () => {
    const ul = document.createElement('ul');
    const li1 = document.createElement('li');
    const li2 = document.createElement('li');
    li2.className = 'second';
    ul.appendChild(li1);
    ul.appendChild(li2);
    document.body.appendChild(ul);
    const selector = getCssSelector(li2);
    expect(selector).toContain('nth-of-type(2)');
  });

  it('does not add nth-of-type when element is the only sibling of its tag', () => {
    const div = document.createElement('div');
    const p = document.createElement('p');
    const span = document.createElement('span');
    div.appendChild(p);
    div.appendChild(span);
    document.body.appendChild(div);
    // p is the only <p> sibling, so no nth-of-type needed
    expect(getCssSelector(p)).not.toContain('nth-of-type');
  });

  it('falls back to tag name for a root-level element with no id or class', () => {
    const p = document.createElement('p');
    document.body.appendChild(p);
    const selector = getCssSelector(p);
    expect(selector).toMatch(/p/);
  });

  it('escapes utility classes so the selector resolves to the element', () => {
    const div = document.createElement('div');
    div.className = 'md:flex w-1/2';
    const img = document.createElement('img');
    img.className = 'sm:w-[50%]';
    div.appendChild(img);
    document.body.appendChild(div);
    expect(document.querySelector(getCssSelector(img))).toBe(img);
  });

  it.each(['a.b', 'name"]', 'x y'])('escapes the id %p', (id) => {
    const div = document.createElement('div');
    div.id = id;
    const span = document.createElement('span');
    div.appendChild(span);
    document.body.appendChild(div);
    expect(document.querySelector(getCssSelector(span))).toBe(span);
  });

  // jsdom's selector engine does not resolve hex escapes, so these two are
  // asserted as strings; they match what CSS.escape produces in a browser.
  it.each([
    ['1st', 'div#\\31 st > span'],
    ['-9', 'div#-\\39  > span'],
  ])('hex-escapes a leading digit in the id %p', (id, expected) => {
    const div = document.createElement('div');
    div.id = id;
    const span = document.createElement('span');
    div.appendChild(span);
    document.body.appendChild(div);
    expect(getCssSelector(span)).toBe(expected);
  });

  it('keeps the case of SVG element names and does not throw', () => {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    const foreign = document.createElementNS(ns, 'foreignObject');
    foreign.setAttribute('class', 'fo');
    const img = document.createElement('img');
    foreign.appendChild(img);
    svg.appendChild(foreign);
    document.body.appendChild(svg);
    expect(getCssSelector(img)).toBe('body > svg > foreignObject.fo > img');
  });

  it('returns the tag name alone for an orphan element with no parent chain', () => {
    const orphan = document.createElement('span');
    expect(getCssSelector(orphan)).toBe('span');
  });
});

describe('escapeCssIdentifier', () => {
  it('leaves plain identifiers untouched', () => {
    expect(escapeCssIdentifier('card-title_2')).toBe('card-title_2');
  });

  it('escapes control characters, a lone hyphen and NUL', () => {
    expect(escapeCssIdentifier('a\u0001b')).toBe('a\\1 b');
    expect(escapeCssIdentifier('-')).toBe('\\-');
    expect(escapeCssIdentifier('\u0000')).toBe('\uFFFD');
  });

  it('keeps non-ASCII characters', () => {
    expect(escapeCssIdentifier('größe')).toBe('größe');
  });
});

// ─── getHtmlSnippet ───────────────────────────────────────────────────────────
describe('getHtmlSnippet', () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it('returns outerHTML unchanged when shorter than maxLength', () => {
    const img = document.createElement('img');
    img.src = 'a.jpg';
    img.alt = '';
    document.body.appendChild(img);
    const snippet = getHtmlSnippet(img);
    expect(snippet).toBe(img.outerHTML);
    expect(snippet).not.toContain('\u2026');
  });

  it('truncates and appends ellipsis when outerHTML exceeds maxLength', () => {
    const img = document.createElement('img');
    img.src = 'x'.repeat(200);
    document.body.appendChild(img);
    const snippet = getHtmlSnippet(img, 120);
    expect(snippet.length).toBe(121);
    expect(snippet.endsWith('\u2026')).toBe(true);
  });

  it('respects a custom maxLength parameter', () => {
    const div = document.createElement('div');
    div.className = 'a b c d e f g h i j k l m n o p q r s t u v w x y z';
    document.body.appendChild(div);
    const snippet = getHtmlSnippet(div, 20);
    expect(snippet.length).toBe(21);
    expect(snippet.endsWith('\u2026')).toBe(true);
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// performQualityAnalysis — settings passthrough
// ══════════════════════════════════════════════════════════════════════════════
import { DEFAULT_SETTINGS } from '../../src/shared/settings';

describe('performQualityAnalysis with settings', () => {
  beforeEach(() => {
    document.head.replaceChildren();
    document.body.replaceChildren();
  });

  it('returns score 100 for accessibility when accessibility is disabled', () => {
    const result = performQualityAnalysis({
      ...DEFAULT_SETTINGS,
      accessibility: { ...DEFAULT_SETTINGS.accessibility, enabled: false },
    });
    expect(result.categories.accessibility.score).toBe(100);
    expect(result.categories.accessibility.issues).toHaveLength(0);
  });

  it('returns score 100 for seo when seo is disabled', () => {
    const result = performQualityAnalysis({
      ...DEFAULT_SETTINGS,
      seo: { ...DEFAULT_SETTINGS.seo, enabled: false },
    });
    expect(result.categories.seo.score).toBe(100);
    expect(result.categories.seo.issues).toHaveLength(0);
  });

  it('returns score 100 for performance when performance is disabled', () => {
    const result = performQualityAnalysis({
      ...DEFAULT_SETTINGS,
      performance: { ...DEFAULT_SETTINGS.performance, enabled: false },
    });
    expect(result.categories.performance.score).toBe(100);
    expect(result.categories.performance.issues).toHaveLength(0);
  });

  it('overall score is 100 when all analyzers are disabled', () => {
    const result = performQualityAnalysis({
      accessibility: { ...DEFAULT_SETTINGS.accessibility, enabled: false },
      seo: { ...DEFAULT_SETTINGS.seo, enabled: false },
      performance: { ...DEFAULT_SETTINGS.performance, enabled: false },
    });
    expect(result.score).toBe(100);
  });

  it('excludes disabled categories from the overall score', () => {
    const result = performQualityAnalysis({
      accessibility: { ...DEFAULT_SETTINGS.accessibility, enabled: false },
      seo: { ...DEFAULT_SETTINGS.seo, enabled: true },
      performance: { ...DEFAULT_SETTINGS.performance, enabled: false },
    });

    expect(result.score).toBe(result.categories.seo.score);
  });
});

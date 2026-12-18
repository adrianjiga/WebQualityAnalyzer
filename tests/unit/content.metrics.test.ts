import { analyzePerformance } from '../../src/content/analyzers/performance';
import {
  cumulativeLayoutShift,
  readPageMetrics,
} from '../../src/content/metrics';
import { displayCategoryContent } from '../../src/popup/popup';
import { DEFAULT_SETTINGS } from '../../src/shared/settings';
import { buildCategory } from '../helpers/popup';

type Entries = Record<string, unknown[]>;

const originalGetEntries = performance.getEntriesByType;
const originalObserver = globalThis.PerformanceObserver;

function mockTimeline(timeline: Entries, observable: Entries = {}): void {
  performance.getEntriesByType = ((type: string) =>
    timeline[type] ?? []) as typeof performance.getEntriesByType;

  class FakeObserver {
    static supportedEntryTypes = Object.keys(observable);
    private type = '';
    observe(options: { type: string }): void {
      this.type = options.type;
    }
    takeRecords(): unknown[] {
      return observable[this.type] ?? [];
    }
    disconnect(): void {}
  }
  globalThis.PerformanceObserver =
    FakeObserver as unknown as typeof PerformanceObserver;
}

const shift = (startTime: number, value: number, hadRecentInput = false): unknown => ({
  startTime,
  value,
  hadRecentInput,
});

beforeEach(() => {
  document.head.replaceChildren();
  document.body.replaceChildren();
});

afterEach(() => {
  performance.getEntriesByType = originalGetEntries;
  globalThis.PerformanceObserver = originalObserver;
});

describe('readPageMetrics', () => {
  it('returns no metrics when the browser exposes none', () => {
    expect(readPageMetrics()).toEqual({ metrics: {}, lcpElement: undefined });
    expect(analyzePerformance().metrics).toBeUndefined();
  });

  it('reads server response, bytes and request count from the timeline', () => {
    mockTimeline({
      navigation: [{ responseStart: 320.4, transferSize: 2048 }],
      resource: [{ transferSize: 1024 }, { transferSize: 0 }, {}],
    });
    expect(readPageMetrics().metrics).toEqual({
      ttfbMs: 320,
      transferKb: 3,
      requestCount: 4,
    });
  });

  it('omits server response time when the browser reports zero', () => {
    mockTimeline({ navigation: [{ responseStart: 0 }], resource: [] });
    expect(readPageMetrics().metrics).toEqual({ transferKb: 0, requestCount: 1 });
  });

  it('reads the last largest-contentful-paint entry and its element', () => {
    const hero = document.createElement('img');
    mockTimeline({}, {
      'largest-contentful-paint': [
        { startTime: 400, element: null },
        { startTime: 1234.6, element: hero },
      ],
    });
    const result = readPageMetrics();
    expect(result.metrics.lcpMs).toBe(1235);
    expect(result.lcpElement).toBe(hero);
  });

  it('skips entry types the browser does not support', () => {
    mockTimeline({}, { 'largest-contentful-paint': [{ startTime: 500 }] });
    const { metrics } = readPageMetrics();
    expect(metrics.lcpMs).toBe(500);
    expect(metrics.cls).toBeUndefined();
  });

  it('reports a layout shift of zero when shifts are supported but none occurred', () => {
    mockTimeline({}, { 'layout-shift': [] });
    expect(readPageMetrics().metrics.cls).toBe(0);
  });

  it('ignores an observer that throws', () => {
    mockTimeline({}, { 'layout-shift': [] });
    (
      globalThis.PerformanceObserver.prototype as unknown as { observe: () => void }
    ).observe = (): void => {
      throw new Error('unsupported');
    };
    expect(readPageMetrics().metrics.cls).toBeUndefined();
  });
});

describe('cumulativeLayoutShift', () => {
  it('returns the worst session window, not the page total', () => {
    const entries = [
      shift(100, 0.05),
      shift(600, 0.05),
      shift(5000, 0.02),
      shift(5400, 0.3, true),
    ] as PerformanceEntry[];
    expect(cumulativeLayoutShift(entries)).toBe(0.1);
  });

  it('closes a window after five seconds even without a gap', () => {
    const entries = Array.from({ length: 8 }, (_, i) =>
      shift(i * 900, 0.01)
    ) as PerformanceEntry[];
    expect(cumulativeLayoutShift(entries)).toBe(0.06);
  });
});

describe('measured performance checks', () => {
  const settings = DEFAULT_SETTINGS.performance;

  it.each([
    ['largest-contentful-paint', {}, { 'largest-contentful-paint': [{ startTime: 3000 }] }, 85, 'medium'],
    ['largest-contentful-paint', {}, { 'largest-contentful-paint': [{ startTime: 4500 }] }, 85, 'high'],
    ['layout-shift', {}, { 'layout-shift': [shift(10, 0.15)] }, 90, 'medium'],
    ['layout-shift', {}, { 'layout-shift': [shift(10, 0.4)] }, 90, 'high'],
    ['time-to-first-byte', { navigation: [{ responseStart: 900 }], resource: [] }, {}, 90, 'medium'],
    ['page-weight', { navigation: [{ transferSize: 4000 * 1024 }], resource: [] }, {}, 90, 'medium'],
    ['request-count', { navigation: [{}], resource: Array.from({ length: 100 }, () => ({})) }, {}, 95, 'low'],
  ] as Array<[string, Entries, Entries, number, string]>)(
    'reports %s',
    (ruleId, timeline, observable, expectedScore, severity) => {
      mockTimeline(timeline, observable);
      const result = analyzePerformance();
      expect(result.issues.map((i) => [i.ruleId, i.severity])).toEqual([
        [ruleId, severity],
      ]);
      expect(result.score).toBe(expectedScore);
    }
  );

  it('reports nothing when every measurement is within its target', () => {
    mockTimeline(
      {
        navigation: [{ responseStart: 800, transferSize: 3000 * 1024 }],
        resource: Array.from({ length: 99 }, () => ({})),
      },
      {
        'largest-contentful-paint': [{ startTime: 2500 }],
        'layout-shift': [shift(10, 0.1)],
      }
    );
    const result = analyzePerformance();
    expect(result.issues).toEqual([]);
    expect(result.metrics).toEqual({
      ttfbMs: 800,
      transferKb: 3000,
      requestCount: 100,
      lcpMs: 2500,
      cls: 0.1,
    });
  });

  it('points at the largest element when the browser provides it', () => {
    const hero = document.createElement('img');
    hero.id = 'hero';
    document.body.appendChild(hero);
    mockTimeline({}, {
      'largest-contentful-paint': [{ startTime: 5000, element: hero }],
    });
    const issue = analyzePerformance().issues[0];
    expect(issue.selector).toBe('img#hero');
    expect(issue.count).toBe(1);
  });

  it('honours custom thresholds', () => {
    mockTimeline(
      { navigation: [{ responseStart: 300 }], resource: [] },
      { 'largest-contentful-paint': [{ startTime: 3000 }] }
    );
    const result = analyzePerformance({
      ...settings,
      lcpThresholdMs: 3500,
      ttfbThresholdMs: 200,
      ttfbDeduction: 7,
    });
    expect(result.issues.map((i) => i.ruleId)).toEqual(['time-to-first-byte']);
    expect(result.score).toBe(93);
  });
});

describe('oversized images', () => {
  function appendSizedImage(natural: number, displayed: number): HTMLImageElement {
    const img = document.createElement('img');
    img.setAttribute('loading', 'lazy');
    Object.defineProperty(img, 'naturalWidth', { get: () => natural });
    Object.defineProperty(img, 'clientWidth', { get: () => displayed });
    document.body.appendChild(img);
    return img;
  }

  it('flags images more than twice their displayed width', () => {
    appendSizedImage(1000, 400);
    appendSizedImage(800, 400);
    appendSizedImage(1000, 0);
    const result = analyzePerformance();
    const issue = result.issues.find((i) => i.ruleId === 'image-oversized');
    expect(issue?.count).toBe(1);
    expect(issue?.severity).toBe('low');
    expect(result.score).toBe(98);
  });

  it('accounts for the device pixel ratio', () => {
    Object.defineProperty(window, 'devicePixelRatio', { value: 3, configurable: true });
    appendSizedImage(1000, 400);
    const result = analyzePerformance();
    Object.defineProperty(window, 'devicePixelRatio', { value: 1, configurable: true });
    expect(result.issues).toEqual([]);
  });

  it('caps the deduction and honours a custom ratio', () => {
    for (let i = 0; i < 8; i++) appendSizedImage(700, 400);
    expect(analyzePerformance().issues).toEqual([]);
    const result = analyzePerformance({
      ...DEFAULT_SETTINGS.performance,
      oversizedImageRatio: 1,
    });
    expect(result.score).toBe(90);
  });
});

describe('popup measurements', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  it('lists the measurements that are present, with units', () => {
    displayCategoryContent(
      container,
      { ...buildCategory(100), metrics: { lcpMs: 1200, cls: 0.02, transferKb: 512 } },
      '⚡'
    );
    const rows = Array.from(container.querySelectorAll('.measurement')).map(
      (row) =>
        `${row.querySelector('dt')?.textContent} ${row.querySelector('dd')?.textContent}`
    );
    expect(rows).toEqual([
      'Largest contentful paint 1200 ms',
      'Cumulative layout shift 0.02',
      'Transferred 512 KB',
    ]);
    expect(container.textContent).toContain('Perfect Score!');
  });

  it('lists measurements below the issues', () => {
    displayCategoryContent(
      container,
      {
        ...buildCategory(90, [
          { ruleId: 'request-count', type: 'Request Count', message: 'm', severity: 'low' },
        ]),
        metrics: { requestCount: 140 },
      },
      '⚡'
    );
    expect(container.querySelector('.measurement dd')?.textContent).toBe('140');
  });

  it('renders no measurements card without metrics', () => {
    displayCategoryContent(container, buildCategory(100), '⚡');
    displayCategoryContent(container, { ...buildCategory(100), metrics: {} }, '⚡');
    expect(container.querySelector('.measurements')).toBeNull();
  });
});

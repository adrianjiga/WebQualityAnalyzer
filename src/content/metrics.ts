export interface PageMetrics {
  ttfbMs?: number;
  lcpMs?: number;
  cls?: number;
  transferKb?: number;
  requestCount?: number;
}

interface LayoutShiftEntry extends PerformanceEntry {
  value: number;
  hadRecentInput: boolean;
}

interface LargestContentfulPaintEntry extends PerformanceEntry {
  element?: Element | null;
}

const SESSION_GAP_MS = 1000;
const SESSION_MAX_MS = 5000;

function bufferedEntries(type: string): PerformanceEntry[] | undefined {
  if (
    typeof PerformanceObserver === 'undefined' ||
    !PerformanceObserver.supportedEntryTypes?.includes(type)
  ) {
    return undefined;
  }
  try {
    const observer = new PerformanceObserver(() => {});
    observer.observe({ type, buffered: true });
    const entries = observer.takeRecords();
    observer.disconnect();
    return entries;
  } catch {
    return undefined;
  }
}

export function cumulativeLayoutShift(entries: PerformanceEntry[]): number {
  let worst = 0;
  let current = 0;
  let windowStart = 0;
  let previous = 0;
  for (const entry of entries as LayoutShiftEntry[]) {
    if (entry.hadRecentInput) continue;
    if (
      current > 0 &&
      entry.startTime - previous < SESSION_GAP_MS &&
      entry.startTime - windowStart < SESSION_MAX_MS
    ) {
      current += entry.value;
    } else {
      current = entry.value;
      windowStart = entry.startTime;
    }
    previous = entry.startTime;
    worst = Math.max(worst, current);
  }
  return Math.round(worst * 1000) / 1000;
}

export function readPageMetrics(): {
  metrics: PageMetrics;
  lcpElement?: Element;
} {
  const metrics: PageMetrics = {};
  let lcpElement: Element | undefined;

  if (
    typeof performance !== 'undefined' &&
    typeof performance.getEntriesByType === 'function'
  ) {
    const navigation = performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined;
    const resources = performance.getEntriesByType(
      'resource'
    ) as PerformanceResourceTiming[];
    if (navigation) {
      if (navigation.responseStart > 0) {
        metrics.ttfbMs = Math.round(navigation.responseStart);
      }
      const bytes = resources.reduce(
        (total, resource) => total + (resource.transferSize || 0),
        navigation.transferSize || 0
      );
      metrics.transferKb = Math.round(bytes / 1024);
      metrics.requestCount = resources.length + 1;
    }
  }

  const paints = bufferedEntries('largest-contentful-paint') as
    | LargestContentfulPaintEntry[]
    | undefined;
  const lastPaint = paints?.[paints.length - 1];
  if (lastPaint) {
    metrics.lcpMs = Math.round(lastPaint.startTime);
    lcpElement = lastPaint.element ?? undefined;
  }

  const shifts = bufferedEntries('layout-shift');
  if (shifts) metrics.cls = cumulativeLayoutShift(shifts);

  return { metrics, lcpElement };
}

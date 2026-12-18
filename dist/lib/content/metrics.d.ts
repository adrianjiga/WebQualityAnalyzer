export interface PageMetrics {
    ttfbMs?: number;
    lcpMs?: number;
    cls?: number;
    transferKb?: number;
    requestCount?: number;
}
export declare function cumulativeLayoutShift(entries: PerformanceEntry[]): number;
export declare function readPageMetrics(): {
    metrics: PageMetrics;
    lcpElement?: Element;
};

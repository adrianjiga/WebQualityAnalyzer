export interface AccessibilitySettings {
    enabled: boolean;
    missingAltDeduction: number;
    missingAltCap: number;
    unlabelledInputDeduction: number;
    unlabelledInputCap: number;
    headingHierarchyDeduction: number;
    missingLanguageDeduction: number;
    emptyLinkDeduction: number;
    emptyLinkCap: number;
    emptyButtonDeduction: number;
    emptyButtonCap: number;
}
export interface SeoSettings {
    enabled: boolean;
    titleMinLength: number;
    titleMaxLength: number;
    metaDescMinLength: number;
    metaDescMaxLength: number;
    noTitleDeduction: number;
    noMetaDescDeduction: number;
    noH1Deduction: number;
    multipleH1Deduction: number;
    shortTitleDeduction: number;
    longTitleDeduction: number;
    shortMetaDescDeduction: number;
    longMetaDescDeduction: number;
    noindexDeduction: number;
    noViewportDeduction: number;
    vagueLinkDeduction: number;
    vagueLinkCap: number;
}
export interface PerformanceSettings {
    enabled: boolean;
    imageMaxWidth: number;
    imageMaxHeight: number;
    lazyLoadThreshold: number;
    externalResourcesThreshold: number;
    externalResourcesDeductionPerResource: number;
    externalResourcesDeductionCap: number;
    inlineStylesThreshold: number;
    externalLinksDeductionCap: number;
    largeImageDeduction: number;
    largeImageCap: number;
    lazyLoadDeduction: number;
    inlineStylesDeduction: number;
    externalLinkDeduction: number;
    lcpThresholdMs: number;
    lcpDeduction: number;
    layoutShiftThreshold: number;
    layoutShiftDeduction: number;
    ttfbThresholdMs: number;
    ttfbDeduction: number;
    pageWeightThresholdKb: number;
    pageWeightDeduction: number;
    requestCountThreshold: number;
    requestCountDeduction: number;
    oversizedImageRatio: number;
    oversizedImageDeduction: number;
    oversizedImageCap: number;
}
export interface AnalyzerSettings {
    accessibility: AccessibilitySettings;
    seo: SeoSettings;
    performance: PerformanceSettings;
}
export declare const STORAGE_KEY = "analyzerSettings";
export declare const DEFAULT_SETTINGS: AnalyzerSettings;
export declare const SETTING_LIMITS: {
    readonly accessibility: {
        readonly missingAltDeduction: readonly [0, 25];
        readonly missingAltCap: readonly [0, 100];
        readonly unlabelledInputDeduction: readonly [0, 25];
        readonly unlabelledInputCap: readonly [0, 100];
        readonly headingHierarchyDeduction: readonly [0, 50];
        readonly missingLanguageDeduction: readonly [0, 50];
        readonly emptyLinkDeduction: readonly [0, 25];
        readonly emptyLinkCap: readonly [0, 100];
        readonly emptyButtonDeduction: readonly [0, 25];
        readonly emptyButtonCap: readonly [0, 100];
    };
    readonly seo: {
        readonly titleMinLength: readonly [1, 100];
        readonly titleMaxLength: readonly [1, 200];
        readonly metaDescMinLength: readonly [1, 300];
        readonly metaDescMaxLength: readonly [1, 500];
        readonly noTitleDeduction: readonly [0, 100];
        readonly noMetaDescDeduction: readonly [0, 100];
        readonly noH1Deduction: readonly [0, 50];
        readonly multipleH1Deduction: readonly [0, 50];
        readonly shortTitleDeduction: readonly [0, 100];
        readonly longTitleDeduction: readonly [0, 100];
        readonly shortMetaDescDeduction: readonly [0, 100];
        readonly longMetaDescDeduction: readonly [0, 100];
        readonly noindexDeduction: readonly [0, 100];
        readonly noViewportDeduction: readonly [0, 100];
        readonly vagueLinkDeduction: readonly [0, 25];
        readonly vagueLinkCap: readonly [0, 100];
    };
    readonly performance: {
        readonly imageMaxWidth: readonly [1, 9999];
        readonly imageMaxHeight: readonly [1, 9999];
        readonly lazyLoadThreshold: readonly [0, 50];
        readonly externalResourcesThreshold: readonly [0, 100];
        readonly externalResourcesDeductionPerResource: readonly [0, 100];
        readonly externalResourcesDeductionCap: readonly [0, 100];
        readonly inlineStylesThreshold: readonly [0, 200];
        readonly externalLinksDeductionCap: readonly [0, 50];
        readonly largeImageDeduction: readonly [0, 25];
        readonly largeImageCap: readonly [0, 100];
        readonly lazyLoadDeduction: readonly [0, 100];
        readonly inlineStylesDeduction: readonly [0, 100];
        readonly externalLinkDeduction: readonly [0, 25];
        readonly lcpThresholdMs: readonly [100, 60000];
        readonly lcpDeduction: readonly [0, 100];
        readonly layoutShiftThreshold: readonly [0, 1000];
        readonly layoutShiftDeduction: readonly [0, 100];
        readonly ttfbThresholdMs: readonly [1, 60000];
        readonly ttfbDeduction: readonly [0, 100];
        readonly pageWeightThresholdKb: readonly [1, 100000];
        readonly pageWeightDeduction: readonly [0, 100];
        readonly requestCountThreshold: readonly [1, 10000];
        readonly requestCountDeduction: readonly [0, 100];
        readonly oversizedImageRatio: readonly [1, 20];
        readonly oversizedImageDeduction: readonly [0, 25];
        readonly oversizedImageCap: readonly [0, 100];
    };
};

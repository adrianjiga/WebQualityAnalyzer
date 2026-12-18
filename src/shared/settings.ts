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
}

export interface AnalyzerSettings {
  accessibility: AccessibilitySettings;
  seo: SeoSettings;
  performance: PerformanceSettings;
}

export const STORAGE_KEY = 'analyzerSettings';

export const DEFAULT_SETTINGS: AnalyzerSettings = {
  accessibility: {
    enabled: true,
    missingAltDeduction: 3,
    missingAltCap: 25,
    unlabelledInputDeduction: 4,
    unlabelledInputCap: 20,
    headingHierarchyDeduction: 10,
    missingLanguageDeduction: 10,
    emptyLinkDeduction: 3,
    emptyLinkCap: 15,
    emptyButtonDeduction: 3,
    emptyButtonCap: 15,
  },
  seo: {
    enabled: true,
    titleMinLength: 10,
    titleMaxLength: 60,
    metaDescMinLength: 120,
    metaDescMaxLength: 160,
    noTitleDeduction: 25,
    noMetaDescDeduction: 20,
    noH1Deduction: 20,
    multipleH1Deduction: 15,
    shortTitleDeduction: 15,
    longTitleDeduction: 5,
    shortMetaDescDeduction: 10,
    longMetaDescDeduction: 5,
    noindexDeduction: 25,
    noViewportDeduction: 10,
    vagueLinkDeduction: 1,
    vagueLinkCap: 10,
  },
  performance: {
    enabled: true,
    imageMaxWidth: 1920,
    imageMaxHeight: 1080,
    lazyLoadThreshold: 3,
    externalResourcesThreshold: 10,
    externalResourcesDeductionPerResource: 2,
    externalResourcesDeductionCap: 15,
    inlineStylesThreshold: 20,
    externalLinksDeductionCap: 10,
    largeImageDeduction: 3,
    largeImageCap: 20,
    lazyLoadDeduction: 10,
    inlineStylesDeduction: 5,
    externalLinkDeduction: 1,
  },
};

export const SETTING_LIMITS = {
  accessibility: {
    missingAltDeduction: [0, 25],
    missingAltCap: [0, 100],
    unlabelledInputDeduction: [0, 25],
    unlabelledInputCap: [0, 100],
    headingHierarchyDeduction: [0, 50],
    missingLanguageDeduction: [0, 50],
    emptyLinkDeduction: [0, 25],
    emptyLinkCap: [0, 100],
    emptyButtonDeduction: [0, 25],
    emptyButtonCap: [0, 100],
  },
  seo: {
    titleMinLength: [1, 100],
    titleMaxLength: [1, 200],
    metaDescMinLength: [1, 300],
    metaDescMaxLength: [1, 500],
    noTitleDeduction: [0, 100],
    noMetaDescDeduction: [0, 100],
    noH1Deduction: [0, 50],
    multipleH1Deduction: [0, 50],
    shortTitleDeduction: [0, 100],
    longTitleDeduction: [0, 100],
    shortMetaDescDeduction: [0, 100],
    longMetaDescDeduction: [0, 100],
    noindexDeduction: [0, 100],
    noViewportDeduction: [0, 100],
    vagueLinkDeduction: [0, 25],
    vagueLinkCap: [0, 100],
  },
  performance: {
    imageMaxWidth: [1, 9999],
    imageMaxHeight: [1, 9999],
    lazyLoadThreshold: [0, 50],
    externalResourcesThreshold: [0, 100],
    externalResourcesDeductionPerResource: [0, 100],
    externalResourcesDeductionCap: [0, 100],
    inlineStylesThreshold: [0, 200],
    externalLinksDeductionCap: [0, 50],
    largeImageDeduction: [0, 25],
    largeImageCap: [0, 100],
    lazyLoadDeduction: [0, 100],
    inlineStylesDeduction: [0, 100],
    externalLinkDeduction: [0, 25],
  },
} as const;

Object.freeze(DEFAULT_SETTINGS.accessibility);
Object.freeze(DEFAULT_SETTINGS.seo);
Object.freeze(DEFAULT_SETTINGS.performance);
Object.freeze(DEFAULT_SETTINGS);

import type { CategoryResult, Issue } from '../types';
import { createScope, describeElements, queryAll } from '../utils';
import { SeoSettings, DEFAULT_SETTINGS } from '../../shared/settings';

const VAGUE_LINK_TEXT = new Set([
  'click here',
  'click this',
  'go',
  'here',
  'information',
  'learn more',
  'more',
  'more info',
  'more information',
  'read more',
  'right here',
  'see more',
  'start',
  'this',
]);

export function analyzeSEO(
  settings: SeoSettings = DEFAULT_SETTINGS.seo
): CategoryResult {
  const issues: Issue[] = [];
  const suggestions: string[] = [];
  let score = 100;

  // Check for page title
  const title = document.title.trim();
  if (!title) {
    issues.push({
      ruleId: 'title-missing',
      type: 'Page Title',
      message: 'Page has no title',
      severity: 'high'
    });
    suggestions.push('Add a descriptive page title (50-60 characters recommended)');
    score -= settings.noTitleDeduction;
  } else if (title.length < settings.titleMinLength) {
    issues.push({
      ruleId: 'title-too-short',
      type: 'Page Title',
      message: 'Page title is too short',
      severity: 'medium'
    });
    suggestions.push('Make page title more descriptive (50-60 characters recommended)');
    score -= settings.shortTitleDeduction;
  } else if (title.length > settings.titleMaxLength) {
    issues.push({
      ruleId: 'title-too-long',
      type: 'Page Title',
      message: 'Page title is too long',
      severity: 'low'
    });
    suggestions.push('Shorten page title to 50-60 characters for better search results');
    score -= settings.longTitleDeduction;
  }

  // Check for meta description
  const metaDescription = document.querySelector('meta[name="description"]');
  if (!metaDescription || !metaDescription.getAttribute('content')?.trim()) {
    issues.push({
      ruleId: 'meta-description-missing',
      type: 'Meta Description',
      message: 'Missing meta description',
      severity: 'high'
    });
    suggestions.push('Add a meta description (150-160 characters recommended)');
    score -= settings.noMetaDescDeduction;
  } else {
    const content = metaDescription.getAttribute('content')?.trim() || '';
    if (content.length < settings.metaDescMinLength) {
      issues.push({
        ruleId: 'meta-description-too-short',
        type: 'Meta Description',
        message: 'Meta description is too short',
        severity: 'medium'
      });
      suggestions.push('Expand meta description to 150-160 characters');
      score -= settings.shortMetaDescDeduction;
    } else if (content.length > settings.metaDescMaxLength) {
      issues.push({
        ruleId: 'meta-description-too-long',
        type: 'Meta Description',
        message: 'Meta description is too long',
        severity: 'low'
      });
      suggestions.push('Shorten meta description to 150-160 characters');
      score -= settings.longMetaDescDeduction;
    }
  }

  // Check for H1 heading
  const scope = createScope();
  const h1Elements = queryAll(scope, 'h1');
  const h1Count = h1Elements.length;
  if (h1Count === 0) {
    issues.push({
      ruleId: 'h1-missing',
      type: 'H1 Heading',
      message: 'No H1 heading found',
      severity: 'high'
    });
    suggestions.push('Add a main H1 heading to improve SEO and accessibility');
    score -= settings.noH1Deduction;
  } else if (h1Count > 1) {
    issues.push({
      ruleId: 'h1-multiple',
      type: 'H1 Heading',
      message: `Multiple H1 headings found (${h1Count})`,
      severity: 'medium',
      ...describeElements(Array.from(h1Elements)),
    });
    suggestions.push('Use only one H1 heading per page');
    score -= settings.multipleH1Deduction;
  }

  const blockedFromIndexing = Array.from(
    document.querySelectorAll('meta[name="robots" i], meta[name="googlebot" i]')
  ).some((meta) =>
    /\b(noindex|none)\b/i.test(meta.getAttribute('content') ?? '')
  );
  if (blockedFromIndexing) {
    issues.push({
      ruleId: 'noindex',
      type: 'Indexing',
      message: 'Page is blocked from indexing by a robots meta tag',
      severity: 'high',
    });
    suggestions.push('Remove noindex from the robots meta tag if this page should appear in search results');
    score -= settings.noindexDeduction;
  }

  if (!document.querySelector('meta[name="viewport" i]')?.getAttribute('content')?.trim()) {
    issues.push({
      ruleId: 'viewport',
      type: 'Viewport',
      message: 'Missing viewport meta tag',
      severity: 'medium',
    });
    suggestions.push('Add <meta name="viewport" content="width=device-width, initial-scale=1">');
    score -= settings.noViewportDeduction;
  }

  const vagueLinks = queryAll(scope, 'a[href]').filter(
    (link) =>
      VAGUE_LINK_TEXT.has(
        (link.textContent ?? '')
          .toLowerCase()
          .replace(/[^\p{L}\p{N}\s]/gu, '')
          .replace(/\s+/g, ' ')
          .trim()
      )
  );
  if (vagueLinks.length > 0) {
    issues.push({
      ruleId: 'link-text',
      type: 'Link Text',
      message: `${vagueLinks.length} links have non-descriptive text`,
      severity: 'low',
      ...describeElements(vagueLinks),
    });
    suggestions.push('Replace link text such as "click here" or "read more" with text that describes the destination');
    score -= Math.min(settings.vagueLinkCap, vagueLinks.length * settings.vagueLinkDeduction);
  }

  // Check for canonical URL
  const canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) {
    suggestions.push('Consider adding a canonical URL to prevent duplicate content issues');
  }

  // Check for Open Graph tags
  const ogTitle = document.querySelector('meta[property="og:title"]');
  const ogDescription = document.querySelector('meta[property="og:description"]');
  if (!ogTitle || !ogDescription) {
    suggestions.push('Add Open Graph meta tags for better social media sharing');
  }

  return { score: Math.max(0, score), issues, suggestions };
}

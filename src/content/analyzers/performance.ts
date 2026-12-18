import type { CategoryResult, Issue } from '../types';
import { createScope, describeElements, queryAll } from '../utils';
import { readPageMetrics } from '../metrics';
import { PerformanceSettings, DEFAULT_SETTINGS } from '../../shared/settings';

export function analyzePerformance(
  settings: PerformanceSettings = DEFAULT_SETTINGS.performance
): CategoryResult {
  const issues: Issue[] = [];
  const suggestions: string[] = [];
  let score = 100;

  // Check for large images
  const scope = createScope();
  const images = queryAll<HTMLImageElement>(scope, 'img');
  const largeImages = Array.from(images).filter((img) => {
    return img.naturalWidth > settings.imageMaxWidth || img.naturalHeight > settings.imageMaxHeight;
  });
  const imagesWithUnknownDimensions = Array.from(images).filter(
    (img) => img.naturalWidth === 0 || img.naturalHeight === 0
  );
  if (largeImages.length > 0) {
    issues.push({
      ruleId: 'image-size',
      type: 'Image Optimization',
      message: `${largeImages.length} images larger than ${settings.imageMaxWidth}x${settings.imageMaxHeight}`,
      severity: 'medium',
      ...describeElements(largeImages),
    });
    suggestions.push('Optimize large images and use appropriate formats (WebP, AVIF)');
    score -= Math.min(
      settings.largeImageCap,
      largeImages.length * settings.largeImageDeduction
    );
  }

  if (imagesWithUnknownDimensions.length > 0) {
    suggestions.push(
      `${imagesWithUnknownDimensions.length} images could not be checked for intrinsic dimensions; verify they load successfully and inspect their source sizes`
    );
  }

  const pixelRatio = window.devicePixelRatio || 1;
  const oversizedImages = Array.from(images).filter(
    (img) =>
      img.clientWidth > 0 &&
      img.naturalWidth >
        img.clientWidth * pixelRatio * settings.oversizedImageRatio
  );
  if (oversizedImages.length > 0) {
    issues.push({
      ruleId: 'image-oversized',
      type: 'Image Sizing',
      message: `${oversizedImages.length} images are more than ${settings.oversizedImageRatio}x larger than displayed`,
      severity: 'low',
      ...describeElements(oversizedImages),
    });
    suggestions.push('Serve images at the size they are displayed, using srcset for high-density screens');
    score -= Math.min(
      settings.oversizedImageCap,
      oversizedImages.length * settings.oversizedImageDeduction
    );
  }

  const { metrics, lcpElement } = readPageMetrics();

  if (metrics.lcpMs !== undefined && metrics.lcpMs > settings.lcpThresholdMs) {
    issues.push({
      ruleId: 'largest-contentful-paint',
      type: 'Largest Contentful Paint',
      message: `Largest content painted after ${metrics.lcpMs} ms (target ${settings.lcpThresholdMs} ms)`,
      severity: metrics.lcpMs > 4000 ? 'high' : 'medium',
      ...(lcpElement ? describeElements([lcpElement]) : {}),
    });
    suggestions.push('Speed up the largest element: preload it, avoid lazy-loading it, and reduce render-blocking resources');
    score -= settings.lcpDeduction;
  }

  if (
    metrics.cls !== undefined &&
    metrics.cls * 100 > settings.layoutShiftThreshold
  ) {
    issues.push({
      ruleId: 'layout-shift',
      type: 'Layout Shift',
      message: `Cumulative layout shift is ${metrics.cls} (target ${settings.layoutShiftThreshold / 100})`,
      severity: metrics.cls > 0.25 ? 'high' : 'medium',
    });
    suggestions.push('Reserve space for images, embeds and late-loading content with width and height or aspect-ratio');
    score -= settings.layoutShiftDeduction;
  }

  if (metrics.ttfbMs !== undefined && metrics.ttfbMs > settings.ttfbThresholdMs) {
    issues.push({
      ruleId: 'time-to-first-byte',
      type: 'Server Response',
      message: `Server responded after ${metrics.ttfbMs} ms (target ${settings.ttfbThresholdMs} ms)`,
      severity: 'medium',
    });
    suggestions.push('Reduce server response time with caching, a CDN, or faster back-end work');
    score -= settings.ttfbDeduction;
  }

  if (
    metrics.transferKb !== undefined &&
    metrics.transferKb > settings.pageWeightThresholdKb
  ) {
    issues.push({
      ruleId: 'page-weight',
      type: 'Page Weight',
      message: `At least ${metrics.transferKb} KB transferred (target ${settings.pageWeightThresholdKb} KB)`,
      severity: 'medium',
    });
    suggestions.push('Reduce transferred bytes: compress and resize images, and remove unused scripts and styles');
    score -= settings.pageWeightDeduction;
  }

  if (
    metrics.requestCount !== undefined &&
    metrics.requestCount > settings.requestCountThreshold
  ) {
    issues.push({
      ruleId: 'request-count',
      type: 'Request Count',
      message: `${metrics.requestCount} network requests (target ${settings.requestCountThreshold})`,
      severity: 'low',
    });
    suggestions.push('Reduce the number of requests by bundling, inlining small assets, or deferring non-critical ones');
    score -= settings.requestCountDeduction;
  }

  // Check for below-the-fold images without loading attribute
  const imagesWithoutLoading = Array.from(images).filter(
    (img) =>
      !img.getAttribute('loading') &&
      img.getBoundingClientRect().top + window.scrollY >= window.innerHeight
  );
  if (imagesWithoutLoading.length > settings.lazyLoadThreshold) {
    issues.push({
      ruleId: 'lazy-loading',
      type: 'Lazy Loading',
      message: `${imagesWithoutLoading.length} images below the fold without lazy loading`,
      severity: 'low',
      ...describeElements(imagesWithoutLoading),
    });
    suggestions.push('Add loading="lazy" to images below the fold');
    score -= settings.lazyLoadDeduction;
  }

  // Check for external resources
  const externalResources = new Set<string>();
  queryAll(scope, 'script[src], link[rel~="stylesheet"][href]').forEach((resource) => {
    const attribute = resource.tagName.toLowerCase() === 'script' ? 'src' : 'href';
    const rawUrl = resource.getAttribute(attribute);
    if (!rawUrl) return;
    try {
      const url = new URL(rawUrl, window.location.href);
      if (
        (url.protocol === 'http:' || url.protocol === 'https:') &&
        url.origin !== window.location.origin
      ) {
        externalResources.add(url.href);
      }
    } catch {
      // Ignore invalid resource URLs.
    }
  });
  const totalExternal = externalResources.size;

  if (totalExternal > settings.externalResourcesThreshold) {
    issues.push({
      ruleId: 'external-resources',
      type: 'External Resources',
      message: `${totalExternal} external resources detected`,
      severity: 'medium'
    });
    suggestions.push('Consider bundling or reducing external resources to improve load times');
    score -= Math.min(
      settings.externalResourcesDeductionCap,
      (totalExternal - settings.externalResourcesThreshold) *
        settings.externalResourcesDeductionPerResource
    );
  }

  // Check for inline styles
  const elementsWithInlineStyles = queryAll(scope, '[style]');
  if (elementsWithInlineStyles.length > settings.inlineStylesThreshold) {
    issues.push({
      ruleId: 'inline-styles',
      type: 'Inline Styles',
      message: `${elementsWithInlineStyles.length} elements with inline styles`,
      severity: 'low',
      ...describeElements(Array.from(elementsWithInlineStyles)),
    });
    suggestions.push('Move inline styles to CSS files for better caching');
    score -= settings.inlineStylesDeduction;
  }

  // Check for new-tab external links without rel=noopener
  const externalLinks = queryAll(scope, 'a[href]').filter(
    (link) => {
      const href = link.getAttribute('href');
      if (!href) return false;

      try {
        const target = new URL(href, window.location.href);
        return (
          (target.protocol === 'http:' || target.protocol === 'https:') &&
          target.hostname !== window.location.hostname
        );
      } catch {
        return false;
      }
    }
  );
  const externalLinksWithoutRel = externalLinks.filter(
    (link) =>
      link.getAttribute('target')?.trim().toLowerCase() === '_blank' &&
      !/\b(noopener|noreferrer)\b/i.test(link.getAttribute('rel') ?? '')
  );
  if (externalLinksWithoutRel.length > 0) {
    issues.push({
      ruleId: 'external-links',
      type: 'External Links',
      message: `${externalLinksWithoutRel.length} external links open a new tab without rel="noopener"`,
      severity: 'low',
      ...describeElements(externalLinksWithoutRel),
    });
    suggestions.push('Add rel="noopener noreferrer" to external links that open in a new tab');
    score -= Math.min(
      settings.externalLinksDeductionCap,
      externalLinksWithoutRel.length * settings.externalLinkDeduction
    );
  }

  return {
    score: Math.max(0, score),
    issues,
    suggestions,
    ...(Object.keys(metrics).length > 0 ? { metrics } : {}),
  };
}

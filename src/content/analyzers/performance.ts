import type { CategoryResult, Issue } from '../types';
import { describeElements } from '../utils';
import { PerformanceSettings, DEFAULT_SETTINGS } from '../../shared/settings';

export function analyzePerformance(
  settings: PerformanceSettings = DEFAULT_SETTINGS.performance
): CategoryResult {
  const issues: Issue[] = [];
  const suggestions: string[] = [];
  let score = 100;

  // Check for large images
  const images = document.querySelectorAll('img');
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
  document.querySelectorAll('script[src], link[rel~="stylesheet"][href]').forEach((resource) => {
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
  const elementsWithInlineStyles = document.querySelectorAll('[style]');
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
  const externalLinks = Array.from(document.querySelectorAll('a[href]')).filter(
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

  return { score: Math.max(0, score), issues, suggestions };
}

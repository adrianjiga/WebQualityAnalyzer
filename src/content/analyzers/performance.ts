import type { CategoryResult, Issue } from '../types';
import { getCssSelector, getHtmlSnippet } from '../utils';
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
    const firstLarge = largeImages[0];
    issues.push({
      type: 'Image Optimization',
      message: `${largeImages.length} images larger than ${settings.imageMaxWidth}x${settings.imageMaxHeight}`,
      severity: 'medium',
      selector: firstLarge ? getCssSelector(firstLarge) : undefined,
      htmlSnippet: firstLarge ? getHtmlSnippet(firstLarge) : undefined,
    });
    suggestions.push('Optimize large images and use appropriate formats (WebP, AVIF)');
    score -= Math.min(20, largeImages.length * 3);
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
      type: 'Lazy Loading',
      message: `${imagesWithoutLoading.length} images below the fold without lazy loading`,
      severity: 'low'
    });
    suggestions.push('Add loading="lazy" to images below the fold');
    score -= 10;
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
      type: 'Inline Styles',
      message: `${elementsWithInlineStyles.length} elements with inline styles`,
      severity: 'low'
    });
    suggestions.push('Move inline styles to CSS files for better caching');
    score -= 5;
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
      type: 'External Links',
      message: `${externalLinksWithoutRel.length} external links open a new tab without rel="noopener"`,
      severity: 'low'
    });
    suggestions.push('Add rel="noopener noreferrer" to external links that open in a new tab');
    score -= Math.min(settings.externalLinksDeductionCap, externalLinksWithoutRel.length);
  }

  if (score < 100) {
    suggestions.push('Consider using a Content Delivery Network (CDN) for static assets');
    suggestions.push('Enable gzip compression on your server');
    suggestions.push('Minify CSS and JavaScript files');
  }

  return { score: Math.max(0, score), issues, suggestions };
}

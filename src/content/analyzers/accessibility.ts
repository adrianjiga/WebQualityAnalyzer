import type { CategoryResult, Issue } from '../types';
import { getCssSelector, getHtmlSnippet, isRendered } from '../utils';
import {
  AccessibilitySettings,
  DEFAULT_SETTINGS,
} from '../../shared/settings';

const BUTTON_INPUT_TYPES = new Set(['submit', 'button', 'reset', 'image']);
const DECORATIVE_ROLES = new Set(['presentation', 'none']);

function hasAriaName(el: Element): boolean {
  if (el.getAttribute('aria-label')?.trim()) return true;
  return Boolean(
    el
      .getAttribute('aria-labelledby')
      ?.trim()
      .split(/\s+/)
      .some((id) => document.getElementById(id)?.textContent?.trim())
  );
}

function hasExposedText(node: Node): boolean {
  if (node.nodeType === Node.TEXT_NODE) return Boolean(node.textContent?.trim());
  if (node.nodeType !== Node.ELEMENT_NODE) return false;
  const el = node as Element;
  if (el.getAttribute('aria-hidden') === 'true') return false;
  const style = getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  return Array.from(el.childNodes).some(hasExposedText);
}

function hasAccessibleName(el: Element): boolean {
  if (hasAriaName(el) || el.getAttribute('title')?.trim()) return true;
  if (el.textContent?.trim() && hasExposedText(el)) return true;
  return Array.from(
    el.querySelectorAll('img[alt], [aria-label], [title]')
  ).some(
    (child) =>
      !child.closest('[aria-hidden="true"]') &&
      (
        child.getAttribute('alt') ??
        child.getAttribute('aria-label') ??
        child.getAttribute('title')
      )?.trim()
  );
}

function isEmptyButton(el: Element): boolean {
  if (el.tagName !== 'INPUT') return !hasAccessibleName(el);
  const input = el as HTMLInputElement;
  if (input.type.toLowerCase() !== 'button') return false;
  return (
    !input.value.trim() && !hasAriaName(input) && !input.title.trim()
  );
}

function isExposed(el: Element): boolean {
  return !el.closest('[aria-hidden="true"]') && isRendered(el);
}

export function analyzeAccessibility(
  settings: AccessibilitySettings = DEFAULT_SETTINGS.accessibility
): CategoryResult {
  const issues: Issue[] = [];
  const suggestions: string[] = [];
  let score = 100;

  if (!document.documentElement.getAttribute('lang')?.trim()) {
    issues.push({
      type: 'Document Language',
      message: 'Page does not declare a language',
      severity: 'high',
    });
    suggestions.push('Set the lang attribute on the <html> element');
    score -= settings.missingLanguageDeduction;
  }

  // Check for missing alt text on images
  const images = document.querySelectorAll<HTMLImageElement | HTMLInputElement>(
    'img, input[type="image" i]'
  );
  const imagesWithoutAlt = Array.from(images).filter(
    (img) =>
      (!img.hasAttribute('alt') ||
        (img.alt.length > 0 && img.alt.trim() === '')) &&
      !DECORATIVE_ROLES.has(img.getAttribute('role')?.trim().toLowerCase() ?? '') &&
      !hasAriaName(img) &&
      !(img.tagName === 'INPUT' && img.title.trim()) &&
      isExposed(img)
  );
  if (imagesWithoutAlt.length > 0) {
    const firstImg = imagesWithoutAlt[0];
    issues.push({
      type: 'Missing Alt Text',
      message: `${imagesWithoutAlt.length} images missing alt text`,
      severity: 'high',
      selector: firstImg ? getCssSelector(firstImg) : undefined,
      htmlSnippet: firstImg ? getHtmlSnippet(firstImg) : undefined,
    });
    suggestions.push('Add descriptive alt text to all images for screen readers');
    score -= Math.min(settings.missingAltCap, imagesWithoutAlt.length * settings.missingAltDeduction);
  }

  // Check for form labels
  const inputs = document.querySelectorAll(
    'input:not([type="hidden"]), textarea, select'
  );
  const inputsWithoutLabels = Array.from(inputs).filter((input) => {
    const control = input as HTMLInputElement;
    if (
      input.tagName === 'INPUT' &&
      BUTTON_INPUT_TYPES.has(control.type.toLowerCase())
    ) {
      return false;
    }
    if (hasAriaName(input) || input.getAttribute('title')?.trim()) return false;
    if (control.labels && control.labels.length > 0) return false;
    return isExposed(input);
  });
  if (inputsWithoutLabels.length > 0) {
    const firstInput = inputsWithoutLabels[0] as Element;
    issues.push({
      type: 'Form Accessibility',
      message: `${inputsWithoutLabels.length} form inputs without labels`,
      severity: 'high',
      selector: firstInput ? getCssSelector(firstInput) : undefined,
      htmlSnippet: firstInput ? getHtmlSnippet(firstInput) : undefined,
    });
    suggestions.push('Add labels or aria-label attributes to all form inputs');
    score -= Math.min(settings.unlabelledInputCap, inputsWithoutLabels.length * settings.unlabelledInputDeduction);
  }

  const emptyControls: Array<[string, string, string, Element[], number, number]> = [
    [
      'Empty Links',
      'links have no text or accessible name',
      'Give every link text, or an aria-label when it only contains an icon',
      Array.from(document.querySelectorAll('a[href]')).filter(
        (link) => !hasAccessibleName(link) && isExposed(link)
      ),
      settings.emptyLinkDeduction,
      settings.emptyLinkCap,
    ],
    [
      'Empty Buttons',
      'buttons have no text or accessible name',
      'Give every button text, or an aria-label when it only contains an icon',
      Array.from(
        document.querySelectorAll('button, [role="button"], input[type="button" i]')
      ).filter((button) => isEmptyButton(button) && isExposed(button)),
      settings.emptyButtonDeduction,
      settings.emptyButtonCap,
    ],
  ];
  for (const [type, description, suggestion, elements, deduction, cap] of emptyControls) {
    const first = elements[0];
    if (!first) continue;
    issues.push({
      type,
      message: `${elements.length} ${description}`,
      severity: 'high',
      selector: getCssSelector(first),
      htmlSnippet: getHtmlSnippet(first),
    });
    suggestions.push(suggestion);
    score -= Math.min(cap, elements.length * deduction);
  }

  // Check for color contrast (basic check)
  const elementsWithColor = document.querySelectorAll('[style*="color"]');
  if (elementsWithColor.length > 0) {
    suggestions.push(
      'Inline color styles were found; manually check text/background contrast (this analyzer does not calculate contrast ratios)'
    );
  }

  // Check for heading hierarchy
  const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
  if (headings.length > 0) {
    const headingLevels = Array.from(headings).map(h => parseInt(h.tagName.charAt(1)));
    let previousLevel = headingLevels[0] ?? 0;
    let hasSkippedLevel = false;
    let firstSkippedHeading: Element | null = null;

    headingLevels.slice(1).forEach((level, offset) => {
      if (level > previousLevel + 1 && !firstSkippedHeading) {
        hasSkippedLevel = true;
        firstSkippedHeading = headings[offset + 1] ?? null;
      }
      previousLevel = level;
    });

    if (hasSkippedLevel) {
      issues.push({
        type: 'Heading Hierarchy',
        message: 'Heading levels are not in proper order',
        severity: 'medium',
        selector: firstSkippedHeading ? getCssSelector(firstSkippedHeading) : undefined,
        htmlSnippet: firstSkippedHeading ? getHtmlSnippet(firstSkippedHeading) : undefined,
      });
      suggestions.push('Use heading levels in sequential order (h1, h2, h3, etc.)');
      score -= settings.headingHierarchyDeduction;
    }
  }

  return { score: Math.max(0, score), issues, suggestions };
}

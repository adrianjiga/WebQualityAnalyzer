import type { CategoryResult, Issue } from '../types';
import {
  createScope,
  describeElements,
  isAriaHidden,
  isRendered,
  queryAll,
  styleOf,
} from '../utils';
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
      .some((id) =>
        (el.getRootNode() as Document | ShadowRoot)
          .getElementById?.(id)
          ?.textContent?.trim()
      )
  );
}

function hasExposedName(node: Node): boolean {
  if (node.nodeType === Node.TEXT_NODE) return Boolean(node.textContent?.trim());
  if (node.nodeType !== Node.ELEMENT_NODE) return false;
  const el = node as Element;
  if (el.getAttribute('aria-hidden') === 'true') return false;
  const style = styleOf(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  if (
    (
      el.getAttribute('alt') ??
      el.getAttribute('aria-label') ??
      el.getAttribute('title')
    )?.trim()
  ) {
    return true;
  }
  const assigned =
    el.localName === 'slot'
      ? (el as HTMLSlotElement).assignedNodes({ flatten: true })
      : [];
  const children = assigned.length > 0 ? assigned : Array.from(el.childNodes);
  return children.some(hasExposedName);
}

function hasAccessibleName(el: Element): boolean {
  if (hasAriaName(el) || el.getAttribute('title')?.trim()) return true;
  return Array.from(el.childNodes).some(hasExposedName);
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
  return !isAriaHidden(el) && isRendered(el);
}

export function analyzeAccessibility(
  settings: AccessibilitySettings = DEFAULT_SETTINGS.accessibility
): CategoryResult {
  const issues: Issue[] = [];
  const suggestions: string[] = [];
  let score = 100;

  if (!document.documentElement.getAttribute('lang')?.trim()) {
    issues.push({
      ruleId: 'html-lang',
      type: 'Document Language',
      message: 'Page does not declare a language',
      severity: 'high',
    });
    suggestions.push('Set the lang attribute on the <html> element');
    score -= settings.missingLanguageDeduction;
  }

  // Check for missing alt text on images
  const scope = createScope(true);
  const images = queryAll<HTMLImageElement | HTMLInputElement>(
    scope,
    'img, input[type="image" i]'
  );
  const imagesWithoutAlt = images.filter(
    (img) =>
      (!img.hasAttribute('alt') ||
        (img.alt.length > 0 && img.alt.trim() === '')) &&
      !DECORATIVE_ROLES.has(img.getAttribute('role')?.trim().toLowerCase() ?? '') &&
      !hasAriaName(img) &&
      !(img.tagName === 'INPUT' && img.title.trim()) &&
      isExposed(img)
  );
  if (imagesWithoutAlt.length > 0) {
    issues.push({
      ruleId: 'image-alt',
      type: 'Missing Alt Text',
      message: `${imagesWithoutAlt.length} images missing alt text`,
      severity: 'high',
      ...describeElements(imagesWithoutAlt),
    });
    suggestions.push('Add descriptive alt text to all images for screen readers');
    score -= Math.min(settings.missingAltCap, imagesWithoutAlt.length * settings.missingAltDeduction);
  }

  // Check for form labels
  const inputs = queryAll(
    scope,
    'input:not([type="hidden"]), textarea, select'
  );
  const inputsWithoutLabels = inputs.filter((input) => {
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
    issues.push({
      ruleId: 'label',
      type: 'Form Accessibility',
      message: `${inputsWithoutLabels.length} form inputs without labels`,
      severity: 'high',
      ...describeElements(inputsWithoutLabels),
    });
    suggestions.push('Add labels or aria-label attributes to all form inputs');
    score -= Math.min(settings.unlabelledInputCap, inputsWithoutLabels.length * settings.unlabelledInputDeduction);
  }

  const emptyControls: Array<[string, string, string, string, Element[], number, number]> = [
    [
      'link-name',
      'Empty Links',
      'links have no text or accessible name',
      'Give every link text, or an aria-label when it only contains an icon',
      queryAll(scope, 'a[href]').filter(
        (link) => !hasAccessibleName(link) && isExposed(link)
      ),
      settings.emptyLinkDeduction,
      settings.emptyLinkCap,
    ],
    [
      'button-name',
      'Empty Buttons',
      'buttons have no text or accessible name',
      'Give every button text, or an aria-label when it only contains an icon',
      queryAll(
        scope,
        'button, [role="button"], input[type="button" i]'
      ).filter((button) => isEmptyButton(button) && isExposed(button)),
      settings.emptyButtonDeduction,
      settings.emptyButtonCap,
    ],
  ];
  for (const [ruleId, type, description, suggestion, elements, deduction, cap] of emptyControls) {
    if (elements.length === 0) continue;
    issues.push({
      ruleId,
      type,
      message: `${elements.length} ${description}`,
      severity: 'high',
      ...describeElements(elements),
    });
    suggestions.push(suggestion);
    score -= Math.min(cap, elements.length * deduction);
  }

  // Check for color contrast (basic check)
  const elementsWithColor = queryAll(scope, '[style*="color"]');
  if (elementsWithColor.length > 0) {
    suggestions.push(
      'Inline color styles were found; manually check text/background contrast (this analyzer does not calculate contrast ratios)'
    );
  }

  // Check for heading hierarchy
  const headings = queryAll(scope, 'h1, h2, h3, h4, h5, h6');
  if (headings.length > 0) {
    const headingLevels = Array.from(headings).map(h => parseInt(h.tagName.charAt(1)));
    const skippedHeadings = Array.from(headings).filter(
      (_, index) =>
        index > 0 && headingLevels[index] > headingLevels[index - 1] + 1
    );

    if (skippedHeadings.length > 0) {
      issues.push({
        ruleId: 'heading-order',
        type: 'Heading Hierarchy',
        message: 'Heading levels are not in proper order',
        severity: 'medium',
        ...describeElements(skippedHeadings),
      });
      suggestions.push('Use heading levels in sequential order (h1, h2, h3, etc.)');
      score -= settings.headingHierarchyDeduction;
    }
  }

  return { score: Math.max(0, score), issues, suggestions };
}

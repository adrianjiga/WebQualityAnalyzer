import type { Issue } from './types';

export const MAX_ISSUE_ELEMENTS = 25;

export function getCssSelector(el: Element): string {
  const parts: string[] = [];
  let current: Element | null = el;

  while (current && current !== document.documentElement) {
    let segment = current.localName;

    if (current.id) {
      segment += `#${escapeCssIdentifier(current.id)}`;
      parts.unshift(segment);
      break;
    }

    const firstClass = current.getAttribute('class')?.trim().split(/\s+/)[0];
    if (firstClass) segment += `.${escapeCssIdentifier(firstClass)}`;

    const parent = current.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children).filter(
        (c) => c.tagName === current!.tagName
      );
      if (siblings.length > 1) {
        const index = siblings.indexOf(current) + 1;
        segment += `:nth-of-type(${index})`;
      }
    }

    parts.unshift(segment);
    current = current.parentElement;
  }

  return parts.join(' > ') || el.localName;
}

export function getHtmlSnippet(el: Element, maxLength = 120): string {
  const raw = el.outerHTML;
  return raw.length > maxLength ? raw.slice(0, maxLength) + '\u2026' : raw;
}

export function escapeCssIdentifier(value: string): string {
  return Array.from(value)
    .map((char, index, chars) => {
      const code = char.codePointAt(0) ?? 0;
      if (code === 0) return '\uFFFD';
      const isDigit = code >= 0x30 && code <= 0x39;
      if (
        (code >= 0x1 && code <= 0x1f) ||
        code === 0x7f ||
        (isDigit && (index === 0 || (index === 1 && chars[0] === '-')))
      ) {
        return `\\${code.toString(16)} `;
      }
      if (char === '-' && chars.length === 1) return '\\-';
      if (code >= 0x80 || /[\w-]/.test(char)) return char;
      return `\\${char}`;
    })
    .join('');
}

export function isRendered(el: Element): boolean {
  if (typeof el.checkVisibility === 'function') {
    return el.checkVisibility({ visibilityProperty: true });
  }
  for (let current: Element | null = el; current; current = current.parentElement) {
    if (current.hasAttribute('hidden')) return false;
    if (getComputedStyle(current).display === 'none') return false;
  }
  return getComputedStyle(el).visibility !== 'hidden';
}

export function describeElements(
  elements: Element[]
): Pick<Issue, 'count' | 'elements' | 'selector' | 'htmlSnippet'> {
  const described = elements.slice(0, MAX_ISSUE_ELEMENTS).map((el) => ({
    selector: getCssSelector(el),
    htmlSnippet: getHtmlSnippet(el),
  }));
  return {
    count: elements.length,
    elements: described,
    selector: described[0]?.selector,
    htmlSnippet: described[0]?.htmlSnippet,
  };
}

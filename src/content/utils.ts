import type { Issue } from './types';

export const MAX_ISSUE_ELEMENTS = 25;

export const NESTED_SELECTOR_SEPARATOR = ' >>> ';

export function getCssSelector(el: Element): string {
  const parts: string[] = [];
  let current: Element | null = el;

  while (current && current !== current.ownerDocument.documentElement) {
    let segment = current.localName;

    if (current.id) {
      segment += `#${escapeCssIdentifier(current.id)}`;
      parts.unshift(segment);
      break;
    }

    const firstClass = current.getAttribute('class')?.trim().split(/\s+/)[0];
    if (firstClass) segment += `.${escapeCssIdentifier(firstClass)}`;

    const parent: Element | null = current.parentElement;
    const siblings = Array.from(
      (parent ?? current.parentNode)?.children ?? []
    ).filter((c) => c.localName === current!.localName);
    if (siblings.length > 1) {
      segment += `:nth-of-type(${siblings.indexOf(current) + 1})`;
    }

    parts.unshift(segment);
    current = parent;
  }

  const selector = parts.join(' > ') || el.localName;
  const container = getContainingElement(el);
  return container
    ? `${getCssSelector(container)}${NESTED_SELECTOR_SEPARATOR}${selector}`
    : selector;
}

export function resolveSelector(selector: string): Element | null {
  let root: ParentNode | null = document;
  let found: Element | null = null;
  for (const part of selector.split(NESTED_SELECTOR_SEPARATOR)) {
    if (!root) return null;
    try {
      found = root.querySelector(part);
    } catch {
      return null;
    }
    if (!found) return null;
    root =
      found.shadowRoot ??
      (found.localName === 'iframe' ? frameDocument(found) : null);
  }
  return found;
}

function getContainingElement(el: Element): Element | null {
  const root = el.getRootNode();
  if ('host' in root) return (root as ShadowRoot).host;
  if (root.nodeType === Node.DOCUMENT_NODE && root !== document) {
    return (root as Document).defaultView?.frameElement ?? null;
  }
  return null;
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

export function styleOf(el: Element): CSSStyleDeclaration {
  return (el.ownerDocument.defaultView ?? window).getComputedStyle(el);
}

export function isRendered(el: Element): boolean {
  if (typeof el.checkVisibility === 'function') {
    return el.checkVisibility({ visibilityProperty: true });
  }
  for (let current: Element | null = el; current; current = current.parentElement) {
    if (current.hasAttribute('hidden')) return false;
    if (styleOf(current).display === 'none') return false;
  }
  return styleOf(el).visibility !== 'hidden';
}

export function isAriaHidden(el: Element): boolean {
  for (let current: Element | null = el; current; ) {
    if (current.closest('[aria-hidden="true"]')) return true;
    const root = current.getRootNode();
    current = 'host' in root ? (root as ShadowRoot).host : null;
  }
  return false;
}

export interface QueryScope {
  elements: Element[] | null;
}

function frameDocument(el: Element): Document | null {
  try {
    return (el as HTMLIFrameElement).contentDocument;
  } catch {
    return null;
  }
}

export function createScope(includeFrames = false): QueryScope {
  const elements: Element[] = [];
  let nested = false;
  const visit = (root: ParentNode): void => {
    for (const el of Array.from(root.querySelectorAll('*'))) {
      elements.push(el);
      const inner =
        el.shadowRoot ??
        (includeFrames && el.localName === 'iframe' ? frameDocument(el) : null);
      if (inner) {
        nested = true;
        visit(inner);
      }
    }
  };
  visit(document);
  return { elements: nested ? elements : null };
}

export function queryAll<T extends Element = Element>(
  scope: QueryScope,
  selector: string
): T[] {
  return scope.elements
    ? (scope.elements.filter((el) => el.matches(selector)) as T[])
    : Array.from(document.querySelectorAll<T>(selector));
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

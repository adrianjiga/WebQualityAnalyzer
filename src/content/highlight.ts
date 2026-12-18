import { resolveSelector } from './utils';

const HIGHLIGHT_MS = 2500;
const restoreTimers = new WeakMap<Element, () => void>();

export function highlightElement(selector: string): boolean {
  const el = resolveSelector(selector);
  if (!el) return false;

  restoreTimers.get(el)?.();
  const target = el as HTMLElement;
  const previous = {
    outline: target.style.outline,
    outlineOffset: target.style.outlineOffset,
  };
  target.scrollIntoView?.({ block: 'center', inline: 'nearest' });
  target.style.outline = '3px solid #f59e0b';
  target.style.outlineOffset = '2px';

  const timer = setTimeout(restore, HIGHLIGHT_MS);
  function restore(): void {
    clearTimeout(timer);
    target.style.outline = previous.outline;
    target.style.outlineOffset = previous.outlineOffset;
    restoreTimers.delete(el as Element);
  }
  restoreTimers.set(el, restore);
  return true;
}

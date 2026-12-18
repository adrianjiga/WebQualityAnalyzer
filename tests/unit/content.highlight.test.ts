import { highlightElement } from '../../src/content/highlight';
import { getCssSelector, resolveSelector } from '../../src/content/utils';
import '../../src/content/content';
import { ANALYZER_GLOBAL, InjectedAnalyzer } from '../../src/shared/injection';

describe('resolveSelector', () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it('finds a plain element', () => {
    const img = document.body.appendChild(document.createElement('img'));
    expect(resolveSelector(getCssSelector(img))).toBe(img);
  });

  it('follows a selector into a shadow root and a frame', () => {
    const host = document.body.appendChild(document.createElement('div'));
    host.id = 'card';
    const inner = host
      .attachShadow({ mode: 'open' })
      .appendChild(document.createElement('img'));
    const frame = document.body.appendChild(document.createElement('iframe'));
    frame.id = 'embed';
    const framed = (frame.contentDocument as Document).body.appendChild(
      (frame.contentDocument as Document).createElement('input')
    );
    expect(resolveSelector(getCssSelector(inner))).toBe(inner);
    expect(resolveSelector(getCssSelector(framed))).toBe(framed);
  });

  it('returns null for a missing element, a missing container or invalid CSS', () => {
    document.body.appendChild(document.createElement('div')).id = 'plain';
    expect(resolveSelector('img')).toBeNull();
    expect(resolveSelector('div#plain >>> img')).toBeNull();
    expect(resolveSelector('div#gone >>> img')).toBeNull();
    expect(resolveSelector('a[')).toBeNull();
  });
});

describe('highlightElement', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    document.body.replaceChildren();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('scrolls to the element, outlines it, then restores its style', () => {
    const img = document.body.appendChild(document.createElement('img'));
    img.style.outline = '1px dotted red';
    img.scrollIntoView = jest.fn();

    expect(highlightElement('img')).toBe(true);
    expect(img.scrollIntoView).toHaveBeenCalledWith({
      block: 'center',
      inline: 'nearest',
    });
    expect(img.style.outline).toContain('3px solid');

    jest.advanceTimersByTime(2500);
    expect(img.style.outline).toBe('1px dotted red');
  });

  it('keeps the original style when highlighted twice in a row', () => {
    const img = document.body.appendChild(document.createElement('img'));
    highlightElement('img');
    jest.advanceTimersByTime(1000);
    highlightElement('img');
    jest.advanceTimersByTime(2500);
    expect(img.style.outline).toBe('');
  });

  it('returns false when nothing matches', () => {
    expect(highlightElement('img')).toBe(false);
  });

  it('is exposed on the injected global and rejects non-string input', () => {
    const analyzer = (globalThis as unknown as Record<string, InjectedAnalyzer>)[
      ANALYZER_GLOBAL
    ];
    document.body.appendChild(document.createElement('img'));
    expect(analyzer.highlight('img')).toBe(true);
    expect(analyzer.highlight({ selector: 'img' })).toBe(false);
  });
});

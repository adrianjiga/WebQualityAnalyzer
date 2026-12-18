import { analyzeSEO } from '../../src/content/analyzers/seo';
import { DEFAULT_SETTINGS } from '../../src/shared/settings';
import {
  appendMeta,
  appendLink,
  appendH1,
  appendViewport,
} from '../helpers/helpers';

beforeEach(() => {
  document.head.replaceChildren();
  document.body.replaceChildren();
  appendViewport();
  document.title = '';
});

// ══════════════════════════════════════════════════════════════════════════════
// analyzeSEO
// ══════════════════════════════════════════════════════════════════════════════
describe('analyzeSEO', () => {
  // NOTE: Always set document.title AFTER any head manipulation, because
  // jsdom removes the <title> element when head children change.
  const GOOD_TITLE = 'A Good Page Title Here'; // 22 chars (within 10-60)
  const GOOD_META = 'A'.repeat(130);            // 130 chars (within 120-160)

  function setupIdealSEOPage(): void {
    appendMeta({ name: 'description', content: GOOD_META });
    appendLink({ rel: 'canonical', href: 'https://example.com/' });
    appendMeta({ property: 'og:title', content: 'Title' });
    appendMeta({ property: 'og:description', content: 'Description' });
    document.title = GOOD_TITLE; // must be set AFTER head manipulation
    appendH1();
  }

  it('returns score 100 and no issues for a fully-optimised page', () => {
    setupIdealSEOPage();
    const result = analyzeSEO();
    expect(result.score).toBe(100);
    expect(result.issues).toHaveLength(0);
  });

  // ── Page title ──────────────────────────────────────────────────────────────
  describe('page title', () => {
    it('deducts 25 points for a missing title', () => {
      appendMeta({ name: 'description', content: GOOD_META });
      // title remains '' — no document.title assignment
      appendH1();
      const result = analyzeSEO();
      const issue = result.issues.find((i) => i.type === 'Page Title');
      expect(issue?.message).toBe('Page has no title');
      expect(issue?.severity).toBe('high');
      expect(result.score).toBe(75);
    });

    it('uses the configured missing-title deduction', () => {
      appendMeta({ name: 'description', content: GOOD_META });
      appendH1();
      const result = analyzeSEO({
        ...DEFAULT_SETTINGS.seo,
        noTitleDeduction: 7,
      });
      expect(result.score).toBe(93);
    });

    it('deducts 15 points for a title shorter than 10 characters', () => {
      appendMeta({ name: 'description', content: GOOD_META });
      document.title = 'Short'; // 5 chars — set AFTER head manipulation
      appendH1();
      const result = analyzeSEO();
      const issue = result.issues.find((i) => i.type === 'Page Title');
      expect(issue?.message).toBe('Page title is too short');
      expect(issue?.severity).toBe('medium');
      expect(result.score).toBe(85);
    });

    it('deducts 5 points for a title longer than 60 characters', () => {
      appendMeta({ name: 'description', content: GOOD_META });
      document.title = 'A'.repeat(61); // set AFTER head manipulation
      appendH1();
      const result = analyzeSEO();
      const issue = result.issues.find((i) => i.type === 'Page Title');
      expect(issue?.message).toBe('Page title is too long');
      expect(issue?.severity).toBe('low');
      expect(result.score).toBe(95);
    });

    it('does not flag a title of exactly 10 characters', () => {
      appendMeta({ name: 'description', content: GOOD_META });
      document.title = 'A'.repeat(10);
      appendH1();
      expect(analyzeSEO().issues.some((i) => i.type === 'Page Title')).toBe(false);
    });

    it('trims surrounding whitespace before measuring title length', () => {
      appendMeta({ name: 'description', content: GOOD_META });
      document.title = `   ${'A'.repeat(10)}   `;
      appendH1();

      expect(analyzeSEO().issues.some((i) => i.type === 'Page Title')).toBe(false);
    });

    it('does not flag a title of exactly 60 characters', () => {
      appendMeta({ name: 'description', content: GOOD_META });
      document.title = 'A'.repeat(60);
      appendH1();
      expect(analyzeSEO().issues.some((i) => i.type === 'Page Title')).toBe(false);
    });
  });

  // ── Meta description ────────────────────────────────────────────────────────
  describe('meta description', () => {
    it('treats a whitespace-only description as missing', () => {
      appendMeta({ name: 'description', content: '   ' });
      document.title = GOOD_TITLE;
      appendH1();

      expect(analyzeSEO().issues.some((i) => i.type === 'Meta Description')).toBe(true);
    });
    it('deducts 20 points for a missing meta description', () => {
      document.title = GOOD_TITLE;
      appendH1();
      const result = analyzeSEO();
      const issue = result.issues.find((i) => i.type === 'Meta Description');
      expect(issue?.message).toBe('Missing meta description');
      expect(issue?.severity).toBe('high');
    });

    it('deducts 20 points when the meta description has no content attribute', () => {
      appendMeta({ name: 'description' });
      document.title = GOOD_TITLE;
      appendH1();
      expect(
        analyzeSEO().issues.some(
          (i) =>
            i.type === 'Meta Description' &&
            i.message === 'Missing meta description'
        )
      ).toBe(true);
    });

    it('deducts 10 points for a meta description shorter than 120 characters', () => {
      appendMeta({ name: 'description', content: 'A'.repeat(50) });
      document.title = GOOD_TITLE;
      appendH1();
      const result = analyzeSEO();
      const issue = result.issues.find((i) => i.type === 'Meta Description');
      expect(issue?.message).toBe('Meta description is too short');
      expect(issue?.severity).toBe('medium');
      expect(result.score).toBe(90);
    });

    it('deducts 5 points for a meta description longer than 160 characters', () => {
      appendMeta({ name: 'description', content: 'A'.repeat(170) });
      document.title = GOOD_TITLE;
      appendH1();
      const result = analyzeSEO();
      const issue = result.issues.find((i) => i.type === 'Meta Description');
      expect(issue?.message).toBe('Meta description is too long');
      expect(issue?.severity).toBe('low');
      expect(result.score).toBe(95);
    });

    it('does not flag a meta description of exactly 120 characters', () => {
      appendMeta({ name: 'description', content: 'A'.repeat(120) });
      document.title = GOOD_TITLE;
      appendH1();
      expect(analyzeSEO().issues.some((i) => i.type === 'Meta Description')).toBe(false);
    });

    it('does not flag a meta description of exactly 160 characters', () => {
      appendMeta({ name: 'description', content: 'A'.repeat(160) });
      document.title = GOOD_TITLE;
      appendH1();
      expect(analyzeSEO().issues.some((i) => i.type === 'Meta Description')).toBe(false);
    });
  });

  // ── H1 heading ──────────────────────────────────────────────────────────────
  describe('H1 heading', () => {
    it('deducts 20 points when there is no H1', () => {
      appendMeta({ name: 'description', content: GOOD_META });
      document.title = GOOD_TITLE;
      const result = analyzeSEO();
      const issue = result.issues.find((i) => i.type === 'H1 Heading');
      expect(issue?.message).toBe('No H1 heading found');
      expect(issue?.severity).toBe('high');
      expect(result.score).toBe(80);
    });

    it('deducts 15 points for multiple H1 headings', () => {
      appendMeta({ name: 'description', content: GOOD_META });
      document.title = GOOD_TITLE;
      appendH1('First');
      appendH1('Second');
      const result = analyzeSEO();
      const issue = result.issues.find((i) => i.type === 'H1 Heading');
      expect(issue?.message).toContain('Multiple H1 headings found (2)');
      expect(issue?.severity).toBe('medium');
      expect(result.score).toBe(85);
    });

    it('sets selector on the multiple-H1 issue', () => {
      appendMeta({ name: 'description', content: GOOD_META });
      document.title = GOOD_TITLE;
      appendH1('First');
      appendH1('Second');
      const issue = analyzeSEO().issues.find((i) => i.type === 'H1 Heading');
      expect(issue?.selector).toBeDefined();
      expect(typeof issue?.selector).toBe('string');
    });

    it('sets htmlSnippet on the multiple-H1 issue', () => {
      appendMeta({ name: 'description', content: GOOD_META });
      document.title = GOOD_TITLE;
      appendH1('First');
      appendH1('Second');
      const issue = analyzeSEO().issues.find((i) => i.type === 'H1 Heading');
      expect(issue?.htmlSnippet).toBeDefined();
      expect(issue?.htmlSnippet).toContain('h1');
    });

    it('does not flag exactly one H1 heading', () => {
      appendMeta({ name: 'description', content: GOOD_META });
      document.title = GOOD_TITLE;
      appendH1('Just One');
      expect(analyzeSEO().issues.some((i) => i.type === 'H1 Heading')).toBe(false);
    });
  });

  // ── Indexing ────────────────────────────────────────────────────────────────
  describe('indexing', () => {
    it.each([
      ['robots', 'noindex, nofollow'],
      ['ROBOTS', 'NOINDEX'],
      ['googlebot', 'noindex'],
      ['robots', 'none'],
    ])('flags meta %s with content "%s"', (name, content) => {
      setupIdealSEOPage();
      appendMeta({ name, content });
      document.title = GOOD_TITLE;
      const result = analyzeSEO();
      const issue = result.issues.find((i) => i.type === 'Indexing');
      expect(issue?.severity).toBe('high');
      expect(result.score).toBe(75);
    });

    it('does not flag robots directives that allow indexing', () => {
      setupIdealSEOPage();
      appendMeta({ name: 'robots', content: 'index, follow, max-image-preview:large' });
      document.title = GOOD_TITLE;
      expect(analyzeSEO().issues).toHaveLength(0);
    });
  });

  // ── Viewport ────────────────────────────────────────────────────────────────
  describe('viewport', () => {
    it('deducts 10 points when the viewport meta tag is missing', () => {
      setupIdealSEOPage();
      document.querySelector('meta[name="viewport"]')?.remove();
      document.title = GOOD_TITLE;
      const result = analyzeSEO();
      const issue = result.issues.find((i) => i.type === 'Viewport');
      expect(issue?.severity).toBe('medium');
      expect(result.score).toBe(90);
    });

    it('treats a viewport tag with empty content as missing', () => {
      setupIdealSEOPage();
      document.querySelector('meta[name="viewport"]')?.setAttribute('content', ' ');
      expect(analyzeSEO().issues.some((i) => i.type === 'Viewport')).toBe(true);
    });
  });

  // ── Link text ───────────────────────────────────────────────────────────────
  describe('link text', () => {
    function appendAnchor(text: string, href: string | null = '/page'): HTMLAnchorElement {
      const a = document.createElement('a');
      if (href !== null) a.setAttribute('href', href);
      a.textContent = text;
      document.body.appendChild(a);
      return a;
    }

    it('flags links whose text does not describe the destination', () => {
      setupIdealSEOPage();
      const first = appendAnchor('Click here!');
      appendAnchor('  Read   more » ');
      appendAnchor('Pricing and plans');
      const result = analyzeSEO();
      const issue = result.issues.find((i) => i.type === 'Link Text');
      expect(issue?.message).toBe('2 links have non-descriptive text');
      expect(issue?.severity).toBe('low');
      expect(issue?.selector).toContain('a');
      expect(issue?.htmlSnippet).toBe(first.outerHTML);
      expect(result.score).toBe(98);
    });

    it('caps the deduction at 10 points', () => {
      setupIdealSEOPage();
      for (let i = 0; i < 15; i++) appendAnchor('more');
      expect(analyzeSEO().score).toBe(90);
    });

    it('ignores anchors without an href and descriptive links', () => {
      setupIdealSEOPage();
      appendAnchor('here', null);
      appendAnchor('Read more about pricing');
      expect(analyzeSEO().issues).toHaveLength(0);
    });
  });

  // ── Canonical and Open Graph suggestions ────────────────────────────────────
  describe('canonical and Open Graph suggestions', () => {
    it('suggests adding a canonical URL when none exists', () => {
      setupIdealSEOPage();
      document.querySelector('link[rel="canonical"]')?.remove();
      expect(analyzeSEO().suggestions).toContain(
        'Consider adding a canonical URL to prevent duplicate content issues'
      );
    });

    it('does not suggest canonical when a canonical link is present', () => {
      setupIdealSEOPage();
      expect(analyzeSEO().suggestions).not.toContain(
        'Consider adding a canonical URL to prevent duplicate content issues'
      );
    });

    it('suggests Open Graph tags when og:title is missing', () => {
      setupIdealSEOPage();
      document.querySelector('meta[property="og:title"]')?.remove();
      expect(analyzeSEO().suggestions).toContain(
        'Add Open Graph meta tags for better social media sharing'
      );
    });

    it('suggests Open Graph tags when og:description is missing', () => {
      setupIdealSEOPage();
      document.querySelector('meta[property="og:description"]')?.remove();
      expect(analyzeSEO().suggestions).toContain(
        'Add Open Graph meta tags for better social media sharing'
      );
    });

    it('does not suggest Open Graph when both og tags are present', () => {
      setupIdealSEOPage();
      expect(analyzeSEO().suggestions).not.toContain(
        'Add Open Graph meta tags for better social media sharing'
      );
    });
  });

  it('never returns a score below 0', () => {
    // Missing title (-25) + missing meta (-20) + no H1 (-20) = -65; capped at 0
    expect(analyzeSEO().score).toBeGreaterThanOrEqual(0);
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// analyzeSEO — custom settings
// ══════════════════════════════════════════════════════════════════════════════

describe('analyzeSEO with custom settings', () => {
  beforeEach(() => {
    document.head.replaceChildren();
    document.body.replaceChildren();
    // Always set title after head manipulation (jsdom quirk)
    document.title = 'Default Title For SEO Tests That Is Long Enough';
    appendMeta({ name: 'description', content: 'A'.repeat(130) });
    appendViewport();
    document.title = 'Default Title For SEO Tests That Is Long Enough';
    appendH1();
  });

  it('uses custom titleMinLength', () => {
    document.title = 'Short';
    const result = analyzeSEO({
      ...DEFAULT_SETTINGS.seo,
      titleMinLength: 20,
    });
    const issue = result.issues.find((i) => i.type === 'Page Title');
    expect(issue).toBeDefined();
    expect(issue?.message).toBe('Page title is too short');
  });

  it('uses custom titleMaxLength', () => {
    document.title = 'A'.repeat(50);
    const result = analyzeSEO({
      ...DEFAULT_SETTINGS.seo,
      titleMaxLength: 30,
    });
    const issue = result.issues.find((i) => i.type === 'Page Title');
    expect(issue).toBeDefined();
    expect(issue?.message).toBe('Page title is too long');
  });

  it('uses custom metaDescMinLength', () => {
    document.head.replaceChildren();
    appendMeta({ name: 'description', content: 'Short desc' });
    document.title = 'Default Title For SEO Tests That Is Long Enough';
    appendH1();
    const result = analyzeSEO({
      ...DEFAULT_SETTINGS.seo,
      metaDescMinLength: 5,
    });
    const issue = result.issues.find((i) => i.type === 'Meta Description');
    expect(issue).toBeUndefined();
  });

  it('uses custom noH1Deduction', () => {
    document.head.replaceChildren();
    document.body.replaceChildren();
    appendMeta({ name: 'description', content: 'A'.repeat(130) });
    appendViewport();
    document.title = 'Default Title For SEO Tests That Is Long Enough';
    const result = analyzeSEO({
      ...DEFAULT_SETTINGS.seo,
      noH1Deduction: 5,
    });
    expect(result.score).toBe(95);
  });

  it('uses custom multipleH1Deduction', () => {
    document.head.replaceChildren();
    appendMeta({ name: 'description', content: 'A'.repeat(130) });
    appendViewport();
    document.title = 'Default Title For SEO Tests That Is Long Enough';
    appendH1();
    appendH1();
    const result = analyzeSEO({
      ...DEFAULT_SETTINGS.seo,
      multipleH1Deduction: 5,
    });
    expect(result.score).toBe(95);
  });
});

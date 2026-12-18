import { analyzeAccessibility } from '../../src/content/analyzers/accessibility';
import { appendImg, appendInput, appendHeading } from '../helpers/helpers';

function append<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  text = ''
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.textContent = text;
  document.body.appendChild(el);
  return el;
}

beforeEach(() => {
  document.head.replaceChildren();
  document.body.replaceChildren();
});

// ══════════════════════════════════════════════════════════════════════════════
// analyzeAccessibility
// ══════════════════════════════════════════════════════════════════════════════
describe('analyzeAccessibility', () => {
  it('returns score 100 and no issues for an empty page', () => {
    const result = analyzeAccessibility();
    expect(result.score).toBe(100);
    expect(result.issues).toHaveLength(0);
  });

  // ── Image alt text ──────────────────────────────────────────────────────────
  describe('image alt text', () => {
    it('flags an image with no alt attribute', () => {
      appendImg('test.jpg');
      const result = analyzeAccessibility();
      const issue = result.issues.find((i) => i.type === 'Missing Alt Text');
      expect(issue).toBeDefined();
      expect(issue?.severity).toBe('high');
      expect(issue?.message).toContain('1 images missing alt text');
    });

    it('accepts an empty alt attribute as intentional decorative content', () => {
      appendImg('test.jpg', '');
      expect(
        analyzeAccessibility().issues.some((i) => i.type === 'Missing Alt Text')
      ).toBe(false);
    });

    it('flags an image with a whitespace-only alt attribute', () => {
      appendImg('test.jpg', '   ');
      expect(
        analyzeAccessibility().issues.some((i) => i.type === 'Missing Alt Text')
      ).toBe(true);
    });

    it('does not flag an image with a descriptive alt attribute', () => {
      appendImg('test.jpg', 'A dog playing');
      expect(
        analyzeAccessibility().issues.some((i) => i.type === 'Missing Alt Text')
      ).toBe(false);
    });

    it('accepts an image named by aria-label', () => {
      appendImg('x.jpg').setAttribute('aria-label', 'Image unavailable');
      expect(analyzeAccessibility().issues).toHaveLength(0);
    });

    it('accepts an image named by aria-labelledby', () => {
      const caption = document.createElement('span');
      caption.id = 'caption';
      caption.textContent = 'Team photo';
      document.body.appendChild(caption);
      appendImg('x.jpg').setAttribute('aria-labelledby', 'caption');
      expect(analyzeAccessibility().issues).toHaveLength(0);
    });

    it.each(['presentation', 'none'])('skips an image with role="%s"', (role) => {
      appendImg('x.jpg').setAttribute('role', role);
      expect(analyzeAccessibility().issues).toHaveLength(0);
    });

    it('skips an image inside an aria-hidden subtree', () => {
      const wrapper = document.createElement('div');
      wrapper.setAttribute('aria-hidden', 'true');
      wrapper.appendChild(appendImg('x.jpg'));
      document.body.appendChild(wrapper);
      expect(analyzeAccessibility().issues).toHaveLength(0);
    });

    it('skips images that are not rendered', () => {
      appendImg('a.jpg').hidden = true;
      appendImg('b.jpg').style.visibility = 'hidden';
      const wrapper = document.createElement('div');
      wrapper.style.display = 'none';
      wrapper.appendChild(appendImg('c.jpg'));
      document.body.appendChild(wrapper);
      expect(analyzeAccessibility().issues).toHaveLength(0);
    });

    it('uses the browser visibility check when it is available', () => {
      const img = appendImg('x.jpg');
      img.checkVisibility = jest.fn().mockReturnValue(false);
      expect(analyzeAccessibility().issues).toHaveLength(0);
      expect(img.checkVisibility).toHaveBeenCalledWith({
        visibilityProperty: true,
      });
    });

    it('deducts 3 points per image without alt text', () => {
      appendImg('a.jpg');
      appendImg('b.jpg');
      expect(analyzeAccessibility().score).toBe(100 - 2 * 3);
    });

    it('caps the alt-text deduction at 25 points', () => {
      // 10 images x 3 = 30, capped at 25 -> score 75
      for (let i = 0; i < 10; i++) appendImg('x.jpg');
      expect(analyzeAccessibility().score).toBe(75);
    });

    it('adds a suggestion to include alt text', () => {
      appendImg('test.jpg');
      expect(analyzeAccessibility().suggestions).toContain(
        'Add descriptive alt text to all images for screen readers'
      );
    });

    it('sets selector on the Missing Alt Text issue', () => {
      appendImg('test.jpg');
      const issue = analyzeAccessibility().issues.find(
        (i) => i.type === 'Missing Alt Text'
      );
      expect(issue?.selector).toBeDefined();
      expect(typeof issue?.selector).toBe('string');
      expect((issue?.selector ?? '').length).toBeGreaterThan(0);
    });

    it('sets htmlSnippet on the Missing Alt Text issue', () => {
      appendImg('test.jpg');
      const issue = analyzeAccessibility().issues.find(
        (i) => i.type === 'Missing Alt Text'
      );
      expect(issue?.htmlSnippet).toBeDefined();
      expect(issue?.htmlSnippet).toContain('img');
    });

    it('reports the correct count when multiple images lack alt text', () => {
      for (let i = 0; i < 3; i++) appendImg('x.jpg');
      const issue = analyzeAccessibility().issues.find(
        (i) => i.type === 'Missing Alt Text'
      );
      expect(issue?.message).toContain('3 images missing alt text');
    });
  });

  // ── Form labels ─────────────────────────────────────────────────────────────
  describe('form labels', () => {
    it('flags a text input with no label or aria-label', () => {
      appendInput('text');
      const result = analyzeAccessibility();
      const issue = result.issues.find((i) => i.type === 'Form Accessibility');
      expect(issue).toBeDefined();
      expect(issue?.severity).toBe('high');
    });

    it('flags an email input without a label', () => {
      appendInput('email');
      expect(
        analyzeAccessibility().issues.some((i) => i.type === 'Form Accessibility')
      ).toBe(true);
    });

    it('flags a password input without a label', () => {
      appendInput('password');
      expect(
        analyzeAccessibility().issues.some((i) => i.type === 'Form Accessibility')
      ).toBe(true);
    });

    it('flags a textarea without a label', () => {
      const ta = document.createElement('textarea');
      document.body.appendChild(ta);
      expect(
        analyzeAccessibility().issues.some((i) => i.type === 'Form Accessibility')
      ).toBe(true);
    });

    it('flags a select without a label', () => {
      const sel = document.createElement('select');
      const opt = document.createElement('option');
      opt.textContent = 'One';
      sel.appendChild(opt);
      document.body.appendChild(sel);
      expect(
        analyzeAccessibility().issues.some((i) => i.type === 'Form Accessibility')
      ).toBe(true);
    });

    it('does not flag an input that has a matching label[for]', () => {
      const label = document.createElement('label');
      label.setAttribute('for', 'name');
      label.textContent = 'Name';
      document.body.appendChild(label);
      appendInput('text', { id: 'name' });
      expect(
        analyzeAccessibility().issues.some((i) => i.type === 'Form Accessibility')
      ).toBe(false);
    });

    it('handles selector-special IDs without throwing', () => {
      appendInput('text', { id: 'name"]' });

      expect(() => analyzeAccessibility()).not.toThrow();
      expect(
        analyzeAccessibility().issues.some((i) => i.type === 'Form Accessibility')
      ).toBe(true);
    });

    it('matches labels for selector-special IDs', () => {
      const label = document.createElement('label');
      label.htmlFor = 'name"]';
      label.textContent = 'Name';
      document.body.appendChild(label);
      appendInput('text', { id: 'name"]' });

      expect(
        analyzeAccessibility().issues.some((i) => i.type === 'Form Accessibility')
      ).toBe(false);
    });

    it('does not flag an input that has an aria-label attribute', () => {
      appendInput('text', { ariaLabel: 'Search terms' });
      expect(
        analyzeAccessibility().issues.some((i) => i.type === 'Form Accessibility')
      ).toBe(false);
    });

    it('does not flag an input wrapped by a label', () => {
      const label = document.createElement('label');
      label.textContent = 'Name';
      const input = document.createElement('input');
      input.type = 'text';
      label.appendChild(input);
      document.body.appendChild(label);

      expect(
        analyzeAccessibility().issues.some((i) => i.type === 'Form Accessibility')
      ).toBe(false);
    });

    it('does not flag an input with a valid aria-labelledby reference', () => {
      const label = document.createElement('span');
      label.id = 'name-label';
      label.textContent = 'Name';
      const input = document.createElement('input');
      input.type = 'text';
      input.setAttribute('aria-labelledby', label.id);
      document.body.append(label, input);

      expect(
        analyzeAccessibility().issues.some((i) => i.type === 'Form Accessibility')
      ).toBe(false);
    });

    it('does not treat an empty aria-label as an accessible name', () => {
      appendInput('search', { ariaLabel: '   ' });

      expect(
        analyzeAccessibility().issues.some((i) => i.type === 'Form Accessibility')
      ).toBe(true);
    });

    it('checks search inputs for labels', () => {
      appendInput('search');

      expect(
        analyzeAccessibility().issues.some((i) => i.type === 'Form Accessibility')
      ).toBe(true);
    });

    it('flags an input that has an id but no matching label element', () => {
      appendInput('text', { id: 'orphan' });
      expect(
        analyzeAccessibility().issues.some((i) => i.type === 'Form Accessibility')
      ).toBe(true);
    });

    it('is not masked by an unrelated label that has no for attribute', () => {
      const label = document.createElement('label');
      label.textContent = 'Search';
      label.appendChild(appendInput('search'));
      document.body.appendChild(label);
      appendInput('text');
      appendInput('email');
      const issue = analyzeAccessibility().issues.find(
        (i) => i.type === 'Form Accessibility'
      );
      expect(issue?.message).toContain('2 form inputs');
    });

    it.each(['submit', 'button', 'reset', 'image'])(
      'does not ask for a label on input type="%s"',
      (type) => {
        appendInput(type);
        expect(
          analyzeAccessibility().issues.some((i) => i.type === 'Form Accessibility')
        ).toBe(false);
      }
    );

    it('accepts a title attribute as the accessible name', () => {
      appendInput('search').title = 'Search';
      expect(analyzeAccessibility().issues).toHaveLength(0);
    });

    it('skips inputs that are not rendered', () => {
      appendInput('text').hidden = true;
      appendInput('text').style.display = 'none';
      expect(analyzeAccessibility().issues).toHaveLength(0);
    });

    it('deducts 4 points per unlabelled input', () => {
      appendInput('text');
      appendInput('text');
      expect(analyzeAccessibility().score).toBe(100 - 2 * 4);
    });

    it('caps the label penalty at 20 points', () => {
      // 6 inputs x 4 = 24, capped at 20 -> score 80
      for (let i = 0; i < 6; i++) appendInput('text');
      expect(analyzeAccessibility().score).toBe(80);
    });

    it('adds a suggestion to add form labels', () => {
      appendInput('text');
      expect(analyzeAccessibility().suggestions).toContain(
        'Add labels or aria-label attributes to all form inputs'
      );
    });

    it('sets selector on the Form Accessibility issue', () => {
      appendInput('text');
      const issue = analyzeAccessibility().issues.find(
        (i) => i.type === 'Form Accessibility'
      );
      expect(issue?.selector).toBeDefined();
      expect(typeof issue?.selector).toBe('string');
      expect((issue?.selector ?? '').length).toBeGreaterThan(0);
    });

    it('sets htmlSnippet on the Form Accessibility issue', () => {
      appendInput('text');
      const issue = analyzeAccessibility().issues.find(
        (i) => i.type === 'Form Accessibility'
      );
      expect(issue?.htmlSnippet).toBeDefined();
      expect(issue?.htmlSnippet).toContain('input');
    });
  });

  // ── Heading hierarchy ───────────────────────────────────────────────────────
  describe('heading hierarchy', () => {
    it('does not treat the first heading level as a skipped level', () => {
      appendHeading(2, 'Section');
      appendHeading(3, 'Subsection');

      expect(
        analyzeAccessibility().issues.some((i) => i.type === 'Heading Hierarchy')
      ).toBe(false);
    });

    it('still flags a jump between headings after the first heading', () => {
      appendHeading(2, 'Section');
      appendHeading(4, 'Nested section');

      expect(
        analyzeAccessibility().issues.some((i) => i.type === 'Heading Hierarchy')
      ).toBe(true);
    });

    it('does not flag a sequential heading structure (h1 -> h2 -> h3)', () => {
      appendHeading(1, 'Title');
      appendHeading(2, 'Section');
      appendHeading(3, 'Sub');
      expect(
        analyzeAccessibility().issues.some(
          (i) => i.type === 'Heading Hierarchy'
        )
      ).toBe(false);
    });

    it('flags headings that skip a level (h1 -> h3)', () => {
      appendHeading(1, 'Title');
      appendHeading(3, 'Skipped');
      const issue = analyzeAccessibility().issues.find(
        (i) => i.type === 'Heading Hierarchy'
      );
      expect(issue).toBeDefined();
      expect(issue?.severity).toBe('medium');
      expect(issue?.message).toBe('Heading levels are not in proper order');
    });

    it('flags headings that skip multiple levels (h1 -> h4)', () => {
      appendHeading(1, 'Title');
      appendHeading(4, 'Deep');
      expect(
        analyzeAccessibility().issues.some(
          (i) => i.type === 'Heading Hierarchy'
        )
      ).toBe(true);
    });

    it('deducts 10 points for heading hierarchy issues', () => {
      appendHeading(1, 'Title');
      appendHeading(3, 'Skip');
      expect(analyzeAccessibility().score).toBe(90);
    });

    it('adds a suggestion for correct heading order', () => {
      appendHeading(1, 'Title');
      appendHeading(3, 'Skip');
      expect(analyzeAccessibility().suggestions).toContain(
        'Use heading levels in sequential order (h1, h2, h3, etc.)'
      );
    });

    it('does not flag a page with no headings', () => {
      const p = document.createElement('p');
      p.textContent = 'Just a paragraph';
      document.body.appendChild(p);
      expect(
        analyzeAccessibility().issues.some(
          (i) => i.type === 'Heading Hierarchy'
        )
      ).toBe(false);
    });

    it('does not flag a lone h1 heading', () => {
      appendHeading(1, 'Only Heading');
      expect(
        analyzeAccessibility().issues.some(
          (i) => i.type === 'Heading Hierarchy'
        )
      ).toBe(false);
    });

    it('does not flag sibling headings at the same level (h2 -> h2)', () => {
      appendHeading(1, 'Title');
      appendHeading(2, 'First');
      appendHeading(2, 'Second');
      expect(
        analyzeAccessibility().issues.some(
          (i) => i.type === 'Heading Hierarchy'
        )
      ).toBe(false);
    });
  });

  // ── Document language ───────────────────────────────────────────────────────
  describe('document language', () => {
    it.each([null, '', '  '])('deducts 10 points when lang is %p', (lang) => {
      if (lang === null) document.documentElement.removeAttribute('lang');
      else document.documentElement.setAttribute('lang', lang);
      const result = analyzeAccessibility();
      const issue = result.issues.find((i) => i.type === 'Document Language');
      expect(issue?.severity).toBe('high');
      expect(result.score).toBe(90);
      expect(result.suggestions).toContain(
        'Set the lang attribute on the <html> element'
      );
    });

    it('accepts a declared language', () => {
      document.documentElement.lang = 'en-GB';
      expect(analyzeAccessibility().issues).toHaveLength(0);
    });
  });

  // ── Image inputs ────────────────────────────────────────────────────────────
  describe('image inputs', () => {
    it('flags an image input without alt in the alt-text check', () => {
      appendInput('image');
      const issue = analyzeAccessibility().issues.find(
        (i) => i.type === 'Missing Alt Text'
      );
      expect(issue?.message).toBe('1 images missing alt text');
    });

    it.each(['alt', 'title', 'aria-label'])('accepts an image input named by %s', (attr) => {
      appendInput('image').setAttribute(attr, 'Search');
      expect(analyzeAccessibility().issues).toHaveLength(0);
    });
  });

  // ── Empty links and buttons ─────────────────────────────────────────────────
  describe('empty links', () => {
    it('flags links with no text or accessible name', () => {
      const first = append('a', { href: '/a' });
      append('a', { href: '/b' }).appendChild(document.createElement('i'));
      const decorative = document.createElement('img');
      decorative.alt = '';
      append('a', { href: '/c' }).appendChild(decorative);
      const result = analyzeAccessibility();
      const issue = result.issues.find((i) => i.type === 'Empty Links');
      expect(issue?.message).toBe('3 links have no text or accessible name');
      expect(issue?.severity).toBe('high');
      expect(issue?.htmlSnippet).toBe(first.outerHTML);
      expect(result.score).toBe(91);
    });

    it('caps the deduction at 15 points', () => {
      for (let i = 0; i < 8; i++) append('a', { href: `/${i}` });
      expect(analyzeAccessibility().score).toBe(85);
    });

    it('accepts links named by text, aria-label, title, image alt or a labelled child', () => {
      append('a', { href: '/a' }, 'Home');
      append('a', { href: '/b', 'aria-label': 'Cart' });
      append('a', { href: '/c', title: 'Profile' });
      const logo = document.createElement('img');
      logo.alt = 'Acme';
      append('a', { href: '/d' }).appendChild(logo);
      const icon = document.createElement('span');
      icon.setAttribute('aria-label', 'Search');
      append('a', { href: '/e' }).appendChild(icon);
      expect(analyzeAccessibility().issues).toHaveLength(0);
    });

    it('does not count text that is hidden from assistive technology', () => {
      const icon = document.createElement('span');
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = 'image';
      append('a', { href: '/a' }).appendChild(icon);
      const hiddenText = document.createElement('span');
      hiddenText.style.display = 'none';
      hiddenText.textContent = '2';
      append('a', { href: '/b' }).appendChild(hiddenText);
      const hiddenLabel = document.createElement('span');
      hiddenLabel.setAttribute('aria-hidden', 'true');
      hiddenLabel.appendChild(document.createElement('i')).title = 'Up';
      const link = append('a', { href: '/c' });
      link.appendChild(document.createComment('icon'));
      link.appendChild(hiddenLabel);
      const issue = analyzeAccessibility().issues.find(
        (i) => i.type === 'Empty Links'
      );
      expect(issue?.message).toBe('3 links have no text or accessible name');
    });

    it('counts text inside a display:contents wrapper', () => {
      const wrapper = document.createElement('div');
      wrapper.style.display = 'contents';
      wrapper.textContent = 'Headline';
      append('a', { href: '/a' }).appendChild(wrapper);
      expect(analyzeAccessibility().issues).toHaveLength(0);
    });

    it('accepts a link named by the title of a child element', () => {
      const arrow = document.createElement('div');
      arrow.title = 'upvote';
      append('a', { href: '/vote' }).appendChild(arrow);
      expect(analyzeAccessibility().issues).toHaveLength(0);
    });

    it('ignores anchors without href and links that are not rendered', () => {
      append('a');
      append('a', { href: '/a', hidden: '' });
      append('a', { href: '/b', 'aria-hidden': 'true' });
      expect(analyzeAccessibility().issues).toHaveLength(0);
    });
  });

  describe('empty buttons', () => {
    it('flags buttons with no text or accessible name', () => {
      append('button');
      append('div', { role: 'button' });
      append('input', { type: 'button' });
      const result = analyzeAccessibility();
      const issue = result.issues.find((i) => i.type === 'Empty Buttons');
      expect(issue?.message).toBe('3 buttons have no text or accessible name');
      expect(issue?.selector).toBe('body > button');
      expect(result.score).toBe(91);
    });

    it('accepts named buttons and inputs with a built-in label', () => {
      append('button', {}, 'Save');
      append('button', { 'aria-label': 'Close' });
      append('input', { type: 'button', value: 'Go' });
      append('input', { type: 'button', title: 'Go' });
      append('input', { type: 'button', 'aria-label': 'Go' });
      append('input', { type: 'submit' });
      append('input', { type: 'reset' });
      expect(analyzeAccessibility().issues).toHaveLength(0);
    });

    it('ignores buttons that are not rendered', () => {
      append('button', { hidden: '' });
      expect(analyzeAccessibility().issues).toHaveLength(0);
    });
  });

  // ── Colour-contrast and focus suggestions ───────────────────────────────────
  describe('colour-contrast and focus-indicator suggestions', () => {
    it('adds colour-contrast suggestion when inline colour styles exist', () => {
      const span = document.createElement('span');
      span.style.color = 'red';
      document.body.appendChild(span);
      expect(analyzeAccessibility().suggestions).toContain(
        'Inline color styles were found; manually check text/background contrast (this analyzer does not calculate contrast ratios)'
      );
    });

    it('does not add colour-contrast suggestion without inline colour styles', () => {
      const p = document.createElement('p');
      p.textContent = 'Plain text';
      document.body.appendChild(p);
      expect(analyzeAccessibility().suggestions).not.toContain(
        'Inline color styles were found; manually check text/background contrast (this analyzer does not calculate contrast ratios)'
      );
    });

    it('does not add an unverified focus-indicator suggestion', () => {
      const a = document.createElement('a');
      a.href = '#';
      a.textContent = 'Home';
      document.body.appendChild(a);
      expect(analyzeAccessibility().suggestions).toEqual([]);
    });
  });

  it('never returns a score below 0', () => {
    for (let i = 0; i < 20; i++) appendImg('x.jpg');
    for (let i = 0; i < 10; i++) appendInput('text');
    appendHeading(1, 'A');
    appendHeading(4, 'B');
    expect(analyzeAccessibility().score).toBeGreaterThanOrEqual(0);
  });

  it('accumulates penalties from multiple issue types', () => {
    // 1 image without alt (-3) + 1 input without label (-4) = score 93
    appendImg('x.jpg');
    appendInput('text');
    expect(analyzeAccessibility().score).toBe(93);
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// analyzeAccessibility — custom settings
// ══════════════════════════════════════════════════════════════════════════════
import { DEFAULT_SETTINGS } from '../../src/shared/settings';

describe('analyzeAccessibility with custom settings', () => {
  beforeEach(() => {
    document.head.replaceChildren();
    document.body.replaceChildren();
  });

  it('uses custom missingAltDeduction', () => {
    appendImg('a.jpg');
    appendImg('b.jpg');
    const result = analyzeAccessibility({
      ...DEFAULT_SETTINGS.accessibility,
      missingAltDeduction: 10,
    });
    // 2 images * 10 = 20, capped at 25 → score 80
    expect(result.score).toBe(80);
  });

  it('uses custom missingAltCap', () => {
    appendImg('a.jpg');
    appendImg('b.jpg');
    appendImg('c.jpg');
    const result = analyzeAccessibility({
      ...DEFAULT_SETTINGS.accessibility,
      missingAltDeduction: 3,
      missingAltCap: 5,
    });
    // 3 * 3 = 9, capped at 5 → score 95
    expect(result.score).toBe(95);
  });

  it('uses custom unlabelledInputDeduction', () => {
    appendInput('text');
    const result = analyzeAccessibility({
      ...DEFAULT_SETTINGS.accessibility,
      unlabelledInputDeduction: 8,
    });
    // 1 input * 8 = 8, capped at 20 → score 92
    expect(result.score).toBe(92);
  });

  it('uses custom headingHierarchyDeduction', () => {
    appendHeading(1, 'Title');
    appendHeading(3, 'Skipped');
    const result = analyzeAccessibility({
      ...DEFAULT_SETTINGS.accessibility,
      headingHierarchyDeduction: 20,
    });
    expect(result.score).toBe(80);
  });

  it('returns score 100 with no issues when enabled is true and page is clean', () => {
    const result = analyzeAccessibility(DEFAULT_SETTINGS.accessibility);
    expect(result.score).toBe(100);
    expect(result.issues).toHaveLength(0);
  });
});

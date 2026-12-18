import { analyzePage, collectIssues, MAX_ISSUE_ELEMENTS } from '../../src/index';
import { displayCategoryContent } from '../../src/popup/popup';
import {
  appendExternalAnchors,
  appendHeading,
  appendImg,
  appendImgs,
  appendInput,
  appendMeta,
  appendSpansWithStyle,
  addImageWithDimensions,
  appendExternalScripts,
  placeImagesAt,
} from '../helpers/helpers';
import { buildCategory } from '../helpers/popup';

beforeEach(() => {
  document.head.replaceChildren();
  document.body.replaceChildren();
});

afterEach(() => {
  jest.restoreAllMocks();
  document.documentElement.lang = 'en';
});

function appendEmpty(tag: 'a' | 'button', count: number): void {
  for (let i = 0; i < count; i++) {
    const el = document.createElement(tag);
    if (tag === 'a') el.setAttribute('href', `/p${i}`);
    document.body.appendChild(el);
  }
}

function appendAnchor(text: string): void {
  const a = document.createElement('a');
  a.href = '/somewhere';
  a.textContent = text;
  document.body.appendChild(a);
}

describe('issue rule ids', () => {
  it('gives every issue a stable rule id', () => {
    document.documentElement.removeAttribute('lang');
    appendMeta({ name: 'robots', content: 'noindex' });
    appendImg('a.jpg');
    appendInput('text');
    appendEmpty('a', 1);
    appendEmpty('button', 1);
    appendHeading(1);
    appendHeading(1);
    appendHeading(4);
    appendAnchor('click here');
    addImageWithDimensions(4000, 3000);
    placeImagesAt(window.innerHeight + 1000);
    appendImgs(4);
    appendExternalScripts(11);
    appendSpansWithStyle(21);
    appendExternalAnchors(1);

    const ids = collectIssues(analyzePage()).map((issue) => issue.ruleId);

    expect(ids.sort()).toEqual(
      [
        'button-name',
        'external-links',
        'external-resources',
        'h1-multiple',
        'heading-order',
        'html-lang',
        'image-alt',
        'image-size',
        'inline-styles',
        'label',
        'lazy-loading',
        'link-name',
        'link-text',
        'meta-description-missing',
        'noindex',
        'title-missing',
        'viewport',
      ].sort()
    );
  });

  it.each([
    ['title-too-short', 'Short', 'A'.repeat(130)],
    ['title-too-long', 'T'.repeat(90), 'A'.repeat(130)],
    ['meta-description-too-short', 'A reasonable page title', 'Short'],
    ['meta-description-too-long', 'A reasonable page title', 'A'.repeat(300)],
  ])('reports %s', (ruleId, title, description) => {
    appendMeta({ name: 'description', content: description });
    document.title = title;
    const ids = collectIssues(analyzePage()).map((issue) => issue.ruleId);
    expect(ids).toContain(ruleId);
    expect(ids).toContain('h1-missing');
  });
});

describe('issue elements', () => {
  it('lists every offending element with its selector and snippet', () => {
    const first = appendImg('a.jpg');
    const second = appendImg('b.jpg');
    const issue = collectIssues(analyzePage()).find(
      (i) => i.ruleId === 'image-alt'
    );
    expect(issue?.count).toBe(2);
    expect(issue?.elements).toEqual([
      { selector: 'body > img:nth-of-type(1)', htmlSnippet: first.outerHTML },
      { selector: 'body > img:nth-of-type(2)', htmlSnippet: second.outerHTML },
    ]);
    expect(issue?.selector).toBe('body > img:nth-of-type(1)');
    expect(issue?.htmlSnippet).toBe(first.outerHTML);
  });

  it('caps the element list but keeps the full count', () => {
    appendEmpty('a', MAX_ISSUE_ELEMENTS + 5);
    const issue = collectIssues(analyzePage()).find(
      (i) => i.ruleId === 'link-name'
    );
    expect(issue?.count).toBe(MAX_ISSUE_ELEMENTS + 5);
    expect(issue?.elements).toHaveLength(MAX_ISSUE_ELEMENTS);
  });

  it('reports every heading that skips a level', () => {
    appendHeading(1);
    appendHeading(3, 'First skip');
    appendHeading(4);
    appendHeading(6, 'Second skip');
    const issue = collectIssues(analyzePage()).find(
      (i) => i.ruleId === 'heading-order'
    );
    expect(issue?.elements?.map((e) => e.htmlSnippet)).toEqual([
      '<h3>First skip</h3>',
      '<h6>Second skip</h6>',
    ]);
  });

  it('omits elements for page-level issues', () => {
    const issue = collectIssues(analyzePage()).find(
      (i) => i.ruleId === 'viewport'
    );
    expect(issue).toBeDefined();
    expect(issue?.elements).toBeUndefined();
    expect(issue?.count).toBeUndefined();
  });
});

describe('popup element list', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  it('renders one row per element and a note when the list is capped', () => {
    displayCategoryContent(
      container,
      buildCategory(70, [
        {
          ruleId: 'image-alt',
          type: 'Missing Alt Text',
          message: '40 images missing alt text',
          severity: 'high',
          count: 40,
          elements: [
            { selector: 'img.a', htmlSnippet: '<img class="a">' },
            { selector: 'img.b', htmlSnippet: '<img class="b">' },
          ],
        },
      ]),
      '♿'
    );
    const rows = container.querySelectorAll('.issue-element');
    expect(rows).toHaveLength(2);
    expect(rows[1].querySelector('.issue-selector')?.textContent).toBe('img.b');
    expect(rows[1].querySelector('.issue-snippet')?.textContent).toBe(
      '<img class="b">'
    );
    expect(container.querySelector('.issue-elements-note')?.textContent).toBe(
      'Showing 2 of 40 elements'
    );
  });

  it('shows no note when every element is listed', () => {
    displayCategoryContent(
      container,
      buildCategory(90, [
        {
          ruleId: 'image-alt',
          type: 'Missing Alt Text',
          message: '1 images missing alt text',
          severity: 'high',
          count: 1,
          elements: [{ selector: 'img', htmlSnippet: '<img>' }],
        },
      ]),
      '♿'
    );
    expect(container.querySelectorAll('.issue-element')).toHaveLength(1);
    expect(container.querySelector('.issue-elements-note')).toBeNull();
  });

  it('renders no element list for an issue without elements', () => {
    displayCategoryContent(
      container,
      buildCategory(90, [
        {
          ruleId: 'viewport',
          type: 'Viewport',
          message: 'Missing viewport meta tag',
          severity: 'medium',
        },
      ]),
      '🔍'
    );
    expect(container.querySelector('.issue-elements')).toBeNull();
  });
});

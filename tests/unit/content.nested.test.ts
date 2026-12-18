import { analyzeAccessibility } from '../../src/content/analyzers/accessibility';
import { analyzeSEO } from '../../src/content/analyzers/seo';
import { analyzePerformance } from '../../src/content/analyzers/performance';
import {
  createScope,
  getCssSelector,
  isAriaHidden,
  queryAll,
} from '../../src/content/utils';
import { appendH1, appendMeta, appendViewport } from '../helpers/helpers';

function shadowHost(id: string, html: (root: ShadowRoot) => void): HTMLElement {
  const host = document.createElement('div');
  host.id = id;
  document.body.appendChild(host);
  html(host.attachShadow({ mode: 'open' }));
  return host;
}

function add<K extends keyof HTMLElementTagNameMap>(
  parent: ParentNode,
  tag: K,
  attrs: Record<string, string> = {},
  text = ''
): HTMLElementTagNameMap[K] {
  const el = (parent.ownerDocument ?? document).createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.textContent = text;
  parent.appendChild(el);
  return el;
}

function sameOriginFrame(): Document {
  const frame = document.createElement('iframe');
  frame.id = 'embed';
  document.body.appendChild(frame);
  return frame.contentDocument as Document;
}

beforeEach(() => {
  document.head.replaceChildren();
  document.body.replaceChildren();
});

describe('createScope and queryAll', () => {
  it('uses the document directly when nothing is nested', () => {
    add(document.body, 'p');
    const scope = createScope(true);
    expect(scope.elements).toBeNull();
    expect(queryAll(scope, 'p')).toHaveLength(1);
  });

  it('finds elements inside nested shadow roots in tree order', () => {
    add(document.body, 'h2', {}, 'before');
    shadowHost('outer', (root) => {
      add(root, 'h3', {}, 'outer');
      const inner = add(root, 'div');
      add(inner.attachShadow({ mode: 'open' }), 'h4', {}, 'inner');
    });
    add(document.body, 'h2', {}, 'after');
    const headings = queryAll(createScope(), 'h2, h3, h4').map(
      (h) => h.textContent
    );
    expect(headings).toEqual(['before', 'outer', 'inner', 'after']);
  });

  it('enters same-origin frames only when asked to', () => {
    add(sameOriginFrame().body, 'img');
    expect(queryAll(createScope(), 'img')).toHaveLength(0);
    expect(queryAll(createScope(true), 'img')).toHaveLength(1);
  });

  it('skips a frame whose document cannot be read', () => {
    const frame = add(document.body, 'iframe');
    Object.defineProperty(frame, 'contentDocument', {
      get: () => {
        throw new DOMException('cross-origin', 'SecurityError');
      },
    });
    expect(createScope(true).elements).toBeNull();
  });
});

describe('getCssSelector for nested elements', () => {
  it('prefixes the shadow host', () => {
    let img!: HTMLImageElement;
    shadowHost('card', (root) => {
      add(root, 'span');
      img = add(add(root, 'div', { class: 'media' }), 'img');
    });
    expect(getCssSelector(img)).toBe('div#card >>> div.media > img');
  });

  it('numbers siblings that sit directly in a shadow root', () => {
    let second!: HTMLElement;
    shadowHost('list', (root) => {
      add(root, 'p');
      second = add(root, 'p');
    });
    expect(getCssSelector(second)).toBe('div#list >>> p:nth-of-type(2)');
  });

  it('prefixes the frame element', () => {
    const input = add(sameOriginFrame().body, 'input');
    expect(getCssSelector(input)).toBe('iframe#embed >>> body > input');
  });
});

describe('isAriaHidden', () => {
  it('sees aria-hidden on an ancestor of the shadow host', () => {
    let img!: HTMLImageElement;
    const host = shadowHost('h', (root) => {
      img = add(root, 'img');
    });
    expect(isAriaHidden(img)).toBe(false);
    host.setAttribute('aria-hidden', 'true');
    expect(isAriaHidden(img)).toBe(true);
  });
});

describe('analyzers with nested content', () => {
  it('reports accessibility problems inside a shadow root', () => {
    shadowHost('widget', (root) => {
      add(root, 'img', { src: 'a.jpg' });
      add(root, 'input', { type: 'text' });
      add(root, 'a', { href: '/x' });
      add(root, 'button');
    });
    const result = analyzeAccessibility();
    expect(result.issues.map((i) => i.ruleId)).toEqual([
      'image-alt',
      'label',
      'link-name',
      'button-name',
    ]);
    expect(result.issues[0].selector).toBe('div#widget >>> img');
  });

  it('resolves labels and aria-labelledby inside the same shadow root', () => {
    shadowHost('form', (root) => {
      add(root, 'label', { for: 'name' }, 'Name');
      add(root, 'input', { id: 'name' });
      add(root, 'span', { id: 'hint' }, 'Email');
      add(root, 'input', { 'aria-labelledby': 'hint' });
    });
    expect(analyzeAccessibility().issues).toEqual([]);
  });

  it('names a shadow link by the content slotted into it', () => {
    const host = shadowHost('nav-link', (root) => {
      add(add(root, 'a', { href: '/docs' }), 'slot');
      add(add(root, 'a', { href: '/empty' }), 'slot', { name: 'unused' });
    });
    host.appendChild(document.createTextNode('Documentation'));
    const issue = analyzeAccessibility().issues.find(
      (i) => i.ruleId === 'link-name'
    );
    expect(issue?.count).toBe(1);
    expect(issue?.selector).toBe('div#nav-link >>> a:nth-of-type(2)');
  });

  it('reports accessibility problems inside a same-origin frame', () => {
    const doc = sameOriginFrame();
    add(doc.body, 'img', { src: 'a.jpg' });
    const hidden = add(doc.body, 'img', { src: 'b.jpg' });
    hidden.style.display = 'none';
    const issue = analyzeAccessibility().issues.find(
      (i) => i.ruleId === 'image-alt'
    );
    expect(issue?.count).toBe(1);
    expect(issue?.selector).toBe('iframe#embed >>> body > img:nth-of-type(1)');
  });

  it('checks heading order across a shadow boundary', () => {
    add(document.body, 'h1', {}, 'Title');
    shadowHost('section', (root) => add(root, 'h4', {}, 'Deep'));
    const issue = analyzeAccessibility().issues.find(
      (i) => i.ruleId === 'heading-order'
    );
    expect(issue?.selector).toBe('div#section >>> h4');
  });

  it('counts headings and links in shadow roots for SEO, but not in frames', () => {
    appendMeta({ name: 'description', content: 'A'.repeat(130) });
    appendViewport();
    document.title = 'A reasonable page title';
    appendH1();
    shadowHost('hero', (root) => {
      add(root, 'h1', {}, 'Second');
      add(root, 'a', { href: '/x' }, 'click here');
    });
    add(sameOriginFrame().body, 'h1', {}, 'Framed');
    const result = analyzeSEO();
    expect(result.issues.map((i) => [i.ruleId, i.count])).toEqual([
      ['h1-multiple', 2],
      ['link-text', 1],
    ]);
  });

  it('counts inline styles and new-tab links in shadow roots for performance', () => {
    shadowHost('promo', (root) => {
      for (let i = 0; i < 21; i++) add(root, 'span', { style: 'color: red' });
      add(root, 'a', { href: 'https://other.example/', target: '_blank' }, 'Out');
    });
    expect(analyzePerformance().issues.map((i) => i.ruleId)).toEqual([
      'inline-styles',
      'external-links',
    ]);
  });
});

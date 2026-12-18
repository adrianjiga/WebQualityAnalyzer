// ─── Shared DOM helpers for content analyser tests ───────────────────────────

export function appendImg(src: string, alt?: string): HTMLImageElement {
  const img = document.createElement('img');
  img.src = src;
  if (alt !== undefined) img.alt = alt;
  document.body.appendChild(img);
  return img;
}

export function appendInput(
  type: string,
  opts: { id?: string; ariaLabel?: string } = {}
): HTMLInputElement {
  const input = document.createElement('input');
  input.type = type;
  if (opts.id) input.id = opts.id;
  if (opts.ariaLabel) input.setAttribute('aria-label', opts.ariaLabel);
  document.body.appendChild(input);
  return input;
}

export function appendHeading(level: number, text = 'Heading'): HTMLElement {
  const h = document.createElement(`h${level}`) as HTMLElement;
  h.textContent = text;
  document.body.appendChild(h);
  return h;
}

export function appendMeta(attrs: Record<string, string>): HTMLMetaElement {
  const meta = document.createElement('meta');
  for (const [k, v] of Object.entries(attrs)) meta.setAttribute(k, v);
  document.head.appendChild(meta);
  return meta;
}

export function appendViewport(): HTMLMetaElement {
  return appendMeta({
    name: 'viewport',
    content: 'width=device-width, initial-scale=1',
  });
}

export function appendLink(attrs: Record<string, string>): HTMLLinkElement {
  const link = document.createElement('link');
  for (const [k, v] of Object.entries(attrs)) link.setAttribute(k, v);
  document.head.appendChild(link);
  return link;
}

export function appendH1(text = 'Main Heading'): HTMLHeadingElement {
  const h1 = document.createElement('h1') as HTMLHeadingElement;
  h1.textContent = text;
  document.body.appendChild(h1);
  return h1;
}

// jsdom always reports naturalWidth/naturalHeight as 0; override per element.
// loading="lazy" prevents the unrelated lazy-loading check from firing when
// many of these images are added in the same test.
export function addImageWithDimensions(
  naturalWidth: number,
  naturalHeight: number,
  src = 'http://example.com/image.jpg'
): HTMLImageElement {
  const img = document.createElement('img');
  img.src = src;
  img.setAttribute('loading', 'lazy');
  Object.defineProperty(img, 'naturalWidth', {
    get: () => naturalWidth,
    configurable: true,
  });
  Object.defineProperty(img, 'naturalHeight', {
    get: () => naturalHeight,
    configurable: true,
  });
  document.body.appendChild(img);
  return img;
}

export function appendImgs(count: number, src = 'x.jpg'): void {
  for (let i = 0; i < count; i++) {
    const img = document.createElement('img');
    img.src = src;
    document.body.appendChild(img);
  }
}

export function appendSpansWithStyle(count: number): void {
  for (let i = 0; i < count; i++) {
    const span = document.createElement('span');
    span.style.color = 'red';
    document.body.appendChild(span);
  }
}

export function appendExternalScripts(count: number): void {
  for (let i = 0; i < count; i++) {
    const script = document.createElement('script');
    script.src = `https://cdn.example.com/lib-${i}.js`;
    document.head.appendChild(script);
  }
}

export function appendExternalLinks(count: number): void {
  for (let i = 0; i < count; i++) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.setAttribute('href', `https://cdn.example.com/style-${i}.css`);
    document.head.appendChild(link);
  }
}

export function appendExternalAnchors(
  count: number,
  withRel = false,
  target: string | null = '_blank'
): void {
  for (let i = 0; i < count; i++) {
    const a = document.createElement('a');
    a.href = 'http://example.com';
    a.textContent = 'link';
    if (target) a.setAttribute('target', target);
    if (withRel) a.setAttribute('rel', 'noopener noreferrer');
    document.body.appendChild(a);
  }
}

// jsdom has no layout, so every element reports a zero rect. Move images to a
// given document offset to exercise viewport-dependent checks.
export function placeImagesAt(top: number): jest.SpyInstance {
  return jest
    .spyOn(HTMLImageElement.prototype, 'getBoundingClientRect')
    .mockReturnValue({ top, bottom: top, left: 0, right: 0, x: 0, y: top, width: 0, height: 0, toJSON: () => ({}) });
}

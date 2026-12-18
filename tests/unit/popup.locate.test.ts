import '../../src/content/content';
import {
  LAST_RESULT_KEY,
  loadLastResult,
  saveLastResult,
} from '../../src/popup/lastResult';
import {
  displayCategoryContent,
  initializePopup,
  locateElement,
  restoreLastResult,
  runAnalysis,
} from '../../src/popup/popup';
import { ANALYZER_GLOBAL } from '../../src/shared/injection';
import { buildCategory, buildResult, setupPopupDOM } from '../helpers/popup';

const session = chrome.storage.session as unknown as {
  get: jest.Mock;
  set: jest.Mock;
};
const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function useSessionStore(initial: Record<string, unknown> = {}): Record<string, unknown> {
  const store: Record<string, unknown> = { ...initial };
  session.get.mockImplementation((key: string) =>
    Promise.resolve(key in store ? { [key]: store[key] } : {})
  );
  session.set.mockImplementation((items: Record<string, unknown>) => {
    Object.assign(store, items);
    return Promise.resolve();
  });
  return store;
}

describe('last result storage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns a stored result only for the same tab and URL', async () => {
    useSessionStore();
    const result = buildResult({ score: 61 });
    await saveLastResult(7, 'https://example.com/a', result);
    expect(await loadLastResult(7, 'https://example.com/a')).toEqual(result);
    expect(await loadLastResult(7, 'https://example.com/b')).toBeNull();
    expect(await loadLastResult(8, 'https://example.com/a')).toBeNull();
  });

  it('keeps only the 20 most recent results', async () => {
    const store = useSessionStore();
    for (let i = 0; i < 25; i++) {
      const result = buildResult();
      result.pageInfo.timestamp = new Date(2026, 0, 1, 0, i).toISOString();
      await saveLastResult(i, `https://example.com/${i}`, result);
    }
    const ids = Object.keys(store[LAST_RESULT_KEY] as object).map(Number);
    expect(ids).toHaveLength(20);
    expect(Math.min(...ids)).toBe(5);
  });

  it('tolerates malformed stored data', async () => {
    useSessionStore({ [LAST_RESULT_KEY]: 'corrupt' });
    expect(await loadLastResult(1, 'https://example.com')).toBeNull();
  });

  it('does nothing when session storage is unavailable', async () => {
    const storage = chrome.storage as unknown as { session?: unknown };
    const original = storage.session;
    delete storage.session;
    await expect(
      saveLastResult(1, 'https://example.com', buildResult())
    ).resolves.toBeUndefined();
    expect(await loadLastResult(1, 'https://example.com')).toBeNull();
    storage.session = original;
  });
});

describe('popup restore and locate', () => {
  const tab = { id: 3, url: 'https://example.com/page' };

  beforeEach(() => {
    jest.clearAllMocks();
    setupPopupDOM();
    (chrome.storage.local.get as jest.Mock).mockResolvedValue({});
    (chrome.tabs.query as jest.Mock).mockResolvedValue([tab]);
    useSessionStore();
  });

  it('stores a completed analysis and restores it when the popup reopens', async () => {
    const result = buildResult({ score: 64 });
    (chrome.scripting.executeScript as jest.Mock).mockImplementation(
      (details: { files?: string[] }) =>
        Promise.resolve(details.files ? [] : [{ result }])
    );
    await runAnalysis();
    await flush();
    expect(await loadLastResult(tab.id, tab.url)).toEqual(result);

    setupPopupDOM();
    await runAnalysisFailure();
    setupPopupDOM();
    await restoreLastResult();

    expect(document.getElementById('overview-tab')?.textContent).toContain('64');
    expect(document.getElementById('page-url')?.textContent).toBe(tab.url);
    expect(document.getElementById('page-restored-note')?.textContent).toContain(
      'Analyze again to refresh'
    );
    expect(
      (document.getElementById('export-btn') as HTMLButtonElement).disabled
    ).toBe(false);
  });

  async function runAnalysisFailure(): Promise<void> {
    (chrome.scripting.executeScript as jest.Mock).mockRejectedValueOnce(
      new Error('blocked')
    );
    await runAnalysis();
  }

  it('restores nothing for a different URL, bad data or a missing tab', async () => {
    await saveLastResult(tab.id, 'https://example.com/other', buildResult());
    await runAnalysisFailure();
    await restoreLastResult();
    expect(document.getElementById('page-restored-note')).toBeNull();

    useSessionStore({
      [LAST_RESULT_KEY]: { [tab.id]: { url: tab.url, result: { score: 'bad' } } },
    });
    await restoreLastResult();
    expect(document.getElementById('page-restored-note')).toBeNull();

    (chrome.tabs.query as jest.Mock).mockRejectedValue(new Error('no tab'));
    await expect(restoreLastResult()).resolves.toBeUndefined();
  });

  it('removes the restored note when a new analysis starts', async () => {
    await saveLastResult(tab.id, tab.url, buildResult());
    await runAnalysisFailure();
    await restoreLastResult();
    expect(document.getElementById('page-restored-note')).not.toBeNull();
    await runAnalysisFailure();
    expect(document.getElementById('page-restored-note')).toBeNull();
  });

  function renderLocateButton(selector = 'body > img'): HTMLButtonElement {
    const container = document.createElement('div');
    document.body.appendChild(container);
    displayCategoryContent(
      container,
      buildCategory(90, [
        {
          ruleId: 'image-alt',
          type: 'Missing Alt Text',
          message: '1 images missing alt text',
          severity: 'high',
          count: 1,
          elements: [{ selector, htmlSnippet: '<img>' }],
        },
      ]),
      '♿'
    );
    return container.querySelector('.issue-locate') as HTMLButtonElement;
  }

  it('renders a locate button carrying the element selector', () => {
    const button = renderLocateButton('div.a"b > img');
    expect(button.textContent).toBe('Show on page');
    expect(button.dataset.selector).toBe('div.a"b > img');
  });

  it('asks the page to highlight the element and reports the outcome', async () => {
    jest.useFakeTimers();
    const button = renderLocateButton();
    (chrome.scripting.executeScript as jest.Mock).mockImplementation(
      (details: { files?: string[] }) =>
        Promise.resolve(details.files ? [] : [{ result: true }])
    );
    await locateElement(button);
    const call = (chrome.scripting.executeScript as jest.Mock).mock.calls.find(
      ([details]) => 'func' in details
    );
    expect(call[0].target).toEqual({ tabId: tab.id });
    expect(call[0].args).toEqual([ANALYZER_GLOBAL, 'body > img']);
    expect(button.textContent).toBe('Shown on page');
    jest.advanceTimersByTime(2000);
    expect(button.textContent).toBe('Show on page');
    jest.useRealTimers();
  });

  it('runs the injected highlight against the page global', async () => {
    const button = renderLocateButton('img#target');
    const img = document.body.appendChild(document.createElement('img'));
    img.id = 'target';
    (chrome.scripting.executeScript as jest.Mock).mockImplementation(
      (details: { files?: string[]; func?: (...a: unknown[]) => unknown; args?: unknown[] }) =>
        Promise.resolve(
          details.func ? [{ result: details.func(...(details.args ?? [])) }] : []
        )
    );
    await locateElement(button);
    expect(button.textContent).toBe('Shown on page');
    expect(img.style.outline).toContain('3px solid');
  });

  it('reports when the element is gone or the page cannot be reached', async () => {
    const button = renderLocateButton();
    (chrome.scripting.executeScript as jest.Mock).mockImplementation(
      (details: { files?: string[] }) =>
        Promise.resolve(details.files ? [] : [{ result: false }])
    );
    await locateElement(button);
    expect(button.textContent).toBe('Not found on page');

    (chrome.scripting.executeScript as jest.Mock).mockRejectedValue(new Error('x'));
    await locateElement(button);
    expect(button.textContent).toBe('Not found on page');

    (chrome.tabs.query as jest.Mock).mockResolvedValue([]);
    await locateElement(button);
    expect(button.textContent).toBe('Not found on page');
  });

  it('ignores a button without a selector and wires clicks through the document', async () => {
    const bare = document.createElement('button');
    await locateElement(bare);
    expect(chrome.scripting.executeScript).not.toHaveBeenCalled();

    initializePopup();
    const button = renderLocateButton();
    (chrome.scripting.executeScript as jest.Mock).mockImplementation(
      (details: { files?: string[] }) =>
        Promise.resolve(details.files ? [] : [{ result: true }])
    );
    button.click();
    await flush();
    await flush();
    expect(button.textContent).toBe('Shown on page');
  });
});

import type { AnalysisResult } from '../content/content';
import { browser } from '../shared/browser';

export const LAST_RESULT_KEY = 'lastAnalysis';
const MAX_STORED_RESULTS = 20;

interface StoredResult {
  url: string;
  result: AnalysisResult;
}

type StoredResults = Record<string, StoredResult>;

async function readAll(): Promise<StoredResults> {
  const area = browser.storage.session;
  if (!area) return {};
  const stored = (await area.get(LAST_RESULT_KEY))?.[LAST_RESULT_KEY];
  return typeof stored === 'object' && stored !== null
    ? (stored as StoredResults)
    : {};
}

export async function saveLastResult(
  tabId: number,
  url: string,
  result: AnalysisResult
): Promise<void> {
  const area = browser.storage.session;
  if (!area) return;
  const all = await readAll();
  all[String(tabId)] = { url, result };
  const newestFirst = Object.entries(all).sort(([, a], [, b]) =>
    b.result.pageInfo.timestamp.localeCompare(a.result.pageInfo.timestamp)
  );
  await area.set({
    [LAST_RESULT_KEY]: Object.fromEntries(
      newestFirst.slice(0, MAX_STORED_RESULTS)
    ),
  });
}

export async function loadLastResult(
  tabId: number,
  url: string
): Promise<unknown> {
  const stored = (await readAll())[String(tabId)];
  return stored && stored.url === url ? stored.result : null;
}

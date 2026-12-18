import { test as base, chromium } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { serveFixtures } from './pages';

interface ExtensionFixtures {
  context: BrowserContext;
  extensionId: string;
  openPopup: (target: Page) => Promise<Page>;
}

function prepareExtension(): { directory: string; id: string } {
  const directory = mkdtempSync(join(tmpdir(), 'wqa-extension-'));
  cpSync(resolve('dist', 'chrome'), directory, { recursive: true });

  const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const der = publicKey.export({ type: 'spki', format: 'der' });
  const id = Array.from(createHash('sha256').update(der).digest().subarray(0, 16))
    .flatMap((byte) => [byte >> 4, byte & 15])
    .map((nibble) => String.fromCharCode(97 + nibble))
    .join('');

  const manifestPath = join(directory, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.key = der.toString('base64');
  manifest.host_permissions = ['<all_urls>'];
  manifest.permissions = [...manifest.permissions, 'tabs'];
  writeFileSync(manifestPath, JSON.stringify(manifest));
  return { directory, id };
}

export const test = base.extend<ExtensionFixtures>({
  context: async ({}, use) => {
    const { directory, id } = prepareExtension();
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      args: [
        `--disable-extensions-except=${directory}`,
        `--load-extension=${directory}`,
      ],
    });
    await serveFixtures(context);
    Object.assign(context, { extensionId: id });
    await use(context);
    await context.close();
    rmSync(directory, { recursive: true, force: true });
  },

  extensionId: async ({ context }, use) => {
    await use((context as BrowserContext & { extensionId: string }).extensionId);
  },

  openPopup: async ({ context, extensionId }, use) => {
    await use(async (target) => {
      const popup = await context.newPage();
      await popup.addInitScript((targetUrl) => {
        const tabs = chrome.tabs;
        const queryAll = tabs.query.bind(tabs) as (
          filter: object
        ) => Promise<chrome.tabs.Tab[]>;
        const query = async (): Promise<chrome.tabs.Tab[]> =>
          (await queryAll({})).filter((tab) => tab.url === targetUrl);
        tabs.query = query as typeof tabs.query;
      }, target.url());
      await popup.goto(`chrome-extension://${extensionId}/popup.html`);
      return popup;
    });
  },
});

export { expect } from '@playwright/test';

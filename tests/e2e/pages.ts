import type { BrowserContext } from '@playwright/test';

export const ORIGIN = 'https://fixture.test';
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';

const PAGES: Record<string, string> = {
  '/': `<!doctype html>
<html lang="en">
  <head>
    <title>A perfectly reasonable page title</title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
  </head>
  <body>
    <h1>Fixture</h1>
    <div style="height: 3000px"></div>
    <img id="far" src="${PIXEL}">
    <div id="host"></div>
    <script>
      const root = document.getElementById('host').attachShadow({ mode: 'open' });
      const link = document.createElement('a');
      link.href = '/empty';
      root.appendChild(link);
    </script>
  </body>
</html>`,
  '/second': `<!doctype html>
<html lang="en">
  <head>
    <title>Second</title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
  </head>
  <body>
    <h1>Second page</h1>
    <input type="text">
  </body>
</html>`,
};

export async function serveFixtures(context: BrowserContext): Promise<void> {
  await context.route(`${ORIGIN}/**`, (route) => {
    const body = PAGES[new URL(route.request().url()).pathname];
    return body === undefined
      ? route.fulfill({ status: 404, body: 'not found' })
      : route.fulfill({ contentType: 'text/html', body });
  });
}

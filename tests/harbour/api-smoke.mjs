// Exercise the real frontend encryption client through the built TLS edge.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import process from 'node:process';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium, firefox, webkit } from '@playwright/test';
import { createServer } from 'vite';

const { AbortSignal, Headers, URL, crypto, fetch } = globalThis;
const [base, accessLog, traceId] = process.argv.slice(2);
assert.match(base ?? '', /^https:\/\/127\.0\.0\.1:[0-9]+$/);
assert.match(traceId ?? '', /^[0-9a-f]{32}$/);
assert.ok(accessLog);
assert.notEqual(process.env.NODE_TLS_REJECT_UNAUTHORIZED, '0', 'global TLS verification must stay enabled');

const plainFetch = (input, init = {}) => fetch(new URL(String(input), base), {
  ...init, signal: AbortSignal.timeout(10_000),
});
const vite = await createServer({
  configFile: false, cacheDir: '.git/local-docs/harbour-vite',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  appType: 'custom',
});

try {
  const { createSecureFetch } = await vite.ssrLoadModule('/src/crypto/secureFetch.ts');
  const wire = [];
  const secureFetch = createSecureFetch(async (input, init) => {
    const response = await plainFetch(input, init);
    wire.push({ path: String(input), init, contentType: response.headers.get('content-type') });
    return response;
  });
  const plain = await plainFetch('/api/sessions', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"boardId":"reference"}',
  });
  assert.equal(plain.status, 400);
  assert.equal((await plain.json()).code, 'ENCRYPTION_REQUIRED');

  const created = await secureFetch('/api/sessions', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"boardId":"reference"}',
  });
  assert.equal(created.status, 201);
  const session = await created.json();
  assert.match(session.sessionId, /^[A-Za-z0-9._-]+$/);
  const path = `/api/sessions/${session.sessionId}`;
  const sent = wire.find((entry) => entry.path === '/api/sessions');
  assert.ok(sent);
  assert.match(new Headers(sent.init.headers).get('X-Secure-Session'), /^[0-9a-f]{32}$/);
  assert.equal(new Headers(sent.init.headers).get('Content-Type'), 'application/vnd.gfq.secure+json');
  assert.deepEqual(Object.keys(JSON.parse(sent.init.body)), ['v', 'iv', 'ct']);
  assert.match(sent.contentType, /^application\/vnd\.gfq\.secure\+json/);

  const read = await secureFetch(path, { headers: {
    'X-Request-Id': 'spoofed-by-client', traceparent: `00-${traceId}-b7ad6b7169203331-01`,
  } });
  assert.equal(read.status, 200);
  assert.deepEqual((await read.json()).state.position, { x: 0, y: 0 });
  const requestId = read.headers.get('X-Request-Id');
  assert.match(requestId, /^[0-9a-f]{32}$/);
  assert.notEqual(requestId, 'spoofed-by-client');
  for (let attempt = 0; attempt < 20; attempt++) {
    if ((await readFile(accessLog, 'utf8')).includes(`"requestId":"${requestId}"`)) { break; }
    await sleep(100);
  }
  assert.ok((await readFile(accessLog, 'utf8')).includes(`"requestId":"${requestId}"`));
  assert.match(read.headers.get('ETag'), /^"[0-9]+"$/);
  const move = await secureFetch(`${path}/actions`, {
    method: 'POST', headers: {
      'Content-Type': 'application/json', 'If-Match': read.headers.get('ETag'),
      'Idempotency-Key': crypto.randomUUID(),
    }, body: '{"type":"move","direction":"east"}',
  });
  assert.equal(move.status, 200);
  assert.deepEqual((await move.json()).state.position, { x: 1, y: 0 });
  process.stdout.write('PASS encrypted handshake, session, GET and move with bound headers; edge request-id correlation\n');

  const before = await secureFetch(path);
  assert.equal(before.status, 200);
  const beforeState = (await before.json()).state;
  const oversized = await secureFetch(`${path}/actions`, {
    method: 'POST', body: JSON.stringify({ pad: 'x'.repeat(4096) }),
  });
  assert.equal(oversized.status, 413);
  assert.equal((await oversized.json()).code, 'PAYLOAD_TOO_LARGE');
  assert.ok(oversized.headers.get('Content-Security-Policy'));
  const afterSize = await secureFetch(path);
  assert.equal(afterSize.status, 200);
  assert.deepEqual((await afterSize.json()).state, beforeState);
  assert.equal(afterSize.headers.get('ETag'), before.headers.get('ETag'));
  process.stdout.write('PASS encrypted envelope over 2048 bytes receives 413 JSON without changing stored state\n');

  const burst = await Promise.all(Array.from({ length: 80 }, async () => {
    const response = await plainFetch(path);
    return { status: response.status, headers: response.headers, body: await response.json() };
  }));
  const limited = burst.find((response) => response.status === 429 && !response.headers.has('X-Lab-Release'));
  assert.ok(limited, 'the edge must refuse at least one burst request before it reaches the API');
  assert.equal(limited.body.code, 'TOO_MANY_REQUESTS');
  assert.equal(limited.headers.get('Retry-After'), '1');
  assert.match(limited.headers.get('X-Request-Id'), /^[0-9a-f]{32}$/);
  await sleep(2000);
  const afterBurst = await secureFetch(path);
  assert.equal(afterBurst.status, 200);
  assert.deepEqual((await afterBurst.json()).state, beforeState);
  assert.equal(afterBurst.headers.get('ETag'), before.headers.get('ETag'));
  process.stdout.write('PASS edge 429 JSON, Retry-After and request id; stored state unchanged after recovery\n');

  for (const browserType of [chromium, firefox, webkit]) {
    // shortcut: local macOS Firefox startup hangs; restore local coverage after the browser fix. Linux CI keeps it.
    if (process.platform === 'darwin' && process.env.GFQ_SKIP_LOCAL_FIREFOX === '1' && browserType.name() === 'firefox') continue;
    const browser = await browserType.launch();
    try {
      // Browsers use their own trust stores. This bypass is limited to the disposable smoke certificate;
      // Node requests above still validate that certificate through NODE_EXTRA_CA_CERTS.
      const page = await browser.newPage({ ignoreHTTPSErrors: true });
      const pageErrors = [];
      page.on('pageerror', (error) => pageErrors.push(error.message));
      await page.addInitScript(() => {
        globalThis.smokeCspViolations = [];
        globalThis.addEventListener('securitypolicyviolation', (event) => {
          globalThis.smokeCspViolations.push(event.violatedDirective);
        });
      });
      const response = await page.goto(base);
      assert.equal(response.status(), 200);
      assert.match(response.headers()['content-security-policy'], /script-src 'self'/);
      assert.equal(await page.evaluate(() => globalThis.isSecureContext && !!globalThis.crypto.subtle), true);
      const opened = page.waitForResponse((answer) => answer.url().endsWith('/api/sessions') && answer.request().method() === 'POST');
      await page.locator('#new-game').click();
      assert.equal((await opened).status(), 201);
      await page.locator('[data-field="position"]').filter({ hasText: '(0,0)' }).waitFor();
      assert.deepEqual(await page.evaluate(() => globalThis.smokeCspViolations), []);
      assert.deepEqual(pageErrors, []);
      process.stdout.write(`PASS built TLS site opens a voyage in ${browserType.name()} with WebCrypto and no CSP violations\n`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await vite.close();
}

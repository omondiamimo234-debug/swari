import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAllowedCorsOrigin } from '../serverSportsUrl';
import {
  buildApiUrl,
  getConfiguredApiBaseUrl,
  normalizeValidApiBaseUrl,
  readApiResponse,
  setRuntimeApiBaseUrl,
  subscribeApiBaseUrlChange,
} from '../src/utils/apiConfig';

test('CORS allows all 4 official SwariBet HTTPS origins', () => {
  const origins = [
    'https://swaribet.shop',
    'https://www.swaribet.shop',
    'https://swaribet.gt.tc',
    'https://www.swaribet.gt.tc',
  ];
  for (const origin of origins) {
    const allowed = resolveAllowedCorsOrigin({ origin, env: {} });
    assert.equal(allowed, origin, `Expected CORS to allow ${origin}`);
  }
});

test('CORS rejects arbitrary unknown third-party origins', () => {
  const allowed = resolveAllowedCorsOrigin({
    origin: 'https://evil-phishing-site.example.com',
    env: {},
  });
  assert.equal(allowed, null);
});

test('readApiResponse surfaces HTML 404 static hosting diagnostic cleanly', async () => {
  const html404 = new Response('<!DOCTYPE html><html><body>404 Not Found</body></html>', {
    status: 404,
    headers: { 'Content-Type': 'text/html' },
  });
  const parsed = await readApiResponse(html404);
  assert.equal(parsed.data, null);
  assert.match(parsed.errorText, /Backend API unreachable \(HTTP 404\): received HTML instead of JSON/i);
  assert.match(parsed.errorText, /VITE_API_BASE_URL/);
});

test('readApiResponse parses structured JSON error cleanly', async () => {
  const jsonErr = new Response(JSON.stringify({ ok: false, error: 'Route not found' }), {
    status: 404,
    headers: { 'Content-Type': 'application/json' },
  });
  const parsed = await readApiResponse(jsonErr);
  assert.equal(parsed.data?.ok, false);
  assert.equal(parsed.errorText, 'Route not found');
});

test('normalizeValidApiBaseUrl rejects static InfinityFree hosts and placeholders', () => {
  assert.equal(normalizeValidApiBaseUrl('https://swaribet.gt.tc'), '');
  assert.equal(normalizeValidApiBaseUrl('https://www.swaribet.gt.tc/'), '');
  assert.equal(normalizeValidApiBaseUrl('https://your-backend.example.com'), '');
  assert.equal(
    normalizeValidApiBaseUrl('https://api.swaribet-node-host.com///'),
    'https://api.swaribet-node-host.com'
  );
});

test('setRuntimeApiBaseUrl updates buildApiUrl dynamically and notifies subscribers', () => {
  const seen: string[] = [];
  const unsub = subscribeApiBaseUrlChange((next) => seen.push(next));
  try {
    const saved = setRuntimeApiBaseUrl('https://api.example-backend.com/');
    assert.equal(saved, 'https://api.example-backend.com');
    assert.equal(getConfiguredApiBaseUrl(), 'https://api.example-backend.com');
    assert.equal(
      buildApiUrl('/api/admin/firebase/env'),
      'https://api.example-backend.com/api/admin/firebase/env'
    );
    setRuntimeApiBaseUrl('');
    assert.equal(getConfiguredApiBaseUrl(), '');
    assert.deepEqual(seen, ['https://api.example-backend.com', '']);
  } finally {
    unsub();
    setRuntimeApiBaseUrl('');
  }
});


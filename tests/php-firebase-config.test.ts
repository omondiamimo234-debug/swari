import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  installGlobalApiFetchBridge,
  setRuntimeApiBaseUrl,
} from '../src/utils/apiConfig';
import {
  buildFirebasePhpUrl,
  callFirebaseConfigApi,
} from '../src/utils/firebaseConfigApi';

const ROOT = process.cwd();

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.resolve(ROOT, relPath), 'utf8');
}

function checkPhpStructure(filePath: string, source: string): void {
  assert.ok(source.startsWith('<?php'), `${filePath}: must start with <?php`);
  assert.ok(
    !/\bstr_starts_with\b|\bstr_ends_with\b|\bstr_contains\b/.test(source),
    `${filePath}: must avoid PHP 8-only string helpers for PHP 7.4+ compatibility`
  );

  let paren = 0;
  let brace = 0;
  let bracket = 0;
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1] ?? '';

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }
    if (inSingle) {
      if (ch === '\\') {
        i += 1;
      } else if (ch === "'") {
        inSingle = false;
      }
      continue;
    }
    if (inDouble) {
      if (ch === '\\') {
        i += 1;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i += 1;
      continue;
    }
    if (ch === '#') {
      inLineComment = true;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i += 1;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }

    if (ch === '(') paren += 1;
    else if (ch === ')') paren -= 1;
    else if (ch === '{') brace += 1;
    else if (ch === '}') brace -= 1;
    else if (ch === '[') bracket += 1;
    else if (ch === ']') bracket -= 1;

    assert.ok(paren >= 0, `${filePath}: unbalanced ) near index ${i}`);
    assert.ok(brace >= 0, `${filePath}: unbalanced } near index ${i}`);
    assert.ok(bracket >= 0, `${filePath}: unbalanced ] near index ${i}`);
  }

  assert.equal(inSingle, false, `${filePath}: unterminated single-quoted string`);
  assert.equal(inDouble, false, `${filePath}: unterminated double-quoted string`);
  assert.equal(inBlockComment, false, `${filePath}: unterminated block comment`);
  assert.equal(paren, 0, `${filePath}: unclosed (`);
  assert.equal(brace, 0, `${filePath}: unclosed {`);
  assert.equal(bracket, 0, `${filePath}: unclosed [`);
}

test('1. InfinityFree PHP and .htaccess files exist and pass static syntax & security audit', () => {
  const phpFiles = [
    'public/api/admin/firebase/_bootstrap.php',
    'public/api/admin/firebase/env.php',
    'public/api/admin/firebase/service-account.php',
    'public/api/admin/firebase/test.php',
    'public/api/admin/firebase/status.php',
    'public/api/admin/firebase/diagnose.php',
    'public/api/admin/integrations/outbound-ip.php',
    'public/private/index.php',
    'public/private/firebase/index.php',
  ];

  for (const rel of phpFiles) {
    const src = readRepoFile(rel);
    checkPhpStructure(rel, src);
  }

  const endpoints = [
    'public/api/admin/firebase/env.php',
    'public/api/admin/firebase/service-account.php',
    'public/api/admin/firebase/test.php',
    'public/api/admin/firebase/status.php',
    'public/api/admin/firebase/diagnose.php',
    'public/api/admin/integrations/outbound-ip.php',
  ];

  for (const ep of endpoints) {
    const src = readRepoFile(ep);
    assert.match(src, /define\('SWARIBET_API_ENTRYPOINT',\s*true\)/, `${ep}: must define SWARIBET_API_ENTRYPOINT`);
    assert.match(src, /swaribet_require_admin\(\)/, `${ep}: must enforce admin token verification`);
    assert.equal(src.includes('private_key'), false, `${ep}: must not reference raw private_key`);
  }

  const bootstrap = readRepoFile('public/api/admin/firebase/_bootstrap.php');
  assert.match(bootstrap, /SWARIBET_DEFAULT_PROJECT_ID',\s*'gen-lang-client-0944318272'/);
  assert.match(bootstrap, /SWARIBET_ADMIN_EMAIL',\s*'amivoncompanyltd@gmail\.com'/);
  assert.match(bootstrap, /openssl_verify\(/);
  assert.match(bootstrap, /set_error_handler\(/);
  assert.match(bootstrap, /set_exception_handler\(/);
  assert.match(bootstrap, /register_shutdown_function\(/);
  assert.match(bootstrap, /outside_web_root/);
  assert.match(bootstrap, /protected_private_dir/);
  assert.match(bootstrap, /aes-256-gcm/);
  assert.equal(
    /echo\s+[^;]*private_key|swaribet_send_json\([^;]*private_key/i.test(bootstrap),
    false,
    '_bootstrap.php must never output private_key'
  );

  // Storage bucket & database URL must remain optional (allowed empty '')
  assert.match(bootstrap, /leave blank if Firebase Storage is unused/i);
  assert.match(bootstrap, /leave blank if Realtime DB is unused/i);

  const htaccessChecks = [
    { file: 'public/.htaccess', mustContain: ['HTTP_AUTHORIZATION', 'private|\\.data|\\.git'] },
    { file: 'public/private/.htaccess', mustContain: ['Require all denied', 'Deny from all', 'Options -Indexes'] },
    { file: 'public/private/firebase/.htaccess', mustContain: ['Require all denied', 'Deny from all', 'Options -Indexes'] },
    { file: 'public/api/admin/firebase/.htaccess', mustContain: ['HTTP_AUTHORIZATION', '_bootstrap', 'display_errors Off'] },
  ];

  for (const item of htaccessChecks) {
    const body = readRepoFile(item.file);
    for (const token of item.mustContain) {
      assert.match(body, new RegExp(token), `${item.file} missing expected directive matching ${token}`);
    }
  }
});

test('2. Global API fetch bridge keeps same-origin .php scripts local even when VITE_API_BASE_URL is set', async () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const calledUrls: string[] = [];

  (globalThis as { window?: unknown }).window = {
    location: { origin: 'https://swaribet.shop' },
    fetch: async (input: RequestInfo | URL) => {
      calledUrls.push(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  };

  try {
    setRuntimeApiBaseUrl('https://api.external-node-backend.example');
    installGlobalApiFetchBridge();

    const wFetch = (globalThis as { window: { fetch: typeof fetch } }).window.fetch;
    await wFetch(buildFirebasePhpUrl('env'));
    await wFetch('/api/admin/firebase/service-account.php');
    await wFetch('/api/admin/auth/me');

    assert.equal(calledUrls[0], 'https://swaribet.shop/api/admin/firebase/env.php');
    assert.equal(calledUrls[1], '/api/admin/firebase/service-account.php');
    assert.equal(calledUrls[2], 'https://api.external-node-backend.example/api/admin/auth/me');
  } finally {
    setRuntimeApiBaseUrl('');
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

test('3. callFirebaseConfigApi handles PHP save, refresh, service-account upload/delete, and 401/403 unauthorized JSON responses', async () => {
  const prevFetch = globalThis.fetch;
  const prevWindow = (globalThis as { window?: unknown }).window;
  const requests: Array<{ url: string; method: string; auth: string; xAuth: string; body: string }> = [];

  (globalThis as { window?: unknown }).window = {
    location: { origin: 'https://swaribet.shop' },
  };

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const headers = new Headers(init?.headers);
    const method = (init?.method || 'GET').toUpperCase();
    const bodyStr = typeof init?.body === 'string' ? init.body : '';
    requests.push({
      url,
      method,
      auth: headers.get('Authorization') || '',
      xAuth: headers.get('X-Firebase-Auth') || '',
      body: bodyStr,
    });

    if (headers.get('Authorization') !== 'Bearer admin-valid-jwt') {
      return new Response(
        JSON.stringify({ ok: false, error: 'Administrator access requires verified Google Sign-In.' }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url.endsWith('/api/admin/firebase/env.php') && method === 'POST') {
      const parsed = JSON.parse(bodyStr);
      return new Response(
        JSON.stringify({
          ok: true,
          storageBackend: 'php_file',
          storageLabel: 'Protected PHP storage (htdocs/private/.htaccess locked)',
          env: {
            ...parsed,
            FIREBASE_SERVICE_ACCOUNT_JSON_SET: false,
            updatedBy: 'amivoncompanyltd@gmail.com',
            updatedAtIso: '2026-12-26T12:00:00Z',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url.endsWith('/api/admin/firebase/env.php') && method === 'GET') {
      return new Response(
        JSON.stringify({
          ok: true,
          storageBackend: 'php_file',
          storageLabel: 'Protected PHP storage (htdocs/private/.htaccess locked)',
          env: {
            FIREBASE_PROJECT_ID: 'gen-lang-client-0944318272',
            FIREBASE_STORAGE_BUCKET: '',
            FIREBASE_DATABASE_URL: '',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url.endsWith('/api/admin/firebase/service-account.php') && method === 'POST') {
      const parsed = JSON.parse(bodyStr);
      if (parsed.action === 'delete') {
        return new Response(
          JSON.stringify({
            ok: true,
            serviceAccount: { configured: false, activeSource: 'none' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          ok: true,
          serviceAccount: {
            configured: true,
            activeSource: 'service_account',
            projectId: 'gen-lang-client-0944318272',
            clientEmail: 'firebase-adminsdk-fbsvc@gen-lang-client-0944318272.iam.gserviceaccount.com',
            privateKeyId: 'ec7a13f237f9',
            storageLabel: 'Protected PHP storage outside web root',
            updatedAtIso: '2026-12-26T12:01:00Z',
          },
          primary: { status: 'ok', message: 'Verified Firestore REST access.' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response('<!DOCTYPE html><html>404</html>', { status: 404 });
  }) as typeof fetch;

  try {
    // 1) Unauthorized check returns PHP 403 directly without falling back
    const unauthRes = await callFirebaseConfigApi('env', {
      method: 'GET',
      token: 'non-admin-token',
    });
    assert.equal(unauthRes.ok, false);
    assert.equal(unauthRes.status, 403);
    assert.equal(unauthRes.viaPhp, true);
    assert.match(unauthRes.errorText, /Administrator access/i);

    // 2) Save Web App config with optional Storage Bucket & DB URL left blank
    const saveRes = await callFirebaseConfigApi('env', {
      method: 'POST',
      token: 'admin-valid-jwt',
      body: {
        FIREBASE_PROJECT_ID: 'gen-lang-client-0944318272',
        FIREBASE_DATABASE_URL: '',
        FIREBASE_STORAGE_BUCKET: '',
      },
    });
    assert.equal(saveRes.ok, true);
    assert.equal(saveRes.viaPhp, true);
    assert.equal(saveRes.data?.storageBackend, 'php_file');

    // 3) Refresh Web App config
    const refreshRes = await callFirebaseConfigApi('env', {
      method: 'GET',
      token: 'admin-valid-jwt',
    });
    assert.equal(refreshRes.ok, true);
    assert.equal((refreshRes.data?.env as Record<string, unknown>)?.FIREBASE_PROJECT_ID, 'gen-lang-client-0944318272');

    // 4) Upload service-account JSON and confirm response contains metadata only (no private_key)
    const uploadRes = await callFirebaseConfigApi('service-account', {
      method: 'POST',
      token: 'admin-valid-jwt',
      body: { target: 'primary', serviceAccountJson: '{"type":"service_account"}' },
    });
    assert.equal(uploadRes.ok, true);
    assert.equal(JSON.stringify(uploadRes.data).includes('PRIVATE KEY'), false);

    // 5) Delete service-account JSON via InfinityFree-safe POST action
    const deleteRes = await callFirebaseConfigApi('service-account', {
      method: 'POST',
      token: 'admin-valid-jwt',
      body: { action: 'delete', target: 'primary' },
    });
    assert.equal(deleteRes.ok, true);
    assert.equal((deleteRes.data?.serviceAccount as Record<string, unknown>)?.configured, false);

    // Verify dual auth headers were sent to .php URLs
    assert.equal(requests[1].url, 'https://swaribet.shop/api/admin/firebase/env.php');
    assert.equal(requests[1].auth, 'Bearer admin-valid-jwt');
    assert.equal(requests[1].xAuth, 'Bearer admin-valid-jwt');
  } finally {
    globalThis.fetch = prevFetch;
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

test('4. callFirebaseConfigApi falls back to Node route ONLY when local dev server returns raw <?php source', async () => {
  const prevFetch = globalThis.fetch;
  const prevWindow = (globalThis as { window?: unknown }).window;
  const hitUrls: string[] = [];

  (globalThis as { window?: unknown }).window = {
    location: { origin: 'http://localhost:3000' },
  };

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    hitUrls.push(url);
    if (url.endsWith('.php')) {
      return new Response('<?php\ndefine("SWARIBET_API_ENTRYPOINT", true);\n', {
        status: 200,
        headers: { 'Content-Type': 'application/octet-stream' },
      });
    }
    return new Response(JSON.stringify({ ok: true, storageBackend: 'local', env: {} }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const res = await callFirebaseConfigApi('env', {
      method: 'GET',
      token: 'dev-jwt',
    });
    assert.equal(res.ok, true);
    assert.equal(res.viaPhp, false);
    assert.equal(hitUrls[0], 'http://localhost:3000/api/admin/firebase/env.php');
    assert.equal(hitUrls[1], 'http://localhost:3000/api/admin/firebase/env');
  } finally {
    globalThis.fetch = prevFetch;
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

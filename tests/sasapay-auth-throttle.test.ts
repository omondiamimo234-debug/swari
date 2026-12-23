import assert from 'node:assert/strict';
import {
  InMemorySasaPayCacheBackend,
  SasaPayAuthService,
  computeRefreshTiming,
  parseRetryAfterMs,
} from '../serverSasaPayAuth';

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}`);
    console.error(err);
  }
}

const PROD_BASE = 'https://api.sasapay.app/api/v1';
const CLIENT_ID = 'sp_live_client_123';
const CLIENT_SECRET = 'sp_live_secret_SHOULD_NEVER_BE_BEARER';
const MERCHANT_CODE = '600999';

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

async function runAll() {
  // -------------------------------------------------------------------------
  // 1. First authentication + Basic credentials & Bearer isolation check
  // -------------------------------------------------------------------------
  await test('1. First authentication issues token once using Basic auth and caches 5-min pre-expiry refresh window', async () => {
    let clock = 1_700_000_000_000;
    let authCalls = 0;
    const backend = new InMemorySasaPayCacheBackend(() => clock);
    const service = new SasaPayAuthService({
      backend,
      nowFn: () => clock,
      fetchFn: async (input, init) => {
        const url = String(input);
        if (url.includes('/auth/token/')) {
          authCalls += 1;
          const authHeader = String((init?.headers as Record<string, string>)?.Authorization || '');
          assert.ok(authHeader.startsWith('Basic '), 'Auth must use Basic authentication');
          return jsonResponse({
            access_token: 'tok_first_live_1',
            token_type: 'Bearer',
            expires_in: 3600,
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      },
    });

    const res = await service.getAccessToken({
      baseUrl: PROD_BASE,
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
    });

    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.token, 'tok_first_live_1');
      assert.equal(res.cached, false);
      assert.equal(res.expiresInSec, 3600);
      assert.equal(res.expiresAtMs - res.refreshAfterMs, 5 * 60 * 1000);
    }
    assert.equal(authCalls, 1);
  });

  // -------------------------------------------------------------------------
  // 2. Repeated dashboard refreshes reuse cached token & cached balance
  // -------------------------------------------------------------------------
  await test('2. Repeated dashboard refreshes reuse valid token and balance cache without extra upstream calls', async () => {
    let clock = 1_700_000_000_000;
    let authCalls = 0;
    let balanceCalls = 0;
    const backend = new InMemorySasaPayCacheBackend(() => clock);
    const service = new SasaPayAuthService({
      backend,
      nowFn: () => clock,
      balanceCacheTtlMs: 45_000,
      manualRefreshCooldownMs: 20_000,
      fetchFn: async (input, init) => {
        const url = String(input);
        if (url.includes('/auth/token/')) {
          authCalls += 1;
          return jsonResponse({ access_token: 'tok_reused_2', expires_in: 3600 });
        }
        if (url.includes('/payments/check-balance/')) {
          balanceCalls += 1;
          const bearer = String((init?.headers as Record<string, string>)?.Authorization || '');
          assert.equal(bearer, 'Bearer tok_reused_2');
          return jsonResponse({
            status: true,
            data: {
              CurrencyCode: 'KES',
              OrgAccountBalance: '12500.50',
              Accounts: [{ account_label: 'Working Account', account_balance: '12500.50' }],
            },
          });
        }
        return jsonResponse({}, 404);
      },
    });

    for (let i = 0; i < 6; i += 1) {
      clock += 3_000; // 3s between dashboard refreshes (inside 45s balance cache)
      const bal = await service.getMerchantBalance({
        baseUrl: PROD_BASE,
        clientId: CLIENT_ID,
        clientSecret: CLIENT_SECRET,
        merchantCode: MERCHANT_CODE,
      });
      assert.equal(bal.ok, true);
      if (bal.ok) {
        assert.equal(bal.balance.orgAccountBalance, 12500.5);
        assert.equal(bal.fromCache, i > 0);
      }
    }
    assert.equal(authCalls, 1, 'Repeated refreshes must authenticate only once');
    assert.equal(balanceCalls, 1, 'Repeated refreshes inside TTL must hit balance API only once');

    // Manual force refresh within cooldown (20s) is also protected
    const manualCooldown = await service.getMerchantBalance({
      baseUrl: PROD_BASE,
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      merchantCode: MERCHANT_CODE,
      forceRefresh: true,
    });
    assert.equal(manualCooldown.ok, true);
    if (manualCooldown.ok) {
      assert.equal(manualCooldown.fromCache, true);
      assert.ok((manualCooldown.cooldownRemainingSec || 0) > 0);
    }
    assert.equal(balanceCalls, 1);
  });

  // -------------------------------------------------------------------------
  // 3. Multiple simultaneous balance requests coalesce cleanly
  // -------------------------------------------------------------------------
  await test('3. 10 simultaneous balance requests trigger only 1 auth call and 1 balance call', async () => {
    const clock = 1_700_000_000_000;
    let authCalls = 0;
    let balanceCalls = 0;
    const backend = new InMemorySasaPayCacheBackend(() => clock);
    const service = new SasaPayAuthService({
      backend,
      nowFn: () => clock,
      fetchFn: async (input) => {
        const url = String(input);
        await new Promise((r) => setTimeout(r, 25));
        if (url.includes('/auth/token/')) {
          authCalls += 1;
          return jsonResponse({ access_token: 'tok_singleflight_3', expires_in: 3600 });
        }
        if (url.includes('/payments/check-balance/')) {
          balanceCalls += 1;
          return jsonResponse({
            status: true,
            data: { CurrencyCode: 'KES', OrgAccountBalance: '8420.00' },
          });
        }
        return jsonResponse({}, 404);
      },
    });

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        service.getMerchantBalance({
          baseUrl: PROD_BASE,
          clientId: CLIENT_ID,
          clientSecret: CLIENT_SECRET,
          merchantCode: MERCHANT_CODE,
        })
      )
    );

    for (const r of results) {
      assert.equal(r.ok, true);
      if (r.ok) assert.equal(r.balance.orgAccountBalance, 8420);
    }
    assert.equal(authCalls, 1, 'Simultaneous requests must share one OAuth call');
    assert.equal(balanceCalls, 1, 'Simultaneous requests must share one balance call');
  });

  // -------------------------------------------------------------------------
  // 4. Token expiry & proactive 5-min renewal + preserving valid token on failed renewal
  // -------------------------------------------------------------------------
  await test('4. Proactive renewal 5 minutes before expiry & preserves existing valid token if renewal fails', async () => {
    let clock = 1_700_000_000_000;
    let authCalls = 0;
    let failNextAuth = false;
    const backend = new InMemorySasaPayCacheBackend(() => clock);
    const service = new SasaPayAuthService({
      backend,
      nowFn: () => clock,
      randomFn: () => 0,
      fetchFn: async () => {
        authCalls += 1;
        if (failNextAuth) {
          return jsonResponse({ detail: 'Request throttled. Too many requests.' }, 429, { 'Retry-After': '30' });
        }
        return jsonResponse({ access_token: `tok_gen_${authCalls}`, expires_in: 3600 });
      },
    });

    // Initial issue at t=0 (expires at 3600s, refreshAfter at 3300s)
    const first = await service.getAccessToken({ baseUrl: PROD_BASE, clientId: CLIENT_ID, clientSecret: CLIENT_SECRET });
    assert.equal(first.ok, true);
    assert.equal(authCalls, 1);

    // At 54 min (3240s): BEFORE 5-min refresh window -> reuse tok_gen_1
    clock += 3240 * 1000;
    const stillFresh = await service.getAccessToken({ baseUrl: PROD_BASE, clientId: CLIENT_ID, clientSecret: CLIENT_SECRET });
    assert.equal(stillFresh.ok, true);
    if (stillFresh.ok) {
      assert.equal(stillFresh.token, 'tok_gen_1');
      assert.equal(stillFresh.cached, true);
    }
    assert.equal(authCalls, 1);

    // At 56 min (3360s, 4 min before expiry): INSIDE 5-min refresh window, simulate 429!
    // Must preserve tok_gen_1 (NEVER overwrite existing valid token on failure!)
    clock += 120 * 1000;
    failNextAuth = true;
    const preserved = await service.getAccessToken({ baseUrl: PROD_BASE, clientId: CLIENT_ID, clientSecret: CLIENT_SECRET });
    assert.equal(preserved.ok, true, 'Must keep returning existing valid token when proactive renewal is throttled');
    if (preserved.ok) {
      assert.equal(preserved.token, 'tok_gen_1');
      assert.equal(preserved.throttledDuringRefresh, true);
    }
    assert.equal(authCalls, 2);

    // Advance 65s (still valid before 60m hard expiry, cooldown expired) -> SasaPay recovers -> renews cleanly
    clock += 65 * 1000;
    failNextAuth = false;
    const renewed = await service.getAccessToken({ baseUrl: PROD_BASE, clientId: CLIENT_ID, clientSecret: CLIENT_SECRET });
    assert.equal(renewed.ok, true);
    if (renewed.ok) {
      assert.equal(renewed.token, 'tok_gen_3');
      assert.equal(renewed.cached, false);
    }
    assert.equal(authCalls, 3);
  });

  // -------------------------------------------------------------------------
  // 5. HTTP 429 throttling: Retry-After + exponential backoff + cooldown block
  // -------------------------------------------------------------------------
  await test('5. HTTP 429 respects Retry-After, blocks stampedes during cooldown, applies backoff, and recovers cleanly', async () => {
    let clock = 1_700_000_000_000;
    let authCalls = 0;
    let mode: '429_header' | '429_drf_body' | 'ok' = '429_header';
    const backend = new InMemorySasaPayCacheBackend(() => clock);
    const service = new SasaPayAuthService({
      backend,
      nowFn: () => clock,
      randomFn: () => 0.5,
      base429BackoffMs: 15_000,
      fetchFn: async () => {
        authCalls += 1;
        if (mode === '429_header') {
          return jsonResponse({ detail: 'Request throttled. Too many requests.' }, 429, { 'Retry-After': '45' });
        }
        if (mode === '429_drf_body') {
          return jsonResponse({ detail: 'Request was throttled. Expected available in 75 seconds.' }, 429);
        }
        return jsonResponse({ access_token: 'tok_recovered_5', expires_in: 3600 });
      },
    });

    // First attempt hits 429 with Retry-After: 45s
    const err1 = await service.getAccessToken({ baseUrl: PROD_BASE, clientId: CLIENT_ID, clientSecret: CLIENT_SECRET });
    assert.equal(err1.ok, false);
    if (!err1.ok) {
      assert.equal(err1.status, 429);
      assert.equal(err1.throttled, true);
      assert.ok(err1.retryAfterSec >= 45);
    }
    assert.equal(authCalls, 1);

    // 10 requests 10s later MUST be blocked locally without calling SasaPay!
    clock += 10_000;
    for (let i = 0; i < 10; i += 1) {
      const blocked = await service.getAccessToken({ baseUrl: PROD_BASE, clientId: CLIENT_ID, clientSecret: CLIENT_SECRET });
      assert.equal(blocked.ok, false);
      if (!blocked.ok) {
        assert.equal(blocked.status, 429);
        assert.equal(blocked.throttled, true);
      }
    }
    assert.equal(authCalls, 1, 'No upstream auth attempts permitted while throttled');

    // After 45s cooldown expires, try again -> hits DRF 75s body throttle -> cooldown >= 75s
    clock += 36_000;
    mode = '429_drf_body';
    const err2 = await service.getAccessToken({ baseUrl: PROD_BASE, clientId: CLIENT_ID, clientSecret: CLIENT_SECRET });
    assert.equal(err2.ok, false);
    if (!err2.ok) {
      assert.equal(err2.status, 429);
      assert.ok(err2.retryAfterSec >= 75);
    }
    assert.equal(authCalls, 2);

    // Wait 76s and recover cleanly
    clock += 76_000;
    mode = 'ok';
    const recovered = await service.getAccessToken({ baseUrl: PROD_BASE, clientId: CLIENT_ID, clientSecret: CLIENT_SECRET });
    assert.equal(recovered.ok, true);
    if (recovered.ok) assert.equal(recovered.token, 'tok_recovered_5');
    assert.equal(authCalls, 3);
  });

  // -------------------------------------------------------------------------
  // 6. SasaPay temporary downtime preserves lastKnownBalance & never fakes success
  // -------------------------------------------------------------------------
  await test('6. Temporary SasaPay downtime returns ok:false with temporaryUnavailable & lastKnownBalance (never fake ok:true)', async () => {
    let clock = 1_700_000_000_000;
    let simulateDown = false;
    const backend = new InMemorySasaPayCacheBackend(() => clock);
    const service = new SasaPayAuthService({
      backend,
      nowFn: () => clock,
      balanceCacheTtlMs: 30_000,
      fetchFn: async (input) => {
        const url = String(input);
        if (url.includes('/auth/token/')) {
          return jsonResponse({ access_token: 'tok_downtime_6', expires_in: 3600 });
        }
        if (simulateDown) {
          return jsonResponse({ detail: 'Bad Gateway' }, 503);
        }
        return jsonResponse({
          status: true,
          data: { CurrencyCode: 'KES', OrgAccountBalance: '45120.75' },
        });
      },
    });

    const initial = await service.getMerchantBalance({
      baseUrl: PROD_BASE,
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      merchantCode: MERCHANT_CODE,
    });
    assert.equal(initial.ok, true);
    if (initial.ok) assert.equal(initial.balance.orgAccountBalance, 45120.75);

    // Advance past balance cache TTL while SasaPay suffers 503 outage
    clock += 35_000;
    simulateDown = true;

    const downRes = await service.getMerchantBalance({
      baseUrl: PROD_BASE,
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      merchantCode: MERCHANT_CODE,
    });
    assert.equal(downRes.ok, false, 'Must NEVER report ok:true when SasaPay API is down');
    if (!downRes.ok) {
      assert.equal(downRes.temporaryUnavailable, true);
      assert.equal(downRes.status, 503);
      assert.equal(downRes.lastKnownBalance?.orgAccountBalance, 45120.75);
    }
  });

  // -------------------------------------------------------------------------
  // 7. Render restart + multiple instances sharing Neon DB & distributed lock
  // -------------------------------------------------------------------------
  await test('7. Render restart and 2 simultaneous instances share Neon DB & distributed lock (only 1 auth call)', async () => {
    const clock = 1_700_000_000_000;
    let authCalls = 0;
    // Shared backend simulates Neon PostgreSQL across 2 separate Render instances / restarts
    const sharedNeonSim = new InMemorySasaPayCacheBackend(() => clock);

    const sharedFetch: typeof fetch = async () => {
      authCalls += 1;
      await new Promise((r) => setTimeout(r, 80)); // hold advisory lock briefly across instances
      return jsonResponse({ access_token: 'tok_shared_neon_7', expires_in: 3600 });
    };

    const instanceA = new SasaPayAuthService({
      backend: sharedNeonSim,
      nowFn: () => clock,
      fetchFn: sharedFetch,
    });
    const instanceB = new SasaPayAuthService({
      backend: sharedNeonSim,
      nowFn: () => clock,
      fetchFn: sharedFetch,
    });

    // Both Render instances boot cold at the exact same millisecond and request a token
    const [resA, resB] = await Promise.all([
      instanceA.getAccessToken({ baseUrl: PROD_BASE, clientId: CLIENT_ID, clientSecret: CLIENT_SECRET }),
      instanceB.getAccessToken({ baseUrl: PROD_BASE, clientId: CLIENT_ID, clientSecret: CLIENT_SECRET }),
    ]);

    assert.equal(resA.ok, true);
    assert.equal(resB.ok, true);
    if (resA.ok && resB.ok) {
      assert.equal(resA.token, 'tok_shared_neon_7');
      assert.equal(resB.token, 'tok_shared_neon_7');
    }
    assert.equal(authCalls, 1, 'Distributed lock + shared DB must allow only 1 auth call across Render instances');

    // Simulate Render restart: brand-new instanceC starts with clean in-memory state
    const instanceC = new SasaPayAuthService({
      backend: sharedNeonSim,
      nowFn: () => clock + 60_000,
      fetchFn: sharedFetch,
    });
    const resC = await instanceC.getAccessToken({
      baseUrl: PROD_BASE,
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
    });
    assert.equal(resC.ok, true);
    if (resC.ok) {
      assert.equal(resC.token, 'tok_shared_neon_7');
      assert.equal(resC.cached, true);
    }
    assert.equal(authCalls, 1, 'Restarted Render instance must reuse persisted Neon token without re-authenticating');
  });

  // -------------------------------------------------------------------------
  // 8. Successful merchant balance retrieval & Bearer token security guard
  // -------------------------------------------------------------------------
  await test('8. Successful merchant balance uses Bearer access token (never clientSecret) and parses accounts cleanly', async () => {
    const clock = 1_700_000_000_000;
    const backend = new InMemorySasaPayCacheBackend(() => clock);
    const service = new SasaPayAuthService({
      backend,
      nowFn: () => clock,
      fetchFn: async (input, init) => {
        const url = String(input);
        if (url.includes('/auth/token/')) {
          return jsonResponse({ access_token: 'tok_bal_live_8', expires_in: 3600 });
        }
        if (url.includes('/payments/check-balance/')) {
          const authHeader = String((init?.headers as Record<string, string>)?.Authorization || '');
          assert.equal(authHeader, 'Bearer tok_bal_live_8');
          assert.ok(!authHeader.includes(CLIENT_SECRET), 'Client secret must NEVER be sent as Bearer token');
          return jsonResponse({
            status: true,
            data: {
              CurrencyCode: 'KES',
              OrgAccountBalance: '150430.25',
              Accounts: [
                { account_label: 'Utility Account', account_balance: '120000.00' },
                { account_label: 'Working Account', account_balance: '30430.25' },
              ],
            },
          });
        }
        return jsonResponse({}, 404);
      },
    });

    const bal = await service.getMerchantBalance({
      baseUrl: PROD_BASE,
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      merchantCode: MERCHANT_CODE,
    });
    assert.equal(bal.ok, true);
    if (bal.ok) {
      assert.equal(bal.environment, 'production');
      assert.equal(bal.balance.currency, 'KES');
      assert.equal(bal.balance.orgAccountBalance, 150430.25);
      assert.equal(bal.balance.primaryPayoutLabel, 'Utility Account');
      assert.equal(bal.balance.primaryPayoutBalance, 120000);
      assert.equal(bal.balance.accounts.length, 2);
      assert.ok(Date.parse(bal.balance.checkedAtIso) > 0);
    }

    // Bonus check on helpers: Retry-After date & timing math
    const raDate = parseRetryAfterMs(new Date(clock + 90_000).toUTCString(), '', clock);
    assert.ok(raDate >= 89_000 && raDate <= 91_000);
    const timing = computeRefreshTiming(clock, 3600, 300_000);
    assert.equal(timing.expiresAtMs - timing.refreshAfterMs, 300_000);
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

void runAll();

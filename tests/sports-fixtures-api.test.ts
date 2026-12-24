import assert from 'node:assert/strict';
import {
  buildFixturesRequestUrl,
  buildLiveMatchesRequestUrl,
  clampFixturesLimit,
  extractRequestOrigin,
  normalizeFixturesDate,
  redactUrlForLogs,
  resolveAllowedCorsOrigin,
  resolveSportsApiBaseUrl,
} from '../serverSportsUrl';

let passed = 0;

function runTest(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

runTest('resolveSportsApiBaseUrl prioritizes explicit HTTPS URL and rejects relative/private URLs', () => {
  const res = resolveSportsApiBaseUrl({
    explicitBaseUrl: 'https://feeds.example.org/sports/',
    env: { RENDER_EXTERNAL_URL: 'https://swaribet-service.onrender.com' },
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.baseUrl, 'https://feeds.example.org/sports');
    assert.equal(res.source, 'explicit');
  }

  const relativeErr = resolveSportsApiBaseUrl({ explicitBaseUrl: '/api/v1/fixtures' });
  assert.equal(relativeErr.ok, false);

  const ssrfErr = resolveSportsApiBaseUrl({ explicitBaseUrl: 'https://169.254.169.254/latest' });
  assert.equal(ssrfErr.ok, false);

  const credsErr = resolveSportsApiBaseUrl({ explicitBaseUrl: 'https://user:pass@feeds.example.org' });
  assert.equal(credsErr.ok, false);
});

runTest('resolveSportsApiBaseUrl resolves SPORTS_API_BASE_URL, RENDER_EXTERNAL_URL, APP_URL, and requestOrigin', () => {
  const fromSportsEnv = resolveSportsApiBaseUrl({
    env: {
      SPORTS_API_BASE_URL: 'https://sports-gateway.example.org/',
      RENDER_EXTERNAL_URL: 'https://swaribet-service.onrender.com',
      APP_URL: 'https://swaribet.shop',
    },
  });
  assert.equal(fromSportsEnv.ok, true);
  if (fromSportsEnv.ok) {
    assert.equal(fromSportsEnv.baseUrl, 'https://sports-gateway.example.org');
    assert.equal(fromSportsEnv.source, 'env_sports');
  }

  const fromRenderEnv = resolveSportsApiBaseUrl({
    env: {
      RENDER_EXTERNAL_URL: 'https://swaribet-service.onrender.com/',
      APP_URL: 'MY_APP_URL',
    },
  });
  assert.equal(fromRenderEnv.ok, true);
  if (fromRenderEnv.ok) {
    assert.equal(fromRenderEnv.baseUrl, 'https://swaribet-service.onrender.com');
    assert.equal(fromRenderEnv.source, 'env_render');
  }

  const fromReqHeader = resolveSportsApiBaseUrl({
    env: { APP_URL: 'MY_APP_URL' },
    requestOrigin: extractRequestOrigin({
      'x-forwarded-proto': 'https',
      'x-forwarded-host': 'custom-render-app.onrender.com',
    }),
    isProduction: true,
  });
  assert.equal(fromReqHeader.ok, true);
  if (fromReqHeader.ok) {
    assert.equal(fromReqHeader.baseUrl, 'https://custom-render-app.onrender.com');
    assert.equal(fromReqHeader.source, 'request_origin');
  }

  const missingAll = resolveSportsApiBaseUrl({
    env: { APP_URL: 'MY_APP_URL' },
    isProduction: true,
  });
  assert.equal(missingAll.ok, false);
});

runTest('buildFixturesRequestUrl builds valid absolute URL with URL & URLSearchParams preserving sport, date, and limit', () => {
  const built = buildFixturesRequestUrl({
    baseUrl: 'https://swaribet-service.onrender.com',
    endpointTemplate: '/api/v1/fixtures?sport={sport}&date={date}&limit=500',
    sport: 'football',
    date: '2026-12-24',
    limit: 500,
  });

  const parsed = new URL(built.url);
  assert.equal(parsed.origin, 'https://swaribet-service.onrender.com');
  assert.equal(parsed.pathname, '/api/v1/fixtures');
  assert.equal(parsed.searchParams.get('sport'), 'football');
  assert.equal(parsed.searchParams.get('date'), '2026-12-24');
  assert.equal(parsed.searchParams.get('limit'), '500');
  assert.equal(built.searchParams.sport, 'football');
  assert.equal(built.searchParams.date, '2026-12-24');
  assert.equal(built.searchParams.limit, '500');
});

runTest('buildFixturesRequestUrl preserves base pathname and avoids malformed query strings', () => {
  const built = buildFixturesRequestUrl({
    baseUrl: 'https://gateway.example.org/sports-proxy/',
    endpointTemplate: 'api/v1/fixtures?sport={sport}&date={date}',
    sport: 'football',
    date: '2026-12-24',
    limit: 500,
    status: 'upcoming',
  });
  const parsed = new URL(built.url);
  assert.equal(parsed.pathname, '/sports-proxy/api/v1/fixtures');
  assert.equal(parsed.searchParams.get('sport'), 'football');
  assert.equal(parsed.searchParams.get('date'), '2026-12-24');
  assert.equal(parsed.searchParams.get('limit'), '500');
  assert.equal(parsed.searchParams.get('status'), 'upcoming');

  assert.throws(() =>
    buildFixturesRequestUrl({
      baseUrl: '',
      endpointTemplate: '/api/v1/fixtures?sport={sport}&date={date}&limit=500',
    })
  );
});

runTest('buildLiveMatchesRequestUrl substitutes {sport} safely via URL', () => {
  const built = buildLiveMatchesRequestUrl({
    baseUrl: 'https://swaribet-service.onrender.com',
    endpointTemplate: '/api/v1/{sport}/live?source=feed',
    sport: 'football',
  });
  const parsed = new URL(built.url);
  assert.equal(parsed.pathname, '/api/v1/football/live');
  assert.equal(parsed.searchParams.get('source'), 'feed');
});

runTest('resolveAllowedCorsOrigin allows configured Render, Firebase Hosting, and CORS_ALLOWED_ORIGINS origins only', () => {
  const env = {
    RENDER_EXTERNAL_URL: 'https://swaribet-service.onrender.com',
    CORS_ALLOWED_ORIGINS: 'https://swaribet.shop, https://www.swaribet.shop',
    FIREBASE_PROJECT_ID: 'gen-lang-client-0944318272',
  };

  assert.equal(
    resolveAllowedCorsOrigin({ origin: 'https://swaribet-service.onrender.com', env }),
    'https://swaribet-service.onrender.com'
  );
  assert.equal(
    resolveAllowedCorsOrigin({ origin: 'https://swaribet.shop', env }),
    'https://swaribet.shop'
  );
  assert.equal(
    resolveAllowedCorsOrigin({ origin: 'https://gen-lang-client-0944318272.web.app', env }),
    'https://gen-lang-client-0944318272.web.app'
  );
  assert.equal(resolveAllowedCorsOrigin({ origin: 'https://evil.example.com', env }), null);
});

runTest('clampFixturesLimit, normalizeFixturesDate, and redactUrlForLogs handle edge cases cleanly', () => {
  assert.equal(clampFixturesLimit('500'), 500);
  assert.equal(clampFixturesLimit('99999'), 1000);
  assert.equal(clampFixturesLimit('abc', 500), 500);
  assert.equal(normalizeFixturesDate('2026-12-24'), '2026-12-24');
  assert.match(normalizeFixturesDate('bad-date'), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(
    redactUrlForLogs('https://api.example.com/api/v1/fixtures?apiKey=secret123&sport=football'),
    'https://api.example.com/api/v1/fixtures?apiKey=%5BREDACTED%5D&sport=football'
  );
});

console.log(`All ${passed} sports-fixtures-api tests passed.`);

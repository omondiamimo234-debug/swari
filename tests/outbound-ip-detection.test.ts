import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { setRuntimeApiBaseUrl } from '../src/utils/apiConfig';
import {
  detectServerOutboundIpApi,
  isValidPublicIpLiteral,
} from '../src/utils/outboundIpApi';

const ROOT = process.cwd();

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.resolve(ROOT, relPath), 'utf8');
}

test('1. outbound-ip.php & .htaccess enforce admin auth, public IP filtering, and never touch visitor IP or SasaPay secrets', () => {
  const phpSrc = readRepoFile('public/api/admin/integrations/outbound-ip.php');
  const htaccessSrc = readRepoFile('public/api/admin/integrations/.htaccess');
  const adminViewSrc = readRepoFile('src/components/AdminStudioView.tsx');

  assert.ok(phpSrc.startsWith('<?php'));
  assert.match(phpSrc, /define\('SWARIBET_API_ENTRYPOINT',\s*true\)/);
  assert.match(phpSrc, /swaribet_require_admin\(\)/);
  assert.match(phpSrc, /FILTER_FLAG_NO_PRIV_RANGE\s*\|\s*FILTER_FLAG_NO_RES_RANGE/);
  assert.match(phpSrc, /https:\/\/api\.ipify\.org\?format=json/);
  assert.match(phpSrc, /requiresSeparateBackend/);

  // Strip comments so docblocks don't trigger false positives, then verify executable PHP code
  // NEVER touches visitor browser IP headers, internal LAN SERVER_ADDR, or SasaPay secrets
  const phpExecutable = phpSrc
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  for (const forbidden of [
    'REMOTE_ADDR',
    'HTTP_X_FORWARDED_FOR',
    'HTTP_CF_CONNECTING_IP',
    'HTTP_CLIENT_IP',
    'SERVER_ADDR',
    'clientSecret',
    'client_secret',
    'secretKey',
  ]) {
    assert.equal(
      phpExecutable.includes(forbidden),
      false,
      `outbound-ip.php executable code must never reference ${forbidden}`
    );
  }

  assert.match(htaccessSrc, /HTTP_AUTHORIZATION/);
  assert.match(htaccessSrc, /display_errors Off/);
  assert.match(htaccessSrc, /_bootstrap/);

  // UI must never render bare 'Unavailable' placeholder for SasaPay Outbound IP
  assert.equal(adminViewSrc.includes("outboundIp || 'Unavailable'"), false);
});

test('2. isValidPublicIpLiteral rejects private, loopback, link-local, and malformed values', () => {
  assert.equal(isValidPublicIpLiteral('203.0.113.45'), true);
  assert.equal(isValidPublicIpLiteral('102.212.164.10'), true);
  assert.equal(isValidPublicIpLiteral('2001:4860:4860::8888'), true);

  assert.equal(isValidPublicIpLiteral(''), false);
  assert.equal(isValidPublicIpLiteral('Unavailable'), false);
  assert.equal(isValidPublicIpLiteral('127.0.0.1'), false);
  assert.equal(isValidPublicIpLiteral('10.0.0.5'), false);
  assert.equal(isValidPublicIpLiteral('192.168.1.10'), false);
  assert.equal(isValidPublicIpLiteral('172.16.4.2'), false);
  assert.equal(isValidPublicIpLiteral('169.254.169.254'), false);
  assert.equal(isValidPublicIpLiteral('100.64.0.1'), false);
  assert.equal(isValidPublicIpLiteral('::1'), false);
  assert.equal(isValidPublicIpLiteral('fe80::1'), false);
});

test('3. detectServerOutboundIpApi handles PHP success, blocked egress error, invalid IP rejection, and Node backend routing', async () => {
  const prevFetch = globalThis.fetch;
  const prevWindow = (globalThis as { window?: unknown }).window;
  const called: Array<{ url: string; auth: string }> = [];

  (globalThis as { window?: unknown }).window = {
    location: { origin: 'https://swaribet.shop' },
  };

  try {
    // A) Empty token returns clear auth reason
    const noAuth = await detectServerOutboundIpApi('');
    assert.equal(noAuth.ok, false);
    assert.equal(noAuth.ip, '');
    assert.match(noAuth.errorText, /Sign-In/i);

    // B) InfinityFree PHP returns verified public IP
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const headers = new Headers(init?.headers);
      called.push({ url, auth: headers.get('Authorization') || '' });
      return new Response(
        JSON.stringify({
          ok: true,
          ip: '198.51.100.24',
          source: 'ipify',
          runtime: 'infinityfree_php',
          outboundPermitted: true,
          sharedHostingNotice: 'Shared hosting IP may rotate.',
          checkedAtIso: '2026-12-26T12:00:00Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const okRes = await detectServerOutboundIpApi('admin-jwt', true);
    assert.equal(okRes.ok, true);
    assert.equal(okRes.ip, '198.51.100.24');
    assert.equal(okRes.runtime, 'infinityfree_php');
    assert.equal(called[0].url, 'https://swaribet.shop/api/admin/integrations/outbound-ip.php?refresh=1');
    assert.equal(called[0].auth, 'Bearer admin-jwt');

    // C) InfinityFree PHP reports outbound HTTPS blocked (502 JSON)
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          ok: false,
          ip: '',
          source: 'blocked',
          outboundPermitted: false,
          requiresSeparateBackend: true,
          error:
            'InfinityFree PHP hosting blocked outbound HTTPS IP checks. Deploy a separate Node.js backend with a stable outbound IP.',
        }),
        { status: 502, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    const blockedRes = await detectServerOutboundIpApi('admin-jwt', true);
    assert.equal(blockedRes.ok, false);
    assert.equal(blockedRes.ip, '');
    assert.equal(blockedRes.requiresSeparateBackend, true);
    assert.match(blockedRes.errorText, /separate Node\.js backend/i);

    // D) Reject private IP even if server payload mistakenly included one
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          ok: true,
          ip: '192.168.0.50',
          source: 'internal',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    const privateRes = await detectServerOutboundIpApi('admin-jwt', true);
    assert.equal(privateRes.ok, false);
    assert.equal(privateRes.ip, '');

    // E) When external Node.js backend is configured, routes directly to Node backend
    setRuntimeApiBaseUrl('https://api.swaribet-backend.example');
    const nodeHits: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      nodeHits.push(typeof input === 'string' ? input : input.toString());
      return new Response(
        JSON.stringify({
          ok: true,
          ip: '203.0.113.99',
          source: 'checkip',
          runtime: 'node_backend',
          outboundPermitted: true,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const nodeRes = await detectServerOutboundIpApi('admin-jwt', false);
    assert.equal(nodeRes.ok, true);
    assert.equal(nodeRes.runtime, 'node_backend');
    assert.equal(nodeRes.ip, '203.0.113.99');
    assert.equal(nodeHits[0], 'https://api.swaribet-backend.example/api/admin/integrations/outbound-ip');
  } finally {
    setRuntimeApiBaseUrl('');
    globalThis.fetch = prevFetch;
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

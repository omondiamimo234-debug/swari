import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  getPublicFirebaseWebConfig,
  getStoredFirebaseEnvStatus,
  getStoredFirebaseEnvStatusAsync,
  saveFirebaseEnvSettings,
  testFirebaseConnectivity,
  validateServiceAccountJson,
} from '../serverFirebaseAdmin';
import { resolveAllowedCorsOrigin } from '../serverSportsUrl';
import { evaluateSasaPayPayoutFloat, isSasaPayMerchantFloatError } from '../serverSasaPay';

const PRIVATE_DIR = path.resolve(process.cwd(), 'private');
const ENV_FILE = path.resolve(PRIVATE_DIR, 'firebase-env.json');

let passed = 0;

async function runTest(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

async function main() {
  const hadOriginalFile = fs.existsSync(ENV_FILE);
  const originalContent = hadOriginalFile ? fs.readFileSync(ENV_FILE, 'utf8') : null;

  try {
    await runTest('1. CORS allows https://swaribet.gt.tc and blocks arbitrary origins', () => {
      assert.equal(
        resolveAllowedCorsOrigin({
          origin: 'https://swaribet.gt.tc',
          env: {},
        }),
        'https://swaribet.gt.tc'
      );
      assert.equal(
        resolveAllowedCorsOrigin({
          origin: 'https://www.swaribet.gt.tc',
          env: {},
        }),
        'https://www.swaribet.gt.tc'
      );
      assert.equal(
        resolveAllowedCorsOrigin({
          origin: 'https://evil-domain.example',
          env: {},
        }),
        null
      );
    });

    await runTest('2. Server-side Firebase config validation catches bad inputs and leaves Storage optional', async () => {
      const badProject = await saveFirebaseEnvSettings({
        FIREBASE_PROJECT_ID: 'INVALID PROJECT!',
      });
      assert.equal(badProject.ok, false);

      const badApiKey = await saveFirebaseEnvSettings({
        FIREBASE_API_KEY: 'too-short',
      });
      assert.equal(badApiKey.ok, false);

      const badDbUrl = await saveFirebaseEnvSettings({
        FIREBASE_DATABASE_URL: 'http://insecure.firebaseio.com',
      });
      assert.equal(badDbUrl.ok, false);

      const badAuthDomain = await saveFirebaseEnvSettings({
        FIREBASE_AUTH_DOMAIN: 'not a domain',
      });
      assert.equal(badAuthDomain.ok, false);

      const badAppId = await saveFirebaseEnvSettings({
        FIREBASE_APP_ID: 'bad-app-id',
      });
      assert.equal(badAppId.ok, false);

      const badSa = validateServiceAccountJson('{"type":"wrong"}');
      assert.equal(badSa.ok, false);
    });

    await runTest('3. Save, reload, and update Firebase web config with optional Storage Bucket blank', async () => {
      const save1 = await saveFirebaseEnvSettings({
        FIREBASE_API_KEY: 'AIzaSyTestExampleKeyForVerification123456',
        FIREBASE_AUTH_DOMAIN: 'gen-lang-client-0944318272.firebaseapp.com',
        FIREBASE_PROJECT_ID: 'gen-lang-client-0944318272',
        FIREBASE_DATABASE_URL: '',
        FIREBASE_STORAGE_BUCKET: '',
        FIREBASE_MESSAGING_SENDER_ID: '1007381340996',
        FIREBASE_APP_ID: '1:1007381340996:web:03b9a43d50819015cf69fb',
        FIREBASE_MEASUREMENT_ID: '',
        FIREBASE_DATABASE_ID: 'ai-studio-8ca8d73f-d019-4a23-bafc-1364be878146',
        updatedBy: 'amivoncompanyltd@gmail.com',
      });
      assert.equal(save1.ok, true);
      if (save1.ok) {
        assert.equal(save1.env.FIREBASE_PROJECT_ID, 'gen-lang-client-0944318272');
        assert.equal(save1.env.FIREBASE_STORAGE_BUCKET, '');
        assert.equal(save1.env.FIREBASE_DATABASE_URL, '');
        assert.equal(save1.env.updatedBy, 'amivoncompanyltd@gmail.com');
      }

      // Reload & verify persisted values
      const reloaded = await getStoredFirebaseEnvStatusAsync();
      assert.equal(reloaded.FIREBASE_API_KEY, 'AIzaSyTestExampleKeyForVerification123456');
      assert.equal(reloaded.FIREBASE_AUTH_DOMAIN, 'gen-lang-client-0944318272.firebaseapp.com');
      assert.equal(reloaded.FIREBASE_MESSAGING_SENDER_ID, '1007381340996');
      assert.equal(reloaded.FIREBASE_STORAGE_BUCKET, '');

      // Update existing config and confirm update sticks
      const save2 = await saveFirebaseEnvSettings({
        FIREBASE_AUTH_DOMAIN: 'swaribet-auth.firebaseapp.com',
        FIREBASE_STORAGE_BUCKET: 'gen-lang-client-0944318272.firebasestorage.app',
        updatedBy: 'amivoncompanyltd@gmail.com',
      });
      assert.equal(save2.ok, true);
      const reloaded2 = getStoredFirebaseEnvStatus();
      assert.equal(reloaded2.FIREBASE_AUTH_DOMAIN, 'swaribet-auth.firebaseapp.com');
      assert.equal(reloaded2.FIREBASE_STORAGE_BUCKET, 'gen-lang-client-0944318272.firebasestorage.app');

      // Public web config exposes only public fields and NEVER secrets
      const pubCfg = getPublicFirebaseWebConfig();
      const pubJson = JSON.stringify(pubCfg);
      assert.equal(pubCfg.authDomain, 'swaribet-auth.firebaseapp.com');
      assert.equal(pubJson.includes('PRIVATE KEY'), false);
      assert.equal(pubJson.includes('NEON_DATABASE_URL'), false);
    });

    await runTest('4. Connectivity test evaluates required/optional fields and diagnostics', async () => {
      const conn = await testFirebaseConnectivity();
      assert.equal(typeof conn.checkedAtIso, 'string');
      assert.equal(conn.webConfig.ok, true);
      assert.deepEqual(conn.webConfig.missingRequired, []);
    });

    await runTest('5. Admin-wallet withdrawal float guard blocks low merchant float cleanly without exposing details', () => {
      const lowFloat = evaluateSasaPayPayoutFloat({
        balance: {
          ok: true,
          currency: 'KES',
          orgAccountBalance: 120,
          accounts: [{ label: 'Working Account', balance: 120 }],
          primaryPayoutBalance: 120,
          primaryPayoutLabel: 'Working Account',
          checkedAtIso: new Date().toISOString(),
        },
        netPayout: 500,
      });
      assert.equal(lowFloat.sufficient, false);

      const okFloat = evaluateSasaPayPayoutFloat({
        balance: {
          ok: true,
          currency: 'KES',
          orgAccountBalance: 2500,
          accounts: [{ label: 'Working Account', balance: 2500 }],
          primaryPayoutBalance: 2500,
          primaryPayoutLabel: 'Working Account',
          checkedAtIso: new Date().toISOString(),
        },
        netPayout: 500,
      });
      assert.equal(okFloat.sufficient, true);
      assert.equal(isSasaPayMerchantFloatError('Insufficient B2C float in merchant account'), true);
    });

    console.log(`ALL ${passed} TESTS PASSED`);
  } finally {
    if (hadOriginalFile && originalContent !== null) {
      fs.writeFileSync(ENV_FILE, originalContent, { mode: 0o600 });
    } else if (fs.existsSync(ENV_FILE)) {
      fs.unlinkSync(ENV_FILE);
    }
  }
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});

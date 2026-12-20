import assert from 'node:assert/strict';
import {
  KENYAN_MOBILE_PREFIXES,
  SASAPAY_NETWORK_CODES,
  parseAndValidatePhone,
  inferKenyanNetworkFromLocal,
  hasDuplicateCountryCode,
} from '../src/utils/phone';
import {
  computeDepositFee,
  computeWithdrawalFee,
  defaultSasaPaySettings,
  normalizeSasaPayPhone,
  resolveSasaPayNetworkCode,
  sanitizeSasaPaySettings,
} from '../serverSasaPay';

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}`);
    console.error(err);
  }
}

// 1. All 11 required Kenyan mobile prefixes in all 6 formats
for (const prefix of KENYAN_MOBILE_PREFIXES) {
  const local = `${prefix}1234567`;
  const intl = `254${local.slice(1)}`;
  const plus = `+${intl}`;

  test(`Kenyan prefix ${prefix} formats (${local}, ${intl}, ${plus})`, () => {
    for (const input of [local, intl, plus, `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`, `(+254) ${local.slice(1, 4)}-${local.slice(4, 7)}-${local.slice(7)}`]) {
      const ui = parseAndValidatePhone(input, 'KE');
      assert.equal(ui.valid, true, `UI should accept ${input}`);
      assert.equal(ui.isKenyan, true);
      assert.equal(ui.normalizedSasaPay, intl);
      assert.equal(ui.localKe, local);
      assert.equal(ui.e164, plus);

      const srv = normalizeSasaPayPhone(input, 'KE');
      assert.equal(srv.valid, true, `Server should accept ${input}`);
      if (srv.valid) {
        assert.equal(srv.normalizedSasaPay, intl);
        assert.equal(srv.isKenyan, true);
      }
    }
  });
}

// 2. Explicit prompt examples
test('Example 0112345678 -> 254112345678', () => {
  const r = normalizeSasaPayPhone('0112345678', 'KE');
  assert.equal(r.valid, true);
  if (r.valid) assert.equal(r.normalizedSasaPay, '254112345678');
});

test('Example 0712345678 -> 254712345678', () => {
  const r = normalizeSasaPayPhone('0712345678', 'KE');
  assert.equal(r.valid, true);
  if (r.valid) assert.equal(r.normalizedSasaPay, '254712345678');
});

test('Example +254112345678 -> 254112345678 (no double 254)', () => {
  const r = normalizeSasaPayPhone('+254112345678', 'KE');
  assert.equal(r.valid, true);
  if (r.valid) assert.equal(r.normalizedSasaPay, '254112345678');
});

test('Example 254712345678 -> 254712345678 (no double 254)', () => {
  const r = normalizeSasaPayPhone('254712345678', 'KE');
  assert.equal(r.valid, true);
  if (r.valid) assert.equal(r.normalizedSasaPay, '254712345678');
});

// 3. Reject duplicate country codes
test('Reject duplicate country codes (+254254..., 254254..., +256256...)', () => {
  for (const bad of ['+254254712345678', '254254712345678', '254254112345678', '+256256771234567']) {
    assert.equal(hasDuplicateCountryCode(bad), true);
    assert.equal(parseAndValidatePhone(bad, 'KE').valid, false, `UI must reject ${bad}`);
    assert.equal(normalizeSasaPayPhone(bad, 'KE').valid, false, `Server must reject ${bad}`);
  }
});

// 4. Reject invalid Kenyan prefixes & lengths
test('Reject invalid Kenyan prefixes (073, 012, 080) and wrong lengths', () => {
  for (const bad of ['0731234567', '0121234567', '0801234567', '07123456', '07123456789', '+254712345', 'abc', '']) {
    assert.equal(parseAndValidatePhone(bad, 'KE').valid, false, `UI must reject ${bad}`);
    assert.equal(normalizeSasaPayPhone(bad, 'KE').valid, false, `Server must reject ${bad}`);
  }
});

// 5. International numbers must NOT be treated as Kenyan
test('International numbers (+256, +255, +250, +1, +44) are NOT Kenyan', () => {
  const cases = [
    { phone: '+256771234567', cc: 'UG' },
    { phone: '+255712345678', cc: 'TZ' },
    { phone: '+250781234567', cc: 'RW' },
    { phone: '+12025550123', cc: 'US' },
    { phone: '+447911123456', cc: 'GB' },
  ];
  for (const c of cases) {
    const ui = parseAndValidatePhone(c.phone, c.cc);
    assert.equal(ui.valid, true, `UI should accept ${c.phone}`);
    assert.equal(ui.isKenyan, false, `${c.phone} must NOT be treated as Kenyan`);
    assert.equal(ui.detectedCountry, c.cc);

    const srv = normalizeSasaPayPhone(c.phone, c.cc);
    assert.equal(srv.valid, true, `Server should accept ${c.phone}`);
    if (srv.valid) assert.equal(srv.isKenyan, false, `${c.phone} must NOT be treated as Kenyan on server`);
  }
});

// 6. SasaPay NetworkCodes (M-PESA 63902, Airtel 63903, T-Kash 63907, SasaPay Wallet 0)
test('SasaPay NetworkCode resolution & override', () => {
  assert.equal(SASAPAY_NETWORK_CODES.mpesa, '63902');
  assert.equal(SASAPAY_NETWORK_CODES.airtel, '63903');
  assert.equal(inferKenyanNetworkFromLocal('0712345678'), 'mpesa');
  assert.equal(inferKenyanNetworkFromLocal('0102345678'), 'airtel');
  assert.equal(inferKenyanNetworkFromLocal('0782345678'), 'airtel');
  assert.equal(resolveSasaPayNetworkCode('mpesa', '0782345678'), '63902'); // explicit channel overrides prefix
  assert.equal(resolveSasaPayNetworkCode('airtel', '0712345678'), '63903');
  assert.equal(resolveSasaPayNetworkCode('tkash', '0772345678'), '63907');
  assert.equal(resolveSasaPayNetworkCode('sasapay_wallet', '0712345678'), '0');
});

// 7. Deposit & withdrawal fee math (transparent, deducted from payout on withdraw)
test('Deposit & withdrawal fee calculation', () => {
  const settings = defaultSasaPaySettings();
  // Default 10% deposit fee & 10% withdrawal fee
  const d10 = computeDepositFee(50, settings.limits);
  assert.equal(d10.creditAmount, 50);
  assert.equal(d10.fee, 5);
  assert.equal(d10.chargeAmount, 55);

  const w10 = computeWithdrawalFee(150, settings.limits);
  assert.equal(w10.fee, 15);
  assert.equal(w10.totalDebit, 150);
  assert.equal(w10.netPayout, 135);

  settings.limits.withdrawFeeFlat = 15;
  settings.limits.withdrawFeePct = 1;
  const q = computeWithdrawalFee(1000, settings.limits);
  assert.equal(q.fee, 25);
  assert.equal(q.totalDebit, 1000);
  assert.equal(q.netPayout, 975);
});

test('Safe default merchant flags (unconfirmed channels disabled)', () => {
  const def = defaultSasaPaySettings();
  assert.equal(def.environment, 'sandbox');
  assert.equal(def.channels.mpesaDeposit, true);
  assert.equal(def.channels.airtelDeposit, true);
  assert.equal(def.channels.tkashDeposit, false);
  assert.equal(def.channels.cardDeposit, false);
  assert.equal(def.channels.intlCardDeposit, false);
  assert.equal(def.channels.paymentLinkDeposit, false);

  const clamped = sanitizeSasaPaySettings({
    environment: 'production',
    limits: { minDeposit: -50, maxDeposit: 99999999, minWithdraw: 100, maxWithdraw: 50, depositFeeFlat: 0, depositFeePct: 10, withdrawFeeFlat: 0, withdrawFeePct: 99, requireManualApprovalAbove: 10, indicativeUsdToKesRate: 1 },
  });
  assert.equal(clamped.environment, 'production');
  assert.equal(clamped.limits.minDeposit, 1);
  assert.equal(clamped.limits.maxDeposit, 1000000);
  assert.equal(clamped.limits.maxWithdraw, 100);
  assert.equal(clamped.limits.withdrawFeePct, 20);
  assert.equal(clamped.limits.indicativeUsdToKesRate, 50);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);

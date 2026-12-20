import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  SASAPAY_NETWORK_CODES,
  evaluateSasaPayPayoutFloat,
  evaluateSasaPayVerification,
  extractSasaPayStatusResult,
  isSasaPayMerchantFloatError,
  normalizeSasaPayPhone,
  parseSasaPayBalanceResponse,
  parseSasaPayCallbackPayload,
  resolveSasaPayNetworkCode,
  verifySasaPayWebhookSignature,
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

const MERCHANT = '600123';
const BASE_REF = 'SWB1797739000834A91328';
const CHECKOUT_ID = 'ws_CO_201220261015000001';

// 1. Successful M-PESA deposit verification (all 7 checks pass)
test('1. M-PESA (63902) successful status-query passes all 7 checks', () => {
  const phone = normalizeSasaPayPhone('0743833350', 'KE', 'mpesa');
  assert.equal(phone.valid, true);
  if (phone.valid) {
    assert.equal(phone.normalizedSasaPay, '254743833350');
    assert.equal(phone.networkCode, SASAPAY_NETWORK_CODES.mpesa);
  }
  const qs = extractSasaPayStatusResult({
    status: true,
    ResponseCode: '0',
    data: {
      MerchantCode: MERCHANT,
      CheckoutRequestID: CHECKOUT_ID,
      MerchantTransactionReference: BASE_REF,
      TransactionStatus: 'Completed',
      ResultCode: '0',
      TransAmount: '50.00',
      Currency: 'KES',
      MpesaReceiptNumber: 'UKL98AB123',
      ResultDesc: 'The service request is processed successfully.',
    },
  });
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: BASE_REF,
    expectedAliases: [CHECKOUT_ID],
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: [MERCHANT],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'credit');
  assert.equal(res.receiptNumber, 'UKL98AB123');
  assert.equal(res.failedChecks.length, 0);
});

// 2. Airtel Money network code & confirmation
test('2. Airtel Money (63903) confirmation passes all 7 checks', () => {
  assert.equal(resolveSasaPayNetworkCode('airtel', '0782123456'), '63903');
  const qs = extractSasaPayStatusResult({
    MerchantCode: MERCHANT,
    PaymentReference: BASE_REF,
    TransactionStatus: 'Successful',
    TransactionAmount: 100,
    Currency: 'KES',
    SasaPayTransactionCode: 'SP99887766',
  });
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: BASE_REF,
    expectedAmount: 100,
    expectedCurrency: 'KES',
    expectedMerchantCodes: [MERCHANT],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'credit');
  assert.equal(res.receiptNumber, 'SP99887766');
});

// 3. SasaPay Wallet network code & confirmation
test('3. SasaPay Wallet (0) confirmation passes all 7 checks', () => {
  assert.equal(resolveSasaPayNetworkCode('sasapay_wallet', '0712345678'), '0');
  const qs = extractSasaPayStatusResult({
    data: {
      MerchantCode: MERCHANT,
      AccountNumber: BASE_REF,
      Paid: true,
      Status: 'PAID',
      Amount: '250.00',
      Currency: 'KES',
      TransactionCode: 'SPW123456',
    },
  });
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: BASE_REF,
    expectedAmount: 250,
    expectedCurrency: 'KES',
    expectedMerchantCodes: [MERCHANT],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'credit');
});

// 4. Pending transaction stays pending (even when wrapper status=true & ResponseCode="0")
test('4. Wrapper status=true / ResponseCode=0 with Pending tx stays pending', () => {
  const qs = extractSasaPayStatusResult({
    status: true,
    ResponseCode: '0',
    data: {
      TransactionStatus: 'Pending',
      MerchantCode: MERCHANT,
      CheckoutRequestID: CHECKOUT_ID,
      ResultDesc: 'Awaiting customer PIN.',
    },
  });
  assert.equal(qs.status, 'pending');
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: BASE_REF,
    expectedAliases: [CHECKOUT_ID],
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: [MERCHANT],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'pending');
});

// 5. Explicit failure / cancellation marks failed
test('5. Explicit cancellation marks failed without crediting', () => {
  const qs = extractSasaPayStatusResult({
    status: true,
    data: {
      TransactionStatus: 'Cancelled',
      ResultCode: '1032',
      ResultDesc: 'Request cancelled by user.',
    },
  });
  assert.equal(qs.status, 'failed');
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: BASE_REF,
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: [MERCHANT],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'fail');
});

// 6. Deeply nested data.data payload parsing
test('6. Unwraps deeply nested data.data payload', () => {
  const parsed = parseSasaPayCallbackPayload({
    status: true,
    MerchantTransactionReference: '',
    data: {
      data: {
        MerchantCode: MERCHANT,
        MerchantTransactionReference: BASE_REF,
        TransID: 'NESTED99',
        TransAmount: '75.00',
        Currency: 'KES',
        TransactionStatus: 'Completed',
      },
    },
  });
  assert.equal(parsed.primaryReference, BASE_REF);
  assert.equal(parsed.merchantCode, MERCHANT);
  assert.equal(parsed.receiptNumber, 'NESTED99');
  assert.equal(parsed.amount, 75);
});

// 7. Blank top-level fields never overwrite valid nested data.* fields
test('7. Blank top-level fields do not overwrite nested data fields', () => {
  const parsed = parseSasaPayCallbackPayload({
    MpesaReceiptNumber: '',
    MerchantCode: '',
    Amount: null,
    data: {
      MerchantCode: MERCHANT,
      MpesaReceiptNumber: 'VALID123',
      Amount: 50,
      CheckoutRequestID: CHECKOUT_ID,
    },
  });
  assert.equal(parsed.merchantCode, MERCHANT);
  assert.equal(parsed.receiptNumber, 'VALID123');
  assert.equal(parsed.amount, 50);
  assert.equal(parsed.checkoutRequestId, CHECKOUT_ID);
});

// 8. Alternative reference field names (PaymentReference, AccountNumber)
test('8. Parses PaymentReference and AccountNumber aliases', () => {
  const p1 = parseSasaPayCallbackPayload({ PaymentReference: 'PAYREF-1', TransAmount: 50 });
  assert.ok(p1.referenceCandidates.includes('PAYREF-1'));
  const p2 = parseSasaPayCallbackPayload({ AccountNumber: 'ACCTNUM-2', TransAmount: 50 });
  assert.ok(p2.referenceCandidates.includes('ACCTNUM-2'));
});

// 9. Missing reference returns empty candidates safely
test('9. Missing reference produces empty candidates safely', () => {
  const p = parseSasaPayCallbackPayload({ TransAmount: 50, ResultDesc: 'no ref' });
  assert.equal(p.referenceCandidates.length, 0);
  assert.equal(p.primaryReference, '');
});

// 10. Wrong merchant code fails verification
test('10. Wrong MerchantCode fails verification', () => {
  const qs = extractSasaPayStatusResult({
    data: {
      MerchantCode: '999999',
      CheckoutRequestID: CHECKOUT_ID,
      TransactionStatus: 'Completed',
      Amount: 50,
      Currency: 'KES',
      MpesaReceiptNumber: 'RCP123',
    },
  });
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: BASE_REF,
    expectedAliases: [CHECKOUT_ID],
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: [MERCHANT],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'fail');
  assert.ok(res.failedChecks.includes('merchantMatches'));
});

// 11. Wrong reference fails verification
test('11. Mismatched transaction reference fails verification', () => {
  const qs = extractSasaPayStatusResult({
    data: {
      MerchantCode: MERCHANT,
      MerchantTransactionReference: 'WRONG_REF_999',
      TransactionStatus: 'Completed',
      Amount: 50,
      Currency: 'KES',
      MpesaReceiptNumber: 'RCP123',
    },
  });
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: BASE_REF,
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: [MERCHANT],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'fail');
  assert.ok(res.failedChecks.includes('referenceMatches'));
});

// 12. Wrong amount fails verification
test('12. Wrong amount (49 vs 50) fails verification', () => {
  const qs = extractSasaPayStatusResult({
    data: {
      MerchantCode: MERCHANT,
      MerchantTransactionReference: BASE_REF,
      TransactionStatus: 'Completed',
      Amount: 49,
      Currency: 'KES',
      MpesaReceiptNumber: 'RCP123',
    },
  });
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: BASE_REF,
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: [MERCHANT],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'fail');
  assert.ok(res.failedChecks.includes('amountMatches'));
});

// 13. Floating point precision within 0.01 passes
test('13. Amount precision within 0.01 passes', () => {
  const qs = extractSasaPayStatusResult({
    data: {
      MerchantCode: MERCHANT,
      MerchantTransactionReference: BASE_REF,
      TransactionStatus: 'Completed',
      Amount: 50.004,
      Currency: 'KES',
      MpesaReceiptNumber: 'RCP123',
    },
  });
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: BASE_REF,
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: [MERCHANT],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'credit');
});

// 14. Wrong currency fails verification
test('14. Wrong currency (USD vs KES) fails verification', () => {
  const qs = extractSasaPayStatusResult({
    data: {
      MerchantCode: MERCHANT,
      MerchantTransactionReference: BASE_REF,
      TransactionStatus: 'Completed',
      Amount: 50,
      Currency: 'USD',
      MpesaReceiptNumber: 'RCP123',
    },
  });
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: BASE_REF,
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: [MERCHANT],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'fail');
  assert.ok(res.failedChecks.includes('currencyMatches'));
});

// 15. Missing receipt keeps pending (no wallet credit)
test('15. Missing receipt keeps transaction pending', () => {
  const qs = extractSasaPayStatusResult({
    data: {
      MerchantCode: MERCHANT,
      MerchantTransactionReference: BASE_REF,
      TransactionStatus: 'Completed',
      Amount: 50,
      Currency: 'KES',
    },
  });
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: BASE_REF,
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: [MERCHANT],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'pending');
  assert.ok(res.failedChecks.includes('receiptPresent'));
});

// 16. Duplicate already-credited deposit blocked
test('16. Already credited transaction returns duplicate (prevents double credit)', () => {
  const qs = extractSasaPayStatusResult({
    data: {
      MerchantCode: MERCHANT,
      MerchantTransactionReference: BASE_REF,
      TransactionStatus: 'Completed',
      Amount: 50,
      Currency: 'KES',
      MpesaReceiptNumber: 'RCP123',
    },
  });
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: BASE_REF,
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: [MERCHANT],
    alreadyCredited: true,
  });
  assert.equal(res.action, 'duplicate');
  assert.ok(res.failedChecks.includes('notAlreadyCredited'));
});

// 17. Duplicate provider receipt across two different deposit refs blocked
test('17. Reused M-PESA/SasaPay receipt across deposits returns duplicate', () => {
  const qs = extractSasaPayStatusResult({
    data: {
      MerchantCode: MERCHANT,
      MerchantTransactionReference: 'SWB_SECOND_REF',
      TransactionStatus: 'Completed',
      Amount: 50,
      Currency: 'KES',
      MpesaReceiptNumber: 'USED_RCP_1',
    },
  });
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: 'SWB_SECOND_REF',
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: [MERCHANT],
    alreadyCredited: false,
    receiptAlreadyUsed: true,
  });
  assert.equal(res.action, 'duplicate');
});

// 18. Formatted string amount ("KES 50.00") parses accurately
test('18. Formatted currency string amount parses cleanly', () => {
  const qs = extractSasaPayStatusResult({
    data: {
      MerchantCode: MERCHANT,
      MerchantTransactionReference: BASE_REF,
      TransactionStatus: 'Completed',
      TransAmount: 'KES 50.00',
      Currency: 'KES',
      MpesaReceiptNumber: 'RCP_STR',
    },
  });
  assert.equal(qs.amount, 50);
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: BASE_REF,
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: [MERCHANT],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'credit');
});

// 19. Webhook HMAC: no dedicated webhook secret does NOT reject genuine callbacks behind Render proxy
test('19. No dedicated webhook secret never rejects callbacks (relies on API verification)', () => {
  const check = verifySasaPayWebhookSignature({
    rawPayload: JSON.stringify({ MerchantTransactionReference: BASE_REF }),
    signatureHeader: 'anything',
    dedicatedWebhookSecret: '',
  });
  assert.equal(check.configured, false);
  assert.equal(check.rejected, false);
});

// 20. Webhook HMAC: valid SHA-512 passes, valid SHA-256 passes, invalid rejects
test('20. Dedicated webhook secret verifies SHA-512 and SHA-256 and rejects bad signature', () => {
  const body = JSON.stringify({ MerchantTransactionReference: BASE_REF, Amount: 50 });
  const secret = 'dedicated_whsec_test_12345';
  const sig512 = crypto.createHmac('sha512', secret).update(body).digest('hex');
  const sig256 = crypto.createHmac('sha256', secret).update(body).digest('hex');

  const ok512 = verifySasaPayWebhookSignature({ rawPayload: body, signatureHeader: sig512, dedicatedWebhookSecret: secret });
  assert.equal(ok512.valid, true);
  assert.equal(ok512.rejected, false);

  const ok256 = verifySasaPayWebhookSignature({ rawPayload: body, signatureHeader: sig256, dedicatedWebhookSecret: secret });
  assert.equal(ok256.valid, true);
  assert.equal(ok256.rejected, false);

  const bad = verifySasaPayWebhookSignature({ rawPayload: body, signatureHeader: 'deadbeef'.repeat(8), dedicatedWebhookSecret: secret });
  assert.equal(bad.valid, false);
  assert.equal(bad.rejected, true);

  const missingHeader = verifySasaPayWebhookSignature({ rawPayload: body, signatureHeader: '', dedicatedWebhookSecret: secret });
  assert.equal(missingHeader.rejected, false);
});

// 21. Ambiguous/empty status-query response stays pending (fail-closed)
test('21. Ambiguous empty response stays pending (never credits or fails wrongly)', () => {
  const qs = extractSasaPayStatusResult({});
  assert.equal(qs.status, 'pending');
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: BASE_REF,
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: [MERCHANT],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'pending');
});

// 22. Exact user-reported live reference pattern passes when API returns settled
test('22. User-reported live reference SWB1797739631118C9B4E4 matches properly', () => {
  const ref = 'SWB1797739631118C9B4E4';
  const cb = parseSasaPayCallbackPayload({
    MerchantCode: MERCHANT,
    CheckoutRequestID: 'ws_CO_LIVE_1',
    MerchantTransactionReference: ref,
    ResultCode: '0',
    ResultDesc: 'Success',
    TransAmount: '50.00',
    MpesaReceiptNumber: 'UKL123LIVE',
  });
  assert.ok(cb.referenceCandidates.includes(ref));
  const qs = extractSasaPayStatusResult({
    status: true,
    data: {
      MerchantCode: MERCHANT,
      MerchantTransactionReference: ref,
      TransactionStatus: 'Paid',
      TransAmount: '50.00',
      Currency: 'KES',
      MpesaReceiptNumber: 'UKL123LIVE',
    },
  });
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: ref,
    expectedAliases: ['ws_CO_LIVE_1'],
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: [MERCHANT],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'credit');
});

// 23. Exact live POST /api/v1/transactions/status/ response shape
test('23. Real synchronous /api/v1/transactions/status/ response credits cleanly', () => {
  const realMerchant = '22266';
  const realRef = 'SWB1797755164978C41D02';
  const realCheckoutId = 'c2754aab-53c1-4cd6-828e-25614f21f6bc';
  const qs = extractSasaPayStatusResult({
    status: true,
    message: 'C2B Transaction Details',
    data: {
      ResultCode: '0',
      ResultDescription: 'Transaction completed successfully',
      TransactionType: 'C2B',
      TransactionDate: '2026-12-20T08:26:07.432297Z',
      CheckoutId: realCheckoutId,
      MerchantReference: realRef,
      TransactionAmount: 50,
      RequestedAmount: 50,
      Paid: true,
      IsReversed: false,
      AmountPaid: 50,
      PaidAmount: 50,
      PaidDate: '2026-12-20T08:26:21.098881Z',
      SourceChannel: 'MPESA',
      DestinationChannel: 'SasaPay',
      TransID: 'SPEJ7YDD1C05Y03',
      TransactionCode: 'SPEJ7YDD1C05Y03',
      ThirdPartyTransactionCode: 'ULKBP6TRNR',
      ReversalTransactionCode: '',
    },
  });
  assert.equal(qs.status, 'completed');
  assert.equal(qs.amount, 50);
  assert.equal(qs.receiptNumber, 'SPEJ7YDD1C05Y03');
  assert.ok(qs.referenceCandidates.includes(realCheckoutId));
  assert.ok(qs.referenceCandidates.includes(realRef));
  assert.equal(qs.resultDesc, 'Transaction completed successfully');
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: realRef,
    expectedAliases: [realCheckoutId, realRef, 'PR84520342'],
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: [realMerchant],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'credit');
  assert.equal(res.receiptNumber, 'SPEJ7YDD1C05Y03');
  assert.equal(res.failedChecks.length, 0);
});

// 24. Reversed transaction must NEVER credit wallet
test('24. IsReversed=true on synchronous status response fails without crediting', () => {
  const realRef = 'SWB1797755164978C41D02';
  const qs = extractSasaPayStatusResult({
    status: true,
    message: 'C2B Transaction Details',
    data: {
      ResultCode: '0',
      ResultDescription: 'Transaction completed successfully',
      CheckoutId: 'c2754aab-53c1-4cd6-828e-25614f21f6bc',
      MerchantReference: realRef,
      TransactionAmount: 50,
      Paid: true,
      IsReversed: true,
      AmountPaid: 50,
      TransID: 'SPEJ7YDD1C05Y03',
      ThirdPartyTransactionCode: 'ULKBP6TRNR',
      ReversalTransactionCode: 'REV998877',
    },
  });
  assert.equal(qs.status, 'failed');
  assert.match(qs.resultDesc, /reversed/i);
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: realRef,
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: ['22266'],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'fail');
});

// 25. MerchantReference mismatch on synchronous status response fails verification
test('25. MerchantReference mismatch on /api/v1/transactions/status/ fails verification', () => {
  const qs = extractSasaPayStatusResult({
    status: true,
    message: 'C2B Transaction Details',
    data: {
      ResultCode: '0',
      ResultDescription: 'Transaction completed successfully',
      CheckoutId: 'other-checkout-id',
      MerchantReference: 'SWB_DIFFERENT_REF',
      TransactionAmount: 50,
      Paid: true,
      IsReversed: false,
      AmountPaid: 50,
      TransID: 'SPEJ999999',
    },
  });
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: 'SWB1797755164978C41D02',
    expectedAliases: ['c2754aab-53c1-4cd6-828e-25614f21f6bc'],
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: ['22266'],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'fail');
  assert.ok(res.failedChecks.includes('referenceMatches'));
});

// 26. Paid:false + PENDING (ResultCode "0") MUST stay pending, never fail early
test('26. Paid=false with ResultDescription PENDING stays pending (never kills polling)', () => {
  const qs = extractSasaPayStatusResult({
    status: true,
    message: 'C2B Transaction Details',
    data: {
      ResultCode: '0',
      ResultDescription: 'PENDING',
      CheckoutId: 'af09fd9f-81c2-40ec-a871-246d919a1609',
      MerchantReference: 'SWB17977571995904D9393',
      TransactionAmount: 50,
      Paid: false,
      IsReversed: false,
      AmountPaid: 0,
      TransID: '',
    },
  });
  assert.equal(qs.status, 'pending');
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: 'SWB17977571995904D9393',
    expectedAliases: ['af09fd9f-81c2-40ec-a871-246d919a1609'],
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: ['22266'],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'pending');
});

// 27. Paid:false + PENDING with non-zero ResultCode still stays pending
test('27. Paid=false with non-zero ResultCode and PENDING description stays pending', () => {
  const qs = extractSasaPayStatusResult({
    status: true,
    message: 'C2B Transaction Details',
    data: {
      ResultCode: '1',
      ResultDescription: 'PENDING',
      MerchantReference: 'SWB17977571995904D9393',
      Paid: false,
    },
  });
  assert.equal(qs.status, 'pending');
});

// 28. Real settled live SWB17977571995904D9393 (ULKBP6TZ0I / SPEJ7YDD4RA1H56) credits cleanly
test('28. Settled SWB17977571995904D9393 passes all 7 checks and credits KES 50', () => {
  const qs = extractSasaPayStatusResult({
    status: true,
    message: 'C2B Transaction Details',
    data: {
      ResultCode: '0',
      ResultDescription: 'Transaction completed successfully',
      TransactionType: 'C2B',
      TransactionDate: '2026-12-20T09:00:02.062053Z',
      CheckoutId: 'af09fd9f-81c2-40ec-a871-246d919a1609',
      MerchantReference: 'SWB17977571995904D9393',
      TransactionAmount: 50,
      RequestedAmount: 50,
      Paid: true,
      IsReversed: false,
      AmountPaid: 50,
      PaidAmount: 50,
      PaidDate: '2026-12-20T09:00:14.376932Z',
      SourceChannel: 'MPESA',
      DestinationChannel: 'SasaPay',
      TransID: 'SPEJ7YDD4RA1H56',
      TransactionCode: 'SPEJ7YDD4RA1H56',
      ThirdPartyTransactionCode: 'ULKBP6TZ0I',
      ReversalTransactionCode: '',
    },
  });
  assert.equal(qs.status, 'completed');
  const res = evaluateSasaPayVerification({
    queryStatus: qs,
    expectedReference: 'SWB17977571995904D9393',
    expectedAliases: ['af09fd9f-81c2-40ec-a871-246d919a1609', 'PR84520670'],
    expectedAmount: 50,
    expectedCurrency: 'KES',
    expectedMerchantCodes: ['22266'],
    alreadyCredited: false,
  });
  assert.equal(res.action, 'credit');
  assert.equal(res.receiptNumber, 'SPEJ7YDD4RA1H56');
});

// 29. Explicit cancellation (Paid:false + ResultCode 1032 + cancelled desc) still marks failed
test('29. Paid=false with ResultCode 1032 cancellation marks failed', () => {
  const qs = extractSasaPayStatusResult({
    status: true,
    data: {
      ResultCode: '1032',
      ResultDescription: 'Request cancelled by user.',
      MerchantReference: 'SWB_CANCEL_TEST',
      Paid: false,
    },
  });
  assert.equal(qs.status, 'failed');
});

// 30. Parse SasaPay check-balance response with sub-accounts
test('30. parseSasaPayBalanceResponse parses OrgAccountBalance and Accounts', () => {
  const parsed = parseSasaPayBalanceResponse({
    statusCode: '0',
    message: 'Account Balances',
    data: {
      CurrencyCode: 'KES',
      OrgAccountBalance: 102.2,
      Accounts: [
        { account_label: 'Bulk Payment', account_balance: 0 },
        { account_label: 'Utility Account', account_balance: 0 },
        { account_label: 'Working Account', account_balance: 102.2 },
      ],
    },
  });
  assert.ok(parsed);
  assert.equal(parsed.currency, 'KES');
  assert.equal(parsed.orgAccountBalance, 102.2);
  assert.equal(parsed.accounts.length, 3);
  assert.equal(parsed.primaryPayoutLabel, 'Working Account');
  assert.equal(parsed.primaryPayoutBalance, 102.2);
});

// 31. Parse SasaPay balance prioritizing funded Utility / Bulk Payment wallet
test('31. parseSasaPayBalanceResponse prioritizes Bulk Payment / Utility Account when funded', () => {
  const parsed = parseSasaPayBalanceResponse({
    statusCode: '0',
    data: {
      CurrencyCode: 'KES',
      OrgAccountBalance: 5000,
      Accounts: [
        { account_label: 'Bulk Payment', account_balance: 2500 },
        { account_label: 'Utility Account', account_balance: 500 },
        { account_label: 'Working Account', account_balance: 2000 },
      ],
    },
  });
  assert.ok(parsed);
  assert.equal(parsed.primaryPayoutLabel, 'Bulk Payment');
  assert.equal(parsed.primaryPayoutBalance, 2500);
});

// 32. Pre-flight float check blocks payout when merchant balance < netPayout + KES 8 provider fee
test('32. evaluateSasaPayPayoutFloat blocks insufficient merchant balance', () => {
  const bal = parseSasaPayBalanceResponse({
    data: { CurrencyCode: 'KES', OrgAccountBalance: 102.2 },
  });
  assert.ok(bal);
  const check = evaluateSasaPayPayoutFloat({ balance: bal, netPayout: 135 });
  assert.equal(check.sufficient, false);
  assert.equal(check.requiredTotal, 143);
  assert.equal(check.shortfall, 40.8);
});

// 33. Pre-flight float check allows payout when merchant balance covers netPayout + provider fee
test('33. evaluateSasaPayPayoutFloat allows payout when balance covers netPayout + fees', () => {
  const bal = parseSasaPayBalanceResponse({
    data: { CurrencyCode: 'KES', OrgAccountBalance: 200 },
  });
  assert.ok(bal);
  const check = evaluateSasaPayPayoutFloat({ balance: bal, netPayout: 135 });
  assert.equal(check.sufficient, true);
  assert.equal(check.shortfall, 0);
});

// 34. Merchant float error sanitizer catches raw SasaPay insufficient balance message
test('34. isSasaPayMerchantFloatError detects raw SasaPay B2C float/cost message', () => {
  assert.equal(
    isSasaPayMerchantFloatError(
      'Insufficient balance to send KES 150.00. Transaction cost KES 7.00. SMS cost KES 1. Collection cost KES 0'
    ),
    true
  );
  assert.equal(isSasaPayMerchantFloatError('Invalid phone number format'), false);
});

console.log(`\nSasaPay Verification Suite: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);

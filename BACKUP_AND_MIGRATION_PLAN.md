# SwariBets Durable Wallet — Backup, Migration & Deployment Plan

## 1. Authoritative Database Architecture

| Role | Firebase Project ID | Firestore Database ID | Purpose |
| :--- | :--- | :--- | :--- |
| **PRIMARY (Authoritative)** | `swaribet` | `ai-studio-swaribet-58365b92-b48a-4b2a-b5fd-24f12cf8c6fd` | Firebase Auth + sole financial source of truth (`walletAccounts/{uid}`, `walletAccounts/{uid}/ledger/{txId}`, `walletIdempotency/{key}`, `walletMigrations/{uid}`) |
| **SECONDARY (Mirror Only)** | `gen-lang-client-0944318272` | `ai-studio-8ca8d73f-d019-4a23-bafc-1364be878146` | Post-commit best-effort mirror for backups/AI Studio preview. **NEVER** read as balance authority and **NEVER** summed with primary balances. |

Keep both databases. Do not delete either.

---

## 2. Step 1 — Export a Full Firestore Backup BEFORE Any Migration

Run from a machine authenticated to Google Cloud with export permissions on `swaribet`:

```bash
# Replace with your own private GCS backup bucket in the same region
export PROJECT_ID="swaribet"
export DATABASE_ID="ai-studio-swaribet-58365b92-b48a-4b2a-b5fd-24f12cf8c6fd"
export BACKUP_BUCKET="gs://swaribet-firestore-backups"
export STAMP="$(date -u +%Y%m%dT%H%M%SZ)"

gcloud firestore export "${BACKUP_BUCKET}/pre-durable-wallet-${STAMP}" \
  --project="${PROJECT_ID}" \
  --database="${DATABASE_ID}"
```

Verify the export finishes with `SUCCESSFUL` before proceeding. Never run live migration without a verified backup.

---

## 3. Step 2 — Configure Render Environment Variables (Names Only)

In Render Dashboard for service **`swarii`** (`srv-dck5gfe1egvs73dij28g`), set these server environment variables (do NOT commit secrets to git or `.env.example`):

**Required for Durable Wallet Writes (Primary Firestore Admin SDK):**
- `FIREBASE_SERVICE_ACCOUNT_JSON` (Service account JSON for project `swaribet` with Firestore access)
- `FIREBASE_PROJECT_ID` (`swaribet`)
- `FIREBASE_DATABASE_ID` (`ai-studio-swaribet-58365b92-b48a-4b2a-b5fd-24f12cf8c6fd`)

**Optional Secondary Mirror (never balance authority):**
- `FIREBASE_SECONDARY_PROJECT_ID`
- `FIREBASE_SECONDARY_DATABASE_ID`
- `FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON` (if separate from primary)

**Required for Live SasaPay Deposits & Withdrawals:**
- `SASAPAY_ENVIRONMENT` (`sandbox` or `production`)
- `SASAPAY_CLIENT_ID`
- `SASAPAY_CLIENT_SECRET`
- `SASAPAY_MERCHANT_CODE`
- `SASAPAY_CALLBACK_URL` (`https://swarii.onrender.com/api/mpesa/callback` or your active callback URL)
- `SASAPAY_WEBHOOK_SECRET` (recommended for webhook HMAC verification)

**Optional Email / Push:**
- `GMAIL_USER`
- `GMAIL_APP_PASSWORD`

---

## 4. Step 3 — Publish Updated Firestore Security Rules

The updated `firestore.rules` locks down:
- `walletAccounts/{userId}` — owner/admin read-only (`get`), admin `list`, **all client writes denied**
- `walletAccounts/{userId}/ledger/{transactionId}` — owner/admin read-only (`get, list`), **all client writes denied**
- `walletIdempotency/{keyId}` — **all client reads and writes denied**
- `walletMigrations/{userId}` — admin read-only (`get, list`), **all client writes denied**

Deploy to the **primary** project (`swaribet`) after reviewing rules:

```bash
firebase deploy --only firestore:rules --project swaribet
```

*(Note: verify named database rules deployment in Firebase Console → Firestore Database → select `ai-studio-swaribet-58365b92-b48a-4b2a-b5fd-24f12cf8c6fd` → Rules tab to confirm the active ruleset matches `firestore.rules`.)*

---

## 5. Step 4 — Dry-Run → Reconcile → One-Time Live Migration

1. Confirm server readiness via:
   - `GET /api/health` → verify `primaryDbConfigured: true` and `durableWalletMode: "firestore_primary"`
   - Admin Dashboard → **Real-Money Financial Overview & Permanent Ledger** → verify Primary DB shows **Ready for atomic writes**
2. Run **Dry-Run Migration Check** (safe, read-only):
   - Via Admin UI button **"Run Dry-Run Migration Check"** OR:
   ```bash
   curl -X POST https://swarii.onrender.com/api/admin/wallet/migration-report \
     -H "Authorization: Bearer <ADMIN_FIREBASE_ID_TOKEN>" \
     -H "Content-Type: application/json" \
     -d '{"dryRun": true}'
   ```
3. Inspect the dry-run report:
   - `migratedCount`: eligible accounts without prior durable history
   - `alreadyMigratedCount`: accounts already marked in `walletMigrations/{uid}` (never re-imported)
   - `skippedCount`: accounts with active durable ledger (`accountVersion > 0`) — preserved untouched
   - `failedCount`: must be `0` before live migration
   - **Pagination note:** the endpoint currently scans up to `500` documents from `primary.users`. If you have more than 500 accounts, paginate the migration script before running live.
4. Only after reconciling the dry-run totals AND confirming the Firestore export backup succeeded, execute the one-time live migration:
   ```bash
   curl -X POST https://swarii.onrender.com/api/admin/wallet/migration-report \
     -H "Authorization: Bearer <ADMIN_FIREBASE_ID_TOKEN>" \
     -H "Content-Type: application/json" \
     -d '{"dryRun": false, "confirmBackupComplete": true}'
   ```
5. Re-run the dry-run check immediately after: every eligible account should now show `alreadyMigratedCount` (confirming idempotency).

---

## 6. Step 5 — Git Branch, PR & Render Deployment (Manual External Step)

Because this workspace container does not have `.git`, GitHub credentials, or Render API access, run these commands from your local clone of `omondiamimo234-debug/swarii`:

```bash
git checkout fix/durable-wallet-accounting
# Copy updated files: serverDurableWallet.ts, server.ts, firestore.rules,
# .env.example, src/components/admin/AdminFinanceLedgerPanel.tsx,
# tests/durable-wallet.test.ts, BACKUP_AND_MIGRATION_PLAN.md

# Verify locally
npx tsx tests/durable-wallet.test.ts
npx tsx tests/sasapay-verification.test.ts
npx eslint firestore.rules
yarn install && yarn build

git status
git add serverDurableWallet.ts server.ts firestore.rules .env.example \
  src/components/admin/AdminFinanceLedgerPanel.tsx \
  tests/durable-wallet.test.ts BACKUP_AND_MIGRATION_PLAN.md
git commit -m "feat(wallet): durable Firestore transaction ledger and safe migration"
git push -u origin fix/durable-wallet-accounting
```

1. Open a Pull Request on GitHub from `fix/durable-wallet-accounting` → `main` (do **not** overwrite `main` directly).
2. In Render Dashboard (`srv-dck5gfe1egvs73dij28g` / `swarii`), check whether the service is suspended and resume/redeploy only after env vars and backup are ready.
3. Build command: `yarn install && yarn build` | Start command: `yarn start`.
4. After deploy, verify `https://swarii.onrender.com/api/health` and run a smoke test with a dedicated test account (never real customer funds).

---

## 7. Rollback & Reconciliation Rules

- **Never delete ledger records** or reset customer balances.
- Corrections use authorized offsetting reversal/adjustment entries via `POST /api/admin/wallet/adjust` (requires admin auth + reason ≥ 4 characters).
- If a deploy issue occurs, roll back the Render service to the previous deploy without rolling back or deleting Firestore ledger records.

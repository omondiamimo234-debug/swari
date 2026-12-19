# SwariBet Firestore Security Specification

## 1. Access Control Matrix
- **Default Deny**: Every unmatched path is denied (`read, write: if false`).
- **Authentication Gate**: User data requires `request.auth != null`; admin privilege additionally requires `request.auth.token.email_verified == true`, `request.auth.token.firebase.sign_in_provider == 'google.com'`, and the authorized admin email (`amivoncompanyltd@gmail.com`).
- **Users (`/users/{userId}`)**:
  - `get`: Owner (`request.auth.uid == userId`) or Admin.
  - `list`: Denied for players (prevents PII enumeration); allowed for Admin (`isAdmin()`).
  - `create`: Owner only (`userId == request.auth.uid`, valid ID). `role` must equal `'player'`, `balance == 0` (or `10` strictly paired with an atomic `/referrals/{userId}` creation), optional `fakeBalance == 0`, `welcomeBonusAvailable` boolean initialized once at registration, `createdAt == request.time`, `updatedAt == request.time`.
  - `update`: Owner only (cannot inflate `fakeBalance` or convert `fakeBalance` into withdrawable `realBalance`), Admin (`isAdmin()`, can adjust real `balance` and `fakeBalance`), or atomic referral credit (`+10 KES`). `uid`, `email`, `role`, `createdAt` are immutable. `updatedAt == request.time`.
  - `delete`: Owner or Admin (supports "Close account" self-service flow).
- **Bets (`/users/{userId}/bets/{betId}`)**:
  - `get, list`: Owner (`request.auth.uid == userId`) or Admin.
  - `create`: Owner only, `status == 'open'`, `stake >= 10`, `selections` bounded `1..25`, `createdAt == request.time`, `updatedAt == request.time`.
  - `update`: Owner only when existing `status == 'open'` (terminal lock once settled), only `['status', 'cashoutValue', 'updatedAt']` affected, `status in ['won', 'lost', 'cashed_out']`, `updatedAt == request.time`.
  - `delete`: Denied (`if false`) to preserve ticket audit trail.
- **Bet Metadata (`/users/{userId}/betMeta/{betId}`)**:
  - `get, list`: Owner (`request.auth.uid == userId`) or Admin.
  - `create`: Owner only, bounded `legs` (`1..25`), `createdAt == request.time`.
  - `update, delete`: Denied (`if false`) — immutable kickoff & finish schedule record.
- **Transactions (`/users/{userId}/transactions/{transactionId}`)**:
  - `get, list`: Owner (`request.auth.uid == userId`) or Admin.
  - `create`: Owner, Admin (`isAdmin()`), or atomic referral credit, `amount > 0 && amount <= 50000000`, `createdAt == request.time`.
  - `update, delete`: Denied (`if false`) — append-only financial ledger.
- **Uploads (`/users/{userId}/uploads/{uploadId}`)**:
  - `get, list`: Owner (`request.auth.uid == userId`) or Admin.
  - `create`: Owner only, `uuid == uploadId` matching UUID format and Uploadcare CDN URLs (`https://48uir294af.ucarecd.net/...`), `createdAt == request.time`.
  - `update`: Denied (`if false`) — upload records are immutable UUID references.
  - `delete`: Owner or Admin.
- **Referral Codes (`/referralCodes/{code}`) & Claims (`/referrals/{referredUid}`)**:
  - `referralCodes`: `get` by authenticated users only (no `list`), immutable once created by owner.
  - `referrals`: `get` by referred user, referrer, or Admin; `create` once per `referredUid` with fixed `+10/+10 KES` bonuses; immutable thereafter.
- **Site Config (`/siteConfig/{docId}`)**:
  - `get`: Publicly readable strictly for `docId == 'public'` (site branding, logo, favicon, slides, adverts, flash adverts).
  - `list, delete`: Denied (`if false`).
  - `create, update`: Verified Google Admin (`isAdmin()`) only on `docId == 'public'`, bounded arrays & strings, `updatedAt == request.time`.
- **Casino Public Config (`/casinoConfig/{docId}`)**:
  - `get`: Publicly readable strictly for `docId == 'public'` (paused game IDs, active mode, global win-rate metadata—NEVER next predictions).
  - `list, delete`: Denied (`if false`).
  - `create, update`: Verified Google Admin (`isAdmin()`) only on `docId == 'public'`, `updatedAt == request.time`.
- **Shared Slips (`/sharedSlips/{code}`)**:
  - `get`: Readable by exact code (`^SW[A-Z0-9]{4,8}$`) so shared `?slip=CODE` links resolve cleanly.
  - `list`: Denied (`if false`) to prevent slip harvesting.
  - `create`: Authenticated users only (`createdBy == request.auth.uid`), bounded `1..25` selections, `createdAt == request.time`.
  - `update, delete`: Denied (`if false`).
- **Player Summaries (`/playerSummaries/{userId}`)**:
  - `get`: Owner or Admin.
  - `list`: Admin only (`isAdmin()`).
  - `create, update`: Owner or Admin (`uid == userId`) with `realBalance`, `fakeBalance`, and server timestamp `updatedAt == request.time`.
  - `delete`: Owner or Admin.
- **Support Threads (`/supportThreads/{threadId}`)**:
  - `get`: Authenticated owner (`threadId == 'user_' + request.auth.uid`) or Admin.
  - `list`: Admin only (`isAdmin()`).
  - `create`: Authenticated owner (`threadId == 'user_' + request.auth.uid`, `ownerUid == request.auth.uid`), bounded messages (`<= 80`), `updatedAt == request.time`.
  - `update`: Owner (updating own messages/profile fields) or Admin (appending support replies and clearing `unreadForAdmin`), `threadId` & `ownerUid` immutable, `updatedAt == request.time`.
  - `delete`: Admin only.
- **Public Payment Availability (`/paymentConfig/public`)**:
  - `get`: Publicly readable strictly for `docId == 'public'` (secret-free gateway availability flags only).
  - `list, delete`: Denied (`if false`).
  - `create, update`: Admin only (`isAdmin()`), `updatedAt == request.time`.
- **Deposit Accounts (`/depositAccounts/{accountId}`)**:
  - `get, list`: Active accounts (`resource.data.active == true`) readable globally across domains; inactive accounts readable by Admin only (`isAdmin()`).
  - `create, update, delete`: Admin only (`isAdmin()`), strict field bounds & `updatedAt == request.time`.
- **Manual Deposits (`/manualDeposits/{requestId}`)**:
  - `get`: Owner (`resource.data.userId == request.auth.uid`) or Admin (`isAdmin()`).
  - `list`: Scoped strictly to owner (`resource.data.userId == request.auth.uid`) or Admin (`isAdmin()`).
  - `create`: Authenticated owner only with `status == 'pending'`, `creditedToWallet == false`, `amount >= 50`.
  - `update`: Either Admin resolving `pending -> approved|rejected` (terminal status lock) OR Owner flipping `creditedToWallet: false -> true` once when `status == 'approved'`.
  - `delete`: Denied (`if false`).

## 2. Adversarial "Dirty Dozen" Payloads Tested
1. Unauthenticated read of `/users/uid123` -> DENIED
2. Unverified email auth token claiming admin access (`amivoncompanyltd@gmail.com` with `email_verified: false`) or non-admin email (`the2tvradiopodcast@gmail.com`) -> DENIED
3. Cross-user read/write of `/users/otherUid/bets/bet1` -> DENIED
4. Player listing `/users` or `/playerSummaries` or `/supportThreads` to scrape player data -> DENIED
5. Privilege escalation on create (`role: "admin"`) -> DENIED
6. Privilege escalation on update (modifying `role` or `uid`) -> DENIED
7. Balance inflation on user creation (`balance: 999999`) -> DENIED
8. Non-admin write to `/siteConfig/public`, `/paymentConfig/public`, or `/depositAccounts/{id}` -> DENIED
9. Oversized strings (`phoneNumber` > 16 chars or invalid format, `displayName` > 80 chars) -> DENIED
10. Unbounded bet selections array (`selections.size() > 25`) or shared slip listing (`/sharedSlips`) -> DENIED
11. Mutating an already settled bet (`won -> open`) or re-enabling `welcomeBonusAvailable` (`false -> true`) -> DENIED
12. Deleting or editing `/transactions`, spoofing `manualDeposits` with `status: 'approved'` on create, or double-crediting `creditedToWallet` -> DENIED


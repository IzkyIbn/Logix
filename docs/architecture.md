# Logix architecture

The mobile client is Expo + React Native (`com.logix.kyy`, scheme `logix://`). The API is a Cloudflare Worker using Hono, with Cloudflare D1 as its source of truth and a private R2 bucket for profile, scan, and reference photos. Workers AI reads the printed model code and visible phone-back features.

```text
Expo app ── HTTPS + JWT ──▶ Hono Worker (logix-api)
                              ├── D1: accounts, catalog, stock, transactions, scans, reports
                              ├── R2: private profile, scan, and reference photos (signed temporary URLs)
                              └── Workers AI: photo text/features extraction
```

## Worker code map

```text
apps/worker/src/index.ts               CORS, safe errors, signed file reads, API router
apps/worker/src/lib/auth.ts            PBKDF2 passwords, signed JWT sessions, owner & origin checks
apps/worker/src/lib/crypto.ts          Web Crypto helpers + signed R2 file URLs
apps/worker/src/lib/compatibility.ts   Smart compatibility extractor from sparepart names
apps/worker/src/data/popular-models.ts Curated 200+ popular Indonesian phone models catalog
apps/worker/src/routes/inventory.ts    spareparts, movements, import preview/commit, compatibility
apps/worker/src/routes/catalog.ts      phone models, catalog refresh, photos, service catalog
apps/worker/src/routes/transactions.ts invoices, atomic stock deduction, idempotency, pay, cancellation
apps/worker/src/routes/scans.ts        photo recognition, manual code lookup, clarifications, corrections, learning summary
apps/worker/src/routes/shop.ts         profile photo, customers, shop settings
apps/worker/src/routes/reports.ts      dashboard aggregates, profit/stock reports, CSV export
apps/worker/migrations/                D1 schema and curated catalog seed migrations
apps/worker/wrangler.jsonc             D1, R2, AI bindings and observability config
```

## Data and security

- The first registration creates the only owner account. That owner creates technician accounts; later public registrations are rejected.
- Passwords use PBKDF2-SHA256. The Worker signs short-lived JWTs and checks their session row and active user in D1 on each authenticated request.
- The app sends a bearer token. Web cookie requests also use an HTTP-only session cookie (`logix_session`) and must pass the trusted-origin check on mutations.
- D1 owns current stock and invoices. Every transaction has a `client_uuid` for offline retry safety. Stock movement checks and stock updates run in one atomic D1 batch, guarded by SQLite triggers and `CHECK(stock_qty >= 0)`.
- R2 objects are private. The API streams photo objects only to authenticated callers or via short-lived HMAC-signed URLs created by the API.
- Scan corrections write their selected model, photo reference, code mapping, and model-confusion count to D1/R2. They do not train an AI model.

## Local and remote data

Local Wrangler data is stored below `apps/worker/.wrangler/` inside this project. It is ignored by Git and stays on drive D. Remote D1/R2 identifiers and `JWT_SECRET` are configured only after the owner creates those resources in Cloudflare; no account credentials or secrets are committed.

See [Cloudflare setup](cloudflare.md) for local migration and remote configuration steps.

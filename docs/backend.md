# Worker API conventions

The Logix backend runs on Cloudflare Workers (`apps/worker`). Routes live under `apps/worker/src/routes`; handlers validate input with Zod, apply authorization, and call D1/R2/Workers AI. Shared helpers in `src/lib` handle JSON validation, errors, JWT sessions, signed temporary photo URLs, compatibility extraction, and Web Crypto.

## HTTP contract

- Successful data responses use `{ "data": ... }`; list responses may also include `meta`.
- Expected errors use `{ "error": { "code": "...", "message": "...", "details": [] } }`.
- Private API responses use `Cache-Control: private, no-store`.
- Mutations require JSON or multipart form data and a trusted `Origin`/`expo-origin`.
- Authenticated routes use `requireAuth`; owner-only operations also use `requireOwner`.
- Request IDs and structured JSON error logs omit request bodies and credentials.

## Data changes

1. Add or update the D1 schema in `apps/worker/migrations/`.
2. Use parameterized D1 prepared statements. User identity comes from the verified JWT session, never from a submitted owner field.
3. Keep stock movement insert and stock quantity update in one atomic D1 batch (inserting `out` movement before decrementing stock so the trigger validates prior stock cleanly). Use a unique `client_uuid` for offline transaction retries.
4. Apply local migrations with `pnpm --filter @logix/worker db:migrate:local`. Apply remote migrations only after Cloudflare IDs and secrets are configured.
5. Store private images in R2, persist only the object key in D1, and serve them through `/api/files/:key` with authenticated access or short-lived HMAC-signed URLs.

## Main routes

`/api/auth/*` handles bootstrap status, first-owner registration, login, session, logout, profile, and password changes. `/api/spareparts`, `/api/stock/movements`, `/api/phone-models`, `/api/services`, `/api/customers`, `/api/transactions`, `/api/scans`, `/api/dashboard/summary`, and `/api/reports/*` provide all Logix features described in the PRD.

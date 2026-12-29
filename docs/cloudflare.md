# Logix API on Cloudflare

Logix keeps its source of truth in a Cloudflare Worker (`logix-api`), D1 (`logix`), and R2 (`logix-photos`). Local development uses Wrangler's local D1 and R2 state under `apps/worker/.wrangler/`, which stays in this project on drive D. The app does not need PostgreSQL or Docker.

## Local development

1. Copy `apps/worker/.dev.vars.example` to `apps/worker/.dev.vars` and replace `JWT_SECRET` with a private random value of at least 32 characters. The copied file is ignored by Git.
2. From the project root, run `pnpm --filter @logix/worker db:migrate:local` to create the local schema and curated 200+ Indonesian phone model + sparepart catalog.
3. Run `pnpm dev` to start Wrangler and Expo together.

## Cloudflare setup

Create a D1 database (`logix`) and private R2 bucket (`logix-photos`) in the owner's Cloudflare account, then replace the local placeholder D1 ID and bucket name in `apps/worker/wrangler.jsonc`. Add the Worker secret with `pnpm --filter @logix/worker exec wrangler secret put JWT_SECRET`, and apply the schema with `pnpm --filter @logix/worker db:migrate:remote`.

Use `pnpm deploy:worker` only after the Cloudflare resource IDs and secret are configured. Deployment is not part of the local implementation task.

The first registered account becomes the owner. The owner can add technician accounts from the API; later public sign-ups are disabled.

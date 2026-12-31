-- D1-backed sliding-window rate limit buckets for auth endpoints (login / register).
-- Stores only SHA-256 hashed bucket keys (never raw IP addresses).
CREATE TABLE IF NOT EXISTS auth_rate_limits (
  bucket TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  reset_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS auth_rate_limits_reset_idx ON auth_rate_limits(reset_at);

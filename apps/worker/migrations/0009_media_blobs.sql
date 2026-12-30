-- D1 photo storage fallback when Cloudflare R2 bucket binding is not enabled yet.
CREATE TABLE IF NOT EXISTS media_objects (
  key TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  byte_length INTEGER NOT NULL,
  etag TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS media_chunks (
  object_key TEXT NOT NULL REFERENCES media_objects(key) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  data_base64 TEXT NOT NULL,
  PRIMARY KEY (object_key, chunk_index)
);

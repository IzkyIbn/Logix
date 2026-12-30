PRAGMA defer_foreign_keys = ON;

-- Shared AI camera database: add photo_hash on phone_model_photos and detach scan_logs / scan_corrections from account deletion.
ALTER TABLE phone_model_photos ADD COLUMN photo_hash TEXT;
CREATE INDEX IF NOT EXISTS phone_model_photos_hash_idx ON phone_model_photos(photo_hash);
CREATE INDEX IF NOT EXISTS phone_model_photos_model_created_idx ON phone_model_photos(phone_model_id, created_at DESC);

CREATE TABLE scan_logs_new (
  id TEXT PRIMARY KEY,
  image_key TEXT NOT NULL,
  photo_hash TEXT,
  raw_photo_hash TEXT,
  detected_code TEXT,
  code_match TEXT CHECK (code_match IN ('exact', 'partial', 'none')),
  camera_features TEXT,
  match_method TEXT NOT NULL CHECK (match_method IN ('code', 'camera', 'manual')),
  layout_score REAL,
  predicted_model_id TEXT REFERENCES phone_models(id),
  matched_photo_id TEXT REFERENCES phone_model_photos(id) ON DELETE SET NULL,
  confidence REAL,
  candidates TEXT,
  confirmed_model_id TEXT REFERENCES phone_models(id),
  is_corrected INTEGER NOT NULL DEFAULT 0 CHECK (is_corrected IN (0, 1)),
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);

INSERT INTO scan_logs_new (
  id, image_key, photo_hash, raw_photo_hash, detected_code, code_match,
  camera_features, match_method, layout_score, predicted_model_id,
  matched_photo_id, confidence, candidates, confirmed_model_id,
  is_corrected, user_id, created_at
)
SELECT
  id, image_key, photo_hash, raw_photo_hash, detected_code, code_match,
  camera_features, match_method, layout_score, predicted_model_id,
  matched_photo_id, confidence, candidates, confirmed_model_id,
  is_corrected, user_id, created_at
FROM scan_logs;

CREATE TABLE scan_clarifications_new (
  id TEXT PRIMARY KEY,
  scan_log_id TEXT NOT NULL REFERENCES scan_logs_new(id) ON DELETE CASCADE,
  question_key TEXT NOT NULL,
  question_text TEXT NOT NULL,
  options TEXT NOT NULL,
  answer TEXT,
  candidates_before TEXT,
  candidates_after TEXT,
  decided INTEGER NOT NULL DEFAULT 0 CHECK (decided IN (0, 1)),
  created_at TEXT NOT NULL
);

INSERT INTO scan_clarifications_new (
  id, scan_log_id, question_key, question_text, options,
  answer, candidates_before, candidates_after, decided, created_at
)
SELECT
  id, scan_log_id, question_key, question_text, options,
  answer, candidates_before, candidates_after, decided, created_at
FROM scan_clarifications;

DROP TABLE scan_clarifications;

CREATE TABLE scan_corrections_new (
  id TEXT PRIMARY KEY,
  scan_log_id TEXT NOT NULL REFERENCES scan_logs_new(id) ON DELETE CASCADE,
  wrong_model_id TEXT REFERENCES phone_models(id),
  correct_model_id TEXT NOT NULL REFERENCES phone_models(id),
  detected_code TEXT,
  correct_code TEXT,
  camera_features TEXT,
  photo_hash TEXT,
  raw_photo_hash TEXT,
  applied INTEGER NOT NULL DEFAULT 1 CHECK (applied IN (0, 1)),
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);

INSERT INTO scan_corrections_new (
  id, scan_log_id, wrong_model_id, correct_model_id, detected_code,
  correct_code, camera_features, photo_hash, raw_photo_hash,
  applied, user_id, created_at
)
SELECT
  id, scan_log_id, wrong_model_id, correct_model_id, detected_code,
  correct_code, camera_features, photo_hash, raw_photo_hash,
  applied, user_id, created_at
FROM scan_corrections;

DROP TABLE scan_corrections;
DROP TABLE scan_logs;

ALTER TABLE scan_logs_new RENAME TO scan_logs;
ALTER TABLE scan_clarifications_new RENAME TO scan_clarifications;
ALTER TABLE scan_corrections_new RENAME TO scan_corrections;

CREATE INDEX IF NOT EXISTS scan_logs_created_idx ON scan_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS scan_logs_hash_idx ON scan_logs(photo_hash, user_id);
CREATE INDEX IF NOT EXISTS scan_logs_raw_hash_idx ON scan_logs(raw_photo_hash, confirmed_model_id);
CREATE INDEX IF NOT EXISTS scan_corrections_scan_idx ON scan_corrections(scan_log_id);
CREATE INDEX IF NOT EXISTS scan_corrections_model_idx ON scan_corrections(correct_model_id);
CREATE INDEX IF NOT EXISTS scan_corrections_raw_hash_idx ON scan_corrections(raw_photo_hash);
CREATE INDEX IF NOT EXISTS scan_clarifications_scan_idx ON scan_clarifications(scan_log_id);

UPDATE phone_model_photos
SET photo_hash = (
  SELECT s.raw_photo_hash
  FROM scan_logs s
  WHERE s.image_key = phone_model_photos.image_key
    AND s.raw_photo_hash IS NOT NULL
  ORDER BY s.created_at DESC
  LIMIT 1
)
WHERE photo_hash IS NULL;

ALTER TABLE scan_logs ADD COLUMN raw_photo_hash TEXT;
ALTER TABLE scan_corrections ADD COLUMN raw_photo_hash TEXT;
CREATE INDEX scan_logs_raw_hash_idx ON scan_logs(raw_photo_hash, confirmed_model_id);
CREATE INDEX scan_corrections_raw_hash_idx ON scan_corrections(raw_photo_hash);

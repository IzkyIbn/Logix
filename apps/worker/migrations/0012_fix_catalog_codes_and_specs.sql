-- Fix verified model code mappings and hardware specs found across the 297-model catalog audit.

-- 1. iPhone 16 Pro: A3291/A3071 were iPhone 16 Plus codes; replace with official A3293/A3083.
DELETE FROM phone_model_codes
WHERE phone_model_id = 'model-iphone-16-pro' AND code IN ('A3291', 'A3071');
INSERT OR IGNORE INTO phone_model_codes (id, phone_model_id, code, source, created_at)
VALUES
  ('code-iphone-16-pro-a3293', 'model-iphone-16-pro', 'A3293', 'seed', datetime('now')),
  ('code-iphone-16-pro-a3083', 'model-iphone-16-pro', 'A3083', 'seed', datetime('now'));

-- 2. OPPO Reno 13 F: CPH2697 belongs to Reno 13 Pro 5G; replace with Reno 13 F 4G CPH2701.
DELETE FROM phone_model_codes
WHERE phone_model_id = 'model-oppo-reno-13-f' AND code = 'CPH2697';
INSERT OR IGNORE INTO phone_model_codes (id, phone_model_id, code, source, created_at)
VALUES ('code-oppo-reno-13-f-cph2701', 'model-oppo-reno-13-f', 'CPH2701', 'seed', datetime('now'));

-- 3. Vivo V40 Lite: V2339 belongs to Vivo V30e; replace with Indonesia V40 Lite 4G V2424.
DELETE FROM phone_model_codes
WHERE phone_model_id = 'model-vivo-v40-lite' AND code = 'V2339';
INSERT OR IGNORE INTO phone_model_codes (id, phone_model_id, code, source, created_at)
VALUES ('code-vivo-v40-lite-v2424', 'model-vivo-v40-lite', 'V2424', 'seed', datetime('now'));

-- 4. Vivo Y28: V2348 belongs to Vivo V40; replace with Vivo Y28 5G V2315.
DELETE FROM phone_model_codes
WHERE phone_model_id = 'model-vivo-y28' AND code = 'V2348';
INSERT OR IGNORE INTO phone_model_codes (id, phone_model_id, code, source, created_at)
VALUES ('code-vivo-y28-v2315', 'model-vivo-y28', 'V2315', 'seed', datetime('now'));

-- 5. Vivo Y100: add official Indonesia Y100 4G code V2412.
INSERT OR IGNORE INTO phone_model_codes (id, phone_model_id, code, source, created_at)
VALUES ('code-vivo-y100-v2412', 'model-vivo-y100', 'V2412', 'seed', datetime('now'));

-- 6. Tecno Spark 10C: KI5Q is Tecno Spark 10; replace with Spark 10C code KI5K.
DELETE FROM phone_model_codes
WHERE phone_model_id = 'model-tecno-spark-10c' AND code = 'KI5Q';
INSERT OR IGNORE INTO phone_model_codes (id, phone_model_id, code, source, created_at)
VALUES ('code-tecno-spark-10c-ki5k', 'model-tecno-spark-10c', 'KI5K', 'seed', datetime('now'));

-- 7. Infinix Hot 10 Play vs Hot 11 Play: move X688 to Hot 10 Play and set X688C on Hot 11 Play.
DELETE FROM phone_model_codes
WHERE phone_model_id = 'model-infinix-hot-11-play' AND code = 'X688';
INSERT OR IGNORE INTO phone_model_codes (id, phone_model_id, code, source, created_at)
VALUES
  ('code-infinix-hot-10-play-x688', 'model-infinix-hot-10-play', 'X688', 'seed', datetime('now')),
  ('code-infinix-hot-11-play-x688c', 'model-infinix-hot-11-play', 'X688C', 'seed', datetime('now'));

-- 8. itel P55: P666L belongs to P65C; add P55 5G (P661N) and P55 4G (A666L).
DELETE FROM phone_model_codes
WHERE phone_model_id = 'model-itel-p55' AND code = 'P666L';
INSERT OR IGNORE INTO phone_model_codes (id, phone_model_id, code, source, created_at)
VALUES
  ('code-itel-p55-p661n', 'model-itel-p55', 'P661N', 'seed', datetime('now')),
  ('code-itel-p55-a666l', 'model-itel-p55', 'A666L', 'seed', datetime('now'));

-- 9. Redmi 14C: add Global/Indonesia codes 2409BRN2CL and 2409BRN2CY.
INSERT OR IGNORE INTO phone_model_codes (id, phone_model_id, code, source, created_at)
VALUES
  ('code-redmi-14c-2409brn2cl', 'model-xiaomi-redmi-redmi-14c', '2409BRN2CL', 'seed', datetime('now')),
  ('code-redmi-14c-2409brn2cy', 'model-xiaomi-redmi-redmi-14c', '2409BRN2CY', 'seed', datetime('now'));

-- 10. OPPO A54 (CPH2239): 3 vertical lenses inside rectangular island.
UPDATE phone_models
SET camera_layout = '3-vertikal',
    updated_at = datetime('now')
WHERE id = 'model-oppo-a54';

-- 11. Redmi A2 (23028RN4DG): standard Redmi A2 has no fingerprint sensor (only A2+ does).
UPDATE phone_models
SET has_back_fingerprint_sensor = 0,
    fingerprint_position = 'tidak_ada',
    updated_at = datetime('now')
WHERE id = 'model-xiaomi-redmi-redmi-a2';

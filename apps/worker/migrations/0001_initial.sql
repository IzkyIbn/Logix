PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'technician')),
  phone TEXT,
  avatar_key TEXT,
  password_updated_at TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX sessions_user_expiry_idx ON sessions(user_id, expires_at);

CREATE TABLE phone_models (
  id TEXT PRIMARY KEY,
  brand TEXT NOT NULL,
  model_name TEXT NOT NULL,
  release_year INTEGER,
  is_popular_id INTEGER NOT NULL DEFAULT 0 CHECK (is_popular_id IN (0, 1)),
  seed_key TEXT UNIQUE,
  camera_count INTEGER NOT NULL DEFAULT 0,
  camera_layout TEXT,
  camera_shape TEXT,
  camera_position TEXT,
  camera_module_width_ratio REAL,
  flash_position TEXT,
  has_back_fingerprint_sensor INTEGER NOT NULL DEFAULT 0 CHECK (has_back_fingerprint_sensor IN (0, 1)),
  fingerprint_position TEXT,
  correction_count INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX phone_models_brand_name_idx ON phone_models(brand, model_name);
CREATE INDEX phone_models_camera_idx ON phone_models(camera_count, camera_shape);

CREATE TABLE phone_model_codes (
  id TEXT PRIMARY KEY,
  phone_model_id TEXT NOT NULL REFERENCES phone_models(id) ON DELETE CASCADE,
  code TEXT NOT NULL COLLATE NOCASE UNIQUE,
  code_note TEXT,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('seed', 'manual', 'correction')),
  created_at TEXT NOT NULL
);
CREATE INDEX phone_model_codes_model_idx ON phone_model_codes(phone_model_id);

CREATE TABLE phone_model_photos (
  id TEXT PRIMARY KEY,
  phone_model_id TEXT NOT NULL REFERENCES phone_models(id) ON DELETE CASCADE,
  image_key TEXT NOT NULL,
  caption TEXT,
  is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
  source TEXT NOT NULL CHECK (source IN ('seed', 'scan', 'manual', 'correction', 'profile')),
  width INTEGER,
  height INTEGER,
  created_at TEXT NOT NULL
);
CREATE INDEX phone_model_photos_model_idx ON phone_model_photos(phone_model_id, is_primary);

CREATE TABLE spareparts (
  id TEXT PRIMARY KEY,
  shop TEXT,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  phone_brands TEXT,
  part_brand TEXT,
  supplier_code TEXT,
  cost_price INTEGER NOT NULL DEFAULT 0,
  sell_price INTEGER NOT NULL DEFAULT 0,
  margin INTEGER NOT NULL DEFAULT 0,
  stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 1,
  safe_stock_threshold INTEGER NOT NULL DEFAULT 2,
  stock_status TEXT NOT NULL DEFAULT 'habis' CHECK (stock_status IN ('habis', 'menipis', 'aman')),
  shelf_location TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX spareparts_category_status_idx ON spareparts(category, stock_status);
CREATE INDEX spareparts_part_brand_idx ON spareparts(part_brand);
CREATE INDEX spareparts_name_idx ON spareparts(name);
CREATE TRIGGER spareparts_stock_guard BEFORE UPDATE OF stock_qty ON spareparts
WHEN NEW.stock_qty < 0 BEGIN SELECT RAISE(ABORT, 'stock cannot be negative'); END;

CREATE TABLE sparepart_compatibility (
  id TEXT PRIMARY KEY,
  sparepart_id TEXT NOT NULL REFERENCES spareparts(id) ON DELETE CASCADE,
  phone_model_id TEXT NOT NULL REFERENCES phone_models(id) ON DELETE CASCADE,
  note TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(sparepart_id, phone_model_id)
);
CREATE INDEX sparepart_compatibility_model_idx ON sparepart_compatibility(phone_model_id, sparepart_id);

CREATE TABLE sparepart_import_batches (
  id TEXT PRIMARY KEY,
  file_name TEXT NOT NULL,
  total_rows INTEGER NOT NULL,
  created_count INTEGER NOT NULL DEFAULT 0,
  updated_count INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  error_summary TEXT,
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE TABLE stock_movements (
  id TEXT PRIMARY KEY,
  sparepart_id TEXT NOT NULL REFERENCES spareparts(id),
  movement_type TEXT NOT NULL CHECK (movement_type IN ('in', 'out', 'adjust', 'return')),
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_cost INTEGER,
  unit_price INTEGER,
  reason TEXT,
  reference_type TEXT,
  reference_id TEXT,
  user_id TEXT NOT NULL REFERENCES users(id),
  note TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX stock_movements_part_created_idx ON stock_movements(sparepart_id, created_at DESC);
CREATE TRIGGER stock_movement_out_guard BEFORE INSERT ON stock_movements
WHEN NEW.movement_type='out' AND (SELECT stock_qty FROM spareparts WHERE id=NEW.sparepart_id) < NEW.qty
BEGIN SELECT RAISE(ABORT, 'insufficient stock'); END;

CREATE TABLE service_catalog (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  default_price INTEGER NOT NULL DEFAULT 0,
  estimated_minutes INTEGER,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone_number TEXT,
  note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX customers_name_phone_idx ON customers(name, phone_number);

CREATE TABLE transactions (
  id TEXT PRIMARY KEY,
  invoice_no TEXT NOT NULL UNIQUE,
  client_uuid TEXT NOT NULL UNIQUE,
  customer_id TEXT REFERENCES customers(id),
  technician_id TEXT REFERENCES users(id),
  phone_model_id TEXT REFERENCES phone_models(id),
  device_identifier TEXT,
  complaint TEXT,
  status TEXT NOT NULL CHECK (status IN ('unpaid', 'paid', 'cancelled')),
  subtotal_parts INTEGER NOT NULL DEFAULT 0,
  subtotal_services INTEGER NOT NULL DEFAULT 0,
  discount INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  payment_method TEXT CHECK (payment_method IN ('cash', 'transfer', 'qris')),
  paid_amount INTEGER,
  change_amount INTEGER,
  scan_log_id TEXT,
  note TEXT,
  created_at TEXT NOT NULL,
  paid_at TEXT
);
CREATE INDEX transactions_created_idx ON transactions(created_at DESC);
CREATE INDEX transactions_customer_idx ON transactions(customer_id, created_at DESC);
CREATE TABLE transaction_cancellations (
  transaction_id TEXT PRIMARY KEY REFERENCES transactions(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  reason TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE transaction_items (
  id TEXT PRIMARY KEY,
  transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('sparepart', 'service')),
  sparepart_id TEXT REFERENCES spareparts(id),
  service_catalog_id TEXT REFERENCES service_catalog(id),
  item_name TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 1 CHECK (qty > 0),
  unit_price INTEGER NOT NULL,
  unit_cost INTEGER,
  line_total INTEGER NOT NULL
);

CREATE TABLE scan_logs (
  id TEXT PRIMARY KEY,
  image_key TEXT NOT NULL,
  photo_hash TEXT,
  detected_code TEXT,
  code_match TEXT CHECK (code_match IN ('exact', 'partial', 'none')),
  camera_features TEXT,
  match_method TEXT NOT NULL CHECK (match_method IN ('code', 'camera', 'manual')),
  layout_score REAL,
  predicted_model_id TEXT REFERENCES phone_models(id),
  matched_photo_id TEXT REFERENCES phone_model_photos(id),
  confidence REAL,
  candidates TEXT,
  confirmed_model_id TEXT REFERENCES phone_models(id),
  is_corrected INTEGER NOT NULL DEFAULT 0 CHECK (is_corrected IN (0, 1)),
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE INDEX scan_logs_created_idx ON scan_logs(created_at DESC);
CREATE INDEX scan_logs_hash_idx ON scan_logs(photo_hash, user_id);

CREATE TABLE scan_corrections (
  id TEXT PRIMARY KEY,
  scan_log_id TEXT NOT NULL REFERENCES scan_logs(id),
  wrong_model_id TEXT REFERENCES phone_models(id),
  correct_model_id TEXT NOT NULL REFERENCES phone_models(id),
  detected_code TEXT,
  correct_code TEXT,
  camera_features TEXT,
  photo_hash TEXT,
  applied INTEGER NOT NULL DEFAULT 1 CHECK (applied IN (0, 1)),
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE INDEX scan_corrections_scan_idx ON scan_corrections(scan_log_id);
CREATE INDEX scan_corrections_model_idx ON scan_corrections(correct_model_id);

CREATE TABLE scan_clarifications (
  id TEXT PRIMARY KEY,
  scan_log_id TEXT NOT NULL REFERENCES scan_logs(id) ON DELETE CASCADE,
  question_key TEXT NOT NULL,
  question_text TEXT NOT NULL,
  options TEXT NOT NULL,
  answer TEXT,
  candidates_before TEXT,
  candidates_after TEXT,
  decided INTEGER NOT NULL DEFAULT 0 CHECK (decided IN (0, 1)),
  created_at TEXT NOT NULL
);
CREATE INDEX scan_clarifications_scan_idx ON scan_clarifications(scan_log_id);

CREATE TABLE catalog_attribute_confirmations (
  id TEXT PRIMARY KEY,
  phone_model_id TEXT NOT NULL REFERENCES phone_models(id) ON DELETE CASCADE,
  attribute_key TEXT NOT NULL,
  value TEXT NOT NULL,
  confirmed_count INTEGER NOT NULL DEFAULT 1,
  disputed_count INTEGER NOT NULL DEFAULT 0,
  last_confirmed_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(phone_model_id, attribute_key, value)
);

CREATE TABLE model_confusions (
  id TEXT PRIMARY KEY,
  wrong_model_id TEXT NOT NULL REFERENCES phone_models(id),
  correct_model_id TEXT NOT NULL REFERENCES phone_models(id),
  wrong_count INTEGER NOT NULL DEFAULT 1,
  last_detected_code TEXT,
  last_camera_features TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE(wrong_model_id, correct_model_id)
);

CREATE TABLE app_settings (
  id TEXT PRIMARY KEY,
  shop_name TEXT NOT NULL DEFAULT 'Kyy',
  shop_address TEXT,
  shop_phone TEXT,
  receipt_footer TEXT,
  low_stock_reminder INTEGER NOT NULL DEFAULT 1 CHECK (low_stock_reminder IN (0, 1)),
  updated_at TEXT NOT NULL
);

INSERT INTO service_catalog (id, name, default_price, estimated_minutes, created_at, updated_at) VALUES
  ('svc-lcd', 'Ganti LCD', 150000, 90, datetime('now'), datetime('now')),
  ('svc-check', 'Pemeriksaan perangkat', 0, 20, datetime('now'), datetime('now')),
  ('svc-battery', 'Ganti baterai', 75000, 45, datetime('now'), datetime('now')),
  ('svc-connector', 'Servis konektor', 85000, 60, datetime('now'), datetime('now')),
  ('svc-flash', 'Flash software', 60000, 40, datetime('now'), datetime('now'));
INSERT INTO app_settings (id, shop_name, receipt_footer, updated_at) VALUES ('shop-default', 'Kyy', 'Terima kasih telah mempercayakan perangkat Anda kepada kami.', datetime('now'));

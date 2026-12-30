PRAGMA defer_foreign_keys = ON;

-- 1. Isolate shop operational data per owner account while keeping technicians inside their owner's shop.
ALTER TABLE users ADD COLUMN shop_id TEXT;

UPDATE users
SET shop_id = id
WHERE role = 'owner' AND (shop_id IS NULL OR TRIM(shop_id) = '');

UPDATE users
SET shop_id = COALESCE(
  (SELECT id FROM users WHERE role = 'owner' ORDER BY created_at ASC LIMIT 1),
  id
)
WHERE shop_id IS NULL OR TRIM(shop_id) = '';

CREATE INDEX IF NOT EXISTS users_shop_idx ON users(shop_id);

-- 2. Remove pre-seeded sample shop data so every fresh install and new account starts completely empty.
-- Shared AI camera tables (phone_models, phone_model_codes, phone_model_photos, scan_corrections,
-- model_confusions, catalog_attribute_confirmations) remain global and shared across all accounts.
DELETE FROM sparepart_compatibility
WHERE sparepart_id IN (
  SELECT id FROM spareparts
  WHERE id LIKE 'part-sku-%'
    AND id NOT IN (SELECT sparepart_id FROM transaction_items WHERE sparepart_id IS NOT NULL)
);

DELETE FROM spareparts
WHERE id LIKE 'part-sku-%'
  AND id NOT IN (SELECT sparepart_id FROM transaction_items WHERE sparepart_id IS NOT NULL);

DELETE FROM service_catalog
WHERE id IN ('svc-lcd', 'svc-check', 'svc-battery', 'svc-connector', 'svc-flash')
  AND id NOT IN (SELECT service_catalog_id FROM transaction_items WHERE service_catalog_id IS NOT NULL);

DELETE FROM app_settings WHERE id = 'shop-default';

-- 3. Add shop_id to shop-private tables.
ALTER TABLE sparepart_import_batches ADD COLUMN shop_id TEXT NOT NULL DEFAULT '';
UPDATE sparepart_import_batches
SET shop_id = COALESCE((SELECT u.shop_id FROM users u WHERE u.id = sparepart_import_batches.user_id), '')
WHERE shop_id = '';
CREATE INDEX IF NOT EXISTS sparepart_import_batches_shop_idx ON sparepart_import_batches(shop_id, created_at DESC);

ALTER TABLE service_catalog ADD COLUMN shop_id TEXT NOT NULL DEFAULT '';
UPDATE service_catalog
SET shop_id = COALESCE((SELECT id FROM users WHERE role = 'owner' ORDER BY created_at ASC LIMIT 1), '')
WHERE shop_id = '';
CREATE INDEX IF NOT EXISTS service_catalog_shop_idx ON service_catalog(shop_id, is_active);

ALTER TABLE customers ADD COLUMN shop_id TEXT NOT NULL DEFAULT '';
UPDATE customers
SET shop_id = COALESCE((SELECT id FROM users WHERE role = 'owner' ORDER BY created_at ASC LIMIT 1), '')
WHERE shop_id = '';
CREATE INDEX IF NOT EXISTS customers_shop_idx ON customers(shop_id, name, phone_number);

ALTER TABLE transactions ADD COLUMN shop_id TEXT NOT NULL DEFAULT '';
UPDATE transactions
SET shop_id = COALESCE(
  (SELECT u.shop_id FROM users u WHERE u.id = transactions.technician_id),
  (SELECT id FROM users WHERE role = 'owner' ORDER BY created_at ASC LIMIT 1),
  ''
)
WHERE shop_id = '';
CREATE INDEX IF NOT EXISTS transactions_shop_created_idx ON transactions(shop_id, created_at DESC);

-- 4. Rebuild spareparts with shop_id + UNIQUE(shop_id, sku) and child tables referencing spareparts_new
-- before dropping old tables so ON DELETE CASCADE never discards retained rows.
CREATE TABLE spareparts_new (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL DEFAULT '',
  shop TEXT,
  sku TEXT NOT NULL,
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
  updated_at TEXT NOT NULL,
  UNIQUE(shop_id, sku)
);

INSERT INTO spareparts_new (
  id, shop_id, shop, sku, name, category, phone_brands, part_brand, supplier_code,
  cost_price, sell_price, margin, stock_qty, low_stock_threshold, safe_stock_threshold,
  stock_status, shelf_location, is_active, created_at, updated_at
)
SELECT
  id,
  COALESCE((SELECT id FROM users WHERE role = 'owner' ORDER BY created_at ASC LIMIT 1), ''),
  shop, sku, name, category, phone_brands, part_brand, supplier_code,
  cost_price, sell_price, margin, stock_qty, low_stock_threshold, safe_stock_threshold,
  stock_status, shelf_location, is_active, created_at, updated_at
FROM spareparts;

CREATE TABLE sparepart_compatibility_new (
  id TEXT PRIMARY KEY,
  sparepart_id TEXT NOT NULL REFERENCES spareparts_new(id) ON DELETE CASCADE,
  phone_model_id TEXT NOT NULL REFERENCES phone_models(id) ON DELETE CASCADE,
  note TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(sparepart_id, phone_model_id)
);

INSERT INTO sparepart_compatibility_new (id, sparepart_id, phone_model_id, note, created_at)
SELECT id, sparepart_id, phone_model_id, note, created_at
FROM sparepart_compatibility
WHERE sparepart_id IN (SELECT id FROM spareparts_new);

CREATE TABLE stock_movements_new (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL DEFAULT '',
  sparepart_id TEXT NOT NULL REFERENCES spareparts_new(id),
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

INSERT INTO stock_movements_new (
  id, shop_id, sparepart_id, movement_type, qty, unit_cost, unit_price,
  reason, reference_type, reference_id, user_id, note, created_at
)
SELECT
  m.id,
  COALESCE(
    (SELECT u.shop_id FROM users u WHERE u.id = m.user_id),
    (SELECT sp.shop_id FROM spareparts_new sp WHERE sp.id = m.sparepart_id),
    ''
  ),
  m.sparepart_id, m.movement_type, m.qty, m.unit_cost, m.unit_price,
  m.reason, m.reference_type, m.reference_id, m.user_id, m.note, m.created_at
FROM stock_movements m
WHERE m.sparepart_id IN (SELECT id FROM spareparts_new);

CREATE TABLE transaction_items_new (
  id TEXT PRIMARY KEY,
  transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('sparepart', 'service')),
  sparepart_id TEXT REFERENCES spareparts_new(id),
  service_catalog_id TEXT REFERENCES service_catalog(id),
  item_name TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 1 CHECK (qty > 0),
  unit_price INTEGER NOT NULL,
  unit_cost INTEGER,
  line_total INTEGER NOT NULL
);

INSERT INTO transaction_items_new (
  id, transaction_id, item_type, sparepart_id, service_catalog_id,
  item_name, qty, unit_price, unit_cost, line_total
)
SELECT
  id, transaction_id, item_type, sparepart_id, service_catalog_id,
  item_name, qty, unit_price, unit_cost, line_total
FROM transaction_items;

DROP TABLE transaction_items;
DROP TABLE stock_movements;
DROP TABLE sparepart_compatibility;
DROP TABLE spareparts;

ALTER TABLE spareparts_new RENAME TO spareparts;
ALTER TABLE sparepart_compatibility_new RENAME TO sparepart_compatibility;
ALTER TABLE stock_movements_new RENAME TO stock_movements;
ALTER TABLE transaction_items_new RENAME TO transaction_items;

CREATE INDEX IF NOT EXISTS spareparts_shop_idx ON spareparts(shop_id, is_active);
CREATE INDEX IF NOT EXISTS spareparts_category_status_idx ON spareparts(shop_id, category, stock_status);
CREATE INDEX IF NOT EXISTS spareparts_part_brand_idx ON spareparts(shop_id, part_brand);
CREATE INDEX IF NOT EXISTS spareparts_name_idx ON spareparts(shop_id, name);
CREATE INDEX IF NOT EXISTS sparepart_compatibility_model_idx ON sparepart_compatibility(phone_model_id, sparepart_id);
CREATE INDEX IF NOT EXISTS stock_movements_part_created_idx ON stock_movements(sparepart_id, created_at DESC);
CREATE INDEX IF NOT EXISTS stock_movements_shop_idx ON stock_movements(shop_id, created_at DESC);

CREATE TRIGGER spareparts_stock_guard BEFORE UPDATE OF stock_qty ON spareparts
WHEN NEW.stock_qty < 0 BEGIN SELECT RAISE(ABORT, 'stock cannot be negative'); END;

CREATE TRIGGER stock_movement_out_guard BEFORE INSERT ON stock_movements
WHEN NEW.movement_type='out' AND (SELECT stock_qty FROM spareparts WHERE id=NEW.sparepart_id) < NEW.qty
BEGIN SELECT RAISE(ABORT, 'insufficient stock'); END;

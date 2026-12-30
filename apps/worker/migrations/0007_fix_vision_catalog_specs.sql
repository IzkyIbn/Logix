-- Align boba-style 3-ring triangular camera models (2 lenses + 1 identical-size ring flash)
-- and Redmi 9 layout so visual verification matches real back-of-phone geometry.
UPDATE phone_models
SET camera_count = 3,
    camera_layout = '3-segitiga',
    updated_at = datetime('now')
WHERE camera_layout = '2-segitiga';

UPDATE phone_models
SET camera_layout = '4-vertikal',
    updated_at = datetime('now')
WHERE id = 'model-xiaomi-redmi-redmi-9';

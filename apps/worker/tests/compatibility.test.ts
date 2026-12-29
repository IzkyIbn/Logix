import assert from "node:assert/strict";
import test from "node:test";
import { POPULAR_PHONE_MODELS } from "../src/data/popular-models";
import { extractCompatibilityFromName } from "../src/lib/compatibility";

const catalogModels = POPULAR_PHONE_MODELS.map((model) => ({
  id: `model-${model.seedKey}`,
  brand: model.brand,
  modelName: model.modelName,
  codes: model.codes.map((c) => c.code),
}));

test("extractCompatibilityFromName matches multi-model sparepart names accurately", () => {
  const oppoPart = extractCompatibilityFromName(
    "TOMBOL ON OFF VOL OPPO A3S CPH 1853/REALME 2/REALME C1 BLACK",
    catalogModels,
    "OPPO / Realme",
  );
  const oppoIds = oppoPart.map((item) => item.modelId);
  assert.ok(oppoIds.includes("model-oppo-a3s"));
  assert.ok(oppoIds.includes("model-realme-2"));
  assert.ok(oppoIds.includes("model-realme-c1"));

  const samsungLcd = extractCompatibilityFromName(
    "LCD+TS SAM UNIV A02/A022/A12/A125/A127/A32 5G/M12 BLACK ORI SUPER/42639",
    catalogModels,
    "Samsung",
  );
  const samsungIds = samsungLcd.map((item) => item.modelId);
  assert.ok(samsungIds.includes("model-samsung-galaxy-a02"));
  assert.ok(samsungIds.includes("model-samsung-galaxy-a12"));
  assert.ok(samsungIds.includes("model-samsung-galaxy-m12"));
  assert.ok(!samsungIds.includes("model-realme-2"), "Must not false-match Realme 2 on digits like 2020/A02/A12");
});

test("extractCompatibilityFromName avoids false positives on short model names and model variants", () => {
  const xiaomiFlex = extractCompatibilityFromName(
    "FLEX ON OFF VOL XIAOMI REDMI 9A/REDMI 9C/REDMI 10A/REDMI 10C/24436",
    catalogModels,
    "Xiaomi / Redmi",
  );
  const ids = xiaomiFlex.map((item) => item.modelId);
  assert.ok(ids.includes("model-xiaomi-redmi-redmi-9a"));
  assert.ok(ids.includes("model-xiaomi-redmi-redmi-9c"));
  assert.ok(ids.includes("model-xiaomi-redmi-redmi-10a"));
  assert.ok(ids.includes("model-xiaomi-redmi-redmi-10c"));
  assert.ok(!ids.includes("model-realme-2"));
  assert.ok(!ids.includes("model-iphone-11"));
});

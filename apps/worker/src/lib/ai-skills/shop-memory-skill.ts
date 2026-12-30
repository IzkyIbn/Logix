/**
 * Skill 3: Active Repair-Shop Learning Memory Skill.
 * Formats past technician corrections and frequent confusion pairs from Cloudflare D1
 * into concise warnings injected directly into the Vision AI prompts so the AI stops
 * repeating the same mistakes in this repair shop.
 */

import type { ConfusionRow, ModelRow } from "../scan-scoring";

export function buildShopMemoryBriefing(
  confusions: ConfusionRow[],
  modelById: Map<string, ModelRow>,
  brandHint: string | null,
): string {
  if (!confusions.length) return "";
  const brandLower = brandHint?.toLowerCase() ?? "";

  const relevant = [...confusions]
    .sort((a, b) => b.wrong_count - a.wrong_count)
    .filter((row) => {
      if (!brandLower) return true;
      const w = modelById.get(row.wrong_model_id);
      const c = modelById.get(row.correct_model_id);
      return (
        Boolean(w && w.brand.toLowerCase().includes(brandLower)) ||
        Boolean(c && c.brand.toLowerCase().includes(brandLower))
      );
    })
    .slice(0, 5);

  if (!relevant.length) return "";

  const lines = relevant
    .map((row) => {
      const wrong = modelById.get(row.wrong_model_id);
      const correct = modelById.get(row.correct_model_id);
      if (!wrong || !correct) return null;
      return `- HATI-HATI (${row.wrong_count}x koreksi toko): Jangan tertukar ${wrong.brand} ${wrong.model_name} dengan ${correct.brand} ${correct.model_name}. Periksa detail modul kamera, bodi, dan sidik jari dengan teliti.`;
    })
    .filter((line): line is string => Boolean(line));

  if (!lines.length) return "";
  return ["MEMORI KOREKSI TOKO INI:", ...lines].join("\n");
}

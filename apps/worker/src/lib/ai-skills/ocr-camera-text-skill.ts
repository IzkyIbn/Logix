/**
 * Skill 2: Forensic Sticker OCR & Camera-Module Text Clue Extractor.
 * Extracts Indonesian Postel/KOMINFO model codes and camera-module printed clues
 * (e.g. "AI TRIPLE CAMERA", "QUAD CAMERA", "DUAL CAMERA") to cross-check lens counts.
 */

export type CameraTextClues = {
  codes: string[];
  impliedLensCount: number | null;
  megapixels: string | null;
};

export function extractCodesFromText(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const upper = raw.toUpperCase();
  const regex =
    /\b(?:SM-[A-Z0-9]{4,9}|CPH\d{4}|RMX\d{4}|P[A-Z]{2}M\d{2}|V\d{4}[A-Z]?|PD\d{4}[A-Z]?|M\d{4}[A-Z0-9]{3,7}|2\d{5,6}[A-Z0-9]{2,4}|X\d{3,4}[A-Z]{0,2}|A\d{4}|TA-\d{4}|XT\d{4}-?\d?|CG\d[A-Z]?|BG\d[A-Z]?|KG\d[A-Z]?|KI\d[A-Z]?|BF\d[A-Z]?|LG\d[A-Z]?|ZB\d{3}[A-Z]{1,2}|ZS\d{3}[A-Z]{1,2})\b/g;
  const found = upper.match(regex) ?? [];
  // Also catch Indonesian Postel sticker lines like "Tipe: CPH 2015" or "Model: SM A125F" with stray spaces.
  const spacedRegex = /\b(?:CPH|RMX)\s?\d{4}\b|\bSM[-\s]?[A-Z]\d{3}[A-Z0-9]?\b/g;
  const spaced = (upper.match(spacedRegex) ?? []).map((code) => code.replace(/\s+/g, ""));
  return [...new Set([...found, ...spaced])];
}

export function extractCameraTextClues(ocrText: string | null | undefined): CameraTextClues {
  if (!ocrText) return { codes: [], impliedLensCount: null, megapixels: null };
  const codes = extractCodesFromText(ocrText);
  const upper = ocrText.toUpperCase();

  let impliedLensCount: number | null = null;
  if (/\bQUAD\s*(?:AI\s*)?CAM/i.test(upper) || /\b4\s*CAM/i.test(upper)) {
    impliedLensCount = 4;
  } else if (/\bTRIPLE\s*(?:AI\s*)?CAM/i.test(upper) || /\b3\s*CAM/i.test(upper)) {
    impliedLensCount = 3;
  } else if (/\bDUAL\s*(?:AI\s*)?CAM/i.test(upper) || /\b2\s*CAM/i.test(upper)) {
    impliedLensCount = 2;
  }

  const mpMatch = upper.match(/\b(12|13|16|48|50|64|108|200)\s*MP\b/);
  return {
    codes,
    impliedLensCount,
    megapixels: mpMatch ? `${mpMatch[1]}MP` : null,
  };
}

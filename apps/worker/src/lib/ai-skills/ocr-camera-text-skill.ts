export type CameraTextClues = {
  codes: string[];
  impliedLensCount: number | null;
  megapixels: string | null;
};

export function extractCodesFromText(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const upper = raw.toUpperCase();
  const regex =
    /\b(?:SM-[A-Z0-9]{4,9}|CPH\d{4}|RMX\d{4}|P[A-Z]{2}M\d{2}|V\d{4}[A-Z]?|PD\d{4}[A-Z]?|I2\d{3}|AI2\d{3}|M\d{4}[A-Z0-9]{3,7}|2[1-9]\d{2}[A-Z0-9]{4,6}|X\d{3,4}[A-Z]{0,2}|A\d{4}|A37FW?|[APS]6[6-9]\d[A-Z]{1,2}|TA-\d{4}|XT\d{4}-?\d?|[A-Z]{3}-(?:LX|NX|L)\d{1,2}|(?:CG|BG|KG|KI|KJ|KL|CK|CL|BF|LG|LH|LI)\d[A-Z]?|ZB\d{3}[A-Z]{1,2}|ZS\d{3}[A-Z]{1,2}|Z2\d{3}[A-Z]?|ZTE[A-Z0-9]{2,6}|MAG138|MCG3B|MEG7|P520|R2507)\b/g;
  const found = upper.match(regex) ?? [];
  // Catch Indonesian Postel sticker lines with stray spaces (e.g. "CPH 2015", "SM A145F").
  const spacedRegex = /\b(?:CPH|RMX)\s?\d{4}\b|\bSM[-\s]?[A-Z]\d{3}[A-Z0-9]?\b/g;
  const spaced = (upper.match(spacedRegex) ?? []).map((code) => code.replace(/\s+/g, ""));
  // Catch classic 4-digit Vivo/Advan Postel codes only when explicitly prefixed by "TIPE:" or "MODEL:".
  const prefixedNumeric: string[] = [];
  for (const m of upper.matchAll(/\b(?:TIPE|TYPE|MODEL)\s*[:#-]?\s*((?:18|19)\d{2}|6101|6817|8001|9501)\b/g)) {
    if (m[1]) prefixedNumeric.push(m[1]);
  }
  return [...new Set([...found, ...spaced, ...prefixedNumeric])];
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

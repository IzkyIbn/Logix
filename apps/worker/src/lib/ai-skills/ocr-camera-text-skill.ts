export type CameraTextClues = {
  codes: string[];
  impliedLensCount: number | null;
  megapixels: string | null;
};

const CONFUSABLE_PAIRS = new Set([
  "0:O", "O:0", "0:D", "D:0", "0:Q", "Q:0",
  "1:I", "I:1", "1:L", "L:1", "1:7", "7:1",
  "2:Z", "Z:2",
  "3:8", "8:3", "3:9", "9:3",
  "4:A", "A:4",
  "5:S", "S:5", "5:6", "6:5",
  "6:8", "8:6", "6:G", "G:6",
  "8:B", "B:8", "8:9", "9:8",
]);

function normalizeDigitsInSegment(segment: string): string {
  return segment
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1")
    .replace(/Z/g, "2")
    .replace(/S/g, "5")
    .replace(/B/g, "8");
}

export function normalizeOcrCodeVariants(rawCode: string): string[] {
  const clean = rawCode.toUpperCase().replace(/[^A-Z0-9-]/g, "");
  if (clean.length < 3) return clean ? [clean] : [];
  const variants = new Set<string>([clean]);

  // Normalize common OCR letter-for-digit slips inside numeric spans of known Indonesian model code formats.
  const cphRmx = clean.match(/^(CPH|RMX)([A-Z0-9]{4})$/);
  if (cphRmx) variants.add(`${cphRmx[1]}${normalizeDigitsInSegment(cphRmx[2])}`);

  const samsung = clean.match(/^(SM-[A-Z])([A-Z0-9]{3})([A-Z0-9]{0,3})$/);
  if (samsung) variants.add(`${samsung[1]}${normalizeDigitsInSegment(samsung[2])}${samsung[3]}`);

  const infinix = clean.match(/^(X)([A-Z0-9]{3,4})([A-Z]{0,2})$/);
  if (infinix) variants.add(`${infinix[1]}${normalizeDigitsInSegment(infinix[2])}${infinix[3]}`);

  const vivo = clean.match(/^(V|I|A)([A-Z0-9]{4})([A-Z]?)$/);
  if (vivo) variants.add(`${vivo[1]}${normalizeDigitsInSegment(vivo[2])}${vivo[3]}`);

  const xiaomiModern = clean.match(/^([2O][1-9IL])([A-Z0-9]{2})([A-Z0-9]{4,6})$/);
  if (xiaomiModern) {
    variants.add(`${normalizeDigitsInSegment(xiaomiModern[1])}${normalizeDigitsInSegment(xiaomiModern[2])}${xiaomiModern[3]}`);
  }

  return [...variants];
}

export function extractCodesFromText(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const upper = raw.toUpperCase();
  const regex =
    /\b(?:SM-[A-Z0-9]{4,9}|CPH[A-Z0-9]{4}|RMX[A-Z0-9]{4}|P[A-Z]{2}M\d{2}|V\d[A-Z0-9]{3}[A-Z]?|PD\d{4}[A-Z]?|I2\d{3}|AI2\d{3}|M\d{4}[A-Z0-9]{3,7}|2[1-9]\d{2}[A-Z0-9]{4,6}|X\d[A-Z0-9]{2,3}[A-Z]{0,2}|A\d{4}|A37FW?|[APS]6[6-9]\d[A-Z]{1,2}|TA-\d{4}|XT\d{4}-?\d?|[A-Z]{3}-(?:LX|NX|L)\d{1,2}|(?:CG|BG|KG|KI|KJ|KL|CK|CL|BF|LG|LH|LI)\d[A-Z]?|ZB\d{3}[A-Z]{1,2}|ZS\d{3}[A-Z]{1,2}|Z2\d{3}[A-Z]?|ZTE[A-Z0-9]{2,6}|MAG138|MCG3B|MEG7|P520|R2507)\b/g;
  const found = upper.match(regex) ?? [];
  // Catch Indonesian Postel sticker lines with stray spaces (e.g. "CPH 2015", "SM A145F").
  const spacedRegex = /\b(?:CPH|RMX)\s?[A-Z0-9]{4}\b|\bSM[-\s]?[A-Z][A-Z0-9]{3}[A-Z0-9]?\b/g;
  const spaced = (upper.match(spacedRegex) ?? []).map((code) => code.replace(/\s+/g, ""));
  // Catch classic 4-digit Vivo/Advan Postel codes only when explicitly prefixed by "TIPE:" or "MODEL:".
  const prefixedNumeric: string[] = [];
  for (const m of upper.matchAll(/\b(?:TIPE|TYPE|MODEL)\s*[:#-]?\s*((?:18|19)\d{2}|6101|6817|8001|9501)\b/g)) {
    if (m[1]) prefixedNumeric.push(m[1]);
  }
  const expanded: string[] = [];
  for (const rawHit of [...found, ...spaced, ...prefixedNumeric]) {
    for (const v of normalizeOcrCodeVariants(rawHit)) {
      if (!expanded.includes(v)) expanded.push(v);
    }
  }
  return expanded;
}

export type FuzzyCodeCandidate = {
  phone_model_id: string;
  code: string;
  distance: number;
  visuallyConfusable: boolean;
};

export function findFuzzyCatalogCodeMatches(
  observedCode: string,
  catalogCodes: { phone_model_id: string; code: string }[],
  limit = 4,
): FuzzyCodeCandidate[] {
  const cleanObs = observedCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (cleanObs.length < 5) return [];

  const matches: FuzzyCodeCandidate[] = [];
  const seenModels = new Set<string>();

  for (const row of catalogCodes) {
    const cleanCat = row.code.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (cleanCat.length < 5 || cleanCat === cleanObs) continue;
    if (cleanCat.length !== cleanObs.length) continue;

    // Require same manufacturer prefix to prevent cross-family false positives.
    const prefixLen = cleanObs.startsWith("CPH") || cleanObs.startsWith("RMX") || cleanObs.startsWith("SMA") ? 3 : 2;
    if (cleanObs.slice(0, prefixLen) !== cleanCat.slice(0, prefixLen)) continue;

    let diffs = 0;
    let allConfusable = true;
    for (let i = 0; i < cleanObs.length; i++) {
      if (cleanObs[i] !== cleanCat[i]) {
        diffs++;
        if (diffs > 1) break;
        if (!CONFUSABLE_PAIRS.has(`${cleanObs[i]}:${cleanCat[i]}`)) {
          allConfusable = false;
        }
      }
    }

    if (diffs === 1 && !seenModels.has(row.phone_model_id)) {
      seenModels.add(row.phone_model_id);
      matches.push({
        phone_model_id: row.phone_model_id,
        code: row.code,
        distance: 1,
        visuallyConfusable: allConfusable,
      });
    }
  }

  matches.sort((a, b) => Number(b.visuallyConfusable) - Number(a.visuallyConfusable));
  return matches.slice(0, limit);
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

  const mpMatch = upper.match(/\b(8|12|13|16|32|48|50|64|108|200)\s*MP\b/);
  return {
    codes,
    impliedLensCount,
    megapixels: mpMatch ? `${mpMatch[1]}MP` : null,
  };
}

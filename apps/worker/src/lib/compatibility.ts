export type CatalogMatchModel = {
  id: string;
  brand: string;
  modelName: string;
  codes: string[];
};

export type CompatibilityProposal = {
  modelId: string;
  brand: string;
  modelName: string;
  codes: string[];
  matchedToken: string;
};

const BRAND_PATTERNS: [RegExp, string][] = [
  [/\b(?:SAMSUNG|SAM)\b/i, "Samsung"],
  [/\b(?:XIAOMI|REDMI)\b/i, "Xiaomi / Redmi"],
  [/\bPOCO\b/i, "POCO"],
  [/\bOPPO\b/i, "OPPO"],
  [/\bVIVO\b/i, "Vivo"],
  [/\bREALME\b/i, "Realme"],
  [/\b(?:INFINIX|INF)\b/i, "Infinix"],
  [/\bTECNO\b/i, "Tecno"],
  [/\bITEL\b/i, "itel"],
  [/\b(?:IPHONE|APPLE)\b/i, "iPhone"],
  [/\bHONOR\b/i, "Honor"],
  [/\bADVAN\b/i, "Advan"],
  [/\bPOLYTRON\b/i, "Polytron"],
  [/\bASUS\b/i, "ASUS"],
  [/\bHUAWEI\b/i, "Huawei"],
  [/\bNOKIA\b/i, "Nokia"],
  [/\b(?:MOTOROLA|MOTO)\b/i, "Motorola"],
  [/\bZTE\b/i, "ZTE"],
];

const PREFIX_NOISE =
  /\b(?:LCD\+TS|LCD|TOUCHSCREEN|TS|TOMBOL|ON\s+OFF|ON\/OFF|VOL|VOLUME|FLEXIBLE|FLEXI|FLEX|PAPAN\s+CAS|BOARD\s+CHARGER|KONEKTOR|CONNECTOR|CHARGER|BATERAI|BATTERY|CASING|BACKDOOR|BACKCOVER|FRAME|BEZEL|SIM\s+TRAY|SPEAKER|BUZZER|MIC|KAMERA|CAMERA|GLASS|TEMPERED|ANTI\s+GORES|UNIV|UNIVERSAL|FULLSET|SET)\b/gi;

const SUFFIX_NOISE =
  /\b(?:BLACK\s+MEETOO|ORI\s+SUPER|OG\s+SUPER|SUPER\s+OG|ORIGINAL|ORI|OEM|INCELL|OLED|AMOLED|TFT|BLACK|WHITE|BLUE|GOLD|SILVER|GREEN|RED|PURPLE|GREY|GRAY|PINK|HITAM|PUTIH|BIRU|HIJAU|MERAH|UNGU|ABU|PLUS|\+)\b/gi;

function compact(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function normalizeSpacing(value: string) {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9+\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function detectBrandsInText(text: string): string[] {
  const found: string[] = [];
  for (const [pattern, brand] of BRAND_PATTERNS) {
    if (pattern.test(text) && !found.includes(brand)) found.push(brand);
  }
  return found;
}

function cleanSegment(segment: string): string {
  return normalizeSpacing(
    segment
      .replace(PREFIX_NOISE, " ")
      .replace(SUFFIX_NOISE, " ")
      .replace(/\b(?:20\d{2})\b/g, (year) => year),
  );
}

function stripBrandWords(segment: string): string {
  let out = segment;
  for (const [pattern] of BRAND_PATTERNS) out = out.replace(new RegExp(pattern.source, "gi"), " ");
  return normalizeSpacing(out);
}

function stripSamsungPrefix(modelName: string) {
  return normalizeSpacing(modelName.replace(/^GALAXY\s+/i, ""));
}

function normalizeBrandName(brand: string) {
  const lower = brand.trim().toLowerCase();
  if (lower.includes("samsung") || lower === "sam") return "Samsung";
  if (lower.includes("xiaomi") || lower.includes("redmi")) return "Xiaomi / Redmi";
  if (lower.includes("poco")) return "POCO";
  if (lower.includes("oppo")) return "OPPO";
  if (lower.includes("vivo")) return "Vivo";
  if (lower.includes("realme")) return "Realme";
  if (lower.includes("infinix")) return "Infinix";
  if (lower.includes("tecno")) return "Tecno";
  if (lower.includes("itel")) return "itel";
  if (lower.includes("iphone") || lower.includes("apple")) return "iPhone";
  return brand.trim();
}

function tokenHasWord(haystack: string, needle: string) {
  if (!needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(haystack);
}

export function extractCompatibilityFromName(
  partName: string,
  models: CatalogMatchModel[],
  phoneBrandsHint?: string | null,
): CompatibilityProposal[] {
  const withoutSupplier = partName.replace(/\/\d{4,}\s*$/, "").trim();
  const hintBrands = phoneBrandsHint
    ? phoneBrandsHint
        .split(/[/|,]/)
        .map((item) => normalizeBrandName(item))
        .filter(Boolean)
    : [];
  const globalBrands = [...new Set([...detectBrandsInText(withoutSupplier), ...hintBrands])];

  const rawSegments = withoutSupplier.split("/").map((seg) => seg.trim()).filter(Boolean);
  let activeBrand: string | null = globalBrands.length === 1 ? globalBrands[0] : null;
  const segments: { raw: string; cleaned: string; stripped: string; compact: string; brand: string | null }[] = [];

  for (const raw of rawSegments) {
    const segBrands = detectBrandsInText(raw);
    if (segBrands.length > 0) activeBrand = segBrands[segBrands.length - 1];
    const cleaned = cleanSegment(raw);
    const stripped = stripBrandWords(cleaned);
    if (!cleaned) continue;
    segments.push({
      raw,
      cleaned,
      stripped,
      compact: compact(cleaned),
      brand: segBrands[0] ?? activeBrand,
    });
  }

  const fullCompact = compact(withoutSupplier);
  const proposals = new Map<string, CompatibilityProposal>();

  for (const model of models) {
    const brand = normalizeBrandName(model.brand);
    const upperModel = normalizeSpacing(model.modelName);
    const strippedModel = brand === "Samsung" ? stripSamsungPrefix(upperModel) : upperModel;
    const compactModel = strippedModel.replace(/\s+/g, "");
    const isNumericShort = /^\d{1,2}$/.test(compactModel);

    let matchedToken: string | null = null;

    // 1. Direct normalized model code match (highest confidence)
    for (const code of model.codes) {
      const codeCompact = compact(code);
      if (codeCompact.length < 4) continue;
      if (segments.some((seg) => seg.compact.includes(codeCompact)) || fullCompact.includes(codeCompact)) {
        matchedToken = code;
        break;
      }
      // Samsung short numeric model code inside sparepart names (e.g., A125 for SM-A125F)
      if (brand === "Samsung" && /^SM-[A-Z]\d{3}[A-Z]?$/i.test(code)) {
        const shortCode = code.replace(/^SM-/i, "").replace(/[A-Z]$/i, "").toUpperCase();
        if (
          shortCode.length >= 4 &&
          segments.some((seg) => (seg.brand === "Samsung" || globalBrands.includes("Samsung")) && tokenHasWord(seg.stripped, shortCode))
        ) {
          matchedToken = shortCode;
          break;
        }
      }
    }

    // 2. Segment-based model name matching (respecting brand context)
    if (!matchedToken) {
      for (const seg of segments) {
        const brandCompatible =
          seg.brand === brand ||
          (!seg.brand && (globalBrands.length === 0 || globalBrands.includes(brand))) ||
          (brand === "Xiaomi / Redmi" && seg.brand === "POCO" && upperModel.startsWith("REDMI") && tokenHasWord(seg.cleaned, upperModel));

        if (!brandCompatible) continue;

        if (isNumericShort) {
          // Purely numeric short names like "2" (Realme 2) or "11" (iPhone 11) MUST appear with their brand in the same segment.
          const explicitBrand = detectBrandsInText(seg.raw);
          if (explicitBrand.includes(brand) && seg.stripped === strippedModel) {
            matchedToken = `${brand} ${strippedModel}`;
            break;
          }
          continue;
        }

        const candidateNames = [upperModel, strippedModel];
        if (upperModel.startsWith("REDMI ")) candidateNames.push(upperModel.replace(/^REDMI\s+/, ""));
        for (const candidate of candidateNames) {
          if (candidate.length < 2) continue;
          const haystacks = [seg.cleaned, seg.stripped];
          const matchedInHaystack = haystacks.some(
            (haystack) =>
              haystack === candidate ||
              tokenHasWord(haystack, candidate) ||
              haystack === `${brand.toUpperCase()} ${candidate}`,
          );
          if (matchedInHaystack) {
            // Avoid matching bare "NOTE 10" when the segment says "NOTE 10 PRO" / "PLUS" / "MAX"
            if (
              tokenHasWord(seg.cleaned, `${candidate} PRO`) ||
              tokenHasWord(seg.cleaned, `${candidate} PLUS`) ||
              tokenHasWord(seg.cleaned, `${candidate} MAX`)
            ) {
              continue;
            }
            matchedToken = seg.raw;
            break;
          }
        }
        if (matchedToken) break;
      }
    }

    if (matchedToken) {
      proposals.set(model.id, {
        modelId: model.id,
        brand: model.brand,
        modelName: model.modelName,
        codes: model.codes,
        matchedToken,
      });
    }
  }

  return [...proposals.values()];
}

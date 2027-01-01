export type SparepartDto = {
  id: string;
  shop: string;
  sku: string;
  name: string;
  category: string;
  phoneBrands: string;
  partBrand: string;
  supplierCode: string;
  costPrice: number;
  sellPrice: number;
  sellPriceMissing: boolean;
  margin: number;
  stockQty: number;
  lowStockThreshold: number;
  safeStockThreshold: number;
  stockStatus: "habis" | "menipis" | "aman" | string;
  shelfLocation: string | null;
  compatibilityNote?: string | null;
};

export type SparepartDetailDto = SparepartDto & {
  compatibleModels: {
    id: string;
    brand: string;
    modelName: string;
    note: string | null;
    codes: string[];
  }[];
};

export type StockMovementDto = {
  id: string;
  sparepart_id: string;
  sku?: string;
  sparepart_name?: string;
  movement_type: "in" | "out" | "adjust" | "return";
  qty: number;
  unit_cost: number | null;
  unit_price: number | null;
  reason: string | null;
  reference_type: string | null;
  reference_id: string | null;
  user_id: string;
  recorded_by: string;
  note: string | null;
  created_at: string;
};

export type ImportPreviewRow = {
  rowNumber: number;
  shop?: string | null;
  sku: string;
  name: string;
  category: string;
  phoneBrands?: string | null;
  partBrand?: string | null;
  stockQty: number;
  lowStockThreshold: number;
  safeStockThreshold: number;
  costPrice: number;
  sellPrice: number;
  sellPriceMissing: boolean;
  stockStatus: string;
  margin: number;
  exists: boolean;
  errors: string[];
};

export type ImportPreviewDto = {
  fileName: string;
  totalRows: number;
  newCount: number;
  existingCount: number;
  invalidCount: number;
  missingPriceCount: number;
  rows: ImportPreviewRow[];
};

export type CompatibilityExtractEntry = {
  sparepartId: string | null;
  sku?: string;
  name: string;
  models: {
    modelId: string;
    id: string;
    brand: string;
    modelName: string;
    model_name: string;
    codes: string[];
    matchedToken: string;
    alreadyLinked: boolean;
  }[];
};

export type PhoneModelListItem = {
  id: string;
  brand: string;
  model_name: string;
  release_year: number | null;
  is_popular_id: number;
  seed_key: string | null;
  camera_count: number;
  camera_layout: string | null;
  camera_shape: string | null;
  camera_position: string | null;
  camera_module_width_ratio: number | null;
  flash_position: string | null;
  has_back_fingerprint_sensor: number;
  fingerprint_position: string | null;
  correction_count: number;
  notes: string | null;
  model_codes: string | null;
  photo_count: number;
  primary_photo_key: string | null;
  primary_photo_url: string | null;
  sparepart_count: number;
};

export type PhoneModelDetailDto = PhoneModelListItem & {
  codes: { id: string; code: string; code_note: string | null; source: string }[];
  photos: {
    id: string;
    image_key: string;
    imageUrl: string | null;
    caption: string | null;
    is_primary: number;
    source: string;
    created_at: string;
  }[];
  photoCount?: number;
  maxPhotosPerModel?: number;
  remainingPhotoSlots?: number;
  compatibleSpareparts: SparepartDto[];
  confirmedAttributes: {
    attribute_key: string;
    value: string;
    confirmed_count: number;
    disputed_count: number;
  }[];
};

export type ServiceCatalogDto = {
  id: string;
  name: string;
  default_price: number;
  estimated_minutes: number | null;
  is_active: number;
};

export type CustomerDto = {
  id: string;
  name: string;
  phone_number: string | null;
  note: string | null;
  visit_count?: number;
  last_visit_at?: string | null;
  created_at: string;
};

export type TransactionListItem = {
  id: string;
  invoice_no: string;
  client_uuid: string;
  status: "paid" | "unpaid" | "cancelled";
  subtotal_parts: number;
  subtotal_services: number;
  discount: number;
  total: number;
  payment_method: "cash" | "transfer" | "qris" | null;
  paid_amount: number | null;
  change_amount: number | null;
  complaint: string | null;
  created_at: string;
  paid_at: string | null;
  customer_name: string | null;
  phone_number: string | null;
  phone_brand: string | null;
  phone_model: string | null;
  technician_name: string | null;
};

export type TransactionLineItem = {
  id: string;
  item_type: "sparepart" | "service";
  sparepart_id: string | null;
  service_catalog_id: string | null;
  item_name: string;
  qty: number;
  unit_price: number;
  unit_cost: number | null;
  line_total: number;
};

export type TransactionDetailDto = TransactionListItem & {
  customer_id: string | null;
  customer_phone: string | null;
  phone_model_id: string | null;
  device_identifier: string | null;
  note: string | null;
  items: TransactionLineItem[];
  shop?: {
    shop_name: string;
    shop_address: string | null;
    shop_phone: string | null;
    receipt_footer: string | null;
  } | null;
};

export type CreateTransactionInput = {
  clientUuid: string;
  customerId?: string;
  customer?: { name: string; phoneNumber?: string };
  phoneModelId?: string;
  complaint?: string;
  deviceIdentifier?: string;
  scanLogId?: string;
  note?: string;
  discount: number;
  paymentMethod?: "cash" | "transfer" | "qris";
  paidAmount: number;
  items: (
    | { itemType: "sparepart"; sparepartId: string; qty: number; unitPrice?: number }
    | { itemType: "service"; serviceCatalogId: string; qty: number; unitPrice?: number }
  )[];
};

export type ScanCandidateDto = {
  id: string;
  brand: string;
  modelName: string;
  code: string;
  score: number;
  reason?: string;
  referencePhotoUrl?: string | null;
};

export type ScanQuestionDto = {
  id: string;
  key: string;
  text: string;
  options: string[];
};

export type ScanResultDto = {
  scanLogId: string;
  imageKey: string;
  imageUrl: string | null;
  brandHint?: string | null;
  aiModel?: string;
  aiUsed?: boolean;
  activeSkills?: string[];
  photoCount?: number;
  certainty?: "exact_code" | "confident" | "uncertain";
  uncertainReason?: string | null;
  twinModels?: string[];
  modifications?: {
    hasCase: boolean;
    hasSkinOrSticker: boolean;
    possibleAftermarketBack: boolean;
    note?: string | null;
  } | null;
  detectedCode: string | null;
  ocrText?: string | null;
  visualReasoning?: string | null;
  codeMatch: "exact" | "partial" | "none";
  unregisteredCode: boolean;
  features: {
    cameraVisible?: boolean | null;
    cameraCount: number | null;
    cameraLayout: string | null;
    cameraShape: string | null;
    cameraStyle?: string | null;
    lensSizePattern?: string | null;
    cameraPosition: string | null;
    cameraModuleWidthRatio: number | null;
    flashPosition: string | null;
    cameraText?: string | null;
    fingerprintPosition: string | null;
    sideFingerprint?: boolean | null;
    portType?: string | null;
    audioJack?: string | null;
    frameEdge?: string | null;
    backFinish?: string | null;
    backColor?: string | null;
    backDesign?: string | null;
    microDetails?: string | null;
    detectedBrand?: string | null;
    detectedCode: string | null;
    detectedModelName?: string | null;
    ocrText?: string | null;
    visualReasoning?: string | null;
  } | null;
  matchMethod: "code" | "camera" | "manual";
  confidence: number;
  reason?: string;
  candidates: ScanCandidateDto[];
  questions: ScanQuestionDto[];
  compatibleSpareparts: SparepartDto[];
  manualRequired: boolean;
  reused?: boolean;
  alreadyConfirmed?: boolean;
  isCorrected?: boolean;
};

export type ScanHistoryItemDto = {
  id: string;
  image_key: string;
  imageUrl: string | null;
  detected_code: string | null;
  code_match: string | null;
  cameraFeatures?: ScanResultDto["features"] | null;
  match_method: string;
  confidence: number | null;
  predicted_model_id: string | null;
  confirmed_model_id: string | null;
  is_corrected: number;
  created_at: string;
  brand: string | null;
  model_name: string | null;
  candidates: ScanCandidateDto[];
  clarifications: {
    id: string;
    question_key: string;
    question_text: string;
    options: string[];
    answer: string | null;
    decided: number;
  }[];
};

export type LearningSummaryDto = {
  totalScans?: number;
  confirmedCount?: number;
  accuracyRate?: number | null;
  correctionCount: number;
  confirmedAttributesCount: number;
  totalReferencePhotos?: number;
  modelsWithPhotos?: number;
  maxPhotosPerModel?: number;
  recentCorrections: {
    id: string;
    detected_code: string | null;
    correct_code: string | null;
    created_at: string;
    wrong_brand: string | null;
    wrong_model: string | null;
    correct_model_id: string;
    correct_brand: string;
    correct_model: string;
  }[];
  frequentConfusions: {
    wrong_count: number;
    updated_at: string;
    wrong_model_id: string;
    wrong_brand: string;
    wrong_model: string;
    correct_model_id: string;
    correct_brand: string;
    correct_model: string;
    distinguishers?: string[];
  }[];
  correctionsByModel: {
    id: string;
    brand: string;
    model_name: string;
    correction_count: number;
    photo_count: number;
  }[];
};

export type DashboardSummaryDto = {
  period: "7d" | "30d" | "month";
  from: string;
  to: string;
  today: { sales: number; transactions: number };
  sales: number;
  transactions: number;
  averageTicket: number;
  grossProfit: number;
  composition: { services: number; parts: number };
  daily: { day: string; total: number; count: number }[];
  bestSellingParts: { id: string; sku: string; name: string; qty: number; sales: number }[];
  topServices: { id: string; name: string; count: number; sales: number }[];
  lowStock: {
    id: string;
    sku: string;
    name: string;
    category: string;
    stock_qty: number;
    low_stock_threshold: number;
    safe_stock_threshold: number;
    stock_status: string;
  }[];
  syncedAt: string;
};

export type ProfitReportDto = {
  transactionCount: number;
  service_revenue: number;
  part_revenue: number;
  discount: number;
  net_revenue: number;
  parts_cost: number;
  parts_profit: number;
  grossProfit: number;
  from: string;
  to: string;
};

export type StockReportDto = {
  summary: {
    item_count: number;
    units: number;
    inventory_value: number;
    out_of_stock: number;
    low_stock: number;
    missing_sell_price: number;
  };
  movementsSummary: {
    total_movements: number;
    in_units: number;
    out_units: number;
    return_units: number;
    adjust_units: number;
  };
  slowMoving: {
    id: string;
    sku: string;
    name: string;
    category: string;
    stock_qty: number;
    cost_price: number;
    moved_units: number;
  }[];
  from: string;
  to: string;
};

export type ShopSettingsDto = {
  id: string;
  shop_name: string;
  shop_address: string | null;
  shop_phone: string | null;
  receipt_footer: string | null;
  low_stock_reminder: number;
  updated_at: string;
};

export type TechnicianDto = {
  id: string;
  name: string;
  username: string;
  email: string;
  role: "owner" | "technician";
  phone: string | null;
  avatarKey: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  createdAt: string;
};

export const PHONE_BRANDS = [
  "Samsung",
  "Xiaomi / Redmi",
  "POCO",
  "OPPO",
  "Vivo",
  "Realme",
  "Infinix",
  "Tecno",
  "itel",
  "iPhone",
  "Honor",
  "Advan",
  "Polytron",
  "ASUS",
  "Huawei",
  "Nokia",
  "Motorola",
  "ZTE",
] as const;

export const DEFAULT_CATEGORIES = [
  "LCD",
  "Baterai",
  "Fleksibel",
  "Papan Cas",
  "Tombol Luar",
  "Konektor",
  "IC",
  "Casing",
  "Aksesoris",
  "Anti Gores",
  "Lain",
] as const;

export function formatDigitsWithDots(raw: string) {
  const digits = raw.replace(/[^\d]/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return "";
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function formatRupiah(value: number | null | undefined) {
  const num = Number(value ?? 0);
  const abs = Math.abs(Math.round(num));
  const formatted = abs.toLocaleString("id-ID");
  return num < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

export function formatCompactRupiah(value: number | null | undefined) {
  const num = Number(value ?? 0);
  const abs = Math.abs(num);
  const sign = num < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}Rp ${(abs / 1_000_000).toFixed(2).replace(".", ",")} jt`;
  if (abs >= 10_000) return `${sign}Rp ${Math.round(abs / 1000).toLocaleString("id-ID")} rb`;
  return formatRupiah(num);
}

export function formatDateTime(iso: string | null | undefined) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    return d.toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function formatShortDay(isoDate: string) {
  try {
    const d = new Date(`${isoDate}T00:00:00Z`);
    const days = ["MIN", "SEN", "SEL", "RAB", "KAM", "JUM", "SAB"];
    return `${days[d.getUTCDay()]} ${String(d.getUTCDate()).padStart(2, "0")}`;
  } catch {
    return isoDate.slice(5);
  }
}

export function statusLabel(status: string) {
  if (status === "habis") return "Habis";
  if (status === "menipis") return "Menipis";
  if (status === "aman") return "Aman";
  if (status === "paid") return "Lunas";
  if (status === "unpaid") return "Belum bayar";
  if (status === "cancelled") return "Batal";
  return status;
}

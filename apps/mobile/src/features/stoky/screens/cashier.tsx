import { useMemo, useRef, useState } from "react";
import { Alert, Keyboard, Modal, Pressable, Share, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import {
  ArrowDownLeft,
  BarChart3,
  Check,
  Clock3,
  Copy,
  CreditCard,
  Minus,
  Plus,
  ReceiptText,
  RefreshCw,
  ScanLine,
  Share2,
  Smartphone,
  Trash2,
  Users,
  XCircle,
} from "lucide-react-native";
import { AnimatedReveal, ProgressRing } from "@/components/logix/design-widgets";
import { LogixReceiptMark } from "@/components/logix/logo";
import { AppShell } from "@/components/stoky/app-shell";
import {
  BodyText,
  Button,
  Callout,
  Card,
  Chip,
  Divider,
  Field,
  KeyValue,
  ModalKeyboardFrame,
  SectionTitle,
  StateView,
} from "@/components/stoky/ui";
import { logixApi } from "@/features/logix/api";
import { consumeCashierPrefill } from "@/features/logix/cashier-draft";
import {
  useCustomerTransactions,
  useCustomers,
  useDashboardSummary,
  usePhoneModelSpareparts,
  usePhoneModels,
  useServices,
  useSpareparts,
  useTransaction,
  useTransactions,
} from "@/features/logix/hooks";
import {
  formatCompactRupiah,
  formatDateTime,
  formatRupiah,
  statusLabel,
  type CreateTransactionInput,
  type CustomerDto,
  type SparepartDto,
  type TransactionDetailDto,
} from "@/features/logix/types";
import { useAccessibility, useThemeColors } from "@/lib/accessibility-context";
import { errorMessage, isNetworkError } from "@/lib/api/client";
import type { TextInputRef } from "@/lib/keyboard-scroll";
import {
  enqueueOfflineTransaction,
  removeOfflineTransaction,
  syncOfflineQueue,
  useOfflineStatus,
} from "@/lib/offline-store";
import { colors, radius, shadows, space } from "@/theme/tokens";

function cleanDigits(value: string) {
  return value.replace(/[^\d]/g, "").replace(/^0+(?=\d)/, "");
}

const route = (screen: string, extra?: Record<string, string>) => ({
  pathname: "/[screen]" as const,
  params: { screen, ...extra },
});

function generateUuid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function Quantity({
  value,
  onMinus,
  onPlus,
}: {
  value: number;
  onMinus: () => void;
  onPlus: () => void;
}) {
  const palette = useThemeColors();
  return (
    <View style={styles.quantity}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Kurangi jumlah"
        onPress={onMinus}
        style={[styles.qtyButton, { borderColor: palette.borderStrong, backgroundColor: palette.yellowSoft }]}
      >
        <Minus size={15} color={palette.dark} />
      </Pressable>
      <Text style={[styles.qtyValue, { color: palette.text }]}>{value}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Tambah jumlah"
        onPress={onPlus}
        style={[styles.qtyButton, { borderColor: palette.yellow, backgroundColor: palette.yellow }]}
      >
        <Plus size={15} color={palette.dark} />
      </Pressable>
    </View>
  );
}

export function CashierScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();

  const modelsQuery = usePhoneModels();
  const servicesQuery = useServices();
  const allPartsQuery = useSpareparts();
  const customersQuery = useCustomers();

  const [initialPrefill] = useState(() => consumeCashierPrefill());
  const [clientUuid, setClientUuid] = useState(generateUuid);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | undefined>();
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [modelQuery, setModelQuery] = useState(() =>
    initialPrefill && (initialPrefill.phoneBrand || initialPrefill.phoneModelName)
      ? `${initialPrefill.phoneBrand ?? ""} ${initialPrefill.phoneModelName ?? ""}`.trim()
      : "",
  );
  const [selectedModelId, setSelectedModelId] = useState<string | undefined>(() => initialPrefill?.phoneModelId);
  const [scanLogId, setScanLogId] = useState<string | undefined>(() => initialPrefill?.scanLogId);
  const [deviceIdentifier, setDeviceIdentifier] = useState("");
  const [complaint, setComplaint] = useState("");
  const [note, setNote] = useState("");

  const [serviceQty, setServiceQty] = useState<Record<string, number>>({});
  const [partQty, setPartQty] = useState<Record<string, number>>(() => {
    if (!initialPrefill?.spareparts?.length) return {};
    const next: Record<string, number> = {};
    for (const item of initialPrefill.spareparts) next[item.id] = (next[item.id] ?? 0) + item.qty;
    return next;
  });
  const [partSearch, setPartSearch] = useState("");
  const [discountText, setDiscountText] = useState("0");
  const [payMode, setPayMode] = useState<"cash" | "transfer" | "qris" | "unpaid">("cash");
  const [paidText, setPaidText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const allModels = useMemo(() => modelsQuery.data?.data ?? [], [modelsQuery.data]);
  const services = useMemo(() => servicesQuery.data ?? [], [servicesQuery.data]);
  const allParts = useMemo(() => allPartsQuery.data?.data ?? [], [allPartsQuery.data]);
  const customers = useMemo(() => customersQuery.data ?? [], [customersQuery.data]);

  const compatPartsQuery = usePhoneModelSpareparts(selectedModelId);
  const compatParts = useMemo(() => compatPartsQuery.data ?? [], [compatPartsQuery.data]);

  const selectedModel = allModels.find((item) => item.id === selectedModelId);
  const matchingModels = useMemo(() => {
    const q = modelQuery.trim().toLowerCase();
    if (!q) return allModels.slice(0, 6);
    return allModels
      .filter((item) => `${item.brand} ${item.model_name} ${item.model_codes ?? ""}`.toLowerCase().includes(q))
      .slice(0, 6);
  }, [allModels, modelQuery]);

  const matchingCustomers = useMemo(() => {
    const q = customerName.trim().toLowerCase();
    if (!q || selectedCustomerId) return [];
    return customers.filter((c) => `${c.name} ${c.phone_number ?? ""}`.toLowerCase().includes(q)).slice(0, 4);
  }, [customers, customerName, selectedCustomerId]);

  const extraParts = useMemo(() => {
    const q = partSearch.trim().toLowerCase();
    const compatIds = new Set(compatParts.map((p) => p.id));
    if (!q) return allParts.filter((p) => !compatIds.has(p.id) && (partQty[p.id] ?? 0) > 0);
    return allParts
      .filter((p) => !compatIds.has(p.id) && `${p.name} ${p.sku} ${p.category} ${p.phoneBrands}`.toLowerCase().includes(q))
      .slice(0, 10);
  }, [allParts, compatParts, partSearch, partQty]);

  const partMap = useMemo(() => new Map([...allParts, ...compatParts].map((p) => [p.id, p])), [allParts, compatParts]);

  const subtotalServices = services.reduce((sum, item) => sum + item.default_price * (serviceQty[item.id] ?? 0), 0);
  const subtotalParts = Object.entries(partQty).reduce((sum, [id, qty]) => {
    const part = partMap.get(id);
    return sum + (part ? part.sellPrice * qty : 0);
  }, 0);
  const grossTotal = subtotalServices + subtotalParts;
  const discount = Math.min(grossTotal, Number(discountText.replace(/[^\d]/g, "")) || 0);
  const total = Math.max(0, grossTotal - discount);
  const paidAmount = payMode === "unpaid" ? 0 : paidText.trim() ? Number(paidText.replace(/[^\d]/g, "")) || 0 : total;
  const changeAmount = payMode === "unpaid" ? 0 : Math.max(0, paidAmount - total);

  function addPart(part: SparepartDto) {
    if (part.sellPriceMissing || part.sellPrice <= 0) {
      Alert.alert("Harga jual belum diisi", `Atur harga jual ${part.sku} terlebih dulu sebelum dimasukkan ke transaksi.`, [
        { text: "Batal", style: "cancel" },
        { text: "Edit barang", onPress: () => router.push(route("part-form", { id: part.id })) },
      ]);
      return;
    }
    const current = partQty[part.id] ?? 0;
    if (current >= part.stockQty) {
      Alert.alert("Stok tidak cukup", `Stok ${part.sku} tersisa ${part.stockQty} unit.`);
      return;
    }
    setPartQty((prev) => ({ ...prev, [part.id]: current + 1 }));
  }

  async function submit() {
    if (submitting) return;
    Keyboard.dismiss();
    const items: CreateTransactionInput["items"] = [
      ...Object.entries(partQty)
        .filter(([, qty]) => qty > 0)
        .map(([sparepartId, qty]) => ({ itemType: "sparepart" as const, sparepartId, qty })),
      ...Object.entries(serviceQty)
        .filter(([, qty]) => qty > 0)
        .map(([serviceCatalogId, qty]) => ({ itemType: "service" as const, serviceCatalogId, qty })),
    ];

    if (items.length === 0) {
      Alert.alert("Keranjang masih kosong", "Pilih minimal satu jasa servis atau sparepart.");
      return;
    }
    if (payMode !== "unpaid" && paidAmount < total) {
      Alert.alert("Nominal pembayaran kurang", `Total tagihan ${formatRupiah(total)}. Ubah status ke Belum bayar jika pelanggan belum melunasi.`);
      return;
    }

    const payload: CreateTransactionInput = {
      clientUuid,
      ...(selectedCustomerId
        ? { customerId: selectedCustomerId }
        : customerName.trim()
          ? { customer: { name: customerName.trim(), ...(customerPhone.trim() ? { phoneNumber: customerPhone.trim() } : {}) } }
          : {}),
      ...(selectedModelId ? { phoneModelId: selectedModelId } : {}),
      ...(deviceIdentifier.trim() ? { deviceIdentifier: deviceIdentifier.trim() } : {}),
      ...(complaint.trim() ? { complaint: complaint.trim() } : {}),
      ...(scanLogId ? { scanLogId } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
      discount,
      ...(payMode !== "unpaid" ? { paymentMethod: payMode, paidAmount } : { paidAmount: 0 }),
      items,
    };

    setSubmitting(true);
    try {
      const response = await logixApi.createTransaction(payload);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
        queryClient.invalidateQueries({ queryKey: ["spareparts"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["customers"] }),
        queryClient.invalidateQueries({ queryKey: ["reports"] }),
      ]);
      const created = response.data;
      setClientUuid(generateUuid());
      setServiceQty({});
      setPartQty({});
      setDiscountText("0");
      setPaidText("");
      setComplaint("");
      setNote("");
      setScanLogId(undefined);
      Alert.alert("Transaksi tersimpan", `Invoice ${created.invoice_no} (${statusLabel(created.status)}) · Total ${formatRupiah(created.total)}.`, [
        { text: "Lihat struk", onPress: () => router.push(route("receipt", { id: created.id })) },
        { text: "Riwayat", onPress: () => router.push(route("transactions")) },
      ]);
    } catch (error) {
      if (isNetworkError(error)) {
        await enqueueOfflineTransaction({
          clientUuid,
          queuedAt: new Date().toISOString(),
          customerLabel: customerName.trim() || "Pelanggan umum",
          modelLabel: selectedModel ? `${selectedModel.brand} ${selectedModel.model_name}` : "Tanpa tipe HP",
          itemCount: items.reduce((sum, i) => sum + i.qty, 0),
          total,
          payload,
        });
        setClientUuid(generateUuid());
        setServiceQty({});
        setPartQty({});
        Alert.alert(
          "Disimpan ke antrean offline",
          "Internet sedang putus. Transaksi disimpan lokal dengan kode unik dan akan terkirim otomatis begitu tersambung.",
          [{ text: "Lihat antrean", onPress: () => router.push(route("offline-queue")) }],
        );
      } else {
        Alert.alert("Transaksi gagal disimpan", errorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell screen="cashier" eyebrow="Kasir teknisi" title="Transaksi servis" description="Catat HP pelanggan, jasa servis, sparepart, diskon, dan pembayaran. Stok berkurang otomatis.">
      <Card>
        <SectionTitle
          title="Pelanggan & perangkat"
          action="Riwayat"
          onAction={() => router.push(route("transactions"))}
        />
        <View style={styles.quickActionPair}>
          <View style={{ flex: 1 }}>
            <Button
              label="Pindai HP"
              icon={ScanLine}
              variant="secondary"
              compact
              fullWidth
              onPress={() => router.push(route("scan-camera"))}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              label="Pelanggan"
              icon={Users}
              variant="ghost"
              compact
              fullWidth
              onPress={() => router.push(route("customers"))}
            />
          </View>
        </View>

        <Field
          label="Nama pelanggan (opsional)"
          value={customerName}
          onChangeText={(value) => {
            setCustomerName(value);
            setSelectedCustomerId(undefined);
          }}
          placeholder="Nama pelanggan"
          autoCapitalize="words"
          returnKeyType="next"
          keyboardScrollOffset={150}
        />
        {matchingCustomers.length > 0 ? (
          <View style={[styles.choiceBox, { backgroundColor: palette.bg, borderColor: palette.border }]}>
            {matchingCustomers.map((c) => (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                onPress={() => {
                  Keyboard.dismiss();
                  setSelectedCustomerId(c.id);
                  setCustomerName(c.name);
                  setCustomerPhone(c.phone_number ?? "");
                }}
                style={[styles.choiceRow, { borderBottomColor: palette.border }]}
              >
                <Text style={[styles.rowTitle, { color: palette.text, flex: 1 }]}>{c.name}</Text>
                <Text style={[styles.sub, { color: palette.caption }]}>{c.phone_number ?? "Tanpa nomor"}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={styles.twoFields}>
          <Field label="Nomor HP pelanggan" value={customerPhone} onChangeText={setCustomerPhone} placeholder="08..." keyboardType="phone-pad" />
          <Field label="IMEI / No. seri (opsional)" value={deviceIdentifier} onChangeText={setDeviceIdentifier} placeholder="Opsional" />
        </View>

        <Field
          label="Cari tipe HP (merek, model, atau kode)"
          value={modelQuery}
          onChangeText={(value) => {
            setModelQuery(value);
            if (!value.trim()) setSelectedModelId(undefined);
          }}
          placeholder="Contoh: Galaxy A12, SM-A125F, Redmi Note 10"
          returnKeyType="search"
          keyboardScrollOffset={190}
        />
        {selectedModel ? (
          <Callout
            title={`Perangkat: ${selectedModel.brand} ${selectedModel.model_name}`}
            message={`Kode: ${selectedModel.model_codes || "Belum ada"} · ${compatParts.length} sparepart cocok.`}
            tone="info"
          />
        ) : null}
        {matchingModels.length > 0 && !selectedModel ? (
          <View style={[styles.choiceBox, { backgroundColor: palette.bg, borderColor: palette.border }]}>
            {matchingModels.map((model) => (
              <Pressable
                key={model.id}
                accessibilityRole="button"
                onPress={() => {
                  Keyboard.dismiss();
                  setSelectedModelId(model.id);
                  setModelQuery(`${model.brand} ${model.model_name}`);
                }}
                style={[styles.choiceRow, { borderBottomColor: palette.border }]}
              >
                <Smartphone size={15} color={palette.primary} />
                <Text style={[styles.rowTitle, { color: palette.text, flex: 1 }]}>
                  {model.brand} {model.model_name}
                </Text>
                <Text style={[styles.sub, { color: palette.caption }]}>{model.model_codes?.split(",")[0] ?? ""}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <Field
          label="Keluhan pelanggan"
          value={complaint}
          onChangeText={setComplaint}
          placeholder="Contoh: LCD pecah, tidak bisa ngecas"
          multiline
          keyboardScrollOffset={76}
        />
      </Card>

      <Card>
        <View style={styles.sectionHead}>
          <SectionTitle title="Jasa servis" />
          <Button label="Kelola jasa" variant="ghost" compact onPress={() => router.push(route("services"))} />
        </View>
        {servicesQuery.isLoading ? (
          <StateView kind="loading" title="Memuat katalog jasa" />
        ) : services.length === 0 ? (
          <BodyText muted style={{ fontSize: 13 }}>
            Belum ada katalog jasa. Tambahkan di menu Jasa servis.
          </BodyText>
        ) : (
          services.map((service) => (
            <View key={service.id} style={[styles.cartRow, { borderBottomColor: palette.border }]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.rowTitle, { color: palette.text }]}>{service.name}</Text>
                <Text style={[styles.sub, { color: palette.caption }]}>{formatRupiah(service.default_price)}</Text>
              </View>
              <Quantity
                value={serviceQty[service.id] ?? 0}
                onMinus={() => setServiceQty((prev) => ({ ...prev, [service.id]: Math.max(0, (prev[service.id] ?? 0) - 1) }))}
                onPlus={() => setServiceQty((prev) => ({ ...prev, [service.id]: (prev[service.id] ?? 0) + 1 }))}
              />
            </View>
          ))
        )}
      </Card>

      <Card>
        <View style={styles.sectionHead}>
          <SectionTitle title={selectedModel ? `Sparepart cocok (${compatParts.length})` : "Sparepart dipakai"} />
          <Button label="Semua stok" variant="ghost" compact onPress={() => router.push(route("spareparts"))} />
        </View>
        {selectedModel ? (
          compatPartsQuery.isLoading ? (
            <StateView kind="loading" title="Mencari sparepart kompatibel" />
          ) : compatParts.length === 0 ? (
            <BodyText muted style={{ fontSize: 13 }}>
              Belum ada sparepart terhubung ke {selectedModel.brand} {selectedModel.model_name}. Cari manual di kolom bawah.
            </BodyText>
          ) : (
            compatParts.map((part) => (
              <View key={part.id} style={[styles.partLine, { borderBottomColor: palette.border }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.rowTitle, { color: palette.text }]}>{part.name}</Text>
                  <Text style={[styles.sub, { color: palette.caption }]}>
                    {part.sku} · Stok {part.stockQty} · {part.sellPriceMissing ? "Harga jual belum diisi" : formatRupiah(part.sellPrice)}
                  </Text>
                </View>
                <Quantity
                  value={partQty[part.id] ?? 0}
                  onMinus={() => setPartQty((prev) => ({ ...prev, [part.id]: Math.max(0, (prev[part.id] ?? 0) - 1) }))}
                  onPlus={() => addPart(part)}
                />
              </View>
            ))
          )
        ) : null}

        <Field
          label="Cari sparepart lain (SKU atau nama)"
          value={partSearch}
          onChangeText={setPartSearch}
          placeholder="Ketik SKU atau nama barang untuk ditambahkan..."
          returnKeyType="search"
          keyboardScrollOffset={180}
        />
        {extraParts.map((part) => (
          <View key={part.id} style={[styles.partLine, { borderBottomColor: palette.border }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.rowTitle, { color: palette.text }]}>{part.name}</Text>
              <Text style={[styles.sub, { color: palette.caption }]}>
                {part.sku} · Stok {part.stockQty} · {part.sellPriceMissing ? "Harga jual belum diisi" : formatRupiah(part.sellPrice)}
              </Text>
            </View>
            <Quantity
              value={partQty[part.id] ?? 0}
              onMinus={() => setPartQty((prev) => ({ ...prev, [part.id]: Math.max(0, (prev[part.id] ?? 0) - 1) }))}
              onPlus={() => addPart(part)}
            />
          </View>
        ))}
      </Card>

      <Card>
        <SectionTitle title="Ringkasan & pembayaran" />
        <KeyValue label="Subtotal jasa" value={formatRupiah(subtotalServices)} mono />
        <KeyValue label="Subtotal sparepart" value={formatRupiah(subtotalParts)} mono />
        <View style={styles.twoFields}>
          <Field
            label="Diskon (Rp)"
            value={discountText}
            onChangeText={(v) => setDiscountText(cleanDigits(v))}
            keyboardType="numeric"
            placeholder="0"
            returnKeyType="next"
            keyboardScrollOffset={96}
          />
          <Field
            label="Catatan (opsional)"
            value={note}
            onChangeText={setNote}
            placeholder="Garansi 7 hari, dll."
            returnKeyType="done"
            keyboardScrollOffset={96}
          />
        </View>
        <View style={styles.wrapRow}>
          {(
            [
              ["cash", "Tunai"],
              ["transfer", "Transfer"],
              ["qris", "QRIS"],
              ["unpaid", "Belum bayar"],
            ] as const
          ).map(([key, label]) => (
            <Chip key={key} label={label} selected={payMode === key} onPress={() => setPayMode(key)} small />
          ))}
        </View>
        {payMode !== "unpaid" ? (
          <Field
            label="Uang diterima (Rp)"
            value={paidText}
            onChangeText={(v) => setPaidText(cleanDigits(v))}
            keyboardType="numeric"
            placeholder={String(total)}
            returnKeyType="done"
            keyboardScrollOffset={104}
          />
        ) : null}
        <Divider />
        <View style={styles.totalRow}>
          <Text style={[styles.totalLabel, { color: palette.textSecondary }]}>TOTAL TAGIHAN</Text>
          <Text style={[styles.totalValue, { color: palette.primary }]}>{formatRupiah(total)}</Text>
        </View>
        {payMode !== "unpaid" ? (
          <KeyValue label="Kembalian" value={formatRupiah(changeAmount)} mono />
        ) : null}
        <Button label="Simpan transaksi" icon={Check} loading={submitting} onPress={() => void submit()} />
      </Card>
    </AppShell>
  );
}

function daysAgoInfo(iso: string): { value: string; unit: string; progress: number } {
  const created = new Date(iso).getTime();
  if (Number.isNaN(created)) return { value: "0", unit: "HARI INI", progress: 0.25 };
  const diffDays = Math.max(0, Math.floor((Date.now() - created) / 86_400_000));
  if (diffDays === 0) return { value: "0", unit: "HARI INI", progress: 0.25 };
  return {
    value: String(diffDays),
    unit: "HARI LALU",
    progress: Math.min(1, Math.max(0.18, diffDays / 14)),
  };
}

export function TransactionsScreen({ initialQuery = "" }: { initialQuery?: string }) {
  const router = useRouter();
  const palette = useThemeColors();
  const { highContrast } = useAccessibility();
  const offline = useOfflineStatus();
  const [query, setQuery] = useState(initialQuery);
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "unpaid" | "cancelled">("all");
  const [rangeDays, setRangeDays] = useState<"all" | "7" | "30">("all");
  const [showFilters, setShowFilters] = useState(Boolean(initialQuery));

  const fromIso = useMemo(() => {
    if (rangeDays === "all") return undefined;
    const d = new Date();
    d.setDate(d.getDate() - Number(rangeDays));
    d.setHours(0, 0, 0, 0);
    return d.toISOString();
  }, [rangeDays]);

  const allTxQuery = useTransactions();
  const txQuery = useTransactions({
    q: query.trim() || undefined,
    status: statusFilter === "all" ? undefined : statusFilter,
    from: fromIso,
  });
  const monthSummaryQuery = useDashboardSummary("month");

  const allCounts = useMemo(() => {
    const list = allTxQuery.data?.data ?? [];
    return {
      paid: list.filter((i) => i.status === "paid").length,
      unpaid: list.filter((i) => i.status === "unpaid").length,
    };
  }, [allTxQuery.data]);

  const items = useMemo(() => txQuery.data?.data ?? [], [txQuery.data]);
  const monthRevenue = monthSummaryQuery.data?.sales ?? 0;
  const monthProfit = monthSummaryQuery.data?.grossProfit ?? 0;
  const monthCost = Math.max(0, monthRevenue - monthProfit);

  return (
    <AppShell
      screen="transactions"
      eyebrow="Transaksi"
      title="Transaksi"
      hidePageIntro
      refreshing={txQuery.isRefetching || monthSummaryQuery.isRefetching}
      onRefresh={() => {
        void txQuery.refetch();
        void allTxQuery.refetch();
        void monthSummaryQuery.refetch();
      }}
    >
      {offline.queue.length > 0 ? (
        <Card>
          <SectionTitle title="Antrean offline" action="Buka antrean" onAction={() => router.push(route("offline-queue"))} />
          <Callout
            title={`${offline.queue.length} transaksi menunggu terkirim`}
            message="Transaksi akan dikirim saat koneksi kembali normal."
            tone="warning"
          />
          <Button label="Kelola antrean offline" variant="secondary" compact onPress={() => router.push(route("offline-queue"))} />
        </Card>
      ) : null}

      <View style={styles.payTabsRow}>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: statusFilter === "paid" }}
          onPress={() => setStatusFilter(statusFilter === "paid" ? "all" : "paid")}
          style={[
            styles.payTabPill,
            {
              backgroundColor: statusFilter === "paid" ? palette.yellowSoft : palette.surface,
              borderColor:
                statusFilter === "paid"
                  ? palette.yellow
                  : highContrast
                    ? palette.borderStrong
                    : palette.border,
            },
            !highContrast && statusFilter !== "paid" && shadows.soft,
          ]}
        >
          <Text
            style={[
              styles.payTabText,
              {
                color: statusFilter === "paid" ? palette.yellowText : palette.text,
                fontWeight: statusFilter === "paid" ? "700" : "500",
              },
            ]}
          >
            Lunas
          </Text>
          <View
            style={[
              styles.payTabBadge,
              {
                backgroundColor: statusFilter === "paid" ? palette.surface : palette.raised,
                borderColor: palette.border,
              },
            ]}
          >
            <Text style={[styles.payTabBadgeText, { color: palette.text }]}>{allCounts.paid}</Text>
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: statusFilter === "unpaid" }}
          onPress={() => setStatusFilter(statusFilter === "unpaid" ? "all" : "unpaid")}
          style={[
            styles.payTabPill,
            {
              backgroundColor: statusFilter === "unpaid" ? palette.yellowSoft : palette.surface,
              borderColor:
                statusFilter === "unpaid"
                  ? palette.yellow
                  : highContrast
                    ? palette.borderStrong
                    : palette.border,
            },
            !highContrast && statusFilter !== "unpaid" && shadows.soft,
          ]}
        >
          <Text
            style={[
              styles.payTabText,
              {
                color: statusFilter === "unpaid" ? palette.yellowText : palette.text,
                fontWeight: statusFilter === "unpaid" ? "700" : "500",
              },
            ]}
          >
            Belum Bayar
          </Text>
          <View
            style={[
              styles.payTabBadge,
              {
                backgroundColor: statusFilter === "unpaid" ? palette.surface : palette.raised,
                borderColor: palette.border,
              },
            ]}
          >
            <Text style={[styles.payTabBadgeText, { color: palette.text }]}>{allCounts.unpaid}</Text>
          </View>
        </Pressable>
      </View>

      <AnimatedReveal delay={60} distance={14} duration={380} style={styles.monthWrap}>
        <View style={styles.monthHeadRow}>
          <Text style={[styles.monthHeading, { color: palette.text }]}>Bulan Ini</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowFilters((v) => !v)}
            style={styles.filterToggleBtn}
          >
            <Text style={[styles.filterToggleText, { color: palette.yellowText }]}>
              {showFilters ? "Tutup saring" : "Cari & saring"}
            </Text>
          </Pressable>
        </View>

        <View style={styles.monthCardOuter}>
          <View
            style={[
              styles.monthCard,
              {
                backgroundColor: palette.surface,
                borderColor: highContrast ? palette.borderStrong : palette.border,
              },
              !highContrast && shadows.card,
            ]}
          >
            <View style={styles.monthCol}>
              <Text style={[styles.monthColLabel, { color: palette.caption }]}>OMZET</Text>
              <Text style={[styles.monthColVal, { color: palette.text }]} numberOfLines={1}>
                {formatCompactRupiah(monthRevenue)}
              </Text>
            </View>
            <View style={[styles.monthColDiv, { backgroundColor: palette.border }]} />
            <View style={styles.monthCol}>
              <Text style={[styles.monthColLabel, { color: palette.caption }]}>MODAL</Text>
              <Text style={[styles.monthColVal, { color: palette.orangeText }]} numberOfLines={1}>
                {formatCompactRupiah(monthCost)}
              </Text>
            </View>
            <View style={[styles.monthColDiv, { backgroundColor: palette.border }]} />
            <View style={styles.monthCol}>
              <Text style={[styles.monthColLabel, { color: palette.caption }]}>LABA</Text>
              <Text style={[styles.monthColVal, { color: palette.text }]} numberOfLines={1}>
                {formatCompactRupiah(monthProfit)}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            activeOpacity={0.82}
            accessibilityRole="button"
            accessibilityLabel="Buka grafik dan laporan keuangan"
            onPress={() => router.push(route("reports"))}
            style={[
              styles.monthChartFab,
              { backgroundColor: palette.yellowSoft, borderColor: palette.surface },
              !highContrast && shadows.soft,
            ]}
          >
            <BarChart3 size={19} color={palette.dark} strokeWidth={2.3} />
          </TouchableOpacity>
        </View>
      </AnimatedReveal>

      {showFilters ? (
        <Card>
          <Field
            label="Cari invoice, pelanggan, atau tipe HP"
            value={query}
            onChangeText={setQuery}
            placeholder="Contoh: INV-2026..."
            returnKeyType="search"
            keyboardScrollOffset={120}
          />
          <View style={styles.wrapRow}>
            {(
              [
                ["all", "Semua status"],
                ["paid", "Lunas"],
                ["unpaid", "Belum bayar"],
                ["cancelled", "Batal"],
              ] as const
            ).map(([key, label]) => (
              <Chip key={key} label={label} selected={statusFilter === key} onPress={() => setStatusFilter(key)} small />
            ))}
          </View>
          <View style={styles.wrapRow}>
            {(
              [
                ["all", "Semua waktu"],
                ["7", "7 hari"],
                ["30", "30 hari"],
              ] as const
            ).map(([key, label]) => (
              <Chip key={key} label={label} selected={rangeDays === key} onPress={() => setRangeDays(key)} small />
            ))}
          </View>
        </Card>
      ) : null}

      <SectionTitle
        title="Transaksi terbaru"
        count={items.length}
        action="Kasir baru"
        onAction={() => router.push(route("cashier"))}
      />

      <AnimatedReveal delay={120} distance={28} duration={420} style={styles.darkPanelSection}>
        <View
          style={[
            styles.darkPanelBackdrop,
            { backgroundColor: palette.dark, top: items.length > 0 ? 38 : 0 },
          ]}
        />

        {txQuery.isLoading ? (
          <StateView kind="loading" title="Memuat riwayat transaksi" />
        ) : txQuery.isError ? (
          <StateView
            kind="error"
            title="Gagal memuat transaksi"
            message={errorMessage(txQuery.error)}
            actionLabel="Coba lagi"
            onAction={() => void txQuery.refetch()}
          />
        ) : items.length === 0 ? (
          <View style={[styles.darkEmptyBox, { borderColor: palette.darkLine }]}>
            <Text style={[styles.darkEmptyTitle, { color: palette.darkText }]}>Belum ada transaksi di filter ini</Text>
            <Text style={[styles.darkEmptySub, { color: palette.darkCaption }]}>
              Buat transaksi baru lewat Kasir untuk menerbitkan invoice dan memotong stok otomatis.
            </Text>
            <Button label="Buat transaksi baru" icon={Plus} fullWidth onPress={() => router.push(route("cashier"))} />
          </View>
        ) : (
          <View style={styles.paymentRowsList}>
            {items.map((item, idx) => {
              const featured = idx === 0;
              const age = daysAgoInfo(item.created_at);
              return (
                <TouchableOpacity
                  key={item.id}
                  activeOpacity={0.84}
                  accessibilityRole="button"
                  onPress={() => router.push(route("transaction-detail", { id: item.id }))}
                  style={[
                    styles.paymentRow,
                    featured
                      ? { backgroundColor: palette.yellow, borderColor: palette.yellow }
                      : { backgroundColor: "transparent", borderColor: palette.darkLine },
                    featured && !highContrast && shadows.card,
                  ]}
                >
                  <View
                    style={[
                      styles.paymentIconTile,
                      { backgroundColor: featured ? palette.yellowSoft : palette.yellow },
                    ]}
                  >
                    <ReceiptText size={20} color={palette.dark} strokeWidth={2.3} />
                  </View>

                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text
                      style={[
                        styles.paymentTitle,
                        { color: featured ? palette.text : palette.yellow },
                      ]}
                      numberOfLines={1}
                    >
                      {item.customer_name || item.invoice_no}
                    </Text>
                    <Text
                      style={[
                        styles.paymentSub,
                        { color: featured ? palette.textSecondary : palette.darkText },
                      ]}
                      numberOfLines={1}
                    >
                      {formatRupiah(item.total)} · {statusLabel(item.status)}
                    </Text>
                  </View>

                  <View style={styles.paymentRingWrap}>
                    <ProgressRing
                      size={40}
                      strokeWidth={3}
                      progress={age.progress}
                      trackColor={featured ? "rgba(33,33,33,0.18)" : palette.darkTrack}
                      arcColor={featured ? palette.dark : palette.yellow}
                      valueText={age.value}
                      unitLabel={age.unit}
                      valueColor={featured ? palette.text : palette.darkText}
                      unitColor={featured ? palette.textSecondary : palette.darkCaption}
                      compact
                    />
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        <View style={styles.quickDarkSection}>
          <SectionTitle title="Aksi cepat" count={4} tone="dark" />
          <View style={styles.quickDarkGrid}>
            <DarkQuickTile label="Kasir Baru" icon={Plus} onPress={() => router.push(route("cashier"))} />
            <DarkQuickTile label="Stok Masuk" icon={ArrowDownLeft} onPress={() => router.push(route("stock-in"))} />
            <DarkQuickTile label="Laporan" icon={BarChart3} onPress={() => router.push(route("reports"))} />
            <DarkQuickTile label="Pelanggan" icon={Users} onPress={() => router.push(route("customers"))} />
          </View>
        </View>
      </AnimatedReveal>
    </AppShell>
  );
}

function DarkQuickTile({ label, icon: Icon, onPress }: { label: string; icon: typeof Plus; onPress: () => void }) {
  const palette = useThemeColors();
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.darkQuickTile,
        { borderColor: palette.darkLine },
      ]}
    >
      <Icon size={24} color={palette.yellow} strokeWidth={2.2} />
      <Text style={[styles.darkQuickLabel, { color: palette.darkText }]} numberOfLines={2}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export function TransactionDetailScreen({ id }: { id?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const txQuery = useTransaction(id);
  const tx = txQuery.data;

  const [payModal, setPayModal] = useState(false);
  const [payMethod, setPayMethod] = useState<"cash" | "transfer" | "qris">("cash");
  const [paidInput, setPaidInput] = useState("");
  const [busy, setBusy] = useState(false);

  async function submitPayment() {
    if (!tx || busy) return;
    Keyboard.dismiss();
    const paidAmount = paidInput.trim() ? Number(paidInput.replace(/[^\d]/g, "")) || 0 : tx.total;
    if (paidAmount < tx.total) {
      Alert.alert("Nominal kurang", `Total tagihan ${formatRupiah(tx.total)}.`);
      return;
    }
    setBusy(true);
    try {
      await logixApi.payTransaction(tx.id, { paymentMethod: payMethod, paidAmount });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["transaction", id] }),
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["reports"] }),
      ]);
      setPayModal(false);
      Alert.alert("Pembayaran lunas", `Invoice ${tx.invoice_no} ditandai lunas.`);
    } catch (error) {
      Alert.alert("Pelunasan gagal", errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function confirmCancel() {
    if (!tx || busy) return;
    Alert.alert(
      "Batalkan servis ini?",
      "Status invoice akan menjadi Batal dan semua sparepart yang terpakai otomatis dikembalikan ke stok.",
      [
        { text: "Tidak", style: "cancel" },
        {
          text: "Batalkan servis",
          style: "destructive",
          onPress: async () => {
            setBusy(true);
            try {
              await logixApi.cancelTransaction(tx.id, "Servis dibatalkan");
              await Promise.all([
                queryClient.invalidateQueries({ queryKey: ["transaction", id] }),
                queryClient.invalidateQueries({ queryKey: ["transactions"] }),
                queryClient.invalidateQueries({ queryKey: ["spareparts"] }),
                queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
              ]);
              Alert.alert("Transaksi dibatalkan", "Stok sparepart sudah dikembalikan dan dicatat di kartu stok.");
            } catch (error) {
              Alert.alert("Pembatalan gagal", errorMessage(error));
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  }

  return (
    <AppShell
      screen="transaction-detail"
      eyebrow="Kasir servis"
      title={tx?.invoice_no ?? "Detail transaksi"}
      description={tx ? `${tx.customer_name ?? "Pelanggan umum"} · ${formatDateTime(tx.created_at)}` : "Rincian nota servis."}
      refreshing={txQuery.isRefetching}
      onRefresh={() => void txQuery.refetch()}
    >
      {txQuery.isLoading ? (
        <StateView kind="loading" title="Memuat detail transaksi" />
      ) : !tx ? (
        <StateView kind="empty" title="Transaksi tidak ditemukan" actionLabel="Kembali ke riwayat" onAction={() => router.push(route("transactions"))} />
      ) : (
        <>
          <Card>
            <SectionTitle title="Informasi nota" />
            <KeyValue label="Status" value={statusLabel(tx.status)} />
            <KeyValue label="Pelanggan" value={tx.customer_name ?? "Pelanggan umum"} />
            {tx.customer_phone ? <KeyValue label="Nomor HP" value={tx.customer_phone} mono /> : null}
            {tx.phone_model ? <KeyValue label="Perangkat" value={`${tx.phone_brand ?? ""} ${tx.phone_model}`.trim()} /> : null}
            {tx.complaint ? <KeyValue label="Keluhan" value={tx.complaint} /> : null}
            {tx.technician_name ? <KeyValue label="Kasir / teknisi" value={tx.technician_name} /> : null}
            {tx.payment_method ? <KeyValue label="Metode bayar" value={tx.payment_method.toUpperCase()} mono /> : null}
          </Card>

          <Card>
            <SectionTitle title="Rincian item" />
            {tx.items.map((item) => (
              <View key={item.id} style={[styles.keyRow, { borderBottomColor: palette.border }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.rowTitle, { color: palette.text }]}>{item.item_name}</Text>
                  <Text style={[styles.sub, { color: palette.caption }]}>
                    {item.item_type === "sparepart" ? "Sparepart" : "Jasa"} · {item.qty} x {formatRupiah(item.unit_price)}
                  </Text>
                </View>
                <Text style={[styles.amount, { color: palette.text }]}>{formatRupiah(item.line_total)}</Text>
              </View>
            ))}
            {tx.discount > 0 ? <KeyValue label="Diskon" value={`-${formatRupiah(tx.discount)}`} mono /> : null}
            <Divider />
            <View style={styles.totalRow}>
              <Text style={[styles.totalLabel, { color: palette.textSecondary }]}>TOTAL</Text>
              <Text style={[styles.totalValue, { color: palette.primary }]}>{formatRupiah(tx.total)}</Text>
            </View>
            {tx.status === "paid" ? (
              <>
                <KeyValue label="Dibayar" value={formatRupiah(tx.paid_amount)} mono />
                <KeyValue label="Kembalian" value={formatRupiah(tx.change_amount)} mono />
              </>
            ) : null}

            <View style={styles.actionLine}>
              {tx.status === "unpaid" ? (
                <Button
                  label="Lunasi pembayaran"
                  icon={CreditCard}
                  onPress={() => {
                    setPaidInput(String(tx.total));
                    setPayModal(true);
                  }}
                />
              ) : null}
              <Button label="Buka struk" icon={ReceiptText} variant="secondary" onPress={() => router.push(route("receipt", { id: tx.id }))} />
              {tx.status !== "cancelled" ? (
                <Button label="Batalkan servis" icon={XCircle} variant="danger" loading={busy} onPress={confirmCancel} />
              ) : null}
            </View>
          </Card>

          <Modal
            visible={payModal}
            transparent
            statusBarTranslucent
            animationType="fade"
            onRequestClose={() => {
              Keyboard.dismiss();
              setPayModal(false);
            }}
          >
            <ModalKeyboardFrame>
              <View style={[styles.modalCard, { backgroundColor: palette.raised, borderColor: palette.focus }]}>
                <Text style={[styles.modalTitle, { color: palette.text }]}>Pelunasan {tx.invoice_no}</Text>
                <BodyText muted>Total tagihan: {formatRupiah(tx.total)}</BodyText>
                <View style={styles.wrapRow}>
                  {(
                    [
                      ["cash", "Tunai"],
                      ["transfer", "Transfer"],
                      ["qris", "QRIS"],
                    ] as const
                  ).map(([key, label]) => (
                    <Chip key={key} label={label} selected={payMethod === key} onPress={() => setPayMethod(key)} small />
                  ))}
                </View>
                <Field
                  label="Jumlah dibayar (Rp)"
                  value={paidInput}
                  onChangeText={(v) => setPaidInput(cleanDigits(v))}
                  keyboardType="numeric"
                  returnKeyType="done"
                  keyboardScrollOffset={84}
                  onSubmitEditing={() => void submitPayment()}
                />
                <View style={styles.actionLine}>
                  <Button
                    label="Batal"
                    variant="ghost"
                    onPress={() => {
                      Keyboard.dismiss();
                      setPayModal(false);
                    }}
                  />
                  <Button label="Konfirmasi lunas" loading={busy} onPress={() => void submitPayment()} />
                </View>
              </View>
            </ModalKeyboardFrame>
          </Modal>
        </>
      )}
    </AppShell>
  );
}

export function CustomersScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerDto | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerDto | null>(null);
  const customerPhoneRef = useRef<TextInputRef>(null);
  const customerNoteRef = useRef<TextInputRef>(null);

  const listQuery = useCustomers(query.trim() || undefined);
  const historyQuery = useCustomerTransactions(selectedCustomer?.id);
  const customers = listQuery.data ?? [];

  function openForm(customer?: CustomerDto) {
    setEditing(customer ?? null);
    setName(customer?.name ?? "");
    setPhone(customer?.phone_number ?? "");
    setNote(customer?.note ?? "");
    setModalOpen(true);
  }

  async function saveCustomer() {
    if (!name.trim() || saving) return;
    Keyboard.dismiss();
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        phoneNumber: phone.trim() || null,
        note: note.trim() || null,
      };
      if (editing) await logixApi.updateCustomer(editing.id, payload);
      else await logixApi.createCustomer(payload);
      await queryClient.invalidateQueries({ queryKey: ["customers"] });
      setModalOpen(false);
    } catch (error) {
      Alert.alert("Gagal menyimpan pelanggan", errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      screen="customers"
      eyebrow="Kasir servis"
      title="Data pelanggan"
      description="Simpan kontak pelanggan dan pantau riwayat servisnya."
      refreshing={listQuery.isRefetching}
      onRefresh={() => void listQuery.refetch()}
    >
      <Card>
        <Field
          label="Cari nama atau nomor HP"
          value={query}
          onChangeText={setQuery}
          placeholder="Ketik nama atau 08..."
          returnKeyType="search"
          keyboardScrollOffset={140}
        />
        <SectionTitle title={`${customers.length} pelanggan`} action="Tambah pelanggan" onAction={() => openForm()} />
        {listQuery.isLoading ? (
          <StateView kind="loading" title="Memuat data pelanggan" />
        ) : customers.length === 0 ? (
          <StateView
            kind="empty"
            title="Belum ada data pelanggan"
            message="Pelanggan otomatis tersimpan saat transaksi dibuat, atau tambahkan langsung di sini."
            actionLabel="Tambah pelanggan"
            onAction={() => openForm()}
          />
        ) : (
          customers.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => setSelectedCustomer(item)}
              style={[styles.customerRow, { borderBottomColor: palette.border }]}
            >
              <View style={[styles.customerAvatar, { borderColor: palette.border, backgroundColor: palette.bg }]}>
                <Text style={[styles.customerInitial, { color: palette.primary }]}>
                  {item.name
                    .split(/\s+/)
                    .filter(Boolean)
                    .map((part) => part[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.rowTitle, { color: palette.text }]}>{item.name}</Text>
                <Text style={[styles.sub, { color: palette.caption }]}>
                  {item.phone_number || "Tanpa nomor HP"} · {item.visit_count ?? 0} transaksi
                </Text>
              </View>
              <Button label="Edit" variant="ghost" compact onPress={() => openForm(item)} />
            </Pressable>
          ))
        )}
      </Card>

      {selectedCustomer ? (
        <Card>
          <SectionTitle title={`Riwayat servis ${selectedCustomer.name}`} action="Tutup" onAction={() => setSelectedCustomer(null)} />
          {historyQuery.isLoading ? (
            <StateView kind="loading" title="Memuat riwayat servis pelanggan" />
          ) : !historyQuery.data?.length ? (
            <BodyText muted style={{ fontSize: 13 }}>
              Pelanggan ini belum memiliki riwayat transaksi servis.
            </BodyText>
          ) : (
            historyQuery.data.map((tx) => (
              <Pressable
                key={tx.id}
                accessibilityRole="button"
                onPress={() => router.push(route("transaction-detail", { id: tx.id }))}
                style={[styles.keyRow, { borderBottomColor: palette.border }]}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.rowTitle, { color: palette.text }]}>{tx.invoice_no}</Text>
                  <Text style={[styles.sub, { color: palette.caption }]}>
                    {tx.phone_model ? `${tx.phone_brand ?? ""} ${tx.phone_model}` : "Servis"} · {formatDateTime(tx.created_at)}
                  </Text>
                </View>
                <Text style={[styles.amount, { color: palette.primary }]}>{formatRupiah(tx.total)}</Text>
              </Pressable>
            ))
          )}
        </Card>
      ) : null}

      <Modal
        visible={modalOpen}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => {
          Keyboard.dismiss();
          setModalOpen(false);
        }}
      >
        <ModalKeyboardFrame>
          <View style={[styles.modalCard, { backgroundColor: palette.raised, borderColor: palette.focus }]}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>{editing ? "Edit pelanggan" : "Tambah pelanggan"}</Text>
            <Field
              label="Nama pelanggan"
              value={name}
              onChangeText={setName}
              placeholder="Nama lengkap"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => customerPhoneRef.current?.focus()}
            />
            <Field
              inputRef={customerPhoneRef}
              label="Nomor HP"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder="08..."
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => customerNoteRef.current?.focus()}
            />
            <Field
              inputRef={customerNoteRef}
              label="Catatan"
              value={note}
              onChangeText={setNote}
              placeholder="Catatan khusus pelanggan"
              multiline
              keyboardScrollOffset={84}
            />
            <View style={styles.actionLine}>
              <Button
                label="Batal"
                variant="ghost"
                onPress={() => {
                  Keyboard.dismiss();
                  setModalOpen(false);
                }}
              />
              <Button label="Simpan" loading={saving} onPress={() => void saveCustomer()} />
            </View>
          </View>
        </ModalKeyboardFrame>
      </Modal>
    </AppShell>
  );
}

export function OfflineQueueScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const offline = useOfflineStatus();

  async function runSync() {
    const res = await syncOfflineQueue(queryClient);
    if (res.synced > 0) {
      Alert.alert("Sinkronisasi berhasil", `${res.synced} transaksi berhasil dikirim.${res.failed > 0 ? ` ${res.failed} transaksi masih tertunda.` : ""}`);
    } else if (res.failed > 0) {
      Alert.alert("Sinkronisasi tertunda", "Server belum bisa dijangkau atau ada transaksi yang perlu diperiksa.");
    }
  }

  return (
    <AppShell screen="offline-queue" eyebrow="Kasir offline" title="Antrean transaksi offline" description="Transaksi yang disimpan saat sinyal putus akan dikirim begitu koneksi kembali.">
      <Callout
        title={offline.isOnline ? "Koneksi aktif" : "Sedang offline"}
        message={
          offline.queue.length === 0
            ? "Tidak ada transaksi yang menunggu dikirim."
            : `${offline.queue.length} transaksi tersimpan di perangkat, menunggu koneksi.`
        }
        tone={offline.queue.length > 0 ? "warning" : "success"}
      />

      {offline.queue.length === 0 ? (
        <StateView
          kind="empty"
          title="Antrean offline kosong"
          message="Semua transaksi sudah tersinkron."
          actionLabel="Buka riwayat transaksi"
          onAction={() => router.push(route("transactions"))}
        />
      ) : (
        <Card>
          <SectionTitle title={`${offline.queue.length} transaksi menunggu`} />
          {offline.queue.map((item) => (
            <View key={item.clientUuid} style={[styles.transactionRow, { borderBottomColor: palette.border }]}>
              <Clock3 size={18} color={palette.warning} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.rowTitle, { color: palette.text }]}>{item.customerLabel}</Text>
                <Text style={[styles.sub, { color: palette.caption }]}>
                  {item.modelLabel} · {item.itemCount} item · {formatDateTime(item.queuedAt)}
                </Text>
                {item.lastError ? <Text style={[styles.sub, { color: palette.danger }]}>{item.lastError}</Text> : null}
              </View>
              <View style={styles.amountWrap}>
                <Text style={[styles.amount, { color: palette.text }]}>{formatRupiah(item.total)}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Hapus dari antrean"
                  onPress={() => void removeOfflineTransaction(item.clientUuid)}
                  style={styles.trashHit}
                >
                  <Trash2 size={16} color={palette.danger} />
                </Pressable>
              </View>
            </View>
          ))}
          <Button label="Sinkronkan sekarang" icon={RefreshCw} loading={offline.syncing} onPress={() => void runSync()} />
        </Card>
      )}
    </AppShell>
  );
}

function formatReceiptText(tx: TransactionDetailDto) {
  const lines = [
    tx.shop?.shop_name || "Logix Service",
    ...(tx.shop?.shop_address ? [tx.shop.shop_address] : []),
    ...(tx.shop?.shop_phone ? [`Telp: ${tx.shop.shop_phone}`] : []),
    "--------------------------------",
    `Invoice : ${tx.invoice_no}`,
    `Tanggal : ${formatDateTime(tx.created_at)}`,
    `Status  : ${statusLabel(tx.status)}`,
    `Pelanggan: ${tx.customer_name || "Pelanggan umum"}`,
    ...(tx.phone_model ? [`Perangkat: ${tx.phone_brand ?? ""} ${tx.phone_model}`.trim()] : []),
    ...(tx.technician_name ? [`Kasir   : ${tx.technician_name}`] : []),
    "--------------------------------",
    ...tx.items.map((item) => `${item.item_name} (${item.qty}x)  ${formatRupiah(item.line_total)}`),
    "--------------------------------",
    ...(tx.discount > 0 ? [`Diskon  : -${formatRupiah(tx.discount)}`] : []),
    `TOTAL   : ${formatRupiah(tx.total)}`,
    ...(tx.status === "paid"
      ? [
          `Bayar (${(tx.payment_method ?? "cash").toUpperCase()}): ${formatRupiah(tx.paid_amount)}`,
          `Kembali : ${formatRupiah(tx.change_amount)}`,
        ]
      : []),
    "--------------------------------",
    tx.shop?.receipt_footer || "Terima kasih telah mempercayakan perangkat Anda kepada kami.",
  ];
  return lines.join("\n");
}

export function ReceiptScreen({ idOrInvoice }: { idOrInvoice?: string }) {
  const router = useRouter();
  const txQuery = useTransaction(idOrInvoice);
  const tx = txQuery.data;

  async function shareReceipt() {
    if (!tx) return;
    const text = formatReceiptText(tx);
    try {
      await Share.share({ title: `Struk ${tx.invoice_no}`, message: text });
    } catch {
      await Clipboard.setStringAsync(text);
      Alert.alert("Struk disalin", "Teks struk disalin ke clipboard untuk dikirim lewat WhatsApp.");
    }
  }

  async function copyReceipt() {
    if (!tx) return;
    await Clipboard.setStringAsync(formatReceiptText(tx));
    Alert.alert("Struk disalin", "Teks struk siap ditempel ke chat pelanggan.");
  }

  return (
    <AppShell screen="receipt" eyebrow="Kasir servis" title="Struk digital" description="Format kertas putih (hitam di atas putih) siap dibagikan atau dicetak.">
      {txQuery.isLoading ? (
        <StateView kind="loading" title="Memuat struk transaksi" />
      ) : !tx ? (
        <StateView kind="empty" title="Struk tidak ditemukan" actionLabel="Buka riwayat transaksi" onAction={() => router.push(route("transactions"))} />
      ) : (
        <>
          <View style={styles.paperCard}>
            <View style={styles.paperHead}>
              <LogixReceiptMark size={38} color={colors.ink} />
              <Text style={styles.paperShop}>{tx.shop?.shop_name || "Logix"}</Text>
              {tx.shop?.shop_address ? <Text style={styles.paperSub}>{tx.shop.shop_address}</Text> : null}
              {tx.shop?.shop_phone ? <Text style={styles.paperSub}>Telp: {tx.shop.shop_phone}</Text> : null}
            </View>
            <View style={styles.paperRule} />
            <PaperRow label="Invoice" value={tx.invoice_no} mono />
            <PaperRow label="Tanggal" value={formatDateTime(tx.created_at)} />
            <PaperRow label="Status" value={statusLabel(tx.status)} />
            <PaperRow label="Pelanggan" value={tx.customer_name || "Pelanggan umum"} />
            {tx.phone_model ? <PaperRow label="Perangkat" value={`${tx.phone_brand ?? ""} ${tx.phone_model}`.trim()} /> : null}
            {tx.technician_name ? <PaperRow label="Kasir" value={tx.technician_name} /> : null}
            <View style={styles.paperRule} />
            {tx.items.map((item) => (
              <PaperRow
                key={item.id}
                label={`${item.item_name} (${item.qty}x)`}
                value={formatRupiah(item.line_total)}
                mono
              />
            ))}
            {tx.discount > 0 ? <PaperRow label="Diskon" value={`-${formatRupiah(tx.discount)}`} mono /> : null}
            <View style={styles.paperRule} />
            <View style={styles.paperTotalRow}>
              <Text style={styles.paperTotalLabel}>TOTAL</Text>
              <Text style={styles.paperTotalVal}>{formatRupiah(tx.total)}</Text>
            </View>
            {tx.status === "paid" ? (
              <>
                <PaperRow label={`Bayar (${(tx.payment_method ?? "cash").toUpperCase()})`} value={formatRupiah(tx.paid_amount)} mono />
                <PaperRow label="Kembalian" value={formatRupiah(tx.change_amount)} mono />
              </>
            ) : null}
            <View style={styles.paperRule} />
            <Text style={styles.paperFooter}>
              {tx.shop?.receipt_footer || "Terima kasih telah mempercayakan perangkat Anda kepada kami."}
            </Text>
            <Text style={styles.paperBrandFoot}>Dicetak oleh Logix</Text>
          </View>

          <View style={styles.actionLine}>
            <Button label="Bagikan struk" icon={Share2} onPress={() => void shareReceipt()} />
            <Button label="Salin teks" icon={Copy} variant="secondary" onPress={() => void copyReceipt()} />
          </View>
          <Button label="Kembali ke riwayat transaksi" variant="ghost" onPress={() => router.push(route("transactions"))} />
        </>
      )}
    </AppShell>
  );
}

function PaperRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <View style={styles.paperRow}>
      <Text style={styles.paperLabel}>{label}</Text>
      <Text style={[styles.paperValue, mono && { fontFamily: "monospace" }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  twoFields: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  quickActionPair: { flexDirection: "row", gap: 10 },
  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 7 },
  inlineActions: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end", gap: 4 },
  choiceBox: { borderWidth: 1, borderRadius: radius.field, overflow: "hidden" },
  choiceRow: {
    minHeight: 46,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sub: { fontSize: 12, lineHeight: 17 },
  rowTitle: { fontSize: 13, fontWeight: "700", lineHeight: 18 },
  cartRow: {
    minHeight: 58,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  partLine: {
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  quantity: { flexDirection: "row", alignItems: "center", gap: 8 },
  qtyButton: { width: 44, height: 44, borderWidth: 1, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  qtyValue: { width: 24, textAlign: "center", fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  totalRow: { minHeight: 45, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  totalLabel: { fontSize: 11, fontWeight: "700", letterSpacing: 0.6 },
  totalValue: { fontSize: 22, fontWeight: "800", fontVariant: ["tabular-nums"] },
  payTabsRow: { flexDirection: "row", gap: 12 },
  payTabPill: {
    flex: 1,
    minHeight: 46,
    borderRadius: radius.tile,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  payTabText: { fontSize: 15 },
  payTabBadge: {
    minWidth: 24,
    height: 22,
    borderRadius: radius.chip,
    borderWidth: 1,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  payTabBadgeText: { fontSize: 11, fontWeight: "700", fontVariant: ["tabular-nums"] },
  monthWrap: { gap: 8 },
  monthHeadRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  monthHeading: { fontSize: 15, fontWeight: "700" },
  filterToggleBtn: { minHeight: 36, justifyContent: "center", paddingHorizontal: 6 },
  filterToggleText: { fontSize: 12, fontWeight: "700" },
  monthCardOuter: { position: "relative", paddingTop: 6 },
  monthCard: {
    minHeight: 78,
    borderRadius: radius.row,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
  },
  monthCol: { flex: 1, alignItems: "center", gap: 4, paddingHorizontal: 4 },
  monthColDiv: { width: 1, height: 34 },
  monthColLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 0.4 },
  monthColVal: { fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  monthChartFab: {
    position: "absolute",
    top: -14,
    right: 10,
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  darkPanelSection: {
    position: "relative",
    paddingBottom: 24,
    gap: 18,
  },
  darkPanelBackdrop: {
    position: "absolute",
    top: 38,
    left: -16,
    right: -16,
    bottom: -140,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  paymentRowsList: { gap: 10 },
  paymentRow: {
    minHeight: 76,
    borderRadius: radius.row,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  paymentIconTile: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  paymentTitle: { fontSize: 14, fontWeight: "700" },
  paymentSub: { fontSize: 12, fontVariant: ["tabular-nums"] },
  paymentRingWrap: { alignItems: "center", justifyContent: "center", minWidth: 54 },
  darkEmptyBox: {
    borderWidth: 1,
    borderRadius: radius.row,
    padding: 20,
    gap: 12,
    alignItems: "center",
    marginTop: 18,
  },
  darkEmptyTitle: { fontSize: 15, fontWeight: "700", textAlign: "center" },
  darkEmptySub: { fontSize: 13, lineHeight: 19, textAlign: "center" },
  quickDarkSection: { gap: 12, paddingTop: 4 },
  quickDarkGrid: { flexDirection: "row", gap: 10 },
  darkQuickTile: {
    flex: 1,
    minHeight: 82,
    borderRadius: radius.tile,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  darkQuickLabel: { fontSize: 10, fontWeight: "700", textAlign: "center", lineHeight: 13 },
  pressedScale: { transform: [{ scale: 0.97 }], opacity: 0.92 },
  transactionRow: {
    minHeight: 74,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: 1,
  },
  receiptIcon: { width: 38, height: 38, borderRadius: 11, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  amountWrap: { alignItems: "flex-end", gap: 5 },
  amount: { fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  keyRow: {
    minHeight: 48,
    paddingVertical: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: 1,
  },
  actionLine: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "flex-end", marginTop: 4 },
  customerRow: {
    minHeight: 68,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: 1,
  },
  customerAvatar: { width: 40, height: 40, borderWidth: 1, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  customerInitial: { fontWeight: "800", fontSize: 12 },
  trashHit: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  modalCard: { borderWidth: 1, borderRadius: radius.sheet, padding: space[4], gap: space[3] },
  modalTitle: { fontSize: 19, fontWeight: "800" },
  paperCard: {
    backgroundColor: colors.paper,
    borderRadius: radius.card,
    padding: space[4],
    gap: 8,
    borderWidth: 1,
    borderColor: "#D8E0EC",
  },
  paperHead: { alignItems: "center", gap: 4, paddingVertical: 4 },
  paperShop: { color: colors.ink, fontSize: 19, fontWeight: "800", textAlign: "center" },
  paperSub: { color: "#475569", fontSize: 12, textAlign: "center" },
  paperRule: { height: 1, backgroundColor: "#CBD5E1", marginVertical: 4 },
  paperRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 10 },
  paperLabel: { color: "#334155", fontSize: 13, flex: 1 },
  paperValue: { color: colors.ink, fontSize: 13, fontWeight: "700", textAlign: "right" },
  paperTotalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 4 },
  paperTotalLabel: { color: colors.ink, fontFamily: "monospace", fontSize: 13, fontWeight: "800" },
  paperTotalVal: { color: colors.ink, fontFamily: "monospace", fontSize: 18, fontWeight: "800" },
  paperFooter: { color: "#334155", fontSize: 12, textAlign: "center", lineHeight: 18 },
  paperBrandFoot: { color: "#64748B", fontFamily: "monospace", fontSize: 10, textAlign: "center" },
});

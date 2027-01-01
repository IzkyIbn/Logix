import { useMemo, useRef, useState } from "react";
import { Alert, Keyboard, Modal, Pressable, Share, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import {
  BarChart3,
  Clock3,
  Copy,
  CreditCard,
  Minus,
  Plus,
  ReceiptText,
  RefreshCw,
  ScanLine,
  Search,
  Share2,
  Smartphone,
  Trash2,
  TrendingUp,
  Users,
  X,
  XCircle,
} from "lucide-react-native";
import { AnimatedReveal, ScalePressable } from "@/components/logix/design-widgets";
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
  formatDigitsWithDots,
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
  formatDateTime,
  formatRupiah,
  statusLabel,
  type CreateTransactionInput,
  type CustomerDto,
  type SparepartDto,
  type TransactionDetailDto,
  type TransactionListItem,
} from "@/features/logix/types";
import { buildAppRoute } from "@/components/logix/root-tabs-context";
import { useThemeColors } from "@/lib/accessibility-context";
import { errorMessage, isNetworkError } from "@/lib/api/client";
import { useKeyboardScroll, type TextInputRef } from "@/lib/keyboard-scroll";
import {
  enqueueOfflineTransaction,
  refreshConnectivity,
  removeOfflineTransaction,
  syncOfflineQueue,
  useOfflineStatus,
} from "@/lib/offline-store";
import { colors, fonts, radius, space } from "@/theme/tokens";

function parseMoney(value: string) {
  return Number(value.replace(/[^\d]/g, "")) || 0;
}

function formatTimeOnly(iso: string) {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function transactionHeadline(item: TransactionListItem) {
  const device = [item.phone_brand, item.phone_model].filter(Boolean).join(" ").trim();
  if (item.complaint && device) return `${item.complaint} · ${device}`;
  if (item.complaint) return item.complaint;
  if (device) return `Servis ${device}`;
  if (item.customer_name) return item.customer_name;
  return item.invoice_no;
}

const route = (screen: string, extra?: Record<string, string>) => buildAppRoute(screen, extra);

function generateUuid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function StepperControl({
  value,
  onMinus,
  onPlus,
}: {
  value: number;
  onMinus: () => void;
  onPlus: () => void;
}) {
  const palette = useThemeColors();
  const active = value > 0;
  return (
    <View style={styles.quantity}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Kurangi jumlah"
        hitSlop={4}
        onPress={onMinus}
        style={({ pressed }) => [
          styles.qtyButton,
          { borderColor: palette.borderStrong, backgroundColor: palette.elevated },
          pressed && { opacity: 0.7 },
        ]}
      >
        <Minus size={15} color={palette.textSecondary} strokeWidth={2.2} />
      </Pressable>
      <Text style={[styles.qtyValue, { color: palette.text }]}>{value}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Tambah jumlah"
        hitSlop={4}
        onPress={onPlus}
        style={({ pressed }) => [
          styles.qtyButton,
          {
            borderColor: active ? palette.primary : palette.borderStrong,
            backgroundColor: active ? palette.primary : palette.elevated,
          },
          pressed && { opacity: 0.8 },
        ]}
      >
        <Plus size={15} color={active ? palette.onPrimary : palette.textSecondary} strokeWidth={2.3} />
      </Pressable>
    </View>
  );
}

export function CashierScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const keyboardScroll = useKeyboardScroll();
  const modelSearchInputRef = useRef<TextInputRef>(null);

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
  const [discountText, setDiscountText] = useState("");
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
  // Only expand autocomplete results while the user actively types a phone query.
  const matchingModels = useMemo(() => {
    const q = modelQuery.trim().toLowerCase();
    if (!q || selectedModel) return [];
    return allModels
      .filter((item) => `${item.brand} ${item.model_name} ${item.model_codes ?? ""}`.toLowerCase().includes(q))
      .slice(0, 6);
  }, [allModels, modelQuery, selectedModel]);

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
  const selectedItemCount =
    Object.values(serviceQty).reduce((sum, n) => sum + n, 0) +
    Object.values(partQty).reduce((sum, n) => sum + n, 0);
  const grossTotal = subtotalServices + subtotalParts;
  const discount = Math.min(grossTotal, parseMoney(discountText));
  const total = Math.max(0, grossTotal - discount);
  const paidAmount = payMode === "unpaid" ? 0 : paidText.trim() ? parseMoney(paidText) : total;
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
      Alert.alert("Nominal pembayaran kurang", `Total tagihan ${formatRupiah(total)}. Ubah ke Belum bayar jika belum dilunasi.`);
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
      setDiscountText("");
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
        setSelectedCustomerId(undefined);
        setCustomerName("");
        setCustomerPhone("");
        setDeviceIdentifier("");
        setSelectedModelId(undefined);
        setModelQuery("");
        setServiceQty({});
        setPartQty({});
        setDiscountText("");
        setPaidText("");
        setComplaint("");
        setNote("");
        setScanLogId(undefined);
        Alert.alert(
          "Disimpan ke antrean offline",
          "Internet sedang putus. Transaksi disimpan lokal dan akan dikirim otomatis saat tersambung.",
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
    <AppShell
      screen="cashier"
      title="Transaksi servis"
      stickyFooter={
        <View style={styles.cashierFooter}>
          <View style={styles.cashierFooterLeft}>
            <Text style={[styles.cashierFooterLabel, { color: palette.caption }]}>
              {selectedItemCount > 0 ? `Total tagihan · ${selectedItemCount} item` : "Total tagihan"}
            </Text>
            <Text style={[styles.cashierFooterAmount, { color: palette.text }]} numberOfLines={1}>
              {formatRupiah(total)}
            </Text>
          </View>
          <Button
            label="Simpan transaksi"
            pill
            loading={submitting}
            onPress={() => void submit()}
          />
        </View>
      }
    >
      <Card>
        <SectionTitle title="Pelanggan & perangkat" />
        <View style={styles.inlinePillRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(route("scan-camera"))}
            style={[styles.softPill, { backgroundColor: palette.copperSoft }]}
          >
            <ScanLine size={15} color={palette.copperText} strokeWidth={2.2} />
            <Text style={[styles.softPillText, { color: palette.copperText }]}>Pindai HP</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(route("customers"))}
            style={[styles.softPill, { backgroundColor: palette.raised }]}
          >
            <Users size={15} color={palette.text} strokeWidth={2.1} />
            <Text style={[styles.softPillText, { color: palette.text }]}>Pelanggan</Text>
          </Pressable>
        </View>

        <Field
          label="Nama pelanggan"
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
          <View style={[styles.choiceBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            {matchingCustomers.map((c, idx) => (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                onPress={() => {
                  Keyboard.dismiss();
                  setSelectedCustomerId(c.id);
                  setCustomerName(c.name);
                  setCustomerPhone(c.phone_number ?? "");
                }}
                style={[
                  styles.choiceRow,
                  idx < matchingCustomers.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
                ]}
              >
                <Text style={[styles.rowTitle, { color: palette.text, flex: 1 }]}>{c.name}</Text>
                <Text style={[styles.sub, { color: palette.caption }]}>{c.phone_number ?? "Tanpa nomor"}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={styles.twoFields}>
          <Field label="Nomor HP" value={customerPhone} onChangeText={setCustomerPhone} placeholder="08..." keyboardType="phone-pad" />
          <Field label="IMEI / No. seri (opsional)" value={deviceIdentifier} onChangeText={setDeviceIdentifier} placeholder="Opsional" />
        </View>

        <View style={styles.searchFieldBlock}>
          <Text style={[styles.inlineFieldLabel, { color: palette.textSecondary }]}>Tipe HP</Text>
          <View
            style={[
              styles.inlineSearchField,
              { backgroundColor: palette.elevated, borderColor: palette.borderStrong },
            ]}
          >
            <Search size={17} color={palette.caption} strokeWidth={2} />
            <TextInput
              ref={modelSearchInputRef}
              accessibilityLabel="Tipe HP"
              value={modelQuery}
              onChangeText={(value) => {
                setModelQuery(value);
                if (!value.trim() || selectedModel) setSelectedModelId(undefined);
              }}
              onFocus={() => keyboardScroll?.onInputFocus(modelSearchInputRef.current, 140)}
              onBlur={() => keyboardScroll?.onInputBlur(modelSearchInputRef.current)}
              placeholder="Cari merek atau kode..."
              placeholderTextColor={palette.placeholder}
              returnKeyType="search"
              style={[styles.inlineSearchInput, { color: palette.text }]}
            />
            {modelQuery ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Hapus tipe HP"
                onPress={() => {
                  setModelQuery("");
                  setSelectedModelId(undefined);
                }}
                style={styles.inlineClearHit}
              >
                <X size={16} color={palette.caption} />
              </Pressable>
            ) : null}
          </View>
        </View>

        {selectedModel ? (
          <View
            style={[
              styles.selectedModelBanner,
              {
                backgroundColor: palette.tealSoft,
                borderColor: palette.isDark ? "rgba(52,211,153,0.28)" : `${palette.primary}28`,
              },
            ]}
          >
            <Smartphone size={17} color={palette.isDark ? palette.mint : palette.primary} strokeWidth={2.1} />
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <Text style={[styles.rowTitle, { color: palette.text }]} numberOfLines={1}>
                {selectedModel.brand} {selectedModel.model_name}
              </Text>
              <Text style={[styles.sub, { color: palette.textSecondary }]} numberOfLines={1}>
                <Text style={styles.monoCode}>{selectedModel.model_codes || "Tanpa kode"}</Text> · {compatParts.length} sparepart cocok
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Hapus pilihan tipe HP"
              onPress={() => {
                setSelectedModelId(undefined);
                setModelQuery("");
              }}
              style={({ pressed }) => [styles.inlineClearHit, pressed && { opacity: 0.65 }]}
            >
              <X size={16} color={palette.textSecondary} />
            </Pressable>
          </View>
        ) : null}

        {matchingModels.length > 0 ? (
          <View style={[styles.choiceBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            {matchingModels.map((model, idx) => (
              <Pressable
                key={model.id}
                accessibilityRole="button"
                onPress={() => {
                  Keyboard.dismiss();
                  setSelectedModelId(model.id);
                  setModelQuery(`${model.brand} ${model.model_name}`);
                }}
                style={[
                  styles.choiceRow,
                  idx < matchingModels.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
                ]}
              >
                <Smartphone size={15} color={palette.primary} />
                <Text style={[styles.rowTitle, { color: palette.text, flex: 1 }]}>
                  {model.brand} {model.model_name}
                </Text>
                <Text style={[styles.sub, styles.monoCode, { color: palette.caption }]}>{model.model_codes?.split(",")[0] ?? ""}</Text>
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
        <SectionTitle title="Jasa servis" action="Kelola jasa" onAction={() => router.push(route("services"))} />
        {servicesQuery.isLoading ? (
          <StateView kind="loading" title="Memuat katalog jasa" />
        ) : services.length === 0 ? (
          <BodyText muted style={{ fontSize: 13 }}>
            Belum ada katalog jasa. Tambahkan di menu Jasa servis.
          </BodyText>
        ) : (
          services.map((service, idx) => (
            <View
              key={service.id}
              style={[
                styles.cartRow,
                idx < services.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
              ]}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.rowTitle, { color: palette.text }]}>
                  {service.name} · <Text style={styles.tabular}>{formatRupiah(service.default_price)}</Text>
                </Text>
              </View>
              <StepperControl
                value={serviceQty[service.id] ?? 0}
                onMinus={() => setServiceQty((prev) => ({ ...prev, [service.id]: Math.max(0, (prev[service.id] ?? 0) - 1) }))}
                onPlus={() => setServiceQty((prev) => ({ ...prev, [service.id]: (prev[service.id] ?? 0) + 1 }))}
              />
            </View>
          ))
        )}
      </Card>

      <Card>
        <SectionTitle title={selectedModel ? `Sparepart cocok (${compatParts.length})` : "Sparepart dipakai"} />
        {selectedModel ? (
          compatPartsQuery.isLoading ? (
            <StateView kind="loading" title="Mencari sparepart kompatibel" />
          ) : compatParts.length === 0 ? (
            <BodyText muted style={{ fontSize: 13 }}>
              Belum ada sparepart terhubung ke {selectedModel.brand} {selectedModel.model_name}. Cari di bawah.
            </BodyText>
          ) : (
            compatParts.map((part, idx) => (
              <View
                key={part.id}
                style={[
                  styles.partLine,
                  idx < compatParts.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
                ]}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.rowTitle, { color: palette.text }]}>{part.name}</Text>
                  <Text style={[styles.sub, { color: palette.caption }]}>
                    <Text style={styles.monoCode}>{part.sku}</Text> · Stok {part.stockQty} · {part.sellPriceMissing ? "Harga belum diisi" : formatRupiah(part.sellPrice)}
                  </Text>
                </View>
                <StepperControl
                  value={partQty[part.id] ?? 0}
                  onMinus={() => setPartQty((prev) => ({ ...prev, [part.id]: Math.max(0, (prev[part.id] ?? 0) - 1) }))}
                  onPlus={() => addPart(part)}
                />
              </View>
            ))
          )
        ) : null}

        <Field
          label="Cari sparepart"
          value={partSearch}
          onChangeText={setPartSearch}
          placeholder="Cari SKU atau nama sparepart..."
          returnKeyType="search"
          keyboardScrollOffset={180}
        />
        {extraParts.map((part, idx) => (
          <View
            key={part.id}
            style={[
              styles.partLine,
              idx < extraParts.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
            ]}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.rowTitle, { color: palette.text }]}>{part.name}</Text>
              <Text style={[styles.sub, { color: palette.caption }]}>
                <Text style={styles.monoCode}>{part.sku}</Text> · Stok {part.stockQty} · {part.sellPriceMissing ? "Harga belum diisi" : formatRupiah(part.sellPrice)}
              </Text>
            </View>
            <StepperControl
              value={partQty[part.id] ?? 0}
              onMinus={() => setPartQty((prev) => ({ ...prev, [part.id]: Math.max(0, (prev[part.id] ?? 0) - 1) }))}
              onPlus={() => addPart(part)}
            />
          </View>
        ))}
      </Card>

      <Card>
        <SectionTitle title="Pembayaran" />
        <KeyValue label="Subtotal jasa" value={formatRupiah(subtotalServices)} mono />
        <KeyValue label="Subtotal sparepart" value={formatRupiah(subtotalParts)} mono />
        <View style={styles.twoFields}>
          <Field
            label="Diskon (Rp)"
            value={discountText}
            onChangeText={(v) => setDiscountText(formatDigitsWithDots(v))}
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
            <Chip key={key} label={label} selected={payMode === key} onPress={() => setPayMode(key)} />
          ))}
        </View>
        {payMode !== "unpaid" ? (
          <>
            <Field
              label="Uang diterima (Rp)"
              value={paidText}
              onChangeText={(v) => setPaidText(formatDigitsWithDots(v))}
              keyboardType="numeric"
              placeholder={formatDigitsWithDots(String(total)) || "0"}
              returnKeyType="done"
              keyboardScrollOffset={104}
            />
            <KeyValue label="Kembalian" value={formatRupiah(changeAmount)} mono />
          </>
        ) : null}
      </Card>
    </AppShell>
  );
}

export function TransactionsScreen({ initialQuery = "" }: { initialQuery?: string }) {
  const router = useRouter();
  const palette = useThemeColors();
  const [query, setQuery] = useState(initialQuery);
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "unpaid" | "cancelled">("all");
  const [rangeDays, setRangeDays] = useState<"all" | "7" | "30">("all");
  const [showSearch, setShowSearch] = useState(Boolean(initialQuery));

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

  const headerRight = (
    <>
      <Button
        label="Kasir baru"
        icon={Plus}
        compact
        pill
        onPress={() => router.push(route("cashier"))}
      />
      <ScalePressable
        scaleTo={0.92}
        accessibilityRole="button"
        accessibilityLabel="Buka laporan keuangan"
        onPress={() => router.push(route("reports"))}
        style={[
          styles.headerIconBtn,
          { backgroundColor: palette.elevated, borderColor: palette.border },
        ]}
      >
        <BarChart3 size={19} color={palette.text} strokeWidth={2} />
      </ScalePressable>
    </>
  );

  return (
    <AppShell
      screen="transactions"
      title="Transaksi"
      headerRight={headerRight}
      refreshing={txQuery.isRefetching || monthSummaryQuery.isRefetching}
      onRefresh={() => {
        void txQuery.refetch();
        void allTxQuery.refetch();
        void monthSummaryQuery.refetch();
      }}
    >
      <View style={styles.filterPillsRow}>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: statusFilter === "paid" }}
          onPress={() => setStatusFilter(statusFilter === "paid" ? "all" : "paid")}
          style={({ pressed }) => [
            styles.statusPill,
            {
              backgroundColor: statusFilter === "paid" ? palette.periodActiveBg : palette.elevated,
              borderColor: statusFilter === "paid" ? palette.periodActiveBg : palette.border,
            },
            pressed && { opacity: 0.78 },
          ]}
        >
          <Text
            numberOfLines={1}
            style={[
              styles.statusPillText,
              { color: statusFilter === "paid" ? palette.periodActiveText : palette.textSecondary },
            ]}
          >
            Lunas
          </Text>
          <View
            style={[
              styles.statusPillBadge,
              {
                backgroundColor:
                  statusFilter === "paid"
                    ? palette.isDark
                      ? "rgba(11,17,18,0.2)"
                      : "rgba(255,255,255,0.2)"
                    : palette.raised,
              },
            ]}
          >
            <Text
              style={[
                styles.statusPillBadgeText,
                { color: statusFilter === "paid" ? palette.periodActiveText : palette.text },
              ]}
            >
              {allCounts.paid}
            </Text>
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: statusFilter === "unpaid" }}
          onPress={() => setStatusFilter(statusFilter === "unpaid" ? "all" : "unpaid")}
          style={({ pressed }) => [
            styles.statusPill,
            {
              backgroundColor: statusFilter === "unpaid" ? palette.periodActiveBg : palette.elevated,
              borderColor: statusFilter === "unpaid" ? palette.periodActiveBg : palette.border,
            },
            pressed && { opacity: 0.78 },
          ]}
        >
          {allCounts.unpaid > 0 && statusFilter !== "unpaid" ? (
            <View style={[styles.unpaidDot, { backgroundColor: palette.copper }]} />
          ) : null}
          <Text
            numberOfLines={1}
            style={[
              styles.statusPillText,
              { color: statusFilter === "unpaid" ? palette.periodActiveText : palette.textSecondary },
            ]}
          >
            Belum bayar
          </Text>
          <View
            style={[
              styles.statusPillBadge,
              {
                backgroundColor:
                  statusFilter === "unpaid"
                    ? palette.isDark
                      ? "rgba(11,17,18,0.2)"
                      : "rgba(255,255,255,0.2)"
                    : palette.raised,
              },
            ]}
          >
            <Text
              style={[
                styles.statusPillBadgeText,
                { color: statusFilter === "unpaid" ? palette.periodActiveText : palette.text },
              ]}
            >
              {allCounts.unpaid}
            </Text>
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={showSearch ? "Tutup pencarian transaksi" : "Cari transaksi"}
          onPress={() => setShowSearch((v) => !v)}
          style={({ pressed }) => [
            styles.searchToggleBtn,
            {
              backgroundColor: showSearch ? palette.tealSoft : palette.elevated,
              borderColor: showSearch ? palette.borderStrong : palette.border,
            },
            pressed && { opacity: 0.76 },
          ]}
        >
          <Search
            size={17}
            color={showSearch ? (palette.isDark ? palette.mint : palette.primary) : palette.textSecondary}
          />
        </Pressable>
      </View>

      {showSearch ? (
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

      <AnimatedReveal delay={40} distance={10}>
        <Card>
          <Text style={[styles.monthCardTitle, { color: palette.text }]}>Bulan ini</Text>
          <View style={styles.monthMetricsRow}>
            <View style={styles.monthCol}>
              <Text style={[styles.monthColLabel, { color: palette.caption }]}>Omzet</Text>
              <Text style={[styles.monthColVal, { color: palette.text }]} numberOfLines={1} adjustsFontSizeToFit>
                {formatRupiah(monthRevenue)}
              </Text>
            </View>
            <View style={[styles.monthDivider, { backgroundColor: palette.raised }]} />
            <View style={styles.monthCol}>
              <Text style={[styles.monthColLabel, { color: palette.caption }]}>Modal</Text>
              <Text style={[styles.monthColVal, { color: palette.text }]} numberOfLines={1} adjustsFontSizeToFit>
                {formatRupiah(monthCost)}
              </Text>
            </View>
            <View style={[styles.monthDivider, { backgroundColor: palette.raised }]} />
            <View style={styles.monthCol}>
              <View style={styles.labaHead}>
                <Text style={[styles.monthColLabel, { color: palette.caption }]}>Laba</Text>
                <View style={[styles.labaIconBadge, { backgroundColor: palette.successSoft }]}>
                  <TrendingUp size={11} color={palette.success} strokeWidth={2.5} />
                </View>
              </View>
              <Text style={[styles.monthColVal, { color: palette.success }]} numberOfLines={1} adjustsFontSizeToFit>
                {formatRupiah(monthProfit)}
              </Text>
            </View>
          </View>
        </Card>
      </AnimatedReveal>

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
        <StateView
          kind="empty"
          title="Belum ada transaksi"
          message="Transaksi yang dicatat dari kasir akan tampil di sini."
          actionLabel={statusFilter !== "all" || query ? "Reset filter" : undefined}
          onAction={
            statusFilter !== "all" || query
              ? () => {
                  setStatusFilter("all");
                  setQuery("");
                  setRangeDays("all");
                }
              : undefined
          }
        />
      ) : (
        <Card>
          <SectionTitle
            title="Transaksi terbaru"
            action={statusFilter !== "all" ? "Lihat semua" : undefined}
            onAction={statusFilter !== "all" ? () => setStatusFilter("all") : undefined}
          />
          {items.map((item, idx) => (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.78}
              accessibilityRole="button"
              onPress={() => router.push(route("transaction-detail", { id: item.id }))}
              style={[
                styles.txListRow,
                idx < items.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
              ]}
            >
              <View style={[styles.txListIcon, { backgroundColor: palette.raised }]}>
                <Smartphone size={18} color={palette.textSecondary} strokeWidth={2} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={[styles.rowTitle, { color: palette.text }]} numberOfLines={1}>
                  {transactionHeadline(item)}
                </Text>
                <Text style={[styles.sub, { color: palette.caption }]} numberOfLines={1}>
                  <Text style={styles.monoCode}>{item.invoice_no}</Text> · {formatTimeOnly(item.created_at)}
                </Text>
              </View>
              <View style={styles.txListRight}>
                <Text style={[styles.amount, { color: palette.text }]}>{formatRupiah(item.total)}</Text>
                <Chip
                  label={statusLabel(item.status)}
                  tone={item.status === "paid" ? "success" : item.status === "cancelled" ? "danger" : "warning"}
                  small
                />
              </View>
            </TouchableOpacity>
          ))}
        </Card>
      )}
    </AppShell>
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
    const paidAmount = paidInput.trim() ? parseMoney(paidInput) : tx.total;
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
      "Status invoice akan menjadi Batal dan sparepart terpakai dikembalikan ke stok.",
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
                queryClient.invalidateQueries({ queryKey: ["reports"] }),
                queryClient.invalidateQueries({ queryKey: ["customers"] }),
              ]);
              Alert.alert("Transaksi dibatalkan", "Stok sparepart sudah dikembalikan ke kartu stok.");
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
      title={tx?.invoice_no ?? "Detail transaksi"}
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
            <KeyValue label="Invoice" value={tx.invoice_no} code />
            <KeyValue label="Status" value={statusLabel(tx.status)} />
            <KeyValue label="Tanggal" value={formatDateTime(tx.created_at)} />
            <KeyValue label="Pelanggan" value={tx.customer_name ?? "Pelanggan umum"} />
            {tx.customer_phone ? <KeyValue label="Nomor HP" value={tx.customer_phone} mono /> : null}
            {tx.phone_model ? <KeyValue label="Perangkat" value={`${tx.phone_brand ?? ""} ${tx.phone_model}`.trim()} /> : null}
            {tx.device_identifier ? <KeyValue label="IMEI / No. seri" value={tx.device_identifier} code /> : null}
            {tx.complaint ? <KeyValue label="Keluhan" value={tx.complaint} /> : null}
            {tx.technician_name ? <KeyValue label="Kasir / teknisi" value={tx.technician_name} /> : null}
            {tx.payment_method ? <KeyValue label="Metode bayar" value={tx.payment_method === "qris" ? "QRIS" : tx.payment_method === "transfer" ? "Transfer" : "Tunai"} /> : null}
          </Card>

          <Card>
            <SectionTitle title="Rincian item" />
            {tx.items.map((item, idx) => (
              <View
                key={item.id}
                style={[
                  styles.keyRow,
                  idx < tx.items.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
                ]}
              >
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
              <Text style={[styles.totalLabel, { color: palette.textSecondary }]}>Total</Text>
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
                  compact
                  pill
                  onPress={() => {
                    setPaidInput(formatDigitsWithDots(String(tx.total)));
                    setPayModal(true);
                  }}
                />
              ) : null}
              <Button label="Buka struk" icon={ReceiptText} variant="secondary" compact pill onPress={() => router.push(route("receipt", { id: tx.id }))} />
              {tx.status !== "cancelled" ? (
                <Button label="Batalkan servis" icon={XCircle} variant="danger" compact pill loading={busy} onPress={confirmCancel} />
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
              <View style={[styles.modalCard, { backgroundColor: palette.surface, borderColor: palette.borderStrong }]}>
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
                  onChangeText={(v) => setPaidInput(formatDigitsWithDots(v))}
                  keyboardType="numeric"
                  returnKeyType="done"
                  keyboardScrollOffset={84}
                  onSubmitEditing={() => void submitPayment()}
                />
                <View style={styles.actionLine}>
                  <Button
                    label="Batal"
                    variant="ghost"
                    compact
                    onPress={() => {
                      Keyboard.dismiss();
                      setPayModal(false);
                    }}
                  />
                  <Button label="Konfirmasi lunas" compact pill loading={busy} onPress={() => void submitPayment()} />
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

  const isEmptyNoQuery = !listQuery.isLoading && !listQuery.isError && customers.length === 0 && !query.trim();

  return (
    <AppShell
      screen="customers"
      title="Data pelanggan"
      headerRight={
        !isEmptyNoQuery ? <Button label="Tambah" icon={Plus} compact pill onPress={() => openForm()} /> : undefined
      }
      refreshing={listQuery.isRefetching}
      onRefresh={() => void listQuery.refetch()}
    >
      {listQuery.isLoading ? (
        <StateView kind="loading" title="Memuat data pelanggan" />
      ) : listQuery.isError ? (
        <StateView
          kind="error"
          title="Gagal memuat data pelanggan"
          message={errorMessage(listQuery.error)}
          actionLabel="Coba lagi"
          onAction={() => void listQuery.refetch()}
        />
      ) : isEmptyNoQuery ? (
        <StateView
          kind="empty"
          title="Belum ada data pelanggan"
          message="Pelanggan otomatis tersimpan saat transaksi dibuat."
          actionLabel="Tambah pelanggan"
          onAction={() => openForm()}
        />
      ) : (
        <>
          <View
            style={[
              styles.inlineSearchField,
              { backgroundColor: palette.elevated, borderColor: palette.border },
            ]}
          >
            <Search size={17} color={palette.caption} strokeWidth={2} />
            <TextInput
              accessibilityLabel="Cari nama atau nomor HP"
              value={query}
              onChangeText={setQuery}
              placeholder="Cari nama atau nomor HP..."
              placeholderTextColor={palette.placeholder}
              returnKeyType="search"
              style={[styles.inlineSearchInput, { color: palette.text }]}
            />
            {query ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Hapus pencarian pelanggan"
                onPress={() => setQuery("")}
                style={styles.inlineClearHit}
              >
                <X size={16} color={palette.caption} />
              </Pressable>
            ) : null}
          </View>

          {customers.length === 0 ? (
            <StateView
              kind="empty"
              title="Pelanggan tidak ditemukan"
              message="Ubah kata kunci pencarian atau tambah pelanggan baru."
              actionLabel="Reset pencarian"
              onAction={() => setQuery("")}
            />
          ) : (
            <Card>
              <SectionTitle title={`${customers.length} pelanggan`} />
              {customers.map((item, idx) => (
                <View
                  key={item.id}
                  style={[
                    styles.customerRow,
                    idx < customers.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
                  ]}
                >
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setSelectedCustomer(item)}
                    style={styles.customerRowTap}
                  >
                    <View style={[styles.customerAvatar, { backgroundColor: palette.tealSoft }]}>
                      <Text style={[styles.customerInitial, { color: palette.isDark ? palette.mint : palette.primary }]}>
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
                  </Pressable>
                  <Button label="Edit" variant="ghost" compact onPress={() => openForm(item)} />
                </View>
              ))}
            </Card>
          )}
        </>
      )}

      {selectedCustomer ? (
        <Card>
          <SectionTitle title={`Riwayat ${selectedCustomer.name}`} action="Tutup" onAction={() => setSelectedCustomer(null)} />
          {historyQuery.isLoading ? (
            <StateView kind="loading" title="Memuat riwayat servis" />
          ) : !historyQuery.data?.length ? (
            <BodyText muted style={{ fontSize: 13 }}>
              Belum ada riwayat transaksi servis.
            </BodyText>
          ) : (
            historyQuery.data.map((tx, idx) => (
              <Pressable
                key={tx.id}
                accessibilityRole="button"
                onPress={() => router.push(route("transaction-detail", { id: tx.id }))}
                style={[
                  styles.keyRow,
                  idx < (historyQuery.data?.length ?? 0) - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: palette.raised,
                  },
                ]}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.rowTitle, styles.monoCode, { color: palette.text }]}>{tx.invoice_no}</Text>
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
          <View style={[styles.modalCard, { backgroundColor: palette.surface, borderColor: palette.borderStrong }]}>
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
                compact
                onPress={() => {
                  Keyboard.dismiss();
                  setModalOpen(false);
                }}
              />
              <Button label="Simpan" compact pill loading={saving} onPress={() => void saveCustomer()} />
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
  const [checkingNet, setCheckingNet] = useState(false);

  async function checkConnection() {
    if (checkingNet) return;
    setCheckingNet(true);
    try {
      const online = await refreshConnectivity(queryClient, true, { forceProbe: true });
      if (online) {
        Alert.alert("Koneksi aktif", "Perangkat sudah terhubung ke server.");
      } else {
        Alert.alert("Masih offline", "Server belum bisa dijangkau. Periksa data seluler atau Wi-Fi perangkat.");
      }
    } finally {
      setCheckingNet(false);
    }
  }

  async function runSync() {
    const res = await syncOfflineQueue(queryClient);
    if (res.synced > 0) {
      Alert.alert(
        "Sinkronisasi berhasil",
        `${res.synced} transaksi berhasil dikirim.${res.failed > 0 ? ` ${res.failed} masih tertunda.` : ""}`,
      );
    } else if (res.failed > 0) {
      Alert.alert("Sinkronisasi tertunda", "Server belum bisa dijangkau atau ada transaksi yang perlu diperiksa.");
    } else {
      Alert.alert("Tidak ada transaksi tertunda", "Semua transaksi sudah tersinkron.");
    }
  }

  function confirmRemove(clientUuid: string, customerLabel: string) {
    Alert.alert(
      "Hapus transaksi dari antrean?",
      `Transaksi untuk ${customerLabel} belum dikirim ke server dan akan dihapus permanen dari perangkat.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: () => void removeOfflineTransaction(clientUuid),
        },
      ],
    );
  }

  return (
    <AppShell screen="offline-queue" title="Antrean offline">
      <Callout
        title={offline.isOnline ? "Koneksi aktif" : "Sedang offline"}
        message={
          offline.queue.length === 0
            ? offline.isOnline
              ? "Tidak ada transaksi yang menunggu dikirim."
              : "Perangkat belum terhubung ke server. Data terakhir tetap bisa dilihat dari cache lokal."
            : `${offline.queue.length} transaksi tersimpan di perangkat, menunggu dikirim.`
        }
        tone={!offline.isOnline ? "danger" : offline.queue.length > 0 ? "warning" : "success"}
      />

      {!offline.isOnline ? (
        <Button
          label="Cek koneksi ulang"
          icon={RefreshCw}
          variant="secondary"
          pill
          fullWidth
          loading={checkingNet}
          onPress={() => void checkConnection()}
        />
      ) : null}

      {offline.queue.length === 0 ? (
        <StateView
          kind="empty"
          title="Antrean offline kosong"
          message="Semua transaksi sudah tersinkron."
          actionLabel="Buka transaksi"
          onAction={() => router.push(route("transactions"))}
        />
      ) : (
        <Card>
          <SectionTitle title={`${offline.queue.length} transaksi menunggu`} />
          {offline.queue.map((item, idx) => (
            <View
              key={item.clientUuid}
              style={[
                styles.transactionRow,
                idx < offline.queue.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
              ]}
            >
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
                  onPress={() => confirmRemove(item.clientUuid, item.customerLabel)}
                  style={styles.trashHit}
                >
                  <Trash2 size={16} color={palette.danger} />
                </Pressable>
              </View>
            </View>
          ))}
          <Button label="Sinkronkan sekarang" icon={RefreshCw} pill loading={offline.syncing} onPress={() => void runSync()} />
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
      Alert.alert("Struk disalin", "Teks struk disalin ke clipboard.");
    }
  }

  async function copyReceipt() {
    if (!tx) return;
    await Clipboard.setStringAsync(formatReceiptText(tx));
    Alert.alert("Struk disalin", "Teks struk siap ditempel ke chat pelanggan.");
  }

  return (
    <AppShell screen="receipt" title="Struk digital">
      {txQuery.isLoading ? (
        <StateView kind="loading" title="Memuat struk transaksi" />
      ) : !tx ? (
        <StateView kind="empty" title="Struk tidak ditemukan" actionLabel="Buka transaksi" onAction={() => router.push(route("transactions"))} />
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
            <PaperRow label="Invoice" value={tx.invoice_no} code />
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
            <Button label="Bagikan struk" icon={Share2} pill onPress={() => void shareReceipt()} />
            <Button label="Salin teks" icon={Copy} variant="secondary" pill onPress={() => void copyReceipt()} />
          </View>
        </>
      )}
    </AppShell>
  );
}

function PaperRow({
  label,
  value,
  mono = false,
  code = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
  code?: boolean;
}) {
  return (
    <View style={styles.paperRow}>
      <Text style={styles.paperLabel}>{label}</Text>
      <Text style={[styles.paperValue, mono && styles.tabular, code && styles.monoCode]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  twoFields: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  inlinePillRow: { flexDirection: "row", gap: 8 },
  softPill: {
    minHeight: 38,
    paddingHorizontal: 13,
    borderRadius: radius.pill,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  softPillText: { fontFamily: fonts.bold, fontSize: 13, fontWeight: "700", includeFontPadding: false },
  searchFieldBlock: { gap: 6 },
  inlineFieldLabel: { fontFamily: fonts.semibold, fontSize: 13, fontWeight: "600" },
  inlineSearchField: {
    minHeight: 48,
    borderRadius: radius.field,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  inlineSearchInput: { fontFamily: fonts.regular, flex: 1, minWidth: 0, fontSize: 16, paddingVertical: 8 },
  inlineClearHit: { width: 34, height: 34, alignItems: "center", justifyContent: "center" },
  choiceBox: { borderWidth: 1, borderRadius: radius.field, overflow: "hidden" },
  choiceRow: {
    minHeight: 48,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  sub: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, fontVariant: ["tabular-nums"] },
  rowTitle: { fontFamily: fonts.bold, fontSize: 14, fontWeight: "700", lineHeight: 19 },
  tabular: { fontVariant: ["tabular-nums"] },
  cartRow: {
    minHeight: 56,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  partLine: {
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  quantity: { flexDirection: "row", alignItems: "center", gap: 10 },
  selectedModelBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 10,
    borderRadius: radius.field,
    borderWidth: 1,
  },
  qtyButton: {
    width: 40,
    height: 40,
    borderWidth: 1,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  qtyValue: {
    width: 20,
    textAlign: "center",
    fontFamily: fonts.bold,
    fontSize: 15,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  cashierFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  cashierFooterLeft: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  cashierFooterLabel: { fontFamily: fonts.medium, fontSize: 12, fontWeight: "500" },
  cashierFooterAmount: { fontFamily: fonts.bold, fontSize: 20, fontWeight: "700", fontVariant: ["tabular-nums"] },
  headerIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  filterPillsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  statusPill: {
    minHeight: 40,
    paddingLeft: 13,
    paddingRight: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    flexShrink: 0,
  },
  unpaidDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    flexShrink: 0,
  },
  statusPillText: { fontFamily: fonts.bold, fontSize: 13, fontWeight: "700", includeFontPadding: false },
  statusPillBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  statusPillBadgeText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    fontWeight: "700",
    includeFontPadding: false,
    fontVariant: ["tabular-nums"],
  },
  searchToggleBtn: {
    marginLeft: "auto",
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  monthCardTitle: { fontFamily: fonts.bold, fontSize: 15, fontWeight: "700" },
  monthMetricsRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 10,
  },
  monthDivider: {
    width: 1,
    marginVertical: 2,
  },
  monthCol: { flex: 1, minWidth: 0, gap: 4 },
  monthColLabel: { fontFamily: fonts.medium, fontSize: 12, fontWeight: "500" },
  monthColVal: { fontFamily: fonts.bold, fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  labaHead: { flexDirection: "row", alignItems: "center", gap: 5 },
  labaIconBadge: {
    width: 18,
    height: 18,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  txListRow: {
    minHeight: 64,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  txListIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  txListRight: { alignItems: "flex-end", gap: 4, flexShrink: 0 },
  amount: { fontFamily: fonts.bold, fontSize: 14, fontWeight: "700", fontVariant: ["tabular-nums"] },
  totalRow: { minHeight: 42, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  totalLabel: { fontFamily: fonts.bold, fontSize: 14, fontWeight: "700" },
  totalValue: { fontFamily: fonts.bold, fontSize: 20, fontWeight: "700", fontVariant: ["tabular-nums"] },
  transactionRow: {
    minHeight: 72,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  amountWrap: { alignItems: "flex-end", gap: 4, flexShrink: 0 },
  keyRow: {
    minHeight: 50,
    paddingVertical: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  actionLine: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "flex-end", marginTop: 4 },
  customerRow: {
    minHeight: 66,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  customerRowTap: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  customerAvatar: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  customerInitial: { fontFamily: fonts.bold, fontWeight: "700", fontSize: 13 },
  trashHit: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  modalCard: { borderWidth: 1, borderRadius: radius.sheet, padding: space[5], gap: space[3] },
  modalTitle: { fontFamily: fonts.bold, fontSize: 18, fontWeight: "700" },
  paperCard: {
    backgroundColor: colors.paper,
    borderRadius: radius.card,
    padding: space[4],
    gap: 8,
    borderWidth: 1,
    borderColor: "#D8E0EC",
  },
  paperHead: { alignItems: "center", gap: 4, paddingVertical: 4 },
  paperShop: { fontFamily: fonts.bold, color: colors.ink, fontSize: 19, fontWeight: "700", textAlign: "center" },
  paperSub: { fontFamily: fonts.regular, color: "#475569", fontSize: 12, textAlign: "center" },
  paperRule: { height: 1, backgroundColor: "#CBD5E1", marginVertical: 4 },
  paperRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 10 },
  paperLabel: { fontFamily: fonts.regular, color: "#334155", fontSize: 13, flex: 1 },
  paperValue: { fontFamily: fonts.bold, color: colors.ink, fontSize: 13, fontWeight: "700", textAlign: "right" },
  paperTotalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 4 },
  paperTotalLabel: { fontFamily: fonts.bold, color: colors.ink, fontSize: 14, fontWeight: "700" },
  paperTotalVal: { fontFamily: fonts.bold, color: colors.ink, fontSize: 18, fontWeight: "700", fontVariant: ["tabular-nums"] },
  paperFooter: { fontFamily: fonts.regular, color: "#334155", fontSize: 12, textAlign: "center", lineHeight: 18 },
  paperBrandFoot: { fontFamily: fonts.regular, color: "#64748B", fontSize: 11, textAlign: "center" },
  monoCode: { fontFamily: fonts.mono, fontWeight: "500" },
});

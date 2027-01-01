import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Keyboard,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as DocumentPicker from "expo-document-picker";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BatteryCharging,
  Bell,
  Cable,
  Check,
  ChevronDown,
  ChevronRight,
  Cpu,
  Ellipsis,
  FileSpreadsheet,
  FolderPlus,
  Link2,
  Package,
  Pencil,
  Plug,
  Plus,
  Search,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  X,
} from "lucide-react-native";
import {
  AnimatedReveal,
  DailyPulseChart,
  PRECISION_EASE,
  ProportionalSplitBar,
  ScalePressable,
  SheetEnterView,
  StockHealthBar,
  useReducedMotion,
} from "@/components/logix/design-widgets";
import { LogixLogo } from "@/components/logix/logo";
import { buildAppRoute, useNavigateRootTab, useRootTabs } from "@/components/logix/root-tabs-context";
import { AppShell } from "@/components/stoky/app-shell";
import {
  BodyText,
  Button,
  Callout,
  Card,
  Chip,
  Divider,
  Field,
  ModalKeyboardFrame,
  SectionTitle,
  StatCard,
  StateView,
  formatDigitsWithDots,
} from "@/components/stoky/ui";
import { buildDailyPulseSeries } from "@/features/logix/daily-pulse";
import { logixApi } from "@/features/logix/api";
import {
  useDashboardSummary,
  usePhoneModels,
  useShopSettings,
  useSparepart,
  useSparepartMovements,
  useSpareparts,
  useTransactions,
} from "@/features/logix/hooks";
import {
  DEFAULT_CATEGORIES,
  PHONE_BRANDS,
  formatDateTime,
  formatRupiah,
  statusLabel,
  type ImportPreviewDto,
  type SparepartDto,
  type TransactionListItem,
} from "@/features/logix/types";
import { Dropdown, EntryModal } from "@/features/stoky/shared";
import { useAccessibility, useThemeColors } from "@/lib/accessibility-context";
import { errorMessage } from "@/lib/api/client";
import { authClient } from "@/lib/auth-client";
import type { TextInputRef } from "@/lib/keyboard-scroll";
import { useOfflineStatus } from "@/lib/offline-store";
import { fonts, radius, shadows, space } from "@/theme/tokens";

function cleanDigits(value: string) {
  return value.replace(/[^\d]/g, "").replace(/^0+(?=\d)/, "");
}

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

const route = (name: string, extra?: Record<string, string>) => buildAppRoute(name, extra);

function categoryVisual(category: string, isDark: boolean) {
  const lower = category.toLowerCase();
  if (lower.includes("lcd") || lower.includes("layar")) {
    return {
      icon: Smartphone,
      bg: isDark ? "rgba(52,211,153,0.12)" : "#E7F4F5",
      fg: isDark ? "#34D399" : "#0E3A3B",
    };
  }
  if (lower.includes("fleksibel") || lower.includes("flex")) {
    return {
      icon: Cable,
      bg: isDark ? "rgba(236,160,75,0.14)" : "#FDF2E5",
      fg: isDark ? "#ECA04B" : "#C7751F",
    };
  }
  if (lower.includes("baterai") || lower.includes("battery")) {
    return {
      icon: BatteryCharging,
      bg: isDark ? "rgba(74,222,128,0.12)" : "#ECFDF3",
      fg: isDark ? "#4ADE80" : "#15803D",
    };
  }
  if (lower.includes("ic") || lower.includes("chip")) {
    return {
      icon: Cpu,
      bg: isDark ? "rgba(129,140,248,0.14)" : "#EEF2FF",
      fg: isDark ? "#A5B4FC" : "#3730A3",
    };
  }
  if (lower.includes("cas") || lower.includes("konektor") || lower.includes("port")) {
    return {
      icon: Plug,
      bg: isDark ? "rgba(251,191,36,0.14)" : "#FEF3C7",
      fg: isDark ? "#FBBF24" : "#B45309",
    };
  }
  if (lower.includes("casing") || lower.includes("anti gores") || lower.includes("temper")) {
    return {
      icon: Shield,
      bg: isDark ? "rgba(148,163,184,0.14)" : "#F1F5F9",
      fg: isDark ? "#CBD5E1" : "#334155",
    };
  }
  return {
    icon: Package,
    bg: isDark ? "rgba(52,211,153,0.12)" : "#EEF2F0",
    fg: isDark ? "#5EEAD4" : "#0E3A3B",
  };
}

export function DashboardScreen() {
  const router = useRouter();
  const navigateRootTab = useNavigateRootTab();
  const rootTabs = useRootTabs();
  const palette = useThemeColors();
  const { highContrast } = useAccessibility();
  const { data: session } = authClient.useSession();
  const offline = useOfflineStatus();
  const settingsQuery = useShopSettings();
  const partsQuery = useSpareparts();
  const txQuery = useTransactions();

  const [periodTab, setPeriodTab] = useState<"today" | "7d" | "30d">("today");
  const [selectedDayIndex, setSelectedDayIndex] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [alertsOpen, setAlertsOpen] = useState(false);

  const reducedMotion = useReducedMotion();
  const [periodTrackWidth, setPeriodTrackWidth] = useState(0);
  const periodThumbWidth = periodTrackWidth > 8 ? (periodTrackWidth - 8) / 3 : 0;
  const periodIndex = periodTab === "today" ? 0 : periodTab === "7d" ? 1 : 2;
  const [periodThumbX] = useState(() => new Animated.Value(0));
  const periodInitRef = useRef(false);

  useEffect(() => {
    if (!rootTabs.inHost) return;
    rootTabs.setSwipeLocked("dash-alerts", alertsOpen);
    return () => rootTabs.setSwipeLocked("dash-alerts", false);
  }, [alertsOpen, rootTabs]);

  useEffect(() => {
    if (periodThumbWidth <= 0) return;
    const targetX = periodIndex * periodThumbWidth;
    if (!periodInitRef.current || reducedMotion) {
      periodInitRef.current = true;
      periodThumbX.setValue(targetX);
      return;
    }
    const anim = Animated.spring(periodThumbX, {
      toValue: targetX,
      damping: 24,
      stiffness: 300,
      mass: 0.8,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [periodIndex, periodThumbWidth, periodThumbX, reducedMotion]);

  const apiPeriod: "7d" | "30d" = periodTab === "30d" ? "30d" : "7d";
  const summaryQuery = useDashboardSummary(apiPeriod);
  const summary = summaryQuery.data;

  const allParts = useMemo(() => partsQuery.data?.data ?? [], [partsQuery.data]);
  const allTx = useMemo(() => txQuery.data?.data ?? [], [txQuery.data]);
  const recentTx = useMemo(() => allTx.slice(0, 3), [allTx]);

  const inventoryStats = useMemo(() => {
    let safe = 0;
    let low = 0;
    let out = 0;
    for (const part of allParts) {
      if (part.stockStatus === "habis") out += 1;
      else if (part.stockStatus === "menipis") low += 1;
      else safe += 1;
    }
    return { total: allParts.length, safe, low, out };
  }, [allParts]);

  const lowStockReminderEnabled = settingsQuery.data?.low_stock_reminder !== 0;
  const lowStockItems = useMemo(
    () => allParts.filter((part) => part.stockStatus !== "aman"),
    [allParts],
  );
  const hasRealAlerts =
    (lowStockReminderEnabled && lowStockItems.length > 0) || !offline.isOnline || offline.queue.length > 0;

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const searchHits = useMemo(() => {
    if (normalizedSearch.length < 2) return [];
    const partHits = allParts
      .filter((part) =>
        `${part.name} ${part.sku} ${part.category} ${part.phoneBrands} ${part.partBrand}`
          .toLowerCase()
          .includes(normalizedSearch),
      )
      .slice(0, 3)
      .map((part) => ({
        key: `part-${part.id}`,
        title: part.name,
        meta: `${part.sku} · Stok ${part.stockQty}`,
        onPress: () => router.push(route("stock-card", { id: part.id })),
      }));
    const txHits = allTx
      .filter((item) =>
        `${item.invoice_no} ${item.customer_name ?? ""} ${item.phone_model ?? ""} ${item.complaint ?? ""}`
          .toLowerCase()
          .includes(normalizedSearch),
      )
      .slice(0, 3)
      .map((item) => ({
        key: `tx-${item.id}`,
        title: transactionHeadline(item),
        meta: `${item.invoice_no} · ${formatRupiah(item.total)}`,
        onPress: () => router.push(route("transaction-detail", { id: item.id })),
      }));
    return [...txHits, ...partHits];
  }, [normalizedSearch, allParts, allTx, router]);

  const todayStats = useMemo(() => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const todayPaid = allTx.filter((tx) => tx.status === "paid" && tx.created_at.slice(0, 10) === todayKey);
    const services = todayPaid.reduce((sum, tx) => sum + tx.subtotal_services, 0);
    const parts = todayPaid.reduce((sum, tx) => sum + tx.subtotal_parts, 0);
    const sales = summary?.today.sales ?? todayPaid.reduce((sum, tx) => sum + tx.total, 0);
    const transactions = summary?.today.transactions ?? todayPaid.length;
    const periodSales = summary?.sales ?? 0;
    const periodProfit = summary?.grossProfit ?? 0;
    const estimatedProfit =
      periodSales > 0 && sales > 0
        ? Math.round((sales / periodSales) * periodProfit)
        : sales;
    return {
      sales,
      transactions,
      profit: transactions > 0 ? estimatedProfit : 0,
      services: services || (transactions > 0 ? summary?.composition.services ?? 0 : 0),
      parts: parts || (transactions > 0 ? summary?.composition.parts ?? 0 : 0),
    };
  }, [allTx, summary]);

  const heroSales = periodTab === "today" ? todayStats.sales : summary?.sales ?? 0;
  const heroTransactions = periodTab === "today" ? todayStats.transactions : summary?.transactions ?? 0;
  const heroProfit = periodTab === "today" ? todayStats.profit : summary?.grossProfit ?? 0;
  const heroServices = periodTab === "today" ? todayStats.services : summary?.composition.services ?? 0;
  const heroParts = periodTab === "today" ? todayStats.parts : summary?.composition.parts ?? 0;
  const heroHeading =
    periodTab === "today" ? "Omzet hari ini" : periodTab === "7d" ? "Omzet 7 hari" : "Omzet 30 hari";

  const daily = useMemo(() => summary?.daily ?? [], [summary?.daily]);
  const lastSeven = useMemo(() => daily.slice(-7), [daily]);
  const pulseSeries = useMemo(
    () =>
      buildDailyPulseSeries({
        period: periodTab,
        daily,
        transactions: allTx,
        todayFallback: summary?.today,
      }),
    [periodTab, daily, allTx, summary?.today],
  );
  const activeDayIndex =
    selectedDayIndex !== null && selectedDayIndex < pulseSeries.points.length
      ? selectedDayIndex
      : pulseSeries.defaultIndex;

  // Real day-over-day comparison badge only when both today and yesterday have recorded paid sales.
  const trendBadge = useMemo(() => {
    if (periodTab !== "today" || lastSeven.length < 2) return null;
    const todayTotal = lastSeven[lastSeven.length - 1]?.total ?? 0;
    const prevTotal = lastSeven[lastSeven.length - 2]?.total ?? 0;
    if (todayTotal <= 0 || prevTotal <= 0) return null;
    const pct = Math.round(((todayTotal - prevTotal) / prevTotal) * 100);
    return `${pct >= 0 ? "+" : ""}${pct}%`;
  }, [periodTab, lastSeven]);

  const hasAnyPaidSales =
    (summary?.transactions ?? 0) > 0 || allTx.some((tx) => tx.status === "paid");
  const displayName = (session?.user.name ?? settingsQuery.data?.shop_name ?? "Toko").split(" ")[0] || "Toko";

  const headerLeft = (
    <View style={styles.dashBrandRow}>
      <LogixLogo size={40} />
      <View style={styles.dashBrandCopy}>
        <Text style={[styles.dashBrandSub, { color: palette.textSecondary }]}>Logix</Text>
        <Text style={[styles.dashBrandGreeting, { color: palette.text }]} numberOfLines={1}>
          Halo, {displayName}
        </Text>
      </View>
    </View>
  );

  const headerRight = (
    <ScalePressable
      scaleTo={0.92}
      accessibilityRole="button"
      accessibilityLabel="Lihat pengingat stok dan koneksi"
      onPress={() => setAlertsOpen(true)}
      style={[
        styles.bellBtn,
        { backgroundColor: palette.elevated, borderColor: palette.border },
      ]}
    >
      <Bell size={20} color={palette.text} strokeWidth={2} />
      {hasRealAlerts ? (
        <View style={[styles.bellDot, { backgroundColor: palette.copper, borderColor: palette.elevated }]} />
      ) : null}
    </ScalePressable>
  );

  return (
    <AppShell
      screen="dashboard"
      title="Beranda"
      headerLeft={headerLeft}
      headerRight={headerRight}
      refreshing={summaryQuery.isRefetching || partsQuery.isRefetching}
      onRefresh={() => {
        void summaryQuery.refetch();
        void partsQuery.refetch();
        void txQuery.refetch();
        void settingsQuery.refetch();
      }}
    >
      <View style={styles.dashTopControls}>
        <View style={styles.searchOuter}>
          <View
            style={[
              styles.searchPill,
              {
                backgroundColor: palette.elevated,
                borderColor: highContrast ? palette.borderStrong : palette.border,
              },
              !highContrast && !palette.isDark && shadows.soft,
            ]}
          >
            <Search size={18} color={palette.caption} strokeWidth={2} />
            <TextInput
              accessibilityLabel="Cari transaksi, pelanggan, atau SKU"
              placeholder="Cari transaksi, pelanggan, atau SKU..."
              placeholderTextColor={palette.placeholder}
              value={searchQuery}
              onChangeText={setSearchQuery}
              onSubmitEditing={() => {
                const q = searchQuery.trim();
                if (!q) return;
                Keyboard.dismiss();
                setSearchQuery("");
                navigateRootTab("spareparts", { q });
              }}
              returnKeyType="search"
              style={[styles.searchInput, { color: palette.text }]}
            />
            {searchQuery ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Hapus pencarian"
                onPress={() => setSearchQuery("")}
                style={({ pressed }) => [styles.searchClearBtn, pressed && { opacity: 0.65 }]}
              >
                <X size={16} color={palette.textSecondary} />
              </Pressable>
            ) : null}
          </View>

          {searchHits.length > 0 ? (
            <View
              style={[
                styles.suggestionsCard,
                { backgroundColor: palette.surface, borderColor: palette.borderStrong },
                !highContrast && !palette.isDark && shadows.card,
              ]}
            >
              {searchHits.map((hit, idx) => (
                <Pressable
                  key={hit.key}
                  accessibilityRole="button"
                  onPress={() => {
                    Keyboard.dismiss();
                    setSearchQuery("");
                    hit.onPress();
                  }}
                  style={({ pressed }) => [
                    styles.suggestionRow,
                    idx < searchHits.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
                    pressed && { backgroundColor: palette.raised },
                  ]}
                >
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={[styles.rowTitle, { color: palette.text }]} numberOfLines={1}>
                      {hit.title}
                    </Text>
                    <Text style={[styles.rowSub, { color: palette.caption }]} numberOfLines={1}>
                      {hit.meta}
                    </Text>
                  </View>
                  <ChevronRight size={16} color={palette.caption} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <View
          onLayout={(event) => {
            const nextW = Math.round(event.nativeEvent.layout.width);
            if (nextW > 0 && nextW !== periodTrackWidth) setPeriodTrackWidth(nextW);
          }}
          style={[styles.periodTrack, { backgroundColor: palette.segmentTrack }]}
        >
          {periodThumbWidth > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.periodThumb,
                {
                  width: periodThumbWidth,
                  backgroundColor: palette.periodActiveBg,
                  transform: [{ translateX: periodThumbX }],
                },
              ]}
            />
          ) : null}
          {(
            [
              ["today", "Hari Ini"],
              ["7d", "7H"],
              ["30d", "30H"],
            ] as const
          ).map(([key, label]) => {
            const active = periodTab === key;
            return (
              <Pressable
                key={key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  setPeriodTab(key);
                  setSelectedDayIndex(null);
                }}
                style={[
                  styles.periodSeg,
                  active && periodThumbWidth === 0 && { backgroundColor: palette.periodActiveBg },
                ]}
              >
                <Text
                  style={[
                    styles.periodSegText,
                    {
                      color: active ? palette.periodActiveText : palette.textSecondary,
                      fontFamily: active ? fonts.bold : fonts.semibold,
                      fontWeight: active ? "700" : "600",
                    },
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {summaryQuery.isLoading ? (
        <StateView kind="loading" title="Memuat ringkasan toko" message="Mengambil data omzet dan stok terbaru." />
      ) : summaryQuery.isError ? (
        <StateView
          kind="error"
          title="Ringkasan toko belum bisa dimuat"
          message={errorMessage(summaryQuery.error)}
          actionLabel="Coba lagi"
          onAction={() => void summaryQuery.refetch()}
        />
      ) : (
        <>
          <AnimatedReveal delay={30} distance={10}>
            <Card tone="teal" style={styles.heroCard}>
              <View style={styles.heroTopRow}>
                <Text style={[styles.heroLabel, { color: palette.darkCaption }]}>{heroHeading}</Text>
                {trendBadge ? (
                  <View style={styles.trendPill}>
                    <Text style={[styles.trendPillText, { color: "#F7BA72" }]}>{trendBadge}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.heroAmount, { color: palette.darkText }]}>{formatRupiah(heroSales)}</Text>
              <Text style={[styles.heroSub, { color: palette.darkCaption }]}>
                Laba {formatRupiah(heroProfit)} · {heroTransactions} trx
              </Text>
              <View style={styles.heroSplitWrap}>
                <ProportionalSplitBar
                  leftLabel="Jasa servis"
                  leftValue={heroServices}
                  rightLabel="Sparepart"
                  rightValue={heroParts}
                />
              </View>
            </Card>
          </AnimatedReveal>

          {hasAnyPaidSales ? (
            <AnimatedReveal delay={70} distance={10}>
              <Card>
                <DailyPulseChart
                  title="Daily Pulse"
                  subtitle={pulseSeries.subtitle}
                  data={pulseSeries.points}
                  selectedIndex={activeDayIndex}
                  onSelectIndex={setSelectedDayIndex}
                  animationKey={periodTab}
                />
              </Card>
            </AnimatedReveal>
          ) : (
            <StateView
              kind="empty"
              title="Belum ada transaksi di periode ini"
              message="Catat servis pertama lewat Kasir untuk memantau omzet harian dan stok terpakai."
              actionLabel="Buka kasir servis"
              onAction={() => router.push(route("cashier"))}
            />
          )}

          <AnimatedReveal delay={100} distance={10}>
            <Card>
              <Text style={[styles.cardHeading, { color: palette.text }]}>Kesehatan stok</Text>
              <StockHealthBar
                safe={inventoryStats.safe}
                low={inventoryStats.low}
                out={inventoryStats.out}
                onSelectStatus={(picked) => navigateRootTab("spareparts", { status: picked })}
              />
            </Card>
          </AnimatedReveal>

          {recentTx.length > 0 ? (
            <AnimatedReveal delay={130} distance={10}>
              <Card>
                <SectionTitle
                  title="Transaksi terbaru"
                  action="Lihat semua"
                  onAction={() => navigateRootTab("transactions")}
                />
                {recentTx.map((item, idx) => (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    onPress={() => router.push(route("transaction-detail", { id: item.id }))}
                    style={({ pressed }) => [
                      styles.txRow,
                      idx < recentTx.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
                      pressed && { opacity: 0.72 },
                    ]}
                  >
                    <View style={[styles.txIconTile, { backgroundColor: palette.raised }]}>
                      <Smartphone size={18} color={palette.textSecondary} strokeWidth={2} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={[styles.rowTitle, { color: palette.text }]} numberOfLines={1}>
                        {transactionHeadline(item)}
                      </Text>
                      <Text style={[styles.rowSub, { color: palette.caption }]} numberOfLines={1}>
                        <Text style={styles.monoCode}>{item.invoice_no}</Text> · {formatTimeOnly(item.created_at)}
                      </Text>
                    </View>
                    <View style={styles.txRight}>
                      <Text style={[styles.txAmount, { color: palette.text }]}>{formatRupiah(item.total)}</Text>
                      <Chip
                        label={statusLabel(item.status)}
                        tone={item.status === "paid" ? "success" : item.status === "cancelled" ? "danger" : "warning"}
                        small
                      />
                    </View>
                  </Pressable>
                ))}
              </Card>
            </AnimatedReveal>
          ) : null}
        </>
      )}

      <Modal
        visible={alertsOpen}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setAlertsOpen(false)}
      >
        <Pressable accessible={false} onPress={() => setAlertsOpen(false)} style={styles.sheetBackdrop}>
          <SheetEnterView distance={20}>
            <Pressable
              accessible={false}
              onPress={() => undefined}
              style={[styles.sheetCard, { backgroundColor: palette.surface, borderColor: palette.borderStrong }]}
            >
              <View style={styles.sheetHead}>
                <Text style={[styles.sheetTitle, { color: palette.text }]}>Pengingat toko</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Tutup pengingat" onPress={() => setAlertsOpen(false)} style={styles.iconHit}>
                  <X size={20} color={palette.textSecondary} />
                </Pressable>
              </View>

              {!offline.isOnline ? (
                <Callout
                  title="Perangkat sedang offline"
                  message="Data terakhir tetap bisa dibaca dari cache lokal. Transaksi baru akan masuk antrean offline."
                  tone="danger"
                />
              ) : null}

              {offline.queue.length > 0 ? (
                <Callout
                  title={`${offline.queue.length} transaksi offline menunggu`}
                  message="Buka antrean offline untuk mengirim transaksi saat koneksi aktif."
                  tone="warning"
                />
              ) : null}

              {!lowStockReminderEnabled ? (
                <BodyText muted>Peringatan stok minim sedang dinonaktifkan di Informasi toko.</BodyText>
              ) : lowStockItems.length === 0 ? (
                <BodyText muted>Semua sparepart berada di batas stok aman.</BodyText>
              ) : (
                <View style={styles.alertList}>
                  {lowStockItems.slice(0, 6).map((part, idx) => (
                    <Pressable
                      key={part.id}
                      accessibilityRole="button"
                      onPress={() => {
                        setAlertsOpen(false);
                        router.push(route("stock-card", { id: part.id }));
                      }}
                      style={({ pressed }) => [
                        styles.alertItemRow,
                        idx < Math.min(lowStockItems.length, 6) - 1 && {
                          borderBottomWidth: 1,
                          borderBottomColor: palette.raised,
                        },
                        pressed && { opacity: 0.72 },
                      ]}
                    >
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <Text style={[styles.rowTitle, { color: palette.text }]} numberOfLines={1}>
                          {part.name}
                        </Text>
                        <Text style={[styles.rowSub, { color: palette.caption }]}>
                          <Text style={styles.monoCode}>{part.sku}</Text> · Sisa {part.stockQty} unit
                        </Text>
                      </View>
                      <Chip
                        label={part.stockStatus === "habis" ? "Habis" : "Menipis"}
                        tone={part.stockStatus === "habis" ? "danger" : "warning"}
                        small
                      />
                    </Pressable>
                  ))}
                </View>
              )}

              <View style={styles.sheetActions}>
                {lowStockItems.length > 0 ? (
                  <Button
                    label="Lihat semua stok minim"
                    fullWidth
                    pill
                    onPress={() => {
                      setAlertsOpen(false);
                      navigateRootTab("spareparts", { status: "Menipis" });
                    }}
                  />
                ) : null}
                {!offline.isOnline || offline.queue.length > 0 ? (
                  <Button
                    label="Buka antrean offline"
                    variant="secondary"
                    fullWidth
                    pill
                    onPress={() => {
                      setAlertsOpen(false);
                      router.push(route("offline-queue"));
                    }}
                  />
                ) : null}
              </View>
            </Pressable>
          </SheetEnterView>
        </Pressable>
      </Modal>
    </AppShell>
  );
}

const FOLDER_PAGE_SIZE = 16;
const SWIPE_ACTION_WIDTH = 136;

type SortMode = "name" | "stock_asc" | "stock_desc" | "price_desc";

const SORT_LABELS: Record<SortMode, string> = {
  name: "Nama A-Z",
  stock_asc: "Stok terendah",
  stock_desc: "Stok terbanyak",
  price_desc: "Harga tertinggi",
};

const FolderChevron = memo(function FolderChevron({ open, color }: { open: boolean; color: string }) {
  const reduced = useReducedMotion();
  const [rot] = useState(() => new Animated.Value(open ? 1 : 0));

  useEffect(() => {
    if (reduced) {
      rot.setValue(open ? 1 : 0);
      return;
    }
    const anim = Animated.timing(rot, {
      toValue: open ? 1 : 0,
      duration: 180,
      easing: PRECISION_EASE,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [open, reduced, rot]);

  const rotate = rot.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "180deg"],
  });

  return (
    <Animated.View style={{ transform: [{ rotate }] }}>
      <ChevronDown size={18} color={color} />
    </Animated.View>
  );
});

const SwipeablePartRow = memo(function SwipeablePartRow({
  part,
  isLast,
  bulkMode,
  selected,
  isSwipedOpen,
  onSwipeOpen,
  onSwipeClose,
  onPress,
  onLongPress,
  onEdit,
  onDelete,
}: {
  part: SparepartDto;
  isLast: boolean;
  bulkMode: boolean;
  selected: boolean;
  isSwipedOpen: boolean;
  onSwipeOpen: () => void;
  onSwipeClose: () => void;
  onPress: () => void;
  onLongPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const palette = useThemeColors();
  const rootTabs = useRootTabs();
  const [translateX] = useState(() => new Animated.Value(0));
  const [dragging, setDragging] = useState(false);
  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (!rootTabs.inHost) return;
    const lockKey = `swipe-row-${part.id}`;
    rootTabs.setSwipeLocked(lockKey, dragging || isSwipedOpen);
    return () => rootTabs.setSwipeLocked(lockKey, false);
  }, [dragging, isSwipedOpen, part.id, rootTabs]);

  useEffect(() => {
    const targetOpen = !bulkMode && isSwipedOpen;
    if (prevOpenRef.current === targetOpen) return;
    prevOpenRef.current = targetOpen;
    const target = targetOpen ? -SWIPE_ACTION_WIDTH : 0;
    Animated.spring(translateX, {
      toValue: target,
      useNativeDriver: true,
      damping: 22,
      stiffness: 280,
      mass: 0.8,
    }).start();
  }, [bulkMode, isSwipedOpen, translateX]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          !bulkMode && Math.abs(gesture.dx) > 10 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.35,
        onMoveShouldSetPanResponderCapture: (_evt, gesture) =>
          !bulkMode && Math.abs(gesture.dx) > 12 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          setDragging(true);
        },
        onPanResponderMove: (_evt, gesture) => {
          const base = isSwipedOpen ? -SWIPE_ACTION_WIDTH : 0;
          const clamped = Math.max(-SWIPE_ACTION_WIDTH, Math.min(0, base + gesture.dx));
          translateX.setValue(clamped);
        },
        onPanResponderRelease: (_evt, gesture) => {
          setDragging(false);
          const base = isSwipedOpen ? -SWIPE_ACTION_WIDTH : 0;
          const finalX = base + gesture.dx;
          if (finalX < -SWIPE_ACTION_WIDTH * 0.42 || gesture.vx < -0.35) {
            onSwipeOpen();
            Animated.spring(translateX, {
              toValue: -SWIPE_ACTION_WIDTH,
              useNativeDriver: true,
              damping: 22,
              stiffness: 280,
              mass: 0.8,
            }).start();
          } else {
            onSwipeClose();
            Animated.spring(translateX, {
              toValue: 0,
              useNativeDriver: true,
              damping: 22,
              stiffness: 280,
              mass: 0.8,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          setDragging(false);
          onSwipeClose();
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
            damping: 22,
            stiffness: 280,
            mass: 0.8,
          }).start();
        },
      }),
    [bulkMode, isSwipedOpen, onSwipeClose, onSwipeOpen, translateX],
  );

  const statusTone = part.stockStatus === "habis" ? "danger" : part.stockStatus === "menipis" ? "warning" : "success";
  const statusDot =
    part.stockStatus === "habis"
      ? palette.danger
      : part.stockStatus === "menipis"
        ? palette.warning
        : palette.success;
  const brandsMeta = part.phoneBrands ? part.phoneBrands.replaceAll(" / ", ", ") : "";
  const showBackActions = !bulkMode && (dragging || isSwipedOpen);

  return (
    <View
      style={[
        styles.swipeContainer,
        !isLast && { borderBottomWidth: 1, borderBottomColor: palette.raised },
      ]}
    >
      {showBackActions ? (
        <View style={styles.swipeActionsBack}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Edit ${part.name}`}
            onPress={() => {
              onSwipeClose();
              onEdit();
            }}
            style={[styles.swipeEditTile, { backgroundColor: palette.raised }]}
          >
            <Pencil size={17} color={palette.text} strokeWidth={2} />
            <Text style={[styles.swipeEditLabel, { color: palette.text }]}>Edit</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Hapus ${part.name}`}
            onPress={() => {
              onSwipeClose();
              onDelete();
            }}
            style={[styles.swipeDeleteTile, { backgroundColor: palette.dangerSolid }]}
          >
            <Trash2 size={17} color="#FFFFFF" strokeWidth={2} />
            <Text style={styles.swipeDeleteLabel}>Hapus</Text>
          </Pressable>
        </View>
      ) : null}

      <Animated.View
        {...panResponder.panHandlers}
        style={[
          styles.swipeFront,
          {
            backgroundColor: selected ? palette.tealSoft : palette.surface,
            transform: [{ translateX }],
          },
        ]}
      >
        <Pressable
          accessibilityRole={bulkMode ? "checkbox" : "button"}
          accessibilityState={bulkMode ? { checked: selected } : undefined}
          onPress={() => {
            if (isSwipedOpen) {
              onSwipeClose();
              return;
            }
            onPress();
          }}
          onLongPress={onLongPress}
          delayLongPress={280}
          style={({ pressed }) => [styles.partRowPress, pressed && { opacity: 0.76 }]}
        >
          {bulkMode ? (
            <View
              style={[
                styles.bulkCircle,
                {
                  borderColor: selected ? palette.primary : palette.borderStrong,
                  backgroundColor: selected ? palette.primary : palette.surface,
                },
              ]}
            >
              {selected ? <Check size={14} color={palette.onPrimary} strokeWidth={2.8} /> : null}
            </View>
          ) : null}

          <View style={styles.partRowMain}>
            <Text style={[styles.partRowTitle, { color: palette.text }]} numberOfLines={2}>
              {part.name}
            </Text>
            <Text style={[styles.partRowMeta, { color: palette.textSecondary }]} numberOfLines={1}>
              <Text style={styles.monoCode}>{part.sku}</Text>
              {brandsMeta ? ` · ${brandsMeta}` : ""}
            </Text>
            <View style={styles.partRowFoot}>
              <View style={styles.partRowBadges}>
                <Chip label={statusLabel(part.stockStatus)} tone={statusTone} dotColor={statusDot} small />
                <View style={[styles.stockTag, { backgroundColor: palette.raised }]}>
                  <Text style={[styles.stockTagText, { color: palette.textSecondary }]}>Stok {part.stockQty}</Text>
                </View>
              </View>
              <Text
                style={[
                  styles.partRowPrice,
                  { color: part.sellPriceMissing ? palette.caption : palette.text },
                ]}
              >
                {part.sellPriceMissing ? "Harga belum diisi" : formatRupiah(part.sellPrice)}
              </Text>
            </View>
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
});

export function SparepartsScreen({
  initialQuery = "",
  initialCategory = "",
  initialStatus = "",
}: {
  initialQuery?: string;
  initialCategory?: string;
  initialStatus?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const { highContrast } = useAccessibility();
  const rootTabs = useRootTabs();

  const [query, setQuery] = useState(initialQuery);
  const deferredQuery = useDeferredValue(query);
  const [category, setCategory] = useState(initialCategory || "Semua kategori");
  const [brand, setBrand] = useState("Semua merek");
  const [status, setStatus] = useState(
    ["Aman", "Menipis", "Habis"].includes(initialStatus) ? initialStatus : "Semua",
  );
  const [sortMode, setSortMode] = useState<SortMode>("name");
  const [customFolders, setCustomFolders] = useState<string[]>([]);
  const [toggledFolders, setToggledFolders] = useState<Record<string, boolean>>({});
  const [folderLimits, setFolderLimits] = useState<Record<string, number>>({});
  const [folderModal, setFolderModal] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [swipedPartId, setSwipedPartId] = useState<string | null>(null);
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deletingBulk, setDeletingBulk] = useState(false);

  useEffect(() => {
    if (!rootTabs.inHost) return;
    rootTabs.setSwipeLocked("stok-bulk-or-modal", bulkMode || menuOpen || folderModal);
    return () => rootTabs.setSwipeLocked("stok-bulk-or-modal", false);
  }, [bulkMode, folderModal, menuOpen, rootTabs]);

  const listQuery = useSpareparts();
  const allParts = useMemo(() => listQuery.data?.data ?? [], [listQuery.data]);

  const allCategories = useMemo(
    () =>
      [...new Set([...allParts.map((part) => part.category), ...customFolders])].sort((a, b) =>
        a.localeCompare(b, "id"),
      ),
    [allParts, customFolders],
  );

  const counts = useMemo(() => {
    let safe = 0;
    let low = 0;
    let out = 0;
    for (const part of allParts) {
      if (part.stockStatus === "habis") out += 1;
      else if (part.stockStatus === "menipis") low += 1;
      else safe += 1;
    }
    return { all: allParts.length, safe, low, out };
  }, [allParts]);

  const shouldAutoExpand = Boolean(
    deferredQuery.trim() ||
      category !== "Semua kategori" ||
      brand !== "Semua merek" ||
      status === "Menipis" ||
      status === "Habis",
  );

  const shown = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const filtered = allParts.filter((part) => {
      const text = `${part.name} ${part.sku} ${part.supplierCode} ${part.category} ${part.phoneBrands} ${part.partBrand}`.toLowerCase();
      const matchQuery = !q || text.includes(q);
      const matchCategory = category === "Semua kategori" || part.category === category;
      const matchBrand = brand === "Semua merek" || part.phoneBrands.toLowerCase().includes(brand.toLowerCase());
      const matchStatus =
        status === "Semua" ||
        (status === "Aman" && part.stockStatus === "aman") ||
        (status === "Menipis" && part.stockStatus === "menipis") ||
        (status === "Habis" && part.stockStatus === "habis");
      return matchQuery && matchCategory && matchBrand && matchStatus;
    });
    return [...filtered].sort((a, b) => {
      if (sortMode === "stock_asc") return a.stockQty - b.stockQty || a.name.localeCompare(b.name, "id");
      if (sortMode === "stock_desc") return b.stockQty - a.stockQty || a.name.localeCompare(b.name, "id");
      if (sortMode === "price_desc") return b.sellPrice - a.sellPrice || a.name.localeCompare(b.name, "id");
      return a.name.localeCompare(b.name, "id");
    });
  }, [allParts, deferredQuery, category, brand, status, sortMode]);

  const grouped = useMemo(() => {
    const byCategory = new Map<string, SparepartDto[]>();
    for (const part of shown) {
      const list = byCategory.get(part.category);
      if (list) list.push(part);
      else byCategory.set(part.category, [part]);
    }
    return allCategories
      .map((name) => {
        const items = byCategory.get(name) ?? [];
        const unitCount = items.reduce((total, item) => total + item.stockQty, 0);
        const lowCount = items.filter((item) => item.stockStatus === "menipis").length;
        const outCount = items.filter((item) => item.stockStatus === "habis").length;
        return { name, items, unitCount, lowCount, outCount };
      })
      .filter(
        (group) =>
          group.items.length > 0 ||
          (!deferredQuery && category === "Semua kategori" && customFolders.includes(group.name)),
      );
  }, [allCategories, shown, deferredQuery, category, customFolders]);

  // Keep category folders collapsed on initial mount so opening Stok stays instantaneous;
  // auto-expand only when the user searches or filters by category/brand/status.
  function isFolderOpen(name: string) {
    if (name in toggledFolders) return toggledFolders[name];
    return shouldAutoExpand;
  }

  function toggleFolder(name: string) {
    const currentOpen = isFolderOpen(name);
    setToggledFolders((prev) => ({ ...prev, [name]: !currentOpen }));
  }

  function showMoreInFolder(name: string) {
    setFolderLimits((prev) => ({ ...prev, [name]: (prev[name] ?? FOLDER_PAGE_SIZE) + 20 }));
  }

  function cycleSortMode() {
    const order: SortMode[] = ["name", "stock_asc", "stock_desc", "price_desc"];
    const next = order[(order.indexOf(sortMode) + 1) % order.length];
    setSortMode(next);
  }

  function enterBulkMode(initialId?: string) {
    setSwipedPartId(null);
    setBulkMode(true);
    setSelectedIds(initialId ? [initialId] : []);
  }

  function exitBulkMode() {
    setBulkMode(false);
    setSelectedIds([]);
  }

  function toggleSelectPart(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function confirmDeleteSingle(part: SparepartDto) {
    Alert.alert(
      "Hapus sparepart?",
      `${part.name} (${part.sku}) akan dihapus dari daftar aktif. Jika pernah dipakai di transaksi, data diarsipkan agar laporan dan nota lama tetap utuh.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: async () => {
            try {
              await logixApi.deleteSparepart(part.id);
              await Promise.all([
                queryClient.invalidateQueries({ queryKey: ["spareparts"] }),
                queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
                queryClient.invalidateQueries({ queryKey: ["reports"] }),
              ]);
            } catch (error) {
              Alert.alert("Gagal menghapus sparepart", errorMessage(error));
            }
          },
        },
      ],
    );
  }

  function confirmBulkDelete() {
    if (!selectedIds.length || deletingBulk) return;
    Alert.alert(
      `Hapus ${selectedIds.length} sparepart?`,
      "Barang terpilih akan dihapus dari daftar aktif. Barang yang pernah masuk transaksi otomatis diarsipkan agar laporan laba dan nota lama tetap utuh.",
      [
        { text: "Batal", style: "cancel" },
        {
          text: `Hapus (${selectedIds.length})`,
          style: "destructive",
          onPress: async () => {
            setDeletingBulk(true);
            try {
              await Promise.all(selectedIds.map((id) => logixApi.deleteSparepart(id)));
              await Promise.all([
                queryClient.invalidateQueries({ queryKey: ["spareparts"] }),
                queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
                queryClient.invalidateQueries({ queryKey: ["reports"] }),
              ]);
              exitBulkMode();
            } catch (error) {
              Alert.alert("Sebagian barang gagal dihapus", errorMessage(error));
            } finally {
              setDeletingBulk(false);
            }
          },
        },
      ],
    );
  }

  const allShownIds = useMemo(() => shown.map((p) => p.id), [shown]);
  const allShownSelected = allShownIds.length > 0 && selectedIds.length === allShownIds.length;

  const headerLeft = bulkMode ? (
    <View style={styles.bulkHeadLeft}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Batalkan mode pilih"
        onPress={exitBulkMode}
        style={styles.iconHit}
      >
        <X size={22} color={palette.text} strokeWidth={2.2} />
      </Pressable>
      <Text style={[styles.bulkHeadTitle, { color: palette.text }]}>{selectedIds.length} dipilih</Text>
    </View>
  ) : undefined;

  const headerRight = bulkMode ? (
    <Pressable
      accessibilityRole="button"
      onPress={() => setSelectedIds(allShownSelected ? [] : allShownIds)}
      style={styles.selectAllHit}
    >
      <Text style={[styles.selectAllText, { color: palette.primary }]}>
        {allShownSelected ? "Batal semua" : "Pilih semua"}
      </Text>
    </Pressable>
  ) : (
    <>
      <Button
        label="Tambah"
        icon={Plus}
        compact
        pill
        onPress={() => router.push(route("part-form"))}
      />
      <ScalePressable
        scaleTo={0.92}
        accessibilityRole="button"
        accessibilityLabel="Menu lainnya untuk stok"
        onPress={() => setMenuOpen(true)}
        style={[
          styles.overflowBtn,
          { backgroundColor: palette.elevated, borderColor: palette.border },
        ]}
      >
        <Ellipsis size={20} color={palette.text} strokeWidth={2.2} />
      </ScalePressable>
    </>
  );

  const bulkBottomBar = bulkMode ? (
    <>
      <Pressable accessibilityRole="button" onPress={exitBulkMode} style={styles.bulkCancelHit}>
        <Text style={[styles.bulkCancelText, { color: palette.text }]}>Batal</Text>
      </Pressable>
      <Button
        label={`Hapus (${selectedIds.length})`}
        icon={Trash2}
        variant="dangerSolid"
        compact
        pill
        loading={deletingBulk}
        disabled={selectedIds.length === 0}
        onPress={confirmBulkDelete}
      />
    </>
  ) : undefined;

  return (
    <AppShell
      screen="spareparts"
      title="Stok sparepart"
      headerLeft={headerLeft}
      headerRight={headerRight}
      bottomBarOverride={bulkBottomBar}
      refreshing={listQuery.isRefetching}
      onRefresh={() => void listQuery.refetch()}
    >
      {listQuery.isLoading ? (
        <StateView kind="loading" title="Memuat daftar sparepart" message="Mengambil stok terbaru dari server." />
      ) : listQuery.isError ? (
        <StateView
          kind="error"
          title="Daftar sparepart gagal dimuat"
          message={errorMessage(listQuery.error)}
          actionLabel="Muat ulang"
          onAction={() => void listQuery.refetch()}
        />
      ) : (
        <>
          <View
            style={[
              styles.searchPill,
              {
                backgroundColor: palette.elevated,
                borderColor: highContrast ? palette.borderStrong : palette.border,
              },
              !highContrast && !palette.isDark && shadows.soft,
            ]}
          >
            <Search size={18} color={palette.caption} strokeWidth={2} />
            <TextInput
              accessibilityLabel="Cari sparepart atau SKU"
              placeholder="Cari sparepart atau SKU..."
              placeholderTextColor={palette.placeholder}
              value={query}
              onChangeText={setQuery}
              returnKeyType="search"
              style={[styles.searchInput, { color: palette.text }]}
            />
            {query ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Hapus pencarian"
                onPress={() => setQuery("")}
                style={styles.searchClearBtn}
              >
                <X size={16} color={palette.textSecondary} />
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Urutkan: ${SORT_LABELS[sortMode]}`}
                onPress={cycleSortMode}
                style={styles.searchClearBtn}
              >
                <SlidersHorizontal
                  size={17}
                  color={sortMode !== "name" ? palette.primary : palette.textSecondary}
                  strokeWidth={2}
                />
              </Pressable>
            )}
          </View>

          <View style={styles.compactFiltersRow}>
            <Dropdown
              label="Kategori"
              value={category}
              options={["Semua kategori", ...allCategories]}
              onSelect={setCategory}
              compact
              active={category !== "Semua kategori"}
            />
            <Dropdown
              label="Merek HP"
              value={brand}
              options={["Semua merek", ...PHONE_BRANDS]}
              onSelect={setBrand}
              compact
              active={brand !== "Semua merek"}
            />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onScrollBeginDrag={() => rootTabs.setSwipeLocked("stok-chips", true)}
            onScrollEndDrag={() => rootTabs.setSwipeLocked("stok-chips", false)}
            onMomentumScrollEnd={() => rootTabs.setSwipeLocked("stok-chips", false)}
            onTouchStart={() => rootTabs.setSwipeLocked("stok-chips", true)}
            onTouchEnd={() => rootTabs.setSwipeLocked("stok-chips", false)}
            onTouchCancel={() => rootTabs.setSwipeLocked("stok-chips", false)}
            contentContainerStyle={styles.statusChipRow}
          >
            <Chip
              label={`Semua ${counts.all}`}
              selected={status === "Semua"}
              onPress={() => setStatus("Semua")}
            />
            <Chip
              label={`Aman ${counts.safe}`}
              selected={status === "Aman"}
              dotColor={palette.success}
              onPress={() => setStatus("Aman")}
            />
            <Chip
              label={`Menipis ${counts.low}`}
              selected={status === "Menipis"}
              dotColor={palette.copper}
              onPress={() => setStatus("Menipis")}
            />
            <Chip
              label={`Habis ${counts.out}`}
              selected={status === "Habis"}
              dotColor={palette.danger}
              onPress={() => setStatus("Habis")}
            />
          </ScrollView>

          {category !== "Semua kategori" || brand !== "Semua merek" || status !== "Semua" || sortMode !== "name" ? (
            <View style={styles.sortMetaRow}>
              <Text style={[styles.rowSub, { color: palette.textSecondary }]} numberOfLines={1}>
                {[
                  `Menampilkan ${shown.length} barang`,
                  sortMode !== "name" ? SORT_LABELS[sortMode] : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => {
                  setCategory("Semua kategori");
                  setBrand("Semua merek");
                  setStatus("Semua");
                  setSortMode("name");
                }}
                style={({ pressed }) => [pressed && { opacity: 0.65 }]}
              >
                <Text style={[styles.resetLink, { color: palette.primary }]}>Reset filter</Text>
              </Pressable>
            </View>
          ) : null}

          {shown.length === 0 ? (
            <StateView
              kind="empty"
              title={allParts.length === 0 ? "Belum ada sparepart terdaftar" : "Tidak ada sparepart yang cocok"}
              message={
                allParts.length === 0
                  ? "Tambahkan sparepart pertama atau impor dari file CSV/Excel."
                  : "Ubah kata kunci pencarian atau reset filter aktif."
              }
              actionLabel={allParts.length === 0 ? "Tambah sparepart" : "Reset filter"}
              onAction={() => {
                if (allParts.length === 0) router.push(route("part-form"));
                else {
                  setQuery("");
                  setCategory("Semua kategori");
                  setBrand("Semua merek");
                  setStatus("Semua");
                }
              }}
            />
          ) : (
            <View style={styles.foldersStack}>
              {grouped.map(({ name, items, unitCount, lowCount, outCount }) => {
                const isOpen = isFolderOpen(name);
                const visibleLimit = folderLimits[name] ?? FOLDER_PAGE_SIZE;
                const visibleItems = isOpen ? items.slice(0, visibleLimit) : [];
                const remaining = items.length - visibleItems.length;
                const visual = categoryVisual(name, palette.isDark);
                const CatIcon = visual.icon;

                let statusSummaryLabel = "Aman";
                let statusSummaryTone: "success" | "warning" | "danger" = "success";
                if (outCount > 0 && lowCount > 0) {
                  statusSummaryLabel = `${outCount} habis · ${lowCount} menipis`;
                  statusSummaryTone = "danger";
                } else if (outCount > 0) {
                  statusSummaryLabel = `${outCount} habis`;
                  statusSummaryTone = "danger";
                } else if (lowCount > 0) {
                  statusSummaryLabel = `${lowCount} menipis`;
                  statusSummaryTone = "warning";
                }

                return (
                  <View
                    key={name}
                    style={[
                      styles.folderCard,
                      {
                        backgroundColor: palette.surface,
                        borderColor: highContrast ? palette.borderStrong : palette.border,
                      },
                      !highContrast && !palette.isDark && shadows.card,
                    ]}
                  >
                    <TouchableOpacity
                      activeOpacity={0.78}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: isOpen }}
                      onPress={() => toggleFolder(name)}
                      style={styles.folderHead}
                    >
                      <View style={[styles.catTile, { backgroundColor: visual.bg }]}>
                        <CatIcon size={19} color={visual.fg} strokeWidth={2} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <Text style={[styles.folderName, { color: palette.text }]} numberOfLines={1}>
                          {name}
                        </Text>
                        <Text style={[styles.folderMeta, { color: palette.textSecondary }]} numberOfLines={1}>
                          {items.length} SKU · {unitCount} unit
                        </Text>
                      </View>
                      <Chip label={statusSummaryLabel} tone={statusSummaryTone} small />
                      <FolderChevron open={isOpen} color={palette.textSecondary} />
                    </TouchableOpacity>

                    {isOpen ? (
                      <AnimatedReveal distance={6} duration={160} style={[styles.folderItemsWrap, { borderTopColor: palette.raised }]}>
                        {visibleItems.length > 0 ? (
                          <>
                            {visibleItems.map((part, idx) => (
                              <SwipeablePartRow
                                key={part.id}
                                part={part}
                                isLast={idx === visibleItems.length - 1 && remaining <= 0}
                                bulkMode={bulkMode}
                                selected={selectedIds.includes(part.id)}
                                isSwipedOpen={swipedPartId === part.id}
                                onSwipeOpen={() => setSwipedPartId(part.id)}
                                onSwipeClose={() => setSwipedPartId((curr) => (curr === part.id ? null : curr))}
                                onPress={() => {
                                  if (bulkMode) toggleSelectPart(part.id);
                                  else router.push(route("stock-card", { id: part.id }));
                                }}
                                onLongPress={() => {
                                  if (!bulkMode) enterBulkMode(part.id);
                                  else toggleSelectPart(part.id);
                                }}
                                onEdit={() => router.push(route("part-form", { id: part.id }))}
                                onDelete={() => confirmDeleteSingle(part)}
                              />
                            ))}
                            {remaining > 0 ? (
                              <View style={styles.showMoreWrap}>
                                <Button
                                  label={`Tampilkan ${Math.min(remaining, 20)} lagi (${remaining} tersisa)`}
                                  variant="ghost"
                                  compact
                                  fullWidth
                                  onPress={() => showMoreInFolder(name)}
                                />
                              </View>
                            ) : null}
                          </>
                        ) : (
                          <Text style={[styles.emptyFolderText, { color: palette.caption }]}>
                            Folder kosong. Tambahkan barang ke kategori ini lewat tombol Tambah.
                          </Text>
                        )}
                      </AnimatedReveal>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}

          <Modal
            visible={menuOpen}
            transparent
            statusBarTranslucent
            animationType="fade"
            onRequestClose={() => setMenuOpen(false)}
          >
            <Pressable accessible={false} onPress={() => setMenuOpen(false)} style={styles.sheetBackdrop}>
              <SheetEnterView distance={20}>
                <Pressable
                  accessible={false}
                  onPress={() => undefined}
                  style={[styles.sheetCard, { backgroundColor: palette.surface, borderColor: palette.borderStrong }]}
                >
                  <View style={styles.sheetHead}>
                    <Text style={[styles.sheetTitle, { color: palette.text }]}>Aksi stok</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel="Tutup menu" onPress={() => setMenuOpen(false)} style={styles.iconHit}>
                      <X size={20} color={palette.textSecondary} />
                    </Pressable>
                  </View>

                  {[
                    {
                      label: "Stok masuk",
                      icon: ArrowDownLeft,
                      color: palette.primary,
                      onPress: () => router.push(route("stock-in")),
                    },
                    {
                      label: "Stok keluar",
                      icon: ArrowUpRight,
                      color: palette.warning,
                      onPress: () => router.push(route("stock-out")),
                    },
                    {
                      label: "Impor CSV/Excel",
                      icon: FileSpreadsheet,
                      color: palette.primary,
                      onPress: () => router.push(route("spareparts-import")),
                    },
                    {
                      label: "Cocokkan tipe HP",
                      icon: Link2,
                      color: palette.primary,
                      onPress: () => router.push(route("compatibility-extract")),
                    },
                    {
                      label: "Folder kategori baru",
                      icon: FolderPlus,
                      color: palette.primary,
                      onPress: () => setFolderModal(true),
                    },
                    {
                      label: "Pilih untuk hapus",
                      icon: Trash2,
                      color: palette.danger,
                      onPress: () => enterBulkMode(),
                    },
                  ].map((item, idx, arr) => {
                    const MenuIcon = item.icon;
                    return (
                      <Pressable
                        key={item.label}
                        accessibilityRole="button"
                        onPress={() => {
                          setMenuOpen(false);
                          item.onPress();
                        }}
                        style={({ pressed }) => [
                          styles.menuRow,
                          idx < arr.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
                          pressed && { opacity: 0.7 },
                        ]}
                      >
                        <MenuIcon size={18} color={item.color} strokeWidth={2} />
                        <Text style={[styles.menuRowText, { color: item.color === palette.danger ? palette.danger : palette.text }]}>
                          {item.label}
                        </Text>
                        <ChevronRight size={17} color={palette.caption} />
                      </Pressable>
                    );
                  })}
                </Pressable>
              </SheetEnterView>
            </Pressable>
          </Modal>

          <EntryModal
            visible={folderModal}
            title="Buat kategori baru"
            label="Nama kategori"
            placeholder="Contoh: IC Power"
            onClose={() => setFolderModal(false)}
            onSave={(value) => {
              if (allCategories.some((item) => item.toLowerCase() === value.toLowerCase())) {
                Alert.alert("Kategori sudah ada", "Gunakan nama kategori lain.");
                return;
              }
              setCustomFolders((current) => [...current, value]);
              setFolderModal(false);
            }}
          />
        </>
      )}
    </AppShell>
  );
}

export function PartFormScreen({ partId }: { partId?: string }) {
  const editing = Boolean(partId);
  const existingQuery = useSparepart(partId);
  const existing = existingQuery.data;

  if (editing && existingQuery.isLoading) {
    return (
      <AppShell screen="part-form" title="Edit sparepart">
        <StateView kind="loading" title="Memuat detail sparepart" />
      </AppShell>
    );
  }

  return <PartFormBody key={existing?.id ?? "new"} partId={partId} existing={existing} />;
}

function PartFormBody({ partId, existing }: { partId?: string; existing?: SparepartDto }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const { data: session } = authClient.useSession();
  const settingsQuery = useShopSettings();
  const defaultShop = settingsQuery.data?.shop_name || session?.user.name || "";
  const editing = Boolean(partId);

  const [shop, setShop] = useState(existing?.shop ?? defaultShop);
  const [name, setName] = useState(existing?.name ?? "");
  const [sku, setSku] = useState(existing?.sku ?? "");
  const [category, setCategory] = useState<string>(existing?.category ?? "LCD");
  const [brands, setBrands] = useState<string[]>(() =>
    existing?.phoneBrands
      ? existing.phoneBrands
          .split(/[/|,]/)
          .map((item) => item.trim())
          .filter(Boolean)
      : [],
  );
  const [partBrand, setPartBrand] = useState(existing?.partBrand ?? "");
  const [rack, setRack] = useState(existing?.shelfLocation ?? "");
  const [cost, setCost] = useState(existing ? formatDigitsWithDots(String(existing.costPrice)) : "");
  const [sell, setSell] = useState(existing && existing.sellPrice > 0 ? formatDigitsWithDots(String(existing.sellPrice)) : "");
  const [stock, setStock] = useState(String(existing?.stockQty ?? 0));
  const [lowAt, setLowAt] = useState(String(existing?.lowStockThreshold ?? 1));
  const [safeAt, setSafeAt] = useState(String(existing?.safeStockThreshold ?? 2));
  const [saving, setSaving] = useState(false);

  const skuRef = useRef<TextInputRef>(null);
  const shopRef = useRef<TextInputRef>(null);
  const rackRef = useRef<TextInputRef>(null);
  const costRef = useRef<TextInputRef>(null);
  const sellRef = useRef<TextInputRef>(null);
  const stockRef = useRef<TextInputRef>(null);
  const lowRef = useRef<TextInputRef>(null);
  const safeRef = useRef<TextInputRef>(null);

  const parsedCost = parseMoney(cost);
  const parsedSell = parseMoney(sell);
  const parsedStock = parseMoney(stock);
  const parsedLow = parseMoney(lowAt);
  const parsedSafe = parseMoney(safeAt);

  async function save() {
    if (saving) return;
    Keyboard.dismiss();
    if (!name.trim() || !sku.trim()) {
      Alert.alert("Data belum lengkap", "Isi nama barang dan SKU terlebih dulu.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        shop: shop.trim() || defaultShop || null,
        sku: sku.trim(),
        name: name.trim(),
        category: category.trim() || "Lain",
        phoneBrands: brands.join(" / ") || null,
        partBrand: partBrand.trim() || null,
        costPrice: parsedCost,
        sellPrice: parsedSell,
        stockQty: parsedStock,
        lowStockThreshold: parsedLow,
        safeStockThreshold: parsedSafe,
        shelfLocation: rack.trim() || null,
      };
      const result = editing && partId ? await logixApi.updateSparepart(partId, payload) : await logixApi.createSparepart(payload);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["spareparts"] }),
        queryClient.invalidateQueries({ queryKey: ["sparepart", result.id] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["reports"] }),
      ]);
      Alert.alert(editing ? "Sparepart diperbarui" : "Sparepart tersimpan", `${result.sku} sudah disimpan.`, [
        { text: "Buka kartu stok", onPress: () => router.replace(route("stock-card", { id: result.id })) },
      ]);
    } catch (error) {
      Alert.alert("Gagal menyimpan", errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  function deletePart() {
    if (!partId) return;
    Alert.alert(
      "Hapus sparepart?",
      `Barang ${sku} akan dihapus dari daftar aktif. Jika sudah masuk transaksi, data otomatis diarsipkan agar laporan tetap utuh.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: async () => {
            try {
              await logixApi.deleteSparepart(partId);
              await Promise.all([
                queryClient.invalidateQueries({ queryKey: ["spareparts"] }),
                queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
                queryClient.invalidateQueries({ queryKey: ["reports"] }),
              ]);
              router.replace(route("spareparts"));
            } catch (error) {
              Alert.alert("Gagal menghapus", errorMessage(error));
            }
          },
        },
      ],
    );
  }

  return (
    <AppShell
      screen="part-form"
      title={editing ? "Edit sparepart" : "Tambah sparepart"}
      stickyFooter={
        <Button
          label={editing ? "Simpan perubahan" : "Simpan barang"}
          pill
          fullWidth
          loading={saving}
          onPress={() => void save()}
        />
      }
    >
      <Card>
        <SectionTitle title="Informasi barang" />
        <Field
          label="Nama barang"
          value={name}
          onChangeText={setName}
          placeholder="Contoh: LCD Redmi Note 10 ORI Super"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => skuRef.current?.focus()}
        />
        <View style={styles.filters}>
          <Field
            inputRef={skuRef}
            label="SKU"
            value={sku}
            onChangeText={setSku}
            placeholder="SKU-076"
            autoCapitalize="characters"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => shopRef.current?.focus()}
          />
          <Field
            inputRef={shopRef}
            label="Toko / cabang"
            value={shop}
            onChangeText={setShop}
            placeholder="Nama toko"
            returnKeyType="next"
          />
        </View>
        <View style={styles.filters}>
          <Dropdown label="Kategori" value={category} options={[...DEFAULT_CATEGORIES]} onSelect={setCategory} />
          <Field
            label="Merek part"
            value={partBrand}
            onChangeText={setPartBrand}
            placeholder="ORI Super / Meetoo"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => rackRef.current?.focus()}
          />
        </View>
        <Field
          inputRef={rackRef}
          label="Lokasi rak"
          value={rack}
          onChangeText={setRack}
          placeholder="Contoh: Rak A2"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => costRef.current?.focus()}
        />
        <View style={styles.filters}>
          <Field
            inputRef={costRef}
            label="Harga modal (Rp)"
            value={cost}
            onChangeText={(v) => setCost(formatDigitsWithDots(v))}
            keyboardType="numeric"
            placeholder="0"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => sellRef.current?.focus()}
          />
          <Field
            inputRef={sellRef}
            label="Harga jual (Rp)"
            value={sell}
            onChangeText={(v) => setSell(formatDigitsWithDots(v))}
            keyboardType="numeric"
            placeholder="Belum diisi"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => stockRef.current?.focus()}
          />
        </View>
        <View style={styles.filters}>
          <Field
            inputRef={stockRef}
            label={editing ? "Stok saat ini" : "Stok awal"}
            value={stock}
            onChangeText={(v) => setStock(cleanDigits(v))}
            keyboardType="numeric"
            placeholder="0"
            returnKeyType="next"
            submitBehavior="submit"
            keyboardScrollOffset={84}
            onSubmitEditing={() => lowRef.current?.focus()}
          />
          <Field
            inputRef={lowRef}
            label="Batas menipis"
            value={lowAt}
            onChangeText={(v) => setLowAt(cleanDigits(v))}
            keyboardType="numeric"
            placeholder="1"
            returnKeyType="next"
            submitBehavior="submit"
            keyboardScrollOffset={84}
            onSubmitEditing={() => safeRef.current?.focus()}
          />
          <Field
            inputRef={safeRef}
            label="Batas aman"
            value={safeAt}
            onChangeText={(v) => setSafeAt(cleanDigits(v))}
            keyboardType="numeric"
            placeholder="2"
            returnKeyType="done"
            keyboardScrollOffset={84}
          />
        </View>

        <SectionTitle title="Merek HP kompatibel" />
        <View style={styles.wrapRow}>
          {PHONE_BRANDS.map((item) => (
            <Chip
              key={item}
              label={item}
              selected={brands.includes(item)}
              onPress={() =>
                setBrands((current) => (current.includes(item) ? current.filter((b) => b !== item) : [...current, item]))
              }
              small
            />
          ))}
        </View>

        <Callout
          title={parsedSell === 0 ? "Harga jual belum diisi" : `Perkiraan margin: ${formatRupiah(parsedSell - parsedCost)}`}
          message={
            parsedSell === 0
              ? "Lengkapi harga jual sebelum sparepart dipakai di transaksi kasir."
              : `Status stok: ${parsedStock <= 0 ? "Habis" : parsedStock <= parsedLow || parsedStock < parsedSafe ? "Menipis" : "Aman"}.`
          }
          tone={parsedSell === 0 ? "warning" : "info"}
        />

        {editing ? (
          <Pressable
            accessibilityRole="button"
            onPress={deletePart}
            style={styles.deleteTextBtn}
          >
            <Trash2 size={16} color={palette.danger} />
            <Text style={[styles.deleteTextLabel, { color: palette.danger }]}>Hapus sparepart</Text>
          </Pressable>
        ) : null}
      </Card>
    </AppShell>
  );
}

export function StockMoveScreen({ direction, initialPartId }: { direction: "in" | "out"; initialPartId?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const incoming = direction === "in";
  const partsQuery = useSpareparts();
  const initialPartQuery = useSparepart(initialPartId);
  const parts = useMemo(() => partsQuery.data?.data ?? [], [partsQuery.data]);

  const [selectedId, setSelectedId] = useState(initialPartId ?? "");
  const [search, setSearch] = useState("");
  const [pickerFocused, setPickerFocused] = useState(false);
  const [quantity, setQuantity] = useState("1");
  const [unitCostInput, setUnitCostInput] = useState<string | null>(null);
  const [supplier, setSupplier] = useState("");
  const [reason, setReason] = useState(incoming ? "Restok pembelian" : "Rusak");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const selected =
    parts.find((item) => item.id === selectedId) ??
    (initialPartId && selectedId === initialPartId ? initialPartQuery.data : undefined) ??
    (initialPartId ? undefined : parts[0]);
  const unitCost = unitCostInput ?? (selected && incoming ? formatDigitsWithDots(String(selected.costPrice)) : "");

  const filteredParts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q && !pickerFocused) return [];
    if (!q) return parts.slice(0, 8);
    return parts
      .filter((item) => `${item.sku} ${item.name} ${item.category}`.toLowerCase().includes(q))
      .slice(0, 10);
  }, [parts, search, pickerFocused]);

  const qtyNum = parseMoney(quantity);

  async function submit() {
    if (!selected || saving) return;
    Keyboard.dismiss();
    if (qtyNum < 1) {
      Alert.alert("Jumlah tidak valid", "Masukkan jumlah unit minimal 1.");
      return;
    }
    if (!incoming && qtyNum > selected.stockQty) {
      Alert.alert("Stok tidak cukup", `Stok ${selected.sku} saat ini tersisa ${selected.stockQty} unit.`);
      return;
    }
    setSaving(true);
    try {
      const result = await logixApi.createStockMovement({
        sparepartId: selected.id,
        movementType: incoming ? "in" : "out",
        qty: qtyNum,
        ...(incoming && unitCost ? { unitCost: parseMoney(unitCost), updateCostPrice: true } : {}),
        ...(incoming && supplier.trim() ? { supplier: supplier.trim() } : {}),
        reason: reason.trim() || undefined,
        note: note.trim() || undefined,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["spareparts"] }),
        queryClient.invalidateQueries({ queryKey: ["sparepart", selected.id] }),
        queryClient.invalidateQueries({ queryKey: ["sparepart-movements", selected.id] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["reports"] }),
      ]);
      Alert.alert(
        "Mutasi tersimpan",
        `${qtyNum} unit ${incoming ? "masuk" : "keluar"} untuk ${selected.sku}. Stok kini ${result.stockQty} unit.`,
        [{ text: "Buka kartu stok", onPress: () => router.replace(route("stock-card", { id: selected.id })) }],
      );
    } catch (error) {
      Alert.alert("Mutasi gagal", errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      screen={incoming ? "stock-in" : "stock-out"}
      title={incoming ? "Barang masuk" : "Barang keluar"}
      stickyFooter={
        selected ? (
          <Button
            label={incoming ? "Simpan stok masuk" : "Simpan stok keluar"}
            icon={incoming ? ArrowDownLeft : ArrowUpRight}
            pill
            fullWidth
            loading={saving}
            onPress={() => void submit()}
          />
        ) : undefined
      }
    >
      {partsQuery.isLoading ? (
        <StateView kind="loading" title="Memuat daftar sparepart" />
      ) : !selected ? (
        <StateView
          kind="empty"
          title="Belum ada sparepart"
          message="Tambahkan sparepart terlebih dulu sebelum mencatat mutasi stok."
          actionLabel="Tambah sparepart"
          onAction={() => router.push(route("part-form"))}
        />
      ) : (
        <Card>
          <SectionTitle title={incoming ? "Pilih barang masuk" : "Pilih barang keluar"} />

          <View style={[styles.selectedPartBox, { backgroundColor: palette.tealSoft, borderColor: palette.borderStrong }]}>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={[styles.rowTitle, { color: palette.text }]} numberOfLines={2}>
                {selected.name}
              </Text>
              <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
                <Text style={styles.monoCode}>{selected.sku}</Text> · Stok {selected.stockQty} unit · Modal {formatRupiah(selected.costPrice)}
              </Text>
            </View>
          </View>

          <Field
            label="Ganti barang"
            value={search}
            onChangeText={(value) => {
              setSearch(value);
              setPickerFocused(true);
            }}
            onFocus={() => setPickerFocused(true)}
            placeholder="Cari SKU atau nama sparepart..."
            returnKeyType="search"
            keyboardScrollOffset={160}
          />

          {filteredParts.length > 0 ? (
            <View style={[styles.pickerList, { borderColor: palette.border, backgroundColor: palette.surface }]}>
              {filteredParts.map((item, idx) => {
                const active = item.id === selected.id;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    onPress={() => {
                      Keyboard.dismiss();
                      setSelectedId(item.id);
                      setUnitCostInput(null);
                      setSearch("");
                      setPickerFocused(false);
                    }}
                    style={[
                      styles.pickerRow,
                      idx < filteredParts.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
                      active && { backgroundColor: palette.tealSoft },
                    ]}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.rowTitle, { color: palette.text }]} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={[styles.rowSub, { color: palette.caption }]}>
                        {item.sku} · Stok {item.stockQty} · Modal {formatRupiah(item.costPrice)}
                      </Text>
                    </View>
                    {active ? <Check size={16} color={palette.primary} /> : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <Callout
            title={`Stok setelah mutasi: ${incoming ? selected.stockQty + qtyNum : Math.max(0, selected.stockQty - qtyNum)} unit`}
            message={`Stok saat ini ${selected.stockQty} unit (${selected.sku}).`}
            tone={!incoming && qtyNum > selected.stockQty ? "danger" : "info"}
          />

          <View style={styles.filters}>
            <Field
              label="Jumlah unit"
              value={quantity}
              onChangeText={(v) => setQuantity(cleanDigits(v))}
              keyboardType="numeric"
              returnKeyType="next"
              keyboardScrollOffset={80}
            />
            {incoming ? (
              <Field
                label="Harga modal (Rp)"
                value={unitCost}
                onChangeText={(v) => setUnitCostInput(formatDigitsWithDots(v))}
                keyboardType="numeric"
                returnKeyType="next"
                keyboardScrollOffset={80}
              />
            ) : null}
          </View>

          {incoming ? (
            <Field
              label="Pemasok (opsional)"
              value={supplier}
              onChangeText={setSupplier}
              placeholder="Nama pemasok atau toko grosir"
              returnKeyType="next"
              keyboardScrollOffset={80}
            />
          ) : (
            <View style={styles.wrapRow}>
              {["Rusak", "Hilang", "Retur pemasok", "Dipakai sendiri"].map((item) => (
                <Chip key={item} label={item} selected={reason === item} onPress={() => setReason(item)} small />
              ))}
            </View>
          )}

          <Field
            label="Catatan (opsional)"
            value={note}
            onChangeText={setNote}
            placeholder="Tambahkan detail jika perlu"
            returnKeyType="done"
            keyboardScrollOffset={92}
          />
        </Card>
      )}
    </AppShell>
  );
}

export function StockCardScreen({ partId, sku }: { partId?: string; sku?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [dateRange, setDateRange] = useState<"all" | "7d" | "30d" | "month">("all");
  const [compatOpen, setCompatOpen] = useState(false);
  const [compatQuery, setCompatQuery] = useState("");
  const [compatSelected, setCompatSelected] = useState<string[]>([]);
  const [savingCompat, setSavingCompat] = useState(false);

  const allPartsQuery = useSpareparts();
  const modelsQuery = usePhoneModels();
  const resolvedId = partId ?? allPartsQuery.data?.data.find((item) => item.sku === sku)?.id;

  const fromIso = useMemo(() => {
    if (dateRange === "all") return undefined;
    const d = new Date();
    if (dateRange === "month") d.setDate(1);
    else d.setDate(d.getDate() - (dateRange === "30d" ? 29 : 6));
    d.setHours(0, 0, 0, 0);
    return d.toISOString();
  }, [dateRange]);

  const movementParams = useMemo(
    () => ({
      ...(typeFilter !== "all" ? { type: typeFilter } : {}),
      ...(fromIso ? { from: fromIso } : {}),
    }),
    [typeFilter, fromIso],
  );

  const detailQuery = useSparepart(resolvedId);
  const movementsQuery = useSparepartMovements(
    resolvedId,
    Object.keys(movementParams).length ? movementParams : undefined,
  );
  const part = detailQuery.data;
  const movements = movementsQuery.data ?? [];

  const allModels = useMemo(() => modelsQuery.data?.data ?? [], [modelsQuery.data]);
  const filteredModels = useMemo(() => {
    const q = compatQuery.trim().toLowerCase();
    if (!q) return allModels.slice(0, 20);
    return allModels
      .filter((m) => `${m.brand} ${m.model_name} ${m.model_codes ?? ""}`.toLowerCase().includes(q))
      .slice(0, 20);
  }, [allModels, compatQuery]);

  function openCompatModal() {
    if (!part) return;
    setCompatSelected(part.compatibleModels.map((m) => m.id));
    setCompatQuery("");
    setCompatOpen(true);
  }

  async function saveCompatibility() {
    if (!part || savingCompat) return;
    Keyboard.dismiss();
    setSavingCompat(true);
    try {
      await logixApi.setSparepartCompatibility(part.id, compatSelected);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["sparepart", part.id] }),
        queryClient.invalidateQueries({ queryKey: ["spareparts"] }),
        queryClient.invalidateQueries({ queryKey: ["phone-models"] }),
      ]);
      setCompatOpen(false);
      Alert.alert("Kompatibilitas disimpan", `${compatSelected.length} tipe HP terhubung ke ${part.sku}.`);
    } catch (error) {
      Alert.alert("Gagal menyimpan kompatibilitas", errorMessage(error));
    } finally {
      setSavingCompat(false);
    }
  }

  function handleDelete() {
    if (!part) return;
    Alert.alert(
      "Hapus sparepart?",
      `${part.name} akan dihapus dari daftar aktif. Riwayat transaksi lama tetap aman.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: async () => {
            try {
              await logixApi.deleteSparepart(part.id);
              await Promise.all([
                queryClient.invalidateQueries({ queryKey: ["spareparts"] }),
                queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
                queryClient.invalidateQueries({ queryKey: ["reports"] }),
              ]);
              router.replace(route("spareparts"));
            } catch (error) {
              Alert.alert("Gagal menghapus", errorMessage(error));
            }
          },
        },
      ],
    );
  }

  return (
    <AppShell
      screen="stock-card"
      title={part ? part.sku : "Kartu stok"}
      headerRight={
        part ? (
          <Button label="Edit" variant="secondary" compact pill onPress={() => router.push(route("part-form", { id: part.id }))} />
        ) : undefined
      }
      refreshing={detailQuery.isRefetching || movementsQuery.isRefetching}
      onRefresh={() => {
        void detailQuery.refetch();
        void movementsQuery.refetch();
      }}
    >
      {detailQuery.isLoading || (!resolvedId && allPartsQuery.isLoading) ? (
        <StateView kind="loading" title="Memuat kartu stok" />
      ) : !part ? (
        <StateView
          kind="empty"
          title="Sparepart tidak ditemukan"
          message="Pilih sparepart dari halaman Stok untuk membuka kartu stok."
          actionLabel="Buka Stok"
          onAction={() => router.push(route("spareparts"))}
        />
      ) : (
        <>
          <Card>
            <Text style={[styles.modelTitle, { color: palette.text }]}>{part.name}</Text>
            <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
              <Text style={styles.monoCode}>{part.sku}</Text> · {part.category}
              {part.partBrand ? ` · ${part.partBrand}` : ""}
              {part.shelfLocation ? ` · Rak ${part.shelfLocation}` : ""}
            </Text>
            <View style={styles.statsGrid}>
              <StatCard
                label="Stok saat ini"
                value={`${part.stockQty} unit`}
                note={`Min <= ${part.lowStockThreshold} · Aman >= ${part.safeStockThreshold}`}
                tone={part.stockStatus === "habis" ? "danger" : part.stockStatus === "menipis" ? "warning" : "success"}
              />
              <StatCard
                label="Harga jual"
                value={part.sellPriceMissing ? "Belum diisi" : formatRupiah(part.sellPrice)}
                note={`Modal ${formatRupiah(part.costPrice)}`}
                tone={part.sellPriceMissing ? "warning" : "primary"}
              />
            </View>
            <View style={styles.wrapRow}>
              <Button label="Barang masuk" icon={ArrowDownLeft} variant="secondary" compact onPress={() => router.push(route("stock-in", { id: part.id }))} />
              <Button label="Barang keluar" icon={ArrowUpRight} variant="secondary" compact onPress={() => router.push(route("stock-out", { id: part.id }))} />
            </View>
          </Card>

          <Card>
            <SectionTitle
              title={`Tipe HP cocok (${part.compatibleModels.length})`}
              action="Atur manual"
              onAction={openCompatModal}
            />
            {part.compatibleModels.length === 0 ? (
              <BodyText muted style={{ fontSize: 13 }}>
                Belum ada tipe HP terhubung ke sparepart ini.
              </BodyText>
            ) : (
              <View style={styles.wrapRow}>
                {part.compatibleModels.map((model) => (
                  <Chip key={model.id} label={`${model.brand} ${model.modelName}`} small />
                ))}
              </View>
            )}
          </Card>

          <Card>
            <SectionTitle title="Riwayat mutasi" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.statusChipRow}>
              {(
                [
                  ["all", "Semua"],
                  ["in", "Masuk"],
                  ["out", "Keluar"],
                  ["return", "Retur"],
                  ["adjust", "Penyesuaian"],
                ] as const
              ).map(([key, label]) => (
                <Chip key={key} label={label} selected={typeFilter === key} onPress={() => setTypeFilter(key)} small />
              ))}
            </ScrollView>
            <View style={styles.wrapRow}>
              {(
                [
                  ["all", "Semua waktu"],
                  ["7d", "7 hari"],
                  ["30d", "30 hari"],
                  ["month", "Bulan ini"],
                ] as const
              ).map(([key, label]) => (
                <Chip key={key} label={label} selected={dateRange === key} onPress={() => setDateRange(key)} small />
              ))}
            </View>
            {movementsQuery.isLoading ? (
              <StateView kind="loading" title="Memuat riwayat mutasi" />
            ) : movements.length === 0 ? (
              <BodyText muted style={{ fontSize: 13 }}>
                Belum ada catatan mutasi untuk filter ini.
              </BodyText>
            ) : (
              movements.map((movement, idx) => {
                const positive = movement.movement_type === "in" || movement.movement_type === "return";
                const tone =
                  movement.movement_type === "out"
                    ? palette.warning
                    : movement.movement_type === "adjust"
                      ? palette.primary
                      : palette.success;
                return (
                  <View
                    key={movement.id}
                    style={[
                      styles.movement,
                      idx < movements.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
                    ]}
                  >
                    <View style={[styles.movementIcon, { backgroundColor: `${tone}18` }]}>
                      <Text style={{ fontFamily: fonts.bold, color: tone, fontWeight: "700" }}>
                        {movement.movement_type === "out" ? "-" : movement.movement_type === "adjust" ? "~" : "+"}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.rowTitle, { color: palette.text }]}>
                        {movement.reason || movement.movement_type}
                      </Text>
                      <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
                        {movement.recorded_by}
                        {movement.note ? ` · ${movement.note}` : ""}
                      </Text>
                      <Text style={[styles.rowSub, { color: palette.caption }]}>{formatDateTime(movement.created_at)}</Text>
                    </View>
                    <Text style={[styles.rowValue, { color: tone }]}>
                      {positive ? "+" : movement.movement_type === "out" ? "-" : ""}
                      {movement.qty}
                    </Text>
                  </View>
                );
              })
            )}
          </Card>

          <Pressable accessibilityRole="button" onPress={handleDelete} style={styles.deleteTextBtn}>
            <Trash2 size={16} color={palette.danger} />
            <Text style={[styles.deleteTextLabel, { color: palette.danger }]}>Hapus sparepart</Text>
          </Pressable>

          <Modal
            visible={compatOpen}
            transparent
            statusBarTranslucent
            animationType="fade"
            onRequestClose={() => {
              Keyboard.dismiss();
              setCompatOpen(false);
            }}
          >
            <ModalKeyboardFrame>
              <View style={[styles.compatModalCard, { borderColor: palette.borderStrong, backgroundColor: palette.surface }]}>
                <Text style={[styles.compatModalTitle, { color: palette.text }]}>Atur tipe HP kompatibel</Text>
                <BodyText muted style={{ fontSize: 13 }}>
                  {part.sku} · {compatSelected.length} dipilih
                </BodyText>
                <Field
                  label="Cari tipe HP atau kode model"
                  value={compatQuery}
                  onChangeText={setCompatQuery}
                  placeholder="Contoh: Galaxy A12, Redmi Note 10, OPPO A57"
                  returnKeyType="search"
                  keyboardScrollOffset={120}
                />
                <View style={[styles.pickerList, { borderColor: palette.border }]}>
                  {filteredModels.map((model, idx) => {
                    const checked = compatSelected.includes(model.id);
                    return (
                      <Pressable
                        key={model.id}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked }}
                        onPress={() =>
                          setCompatSelected((curr) =>
                            curr.includes(model.id) ? curr.filter((idVal) => idVal !== model.id) : [...curr, model.id],
                          )
                        }
                        style={[
                          styles.pickerRow,
                          idx < filteredModels.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
                          checked && { backgroundColor: palette.tealSoft },
                        ]}
                      >
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[styles.rowTitle, { color: palette.text }]} numberOfLines={1}>
                            {model.brand} {model.model_name}
                          </Text>
                          <Text style={[styles.rowSub, { color: palette.caption }]} numberOfLines={1}>
                            {model.model_codes ? <Text style={styles.monoCode}>{model.model_codes}</Text> : "Tanpa kode"}
                          </Text>
                        </View>
                        {checked ? <Check size={16} color={palette.primary} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.buttonRow}>
                  <Button
                    label="Batal"
                    variant="ghost"
                    compact
                    onPress={() => {
                      Keyboard.dismiss();
                      setCompatOpen(false);
                    }}
                  />
                  <Button label="Simpan" compact pill loading={savingCompat} onPress={() => void saveCompatibility()} />
                </View>
              </View>
            </ModalKeyboardFrame>
          </Modal>
        </>
      )}
    </AppShell>
  );
}

export function ImportScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const { data: session } = authClient.useSession();
  const settingsQuery = useShopSettings();
  const defaultShop = settingsQuery.data?.shop_name || session?.user.name || "";
  const [pickedFile, setPickedFile] = useState<{
    uri: string;
    name: string;
    mimeType?: string | null;
    base64?: string | null;
    file?: Blob | null;
  } | null>(null);
  const [preview, setPreview] = useState<ImportPreviewDto | null>(null);
  const [mode, setMode] = useState<"skip" | "update">("update");
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);

  async function chooseFile() {
    const result = await DocumentPicker.getDocumentAsync({
      type: [
        "text/csv",
        "text/comma-separated-values",
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "*/*",
      ],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      if (asset.size && asset.size > 5 * 1024 * 1024) {
        Alert.alert("File terlalu besar", "Ukuran file CSV atau Excel maksimal 5 MB.");
        return;
      }
      setPickedFile({
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType,
        base64: asset.base64 ?? null,
        file: asset.file ?? null,
      });
      setPreview(null);
    }
  }

  async function runPreview() {
    if (!pickedFile || loading) return;
    setLoading(true);
    try {
      const data = await logixApi.previewImport(pickedFile);
      setPreview(data);
    } catch (error) {
      Alert.alert("Pratinjau gagal", errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  async function commitImport() {
    if (!preview || committing) return;
    const validRows = preview.rows
      .filter((row) => row.errors.length === 0)
      .map((row) => ({
        shop: row.shop || defaultShop || null,
        sku: row.sku,
        name: row.name,
        category: row.category,
        phoneBrands: row.phoneBrands ?? "",
        partBrand: row.partBrand ?? "",
        stockQty: row.stockQty,
        lowStockThreshold: row.lowStockThreshold,
        safeStockThreshold: row.safeStockThreshold,
        costPrice: row.costPrice,
        sellPrice: row.sellPrice,
      }));
    if (validRows.length === 0) {
      Alert.alert("Tidak ada baris valid", "Perbaiki kolom SKU atau angka pada file lalu coba lagi.");
      return;
    }
    setCommitting(true);
    try {
      const result = await logixApi.commitImport({
        fileName: preview.fileName,
        mode,
        rows: validRows,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["spareparts"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
      Alert.alert(
        "Impor selesai",
        `${result.createdCount} barang baru, ${result.updatedCount} diperbarui, ${result.skippedCount} dilewati.`,
        [{ text: "Buka Stok", onPress: () => router.replace(route("spareparts")) }],
      );
    } catch (error) {
      Alert.alert("Impor gagal", errorMessage(error));
    } finally {
      setCommitting(false);
    }
  }

  return (
    <AppShell screen="spareparts-import" title="Impor CSV / Excel">
      <Card>
        <SectionTitle title="Pilih file spreadsheet" />
        <Callout
          title={pickedFile ? pickedFile.name : "Belum ada file dipilih"}
          message="Kolom: Toko, SKU, Nama, Kategori, Merek HP, Merek Part, Stok, Menipis, Aman, Modal, Jual."
          tone={pickedFile ? "success" : "info"}
        />
        <View style={styles.buttonRow}>
          <Button label="Pilih file" icon={FileSpreadsheet} variant="secondary" compact onPress={() => void chooseFile()} />
          <Button label="Pratinjau file" compact pill loading={loading} disabled={!pickedFile} onPress={() => void runPreview()} />
        </View>
      </Card>

      {preview ? (
        <>
          <View style={styles.statsGrid}>
            <StatCard label="Baris baru" value={String(preview.newCount)} tone="success" />
            <StatCard label="SKU sudah ada" value={String(preview.existingCount)} />
            <StatCard label="Bermasalah" value={String(preview.invalidCount)} tone={preview.invalidCount > 0 ? "danger" : "primary"} />
            <StatCard label="Harga jual 0" value={String(preview.missingPriceCount)} tone={preview.missingPriceCount > 0 ? "warning" : "primary"} />
          </View>
          <Card>
            <SectionTitle title="Aturan SKU yang sudah ada" />
            <View style={styles.wrapRow}>
              <Chip label="Perbarui yang sudah ada" selected={mode === "update"} onPress={() => setMode("update")} />
              <Chip label="Lewati SKU yang sudah ada" selected={mode === "skip"} onPress={() => setMode("skip")} />
            </View>
            <Divider />
            <SectionTitle title={`Pratinjau (${Math.min(preview.rows.length, 15)} dari ${preview.totalRows})`} />
            {preview.rows.slice(0, 15).map((row) => (
              <View key={`${row.rowNumber}-${row.sku}`} style={[styles.previewRow, { borderBottomColor: palette.raised }]}>
                <View style={styles.miniRow}>
                  <Text style={[styles.rowTitle, { color: palette.text, flex: 1 }]} numberOfLines={1}>
                    #{row.rowNumber} · {row.sku || "(SKU kosong)"}
                  </Text>
                  <Chip
                    label={row.errors.length ? "Bermasalah" : row.exists ? "Sudah ada" : "Baru"}
                    tone={row.errors.length ? "danger" : row.exists ? "warning" : "success"}
                    small
                  />
                </View>
                <Text style={[styles.rowSub, { color: palette.textSecondary }]} numberOfLines={2}>
                  {row.name}
                </Text>
                <Text style={[styles.rowSub, { color: palette.caption }]}>
                  {row.category} · Stok {row.stockQty} · Modal {formatRupiah(row.costPrice)} · Jual{" "}
                  {row.sellPriceMissing ? "Belum diisi" : formatRupiah(row.sellPrice)}
                </Text>
                {row.errors.length > 0 ? (
                  <Text style={[styles.rowSub, { color: palette.danger }]}>{row.errors.join("; ")}</Text>
                ) : null}
              </View>
            ))}
            <Button
              label={`Simpan ${preview.newCount + (mode === "update" ? preview.existingCount : 0)} baris valid`}
              pill
              loading={committing}
              onPress={() => void commitImport()}
            />
          </Card>
        </>
      ) : null}
    </AppShell>
  );
}

export function CompatibilityExtractScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const [deselectedIds, setDeselectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const proposalsQuery = useQuery({
    queryKey: ["compatibility-extract"],
    queryFn: () => logixApi.extractCompatibility({ allUnmapped: false }),
  });

  const entries = useMemo(
    () => (proposalsQuery.data ?? []).filter((item) => item.models.some((model) => !model.alreadyLinked)),
    [proposalsQuery.data],
  );
  const allEntryIds = useMemo(
    () => entries.map((item) => item.sparepartId ?? item.name),
    [entries],
  );
  const selectedIds = useMemo(
    () => allEntryIds.filter((id) => !deselectedIds.includes(id)),
    [allEntryIds, deselectedIds],
  );

  async function applySelected() {
    const toApply = entries
      .filter((entry) => entry.sparepartId && selectedIds.includes(entry.sparepartId))
      .map((entry) => ({
        sparepartId: entry.sparepartId!,
        modelIds: entry.models.filter((m) => !m.alreadyLinked).map((m) => m.modelId),
      }))
      .filter((item) => item.modelIds.length > 0);
    if (toApply.length === 0) return;
    setSaving(true);
    try {
      const res = await logixApi.batchCompatibility(toApply);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["spareparts"] }),
        queryClient.invalidateQueries({ queryKey: ["phone-models"] }),
        queryClient.invalidateQueries({ queryKey: ["compatibility-extract"] }),
      ]);
      Alert.alert("Kompatibilitas disimpan", `${res.linksAttempted} tautan ditambahkan untuk ${res.processedParts} barang.`, [
        { text: "Kembali ke Stok", onPress: () => router.replace(route("spareparts")) },
      ]);
    } catch (error) {
      Alert.alert("Gagal menyimpan", errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      screen="compatibility-extract"
      title="Cocokkan tipe HP"
      refreshing={proposalsQuery.isRefetching}
      onRefresh={() => void proposalsQuery.refetch()}
      stickyFooter={
        entries.length > 0 ? (
          <Button
            label={`Simpan ${selectedIds.length} usulan terpilih`}
            pill
            fullWidth
            loading={saving}
            disabled={selectedIds.length === 0}
            onPress={() => void applySelected()}
          />
        ) : undefined
      }
    >
      {proposalsQuery.isLoading ? (
        <StateView kind="loading" title="Mencocokkan nama sparepart" message="Mencari tipe HP yang cocok." />
      ) : proposalsQuery.isError ? (
        <StateView
          kind="error"
          title="Gagal mencocokkan sparepart"
          message={errorMessage(proposalsQuery.error)}
          actionLabel="Coba lagi"
          onAction={() => void proposalsQuery.refetch()}
        />
      ) : entries.length === 0 ? (
        <StateView
          kind="empty"
          title="Semua barang sudah terhubung ke tipe HP"
          message="Belum ada kecocokan baru dari daftar sparepart saat ini."
          actionLabel="Kembali ke Stok"
          onAction={() => router.push(route("spareparts"))}
        />
      ) : (
        <Card>
          <SectionTitle
            title={`${entries.length} barang punya usulan baru`}
            action={selectedIds.length === entries.length ? "Hapus pilihan" : "Pilih semua"}
            onAction={() =>
              setDeselectedIds(selectedIds.length === entries.length ? allEntryIds : [])
            }
          />
          {entries.map((entry, idx) => {
            const idVal = entry.sparepartId ?? entry.name;
            const checked = selectedIds.includes(idVal);
            const newModels = entry.models.filter((m) => !m.alreadyLinked);
            return (
              <Pressable
                key={idVal}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                onPress={() =>
                  setDeselectedIds((current) =>
                    current.includes(idVal) ? current.filter((item) => item !== idVal) : [...current, idVal],
                  )
                }
                style={[
                  styles.suggestionCard,
                  idx < entries.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
                ]}
              >
                <View
                  style={[
                    styles.bulkCircle,
                    {
                      borderColor: checked ? palette.primary : palette.borderStrong,
                      backgroundColor: checked ? palette.primary : palette.surface,
                    },
                  ]}
                >
                  {checked ? <Check size={14} color={palette.onPrimary} strokeWidth={2.8} /> : null}
                </View>
                <View style={{ flex: 1, gap: 6, minWidth: 0 }}>
                  <Text style={[styles.rowTitle, { color: palette.text }]}>{entry.name}</Text>
                  <Text style={[styles.rowSub, styles.monoCode, { color: palette.caption }]}>{entry.sku}</Text>
                  <View style={styles.wrapRow}>
                    {newModels.map((model) => (
                      <Chip key={model.modelId} label={`${model.brand} ${model.modelName}`} tone="warning" small />
                    ))}
                  </View>
                </View>
              </Pressable>
            );
          })}
        </Card>
      )}
    </AppShell>
  );
}

const styles = StyleSheet.create({
  dashBrandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  dashBrandCopy: {
    flex: 1,
    minWidth: 0,
  },
  dashBrandSub: {
    fontFamily: fonts.medium,
    fontSize: 12,
    fontWeight: "500",
    lineHeight: 15,
  },
  dashBrandGreeting: {
    fontSize: 20,
    fontFamily: fonts.bold,
    fontWeight: "700",
    letterSpacing: -0.4,
    lineHeight: 24,
  },
  dashTopControls: {
    gap: 10,
  },
  bellBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  bellDot: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 1.5,
  },
  searchOuter: {
    zIndex: 10,
  },
  searchPill: {
    minHeight: 48,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
  },
  searchInput: {
    fontFamily: fonts.regular,
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    paddingVertical: 8,
  },
  searchClearBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  suggestionsCard: {
    marginTop: 6,
    borderRadius: radius.row,
    borderWidth: 1,
    overflow: "hidden",
  },
  suggestionRow: {
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  periodTrack: {
    position: "relative",
    flexDirection: "row",
    padding: 4,
    borderRadius: radius.pill,
  },
  periodThumb: {
    position: "absolute",
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: radius.pill,
  },
  periodSeg: {
    flex: 1,
    minHeight: 38,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  periodSegText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    includeFontPadding: false,
  },
  heroCard: {
    padding: space[5],
    gap: 6,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  heroLabel: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    fontWeight: "600",
  },
  trendPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: "rgba(247,186,114,0.3)",
    backgroundColor: "rgba(224,137,43,0.18)",
    flexShrink: 0,
  },
  trendPillText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    fontWeight: "700",
    includeFontPadding: false,
    fontVariant: ["tabular-nums"],
  },
  heroAmount: {
    color: "#FFFFFF",
    fontSize: 32,
    fontFamily: fonts.bold,
    fontWeight: "700",
    letterSpacing: -0.64,
    fontVariant: ["tabular-nums"],
  },
  heroSub: {
    fontFamily: fonts.medium,
    fontSize: 13,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  heroSplitWrap: {
    marginTop: 10,
  },
  cardHeadBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cardHeading: {
    fontFamily: fonts.bold,
    fontSize: 15,
    fontWeight: "700",
  },
  cardMeta: {
    fontFamily: fonts.medium,
    fontSize: 12,
    fontWeight: "500",
  },
  txRow: {
    minHeight: 62,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  txIconTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  txRight: {
    alignItems: "flex-end",
    gap: 4,
    flexShrink: 0,
  },
  txAmount: {
    fontFamily: fonts.bold,
    fontSize: 14,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  overflowBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  bulkHeadLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  bulkHeadTitle: {
    fontFamily: fonts.bold,
    fontSize: 19,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  selectAllHit: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  selectAllText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    fontWeight: "700",
  },
  bulkCancelHit: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  bulkCancelText: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    fontWeight: "600",
  },
  compactFiltersRow: {
    flexDirection: "row",
    gap: 10,
  },
  statusChipRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 2,
    paddingRight: 4,
  },
  sortMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: -6,
  },
  resetLink: {
    fontFamily: fonts.bold,
    fontSize: 12,
    fontWeight: "700",
  },
  foldersStack: {
    gap: 12,
  },
  folderCard: {
    borderRadius: radius.card,
    borderWidth: 1,
    overflow: "hidden",
  },
  folderHead: {
    minHeight: 68,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  catTile: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  folderName: {
    fontFamily: fonts.bold,
    fontSize: 15,
    fontWeight: "700",
  },
  folderMeta: {
    fontFamily: fonts.regular,
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
  folderItemsWrap: {
    borderTopWidth: 1,
  },
  swipeContainer: {
    position: "relative",
    overflow: "hidden",
  },
  swipeActionsBack: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    width: SWIPE_ACTION_WIDTH,
    flexDirection: "row",
  },
  swipeEditTile: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  swipeEditLabel: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    fontWeight: "600",
  },
  swipeDeleteTile: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  swipeDeleteLabel: {
    fontFamily: fonts.bold,
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  swipeFront: {
    width: "100%",
  },
  partRowPress: {
    paddingHorizontal: 14,
    paddingVertical: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  bulkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.8,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  partRowMain: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  partRowTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 19,
  },
  partRowMeta: {
    fontFamily: fonts.regular,
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
  partRowFoot: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 2,
  },
  partRowBadges: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
  },
  stockTag: {
    minHeight: 28,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    flexShrink: 0,
    justifyContent: "center",
  },
  stockTagText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    fontWeight: "600",
    includeFontPadding: false,
    fontVariant: ["tabular-nums"],
  },
  partRowPrice: {
    fontFamily: fonts.bold,
    fontSize: 14,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    flexShrink: 0,
  },
  showMoreWrap: {
    padding: 10,
  },
  emptyFolderText: {
    fontFamily: fonts.regular,
    padding: 16,
    fontSize: 13,
    lineHeight: 19,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(20,24,31,0.48)",
    justifyContent: "flex-end",
    padding: space[4],
  },
  sheetCard: {
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    borderRadius: radius.sheet,
    borderWidth: 1,
    padding: space[4],
    gap: 6,
  },
  sheetHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 6,
  },
  sheetTitle: {
    fontFamily: fonts.bold,
    fontSize: 17,
    fontWeight: "700",
  },
  iconHit: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  alertList: {
    gap: 2,
  },
  alertItemRow: {
    minHeight: 52,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  sheetActions: {
    gap: 8,
    marginTop: 8,
  },
  menuRow: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  menuRowText: {
    fontFamily: fonts.semibold,
    flex: 1,
    fontSize: 15,
    fontWeight: "600",
  },
  filters: {
    flexDirection: "row",
    gap: 10,
  },
  wrapRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  deleteTextBtn: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
  },
  deleteTextLabel: {
    fontFamily: fonts.bold,
    fontSize: 14,
    fontWeight: "700",
  },
  selectedPartBox: {
    padding: 12,
    borderRadius: radius.field,
    borderWidth: 1,
  },
  pickerList: {
    borderRadius: radius.field,
    borderWidth: 1,
    overflow: "hidden",
  },
  pickerRow: {
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  modelTitle: {
    fontFamily: fonts.bold,
    fontSize: 16,
    fontWeight: "700",
    lineHeight: 22,
  },
  movement: {
    minHeight: 60,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  movementIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 19,
  },
  rowSub: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    fontVariant: ["tabular-nums"],
  },
  rowValue: {
    fontFamily: fonts.bold,
    fontSize: 14,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  compatModalCard: {
    borderWidth: 1,
    borderRadius: radius.sheet,
    padding: space[4],
    gap: 12,
  },
  compatModalTitle: {
    fontFamily: fonts.bold,
    fontSize: 18,
    fontWeight: "700",
  },
  buttonRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 4,
  },
  previewRow: {
    paddingVertical: 10,
    gap: 4,
    borderBottomWidth: 1,
  },
  miniRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  suggestionCard: {
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  monoCode: {
    fontFamily: fonts.mono,
    fontWeight: "500",
  },
});

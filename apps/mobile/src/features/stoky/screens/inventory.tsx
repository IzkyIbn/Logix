import { useDeferredValue, useMemo, useRef, useState, type ReactNode } from "react";
import { Alert, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as DocumentPicker from "expo-document-picker";
import Svg, { Circle } from "react-native-svg";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Boxes,
  Check,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  Layers,
  Plus,
  ReceiptText,
  ScanLine,
  ShoppingBag,
  Trash2,
} from "lucide-react-native";
import {
  AnimatedReveal,
  FolderTabsCard,
  ProgressRing,
  SmoothProgressBar,
} from "@/components/logix/design-widgets";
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
} from "@/components/stoky/ui";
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
  formatCompactRupiah,
  formatDateTime,
  formatRupiah,
  formatShortDay,
  statusLabel,
  type ImportPreviewDto,
  type SparepartDto,
} from "@/features/logix/types";
import { Dropdown, EntryModal, PartCard } from "@/features/stoky/shared";
import { useAccessibility, useThemeColors } from "@/lib/accessibility-context";
import { errorMessage } from "@/lib/api/client";
import type { TextInputRef } from "@/lib/keyboard-scroll";
import { useOfflineStatus } from "@/lib/offline-store";
import { radius, shadows, space } from "@/theme/tokens";

function cleanDigits(value: string) {
  return value.replace(/[^\d]/g, "").replace(/^0+(?=\d)/, "");
}

const route = (name: string, extra?: Record<string, string>) => ({
  pathname: "/[screen]" as const,
  params: { screen: name, ...extra },
});

function PageFrame({
  screen,
  eyebrow,
  title,
  description,
  refreshing,
  onRefresh,
  children,
}: {
  screen: string;
  eyebrow: string;
  title: string;
  description?: string;
  refreshing?: boolean;
  onRefresh?: () => void;
  children: ReactNode;
}) {
  return (
    <AppShell
      screen={screen}
      eyebrow={eyebrow}
      title={title}
      description={description}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {children}
    </AppShell>
  );
}

function RevenueDonut({ services, parts }: { services: number; parts: number }) {
  const palette = useThemeColors();
  const total = services + parts;
  const size = 116;
  const strokeWidth = 14;
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const serviceRatio = total > 0 ? services / total : 0;
  const serviceDash = circumference * serviceRatio;

  return (
    <View style={styles.donutWrap}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={total > 0 ? palette.yellow : palette.border}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {total > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={palette.dark}
            strokeWidth={strokeWidth}
            strokeDasharray={`${serviceDash} ${circumference}`}
            strokeLinecap="butt"
            rotation={-90}
            origin={`${size / 2}, ${size / 2}`}
            fill="none"
          />
        ) : null}
      </Svg>
      <View style={styles.donutCenter}>
        <Text style={[styles.donutValue, { color: palette.text }]}>{formatCompactRupiah(total)}</Text>
      </View>
    </View>
  );
}

export function DashboardScreen() {
  const router = useRouter();
  const palette = useThemeColors();
  const { highContrast } = useAccessibility();
  const offline = useOfflineStatus();
  const settingsQuery = useShopSettings();
  const partsQuery = useSpareparts();
  const txQuery = useTransactions();
  const [folderTab, setFolderTab] = useState<"left" | "right">("left");
  const [period, setPeriod] = useState<"7d" | "30d" | "month">("7d");
  const [selectedDayIndex, setSelectedDayIndex] = useState<number | null>(null);
  const summaryQuery = useDashboardSummary(period);

  const summary = summaryQuery.data;
  const allParts = useMemo(() => partsQuery.data?.data ?? [], [partsQuery.data]);
  const recentTx = useMemo(() => (txQuery.data?.data ?? []).slice(0, 3), [txQuery.data]);
  const daily = summary?.daily ?? [];
  const visibleBars = daily.length > 10 ? daily.slice(-10) : daily;
  const maxBar = Math.max(1, ...visibleBars.map((item) => item.total));
  const pickedDay =
    selectedDayIndex !== null && visibleBars[selectedDayIndex]
      ? visibleBars[selectedDayIndex]
      : visibleBars[visibleBars.length - 1] ?? null;

  const totalComp = (summary?.composition.services ?? 0) + (summary?.composition.parts ?? 0);
  const servicePct = totalComp > 0 ? Math.round(((summary?.composition.services ?? 0) / totalComp) * 100) : 0;
  const partsPct = totalComp > 0 ? 100 - servicePct : 0;

  const inventoryStats = useMemo(() => {
    const safe = allParts.filter((p) => p.stockStatus === "aman").length;
    const low = allParts.filter((p) => p.stockStatus === "menipis").length;
    const out = allParts.filter((p) => p.stockStatus === "habis").length;
    const units = allParts.reduce((sum, p) => sum + p.stockQty, 0);
    const value = allParts.reduce((sum, p) => sum + p.stockQty * p.costPrice, 0);
    const total = allParts.length;
    return {
      total,
      safe,
      low,
      out,
      units,
      value,
      safePct: total > 0 ? Math.round((safe / total) * 100) : 0,
    };
  }, [allParts]);

  const categorySummaries = useMemo(() => {
    const map = new Map<string, { name: string; skuCount: number; totalUnits: number; soldQty: number }>();
    for (const part of allParts) {
      const current = map.get(part.category) ?? { name: part.category, skuCount: 0, totalUnits: 0, soldQty: 0 };
      current.skuCount += 1;
      current.totalUnits += part.stockQty;
      map.set(part.category, current);
    }
    const partById = new Map(allParts.map((part) => [part.id, part]));
    for (const sold of summary?.bestSellingParts ?? []) {
      const part = partById.get(sold.id);
      if (part) {
        const entry = map.get(part.category);
        if (entry) entry.soldQty += sold.qty;
      }
    }
    return [...map.values()].sort(
      (a, b) => b.soldQty - a.soldQty || b.totalUnits - a.totalUnits || b.skuCount - a.skuCount,
    );
  }, [allParts, summary?.bestSellingParts]);

  const topCatA = categorySummaries[0];
  const topCatB = categorySummaries[1];
  const maxCatMetric = Math.max(
    1,
    ...categorySummaries.map((c) => (c.soldQty > 0 ? c.soldQty : c.totalUnits)),
  );

  const todayTxTarget = Math.max(1, summary?.transactions ?? 1);
  const todayTxProgress = summary ? Math.min(1, Math.max(0.12, summary.today.transactions / todayTxTarget)) : 0.12;

  const heroHeader = (
    <View style={styles.heroBand}>
      <View
        style={[
          styles.heroYellowBackdrop,
          { backgroundColor: palette.yellow },
        ]}
      />

      <View style={styles.heroInner}>
        <AnimatedReveal delay={60} distance={16} duration={400}>
          <FolderTabsCard
            activeTab={folderTab}
            onChangeTab={setFolderTab}
            leftLabel="Ringkasan"
            rightLabel="Stok"
            rightCount={inventoryStats.total}
          >
            {folderTab === "left" ? (
              <>
                <View style={styles.folderTopRow}>
                  <View style={[styles.todayPill, { backgroundColor: palette.yellowSoft }]}>
                    <Text style={[styles.todayPillText, { color: palette.yellowText }]}>HARI INI</Text>
                  </View>
                  <View style={styles.miniPeriodRow}>
                    {(
                      [
                        ["7d", "7H"],
                        ["30d", "30H"],
                        ["month", "Bln"],
                      ] as const
                    ).map(([key, label]) => (
                      <Pressable
                        key={key}
                        accessibilityRole="button"
                        onPress={() => {
                          setPeriod(key);
                          setSelectedDayIndex(null);
                        }}
                        style={[
                          styles.miniPeriodBtn,
                          {
                            backgroundColor: period === key ? palette.dark : palette.raised,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniPeriodText,
                            { color: period === key ? palette.yellow : palette.textSecondary },
                          ]}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                <Text style={[styles.folderSubtitle, { color: palette.textSecondary }]}>
                  Ringkasan Performa {settingsQuery.data?.shop_name ?? "Toko"}
                </Text>

                <View style={styles.ringsRow}>
                  <ProgressRing
                    size={54}
                    strokeWidth={3.5}
                    progress={todayTxProgress}
                    trackColor="#E3E3E3"
                    arcColor={palette.yellow}
                    valueText={String(summary?.today.transactions ?? 0)}
                    unitLabel="TRX"
                    valueColor={palette.text}
                    unitColor={palette.caption}
                  />
                  <ProgressRing
                    size={54}
                    strokeWidth={3.5}
                    progress={Math.max(0.08, servicePct / 100)}
                    trackColor="#E3E3E3"
                    arcColor={palette.yellow}
                    valueText={`${servicePct}%`}
                    unitLabel="JASA"
                    valueColor={palette.text}
                    unitColor={palette.caption}
                  />
                  <ProgressRing
                    size={54}
                    strokeWidth={3.5}
                    progress={Math.max(0.08, inventoryStats.safePct / 100)}
                    trackColor="#E3E3E3"
                    arcColor={palette.yellow}
                    valueText={`${inventoryStats.safePct}%`}
                    unitLabel="STOK AMAN"
                    valueColor={palette.text}
                    unitColor={palette.caption}
                  />
                </View>

                <View style={[styles.folderFootStrip, { borderTopColor: palette.border }]}>
                  <View style={styles.folderFootCell}>
                    <Text style={[styles.folderFootLabel, { color: palette.caption }]}>OMZET HARI INI</Text>
                    <Text style={[styles.folderFootVal, { color: palette.text }]}>
                      {formatCompactRupiah(summary?.today.sales ?? 0)}
                    </Text>
                  </View>
                  <View style={[styles.folderFootDiv, { backgroundColor: palette.border }]} />
                  <View style={styles.folderFootCell}>
                    <Text style={[styles.folderFootLabel, { color: palette.caption }]}>LABA PERIODE</Text>
                    <Text style={[styles.folderFootVal, { color: palette.text }]}>
                      {formatCompactRupiah(summary?.grossProfit ?? 0)}
                    </Text>
                  </View>
                </View>
              </>
            ) : (
              <>
                <View style={styles.folderTopRow}>
                  <View style={[styles.todayPill, { backgroundColor: palette.yellowSoft }]}>
                    <Text style={[styles.todayPillText, { color: palette.yellowText }]}>GUDANG AKTIF</Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push(route("spareparts"))}
                    style={styles.inlineLinkHit}
                  >
                    <Text style={[styles.inlineLinkText, { color: palette.yellowText }]}>Kelola stok</Text>
                  </Pressable>
                </View>

                <Text style={[styles.folderSubtitle, { color: palette.textSecondary }]}>
                  Sebaran Kondisi Stok Sparepart
                </Text>

                <View style={styles.ringsRow}>
                  <ProgressRing
                    size={54}
                    strokeWidth={3.5}
                    progress={inventoryStats.total > 0 ? inventoryStats.safe / inventoryStats.total : 0}
                    trackColor="#E3E3E3"
                    arcColor={palette.yellow}
                    valueText={String(inventoryStats.safe)}
                    unitLabel="AMAN"
                    valueColor={palette.text}
                    unitColor={palette.caption}
                  />
                  <ProgressRing
                    size={54}
                    strokeWidth={3.5}
                    progress={inventoryStats.total > 0 ? inventoryStats.low / inventoryStats.total : 0}
                    trackColor="#E3E3E3"
                    arcColor={palette.orange}
                    valueText={String(inventoryStats.low)}
                    unitLabel="MENIPIS"
                    valueColor={palette.orangeText}
                    unitColor={palette.caption}
                  />
                  <ProgressRing
                    size={54}
                    strokeWidth={3.5}
                    progress={inventoryStats.total > 0 ? inventoryStats.out / inventoryStats.total : 0}
                    trackColor="#E3E3E3"
                    arcColor={palette.danger}
                    valueText={String(inventoryStats.out)}
                    unitLabel="HABIS"
                    valueColor={palette.danger}
                    unitColor={palette.caption}
                  />
                </View>

                <View style={[styles.folderFootStrip, { borderTopColor: palette.border }]}>
                  <View style={styles.folderFootCell}>
                    <Text style={[styles.folderFootLabel, { color: palette.caption }]}>TOTAL UNIT</Text>
                    <Text style={[styles.folderFootVal, { color: palette.text }]}>{inventoryStats.units} unit</Text>
                  </View>
                  <View style={[styles.folderFootDiv, { backgroundColor: palette.border }]} />
                  <View style={styles.folderFootCell}>
                    <Text style={[styles.folderFootLabel, { color: palette.caption }]}>NILAI MODAL</Text>
                    <Text style={[styles.folderFootVal, { color: palette.text }]}>
                      {formatCompactRupiah(inventoryStats.value)}
                    </Text>
                  </View>
                </View>
              </>
            )}
          </FolderTabsCard>
        </AnimatedReveal>

        <View style={styles.catSectionHeader}>
          <Text style={[styles.catSectionLabel, { color: palette.text }]}>KATEGORI</Text>
          <View style={[styles.catCountPill, { borderColor: "#1C1C1C44" }]}>
            <Text style={[styles.catCountText, { color: palette.text }]}>{categorySummaries.length}</Text>
          </View>
        </View>

        <View style={styles.catCardsRow}>
          <AnimatedReveal delay={120} distance={20} duration={420} style={{ flex: 1 }}>
            <TouchableOpacity
              activeOpacity={0.85}
              accessibilityRole="button"
              onPress={() =>
                router.push(topCatA ? route("spareparts", { category: topCatA.name }) : route("spareparts"))
              }
              style={[
                styles.featuredCatCard,
                { backgroundColor: palette.dark },
                !highContrast && shadows.card,
              ]}
            >
              <View style={[styles.catIconCircle, { backgroundColor: palette.yellow }]}>
                <Layers size={22} color={palette.dark} strokeWidth={2.3} />
              </View>
              <View style={[styles.catBadgeDark, { borderColor: palette.darkLine }]}>
                <Text style={[styles.catBadgeDarkText, { color: palette.darkCaption }]}>
                  {topCatA && topCatA.soldQty > 0 ? "TERLARIS" : "KATEGORI UTAMA"}
                </Text>
              </View>
              <Text style={[styles.catTitle, { color: palette.darkText }]} numberOfLines={2}>
                {topCatA ? topCatA.name : "Belum ada kategori"}
              </Text>
              <View style={styles.catProgressWrap}>
                <SmoothProgressBar
                  progress={
                    topCatA
                      ? (topCatA.soldQty > 0 ? topCatA.soldQty : topCatA.totalUnits) / maxCatMetric
                      : 0.1
                  }
                  trackColor={palette.darkTrack}
                  fillColor={palette.yellow}
                />
                <Text style={[styles.catMetric, { color: palette.darkCaption }]}>
                  {topCatA
                    ? topCatA.soldQty > 0
                      ? `${topCatA.soldQty} UNIT TERJUAL`
                      : `${topCatA.totalUnits} UNIT TERSEDIA`
                    : "0 UNIT"}
                </Text>
              </View>
            </TouchableOpacity>
          </AnimatedReveal>

          <AnimatedReveal delay={180} distance={20} duration={420} style={{ flex: 1 }}>
            <TouchableOpacity
              activeOpacity={0.85}
              accessibilityRole="button"
              onPress={() =>
                router.push(topCatB ? route("spareparts", { category: topCatB.name }) : route("spareparts"))
              }
              style={[
                styles.featuredCatCard,
                {
                  backgroundColor: palette.surface,
                  borderWidth: highContrast ? 1.5 : 1,
                  borderColor: highContrast ? palette.borderStrong : palette.border,
                },
                !highContrast && shadows.card,
              ]}
            >
              <View style={[styles.catIconCircle, { backgroundColor: palette.yellowSoft }]}>
                <Boxes size={22} color={palette.dark} strokeWidth={2.3} />
              </View>
              <View style={[styles.catBadgeLight, { backgroundColor: palette.raised }]}>
                <Text style={[styles.catBadgeLightText, { color: palette.textSecondary }]}>
                  {topCatB && topCatB.soldQty > 0 ? "BANYAK DICARI" : "STOK AKTIF"}
                </Text>
              </View>
              <Text style={[styles.catTitle, { color: palette.text }]} numberOfLines={2}>
                {topCatB ? topCatB.name : "Tambah kategori"}
              </Text>
              <View style={styles.catProgressWrap}>
                <SmoothProgressBar
                  progress={
                    topCatB
                      ? (topCatB.soldQty > 0 ? topCatB.soldQty : topCatB.totalUnits) / maxCatMetric
                      : 0.1
                  }
                  trackColor={palette.border}
                  fillColor={palette.yellow}
                />
                <Text style={[styles.catMetric, { color: palette.caption }]}>
                  {topCatB
                    ? topCatB.soldQty > 0
                      ? `${topCatB.soldQty} UNIT TERJUAL`
                      : `${topCatB.totalUnits} UNIT TERSEDIA`
                    : "0 UNIT"}
                </Text>
              </View>
            </TouchableOpacity>
          </AnimatedReveal>
        </View>
      </View>
    </View>
  );

  return (
    <AppShell
      screen="dashboard"
      eyebrow="Beranda"
      title="Beranda"
      headerTone="yellow"
      hidePageIntro
      heroHeader={heroHeader}
      refreshing={summaryQuery.isRefetching || partsQuery.isRefetching}
      onRefresh={() => {
        void summaryQuery.refetch();
        void partsQuery.refetch();
        void txQuery.refetch();
        void settingsQuery.refetch();
      }}
    >
      {summaryQuery.isLoading ? (
        <StateView kind="loading" title="Memuat ringkasan toko" message="Mengambil data penjualan dan stok terbaru." />
      ) : summaryQuery.isError ? (
        <StateView
          kind="error"
          title="Ringkasan toko belum bisa dimuat"
          message={errorMessage(summaryQuery.error)}
          actionLabel="Coba lagi"
          onAction={() => void summaryQuery.refetch()}
        />
      ) : summary ? (
        <>
          <AnimatedReveal delay={200} distance={12} duration={340} style={styles.recentSection}>
            <SectionTitle title="Transaksi terbaru" count={txQuery.data?.meta.total ?? recentTx.length} />
            {recentTx.length === 0 ? (
              <StateView
                kind="empty"
                title="Belum ada transaksi servis"
                message="Catat transaksi pertama lewat Kasir untuk menerbitkan nota dan memotong stok otomatis."
                actionLabel="Buka kasir servis"
                onAction={() => router.push(route("cashier"))}
              />
            ) : (
              <>
                <View
                  style={[
                    styles.ordersCard,
                    {
                      backgroundColor: palette.surface,
                      borderColor: highContrast ? palette.borderStrong : palette.border,
                    },
                    !highContrast && shadows.card,
                  ]}
                >
                  {recentTx.map((item, idx) => (
                    <TouchableOpacity
                      key={item.id}
                      activeOpacity={0.78}
                      accessibilityRole="button"
                      onPress={() => router.push(route("transaction-detail", { id: item.id }))}
                      style={[
                        styles.orderRow,
                        idx < recentTx.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.border },
                      ]}
                    >
                      <View style={[styles.orderIconTile, { backgroundColor: palette.yellowSoft }]}>
                        <ReceiptText size={18} color={palette.dark} strokeWidth={2.2} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <Text style={[styles.orderNo, { color: palette.text }]} numberOfLines={1}>
                          {item.invoice_no}
                        </Text>
                        <Text style={[styles.orderCustomer, { color: palette.textSecondary }]} numberOfLines={1}>
                          {item.customer_name || "Pelanggan umum"}
                          {item.phone_model ? ` · ${item.phone_model}` : ""}
                        </Text>
                      </View>
                      <View style={styles.orderRight}>
                        <Chip
                          label={statusLabel(item.status)}
                          tone={item.status === "paid" ? "success" : item.status === "cancelled" ? "danger" : "warning"}
                          small
                        />
                        <Text style={[styles.orderPrice, { color: palette.text }]}>
                          {formatRupiah(item.total)}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>

                <TouchableOpacity
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  onPress={() => router.push(route("transactions"))}
                  style={[
                    styles.seeAllPill,
                    {
                      backgroundColor: palette.surface,
                      borderColor: highContrast ? palette.borderStrong : palette.border,
                    },
                    !highContrast && shadows.soft,
                  ]}
                >
                  <Text style={[styles.seeAllText, { color: palette.text }]}>LIHAT SEMUA</Text>
                </TouchableOpacity>
              </>
            )}
          </AnimatedReveal>

          <Card>
            <SectionTitle title="Grafik penjualan" action="Laporan lengkap" onAction={() => router.push(route("reports"))} />
            <View style={[styles.kpiStrip, { borderColor: palette.border, backgroundColor: palette.bg }]}>
              <View style={styles.kpiCell}>
                <Text style={[styles.kpiLabel, { color: palette.caption }]}>PENJUALAN</Text>
                <Text style={[styles.kpiValue, { color: palette.text }]} numberOfLines={1}>
                  {formatCompactRupiah(summary.sales)}
                </Text>
              </View>
              <View style={[styles.kpiDiv, { backgroundColor: palette.border }]} />
              <View style={styles.kpiCell}>
                <Text style={[styles.kpiLabel, { color: palette.caption }]}>TRANSAKSI</Text>
                <Text style={[styles.kpiValue, { color: palette.text }]} numberOfLines={1}>
                  {summary.transactions}
                </Text>
              </View>
              <View style={[styles.kpiDiv, { backgroundColor: palette.border }]} />
              <View style={styles.kpiCell}>
                <Text style={[styles.kpiLabel, { color: palette.caption }]}>RATA-RATA</Text>
                <Text style={[styles.kpiValue, { color: palette.text }]} numberOfLines={1}>
                  {formatCompactRupiah(summary.averageTicket)}
                </Text>
              </View>
            </View>
            {visibleBars.length > 0 ? (
              <>
                <View style={styles.chartBars}>
                  {visibleBars.map((item, index) => {
                    const active = pickedDay?.day === item.day;
                    const heightPct = item.total > 0 ? Math.max(12, Math.round((item.total / maxBar) * 100)) : 5;
                    return (
                      <Pressable
                        key={item.day}
                        accessibilityRole="button"
                        accessibilityLabel={`Penjualan ${item.day}: ${formatRupiah(item.total)}`}
                        onPress={() => setSelectedDayIndex(index)}
                        style={styles.chartColumn}
                      >
                        <View style={[styles.barTrack, { borderBottomColor: palette.border }]}>
                          <View
                            style={[
                              styles.bar,
                              {
                                height: `${heightPct}%`,
                                backgroundColor: active
                                  ? palette.dark
                                  : item.total > 0
                                    ? palette.yellow
                                    : palette.border,
                              },
                            ]}
                          />
                        </View>
                        <Text
                          style={[
                            styles.chartLabel,
                            { color: active ? palette.text : palette.caption },
                          ]}
                          numberOfLines={1}
                        >
                          {formatShortDay(item.day).split(" ")[0]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                {pickedDay ? (
                  <View style={[styles.dayDetail, { backgroundColor: palette.raised, borderColor: palette.border }]}>
                    <Text style={[styles.dayDetailDate, { color: palette.caption }]}>{pickedDay.day}</Text>
                    <Text style={[styles.dayDetailVal, { color: palette.text }]}>
                      {formatRupiah(pickedDay.total)} ({pickedDay.count} transaksi)
                    </Text>
                  </View>
                ) : null}
              </>
            ) : (
              <BodyText muted>Belum ada transaksi lunas pada periode ini.</BodyText>
            )}
          </Card>

          <Card>
            <SectionTitle title="Stok perlu perhatian" count={summary.lowStock.length} action="Semua stok" onAction={() => router.push(route("spareparts"))} />
            {summary.lowStock.length === 0 ? (
              <BodyText muted>Semua sparepart aktif berada di batas stok aman.</BodyText>
            ) : (
              summary.lowStock.slice(0, 5).map((part) => (
                <Pressable
                  key={part.id}
                  accessibilityRole="button"
                  onPress={() => router.push(route("stock-card", { id: part.id }))}
                  style={[styles.alertRow, { borderBottomColor: palette.border }]}
                >
                  <Chip
                    label={part.stock_status === "habis" ? "Habis" : "Menipis"}
                    tone={part.stock_status === "habis" ? "danger" : "warning"}
                    small
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.rowTitle, { color: palette.text }]} numberOfLines={1}>
                      {part.name}
                    </Text>
                    <Text style={[styles.rowSub, { color: palette.caption }]}>
                      {part.sku} · Sisa {part.stock_qty} (min {part.low_stock_threshold})
                    </Text>
                  </View>
                  <Text style={[styles.rowValue, { color: palette.text }]}>
                    {part.stock_qty}/{part.safe_stock_threshold}
                  </Text>
                </Pressable>
              ))
            )}
            <Button label="Catat stok masuk" icon={ArrowDownLeft} variant="secondary" onPress={() => router.push(route("stock-in"))} />
          </Card>

          <View style={styles.twoCols}>
            <Card style={styles.halfCard}>
              <SectionTitle title="5 Sparepart terlaris" />
              {summary.bestSellingParts.length === 0 ? (
                <BodyText muted style={{ fontSize: 13 }}>
                  Belum ada sparepart terjual pada periode ini.
                </BodyText>
              ) : (
                (() => {
                  const topPartMax = Math.max(1, ...summary.bestSellingParts.map((item) => item.qty));
                  return summary.bestSellingParts.slice(0, 5).map((item) => (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      onPress={() => router.push(route("stock-card", { id: item.id }))}
                      style={styles.rankBarItem}
                    >
                      <View style={styles.miniRow}>
                        <Text style={[styles.rowTitle, { color: palette.text, flex: 1 }]} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={[styles.rowValue, { color: palette.text }]}>{item.qty}x</Text>
                      </View>
                      <SmoothProgressBar
                        progress={item.qty / topPartMax}
                        trackColor={palette.border}
                        fillColor={palette.yellow}
                      />
                      <Text style={[styles.rowSub, { color: palette.caption }]}>
                        {item.sku} · {formatCompactRupiah(item.sales)}
                      </Text>
                    </Pressable>
                  ));
                })()
              )}
            </Card>
            <Card style={styles.halfCard}>
              <SectionTitle title="Jasa servis tersering" />
              {summary.topServices.length === 0 ? (
                <BodyText muted style={{ fontSize: 13 }}>
                  Belum ada jasa servis tercatat pada periode ini.
                </BodyText>
              ) : (
                (() => {
                  const topSvcMax = Math.max(1, ...summary.topServices.map((item) => item.count));
                  return summary.topServices.slice(0, 5).map((item) => (
                    <View key={item.id} style={styles.rankBarItem}>
                      <View style={styles.miniRow}>
                        <Text style={[styles.rowTitle, { color: palette.text, flex: 1 }]} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={[styles.rowValue, { color: palette.text }]}>{item.count}x</Text>
                      </View>
                      <SmoothProgressBar
                        progress={item.count / topSvcMax}
                        trackColor={palette.border}
                        fillColor={palette.dark}
                      />
                      <Text style={[styles.rowSub, { color: palette.caption }]}>
                        {formatCompactRupiah(item.sales)}
                      </Text>
                    </View>
                  ));
                })()
              )}
            </Card>
          </View>

          <View style={styles.twoCols}>
            <Card style={styles.halfCard}>
              <SectionTitle title="Komposisi pendapatan" />
              <RevenueDonut services={summary.composition.services} parts={summary.composition.parts} />
              <BodyText muted style={{ fontSize: 13 }}>
                Jasa servis {servicePct}% ({formatCompactRupiah(summary.composition.services)}) · Sparepart {partsPct}% (
                {formatCompactRupiah(summary.composition.parts)})
              </BodyText>
            </Card>
            <Card style={styles.halfCard}>
              <SectionTitle title="Aksi cepat" />
              <View style={styles.actionGrid}>
                <ActionTile label="Kasir servis" icon={ShoppingBag} onPress={() => router.push(route("cashier"))} />
                <ActionTile label="Pindai HP" icon={ScanLine} onPress={() => router.push(route("scan-camera"))} />
                <ActionTile label="Tambah stok" icon={Boxes} onPress={() => router.push(route("part-form"))} />
                <ActionTile label="Laporan" icon={BarChart3} onPress={() => router.push(route("reports"))} />
              </View>
            </Card>
          </View>

          {summary.syncedAt || offline.lastSyncedAt ? (
            <Text style={[styles.syncFootNote, { color: palette.caption }]}>
              Terakhir diperbarui: {formatDateTime(summary.syncedAt || offline.lastSyncedAt || "")}
            </Text>
          ) : null}
        </>
      ) : null}
    </AppShell>
  );
}

function ActionTile({ label, icon: Icon, onPress }: { label: string; icon: typeof Plus; onPress: () => void }) {
  const palette = useThemeColors();
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.actionTile,
        { borderColor: palette.border, backgroundColor: palette.bg },
      ]}
    >
      <View style={[styles.actionTileIcon, { backgroundColor: palette.yellowSoft }]}>
        <Icon size={17} color={palette.dark} />
      </View>
      <Text style={[styles.actionText, { color: palette.text }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const FOLDER_PAGE_SIZE = 12;

export function SparepartsScreen({
  initialQuery = "",
  initialCategory = "",
}: {
  initialQuery?: string;
  initialCategory?: string;
}) {
  const router = useRouter();
  const palette = useThemeColors();
  const [query, setQuery] = useState(initialQuery);
  const deferredQuery = useDeferredValue(query);
  const [category, setCategory] = useState(initialCategory || "Semua kategori");
  const [brand, setBrand] = useState("Semua merek");
  const [status, setStatus] = useState("Semua status");
  const [customFolders, setCustomFolders] = useState<string[]>([]);
  const [toggledFolders, setToggledFolders] = useState<Record<string, boolean>>({});
  const [folderLimits, setFolderLimits] = useState<Record<string, number>>({});
  const [folderModal, setFolderModal] = useState(false);

  const listQuery = useSpareparts();
  const allParts = useMemo(() => listQuery.data?.data ?? [], [listQuery.data]);

  const allCategories = useMemo(
    () =>
      [...new Set([...allParts.map((part) => part.category), ...customFolders])].sort((a, b) =>
        a.localeCompare(b, "id"),
      ),
    [allParts, customFolders],
  );

  const hasActiveFilter = Boolean(
    deferredQuery.trim() ||
      category !== "Semua kategori" ||
      brand !== "Semua merek" ||
      status !== "Semua status",
  );

  const shown = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return allParts.filter((part) => {
      const text = `${part.name} ${part.sku} ${part.supplierCode} ${part.category} ${part.phoneBrands} ${part.partBrand}`.toLowerCase();
      const matchQuery = !q || text.includes(q);
      const matchCategory = category === "Semua kategori" || part.category === category;
      const matchBrand = brand === "Semua merek" || part.phoneBrands.toLowerCase().includes(brand.toLowerCase());
      const matchStatus =
        status === "Semua status" ||
        (status === "Aman" && part.stockStatus === "aman") ||
        (status === "Menipis" && part.stockStatus === "menipis") ||
        (status === "Habis" && part.stockStatus === "habis");
      return matchQuery && matchCategory && matchBrand && matchStatus;
    });
  }, [allParts, deferredQuery, category, brand, status]);

  const summary = useMemo(() => {
    let totalUnits = 0;
    let inventoryValue = 0;
    let alertCount = 0;
    let missingPriceCount = 0;
    for (const item of allParts) {
      totalUnits += item.stockQty;
      inventoryValue += item.stockQty * item.costPrice;
      if (item.stockStatus !== "aman") alertCount += 1;
      if (item.sellPriceMissing) missingPriceCount += 1;
    }
    return { totalUnits, inventoryValue, alertCount, missingPriceCount };
  }, [allParts]);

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
        return { name, items, unitCount };
      })
      .filter(
        (group) =>
          group.items.length > 0 ||
          (!deferredQuery && category === "Semua kategori" && customFolders.includes(group.name)),
      );
  }, [allCategories, shown, deferredQuery, category, customFolders]);

  const defaultOpenFolder = grouped[0]?.name ?? "";

  function isFolderOpen(name: string) {
    if (name in toggledFolders) return toggledFolders[name];
    if (hasActiveFilter) return true;
    return name === defaultOpenFolder;
  }

  function toggleFolder(name: string) {
    const currentOpen = isFolderOpen(name);
    setToggledFolders((prev) => ({ ...prev, [name]: !currentOpen }));
  }

  function showMoreInFolder(name: string) {
    setFolderLimits((prev) => ({ ...prev, [name]: (prev[name] ?? FOLDER_PAGE_SIZE) + 20 }));
  }

  return (
    <PageFrame
      screen="spareparts"
      eyebrow="Inventaris"
      title="Master sparepart"
      description="Cari sparepart, kelola stok masuk atau keluar, impor CSV/Excel, dan buka kartu stok."
      refreshing={listQuery.isRefetching}
      onRefresh={() => void listQuery.refetch()}
    >
      {listQuery.isLoading ? (
        <StateView kind="loading" title="Memuat daftar sparepart" message="Mengambil daftar stok terbaru." />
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
          <View style={styles.statsGrid}>
            <StatCard label="Total SKU" value={String(allParts.length)} note={`${summary.totalUnits} unit tersedia`} />
            <StatCard label="Nilai persediaan" value={formatCompactRupiah(summary.inventoryValue)} note="Stok dikali modal" />
          </View>

          {summary.alertCount > 0 || summary.missingPriceCount > 0 ? (
            <Callout
              title={`${summary.alertCount} item stok minim atau habis`}
              message={
                summary.missingPriceCount > 0
                  ? `${summary.missingPriceCount} barang belum memiliki harga jual. Ketuk status di bawah untuk menyaring.`
                  : "Semua harga jual sudah terisi. Restok barang yang menipis agar transaksi tidak tertunda."
              }
              tone="warning"
            />
          ) : null}

          <Card>
            <Field
              label="Cari sparepart"
              value={query}
              onChangeText={setQuery}
              placeholder="Nama utuh, SKU, kategori, merek HP, kode..."
              returnKeyType="search"
              keyboardScrollOffset={110}
            />

            <View style={styles.stockToolbar}>
              <Button
                label="Tambah sparepart"
                icon={Plus}
                fullWidth
                onPress={() => router.push(route("part-form"))}
              />
              <View style={styles.toolbarPair}>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Stok masuk"
                    icon={ArrowDownLeft}
                    variant="secondary"
                    compact
                    fullWidth
                    onPress={() => router.push(route("stock-in"))}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Stok keluar"
                    icon={ArrowUpRight}
                    variant="secondary"
                    compact
                    fullWidth
                    onPress={() => router.push(route("stock-out"))}
                  />
                </View>
              </View>
              <ScrollView
                horizontal
                keyboardShouldPersistTaps="handled"
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.utilityChipsRow}
              >
                <Button label="Impor CSV/Excel" icon={FileSpreadsheet} variant="ghost" compact onPress={() => router.push(route("spareparts-import"))} />
                <Button label="Cocokkan tipe HP" variant="ghost" compact onPress={() => router.push(route("compatibility-extract"))} />
                <Button label="Folder baru" icon={Plus} variant="ghost" compact onPress={() => setFolderModal(true)} />
              </ScrollView>
            </View>

            <View style={styles.filters}>
              <Dropdown label="Kategori" value={category} options={["Semua kategori", ...allCategories]} onSelect={setCategory} />
              <Dropdown label="Merek HP" value={brand} options={["Semua merek", ...PHONE_BRANDS]} onSelect={setBrand} />
            </View>

            <View style={styles.statusWrap}>
              <Text style={[styles.hudLabel, { color: palette.textSecondary }]}>STATUS STOK</Text>
              {["Semua status", "Aman", "Menipis", "Habis"].map((item) => (
                <Chip
                  key={item}
                  label={item}
                  selected={status === item}
                  tone={item === "Aman" ? "success" : item === "Menipis" ? "warning" : item === "Habis" ? "danger" : "default"}
                  small
                  onPress={() => setStatus(item)}
                />
              ))}
              {query || category !== "Semua kategori" || brand !== "Semua merek" || status !== "Semua status" ? (
                <Button
                  label="Reset filter"
                  variant="ghost"
                  compact
                  onPress={() => {
                    setQuery("");
                    setCategory("Semua kategori");
                    setBrand("Semua merek");
                    setStatus("Semua status");
                  }}
                />
              ) : null}
            </View>

            <Divider />
            <BodyText muted style={{ fontSize: 13 }}>
              Menampilkan {shown.length} dari {allParts.length} SKU.
            </BodyText>

            {shown.length === 0 ? (
              <StateView
                kind="empty"
                title={allParts.length === 0 ? "Belum ada sparepart terdaftar" : "Tidak ada sparepart yang cocok"}
                message={
                  allParts.length === 0
                    ? "Tambahkan sparepart pertama atau impor dari file CSV/Excel Anda."
                    : "Ubah kata kunci pencarian atau bersihkan filter status dan kategori."
                }
                actionLabel={allParts.length === 0 ? "Tambah sparepart" : "Reset filter"}
                onAction={() => {
                  if (allParts.length === 0) router.push(route("part-form"));
                  else {
                    setQuery("");
                    setCategory("Semua kategori");
                    setBrand("Semua merek");
                    setStatus("Semua status");
                  }
                }}
              />
            ) : (
              grouped.map(({ name, items, unitCount }) => {
                const isOpen = isFolderOpen(name);
                const visibleLimit = folderLimits[name] ?? FOLDER_PAGE_SIZE;
                const visibleItems = isOpen ? items.slice(0, visibleLimit) : [];
                const remaining = items.length - visibleItems.length;
                return (
                  <View key={name} style={[styles.folderGroup, { borderColor: palette.border }]}>
                    <TouchableOpacity
                      activeOpacity={0.78}
                      accessibilityRole="button"
                      onPress={() => toggleFolder(name)}
                      style={[styles.folderHead, { backgroundColor: palette.bg }]}
                    >
                      {isOpen ? <ChevronDown size={17} color={palette.primary} /> : <ChevronRight size={17} color={palette.primary} />}
                      <Text style={[styles.folderTitle, { color: palette.text }]}>{name}</Text>
                      <Text style={[styles.folderCount, { color: palette.caption }]}>{items.length} SKU</Text>
                      <Text style={[styles.folderTotal, { color: palette.textSecondary }]}>
                        {unitCount} unit
                      </Text>
                    </TouchableOpacity>
                    {isOpen ? (
                      <View style={styles.folderBody}>
                        {visibleItems.length > 0 ? (
                          <>
                            {visibleItems.map((part) => (
                              <PartCard
                                key={part.id}
                                part={part}
                                query={deferredQuery}
                                flat
                                onPress={() => router.push(route("stock-card", { id: part.id }))}
                              />
                            ))}
                            {remaining > 0 ? (
                              <Button
                                label={`Tampilkan ${Math.min(remaining, 20)} SKU lagi (${remaining} tersisa)`}
                                variant="secondary"
                                compact
                                fullWidth
                                onPress={() => showMoreInFolder(name)}
                              />
                            ) : null}
                          </>
                        ) : (
                          <Text style={[styles.emptyFolder, { color: palette.caption }]}>
                            Folder kosong. Tambahkan barang ke kategori ini lewat tombol Tambah barang.
                          </Text>
                        )}
                      </View>
                    ) : null}
                  </View>
                );
              })
            )}
          </Card>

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
    </PageFrame>
  );
}

export function PartFormScreen({ partId }: { partId?: string }) {
  const editing = Boolean(partId);
  const existingQuery = useSparepart(partId);
  const existing = existingQuery.data;

  return (
    <PageFrame
      screen="part-form"
      eyebrow="Master sparepart"
      title={editing ? "Edit sparepart" : "Tambah sparepart"}
      description="Simpan nama barang utuh, SKU, harga modal/jual, dan ambang stok minim."
    >
      {editing && existingQuery.isLoading ? (
        <StateView kind="loading" title="Memuat detail sparepart" />
      ) : (
        <PartFormBody key={existing?.id ?? "new"} partId={partId} existing={existing} />
      )}
    </PageFrame>
  );
}

function PartFormBody({ partId, existing }: { partId?: string; existing?: SparepartDto }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const editing = Boolean(partId);

  const [shop, setShop] = useState(existing?.shop || "Kyy");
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
  const [cost, setCost] = useState(String(existing?.costPrice ?? 0));
  const [sell, setSell] = useState(String(existing?.sellPrice ?? 0));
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

  const parsedCost = Number(cost.replace(/[^\d]/g, "")) || 0;
  const parsedSell = Number(sell.replace(/[^\d]/g, "")) || 0;
  const parsedStock = Number(stock.replace(/[^\d]/g, "")) || 0;
  const parsedLow = Number(lowAt.replace(/[^\d]/g, "")) || 0;
  const parsedSafe = Number(safeAt.replace(/[^\d]/g, "")) || 0;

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
        shop: shop.trim() || "Kyy",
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

  async function archivePart() {
    if (!partId) return;
    Alert.alert("Arsipkan sparepart?", `Barang ${sku} tidak akan tampil di daftar aktif.`, [
      { text: "Batal", style: "cancel" },
      {
        text: "Arsipkan",
        style: "destructive",
        onPress: async () => {
          try {
            await logixApi.deleteSparepart(partId);
            await queryClient.invalidateQueries({ queryKey: ["spareparts"] });
            router.replace(route("spareparts"));
          } catch (error) {
            Alert.alert("Gagal mengarsipkan", errorMessage(error));
          }
        },
      },
    ]);
  }

  return (
    <Card>
      <SectionTitle title="Informasi barang" />
      <Field
        label="Nama barang utuh"
        value={name}
        onChangeText={setName}
        placeholder="Contoh: LCD+TS REDMI NOTE 10 BLACK ORI SUPER/47152"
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
          placeholder="Kyy"
          returnKeyType="next"
        />
      </View>
      <View style={styles.filters}>
        <Dropdown label="Kategori" value={category} options={[...DEFAULT_CATEGORIES]} onSelect={setCategory} />
        <Field
          label="Merek part"
          value={partBrand}
          onChangeText={setPartBrand}
          placeholder="ORI Super / Black Meetoo"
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
          onChangeText={(v) => setCost(cleanDigits(v))}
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
          onChangeText={(v) => setSell(cleanDigits(v))}
          keyboardType="numeric"
          placeholder="0 (belum diisi)"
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
          label="Menipis <="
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
          label="Aman >="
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
            ? "Barang tetap bisa disimpan dan akan ditandai agar dilengkapi sebelum dijual di kasir."
            : `Status otomatis: ${parsedStock <= 0 ? "Habis" : parsedStock <= parsedLow || parsedStock < parsedSafe ? "Menipis" : "Aman"}.`
        }
        tone={parsedSell === 0 ? "warning" : "info"}
      />

      <View style={styles.formActionsStack}>
        <Button label={editing ? "Simpan perubahan" : "Simpan barang"} fullWidth loading={saving} onPress={() => void save()} />
        <View style={styles.toolbarPair}>
          <View style={{ flex: 1 }}>
            <Button label="Batal" variant="ghost" compact fullWidth onPress={() => router.back()} />
          </View>
          {editing ? (
            <View style={{ flex: 1 }}>
              <Button label="Arsipkan" icon={Trash2} variant="danger" compact fullWidth onPress={() => void archivePart()} />
            </View>
          ) : null}
        </View>
      </View>
      {editing ? (
        <Text style={[styles.rowSub, { color: palette.caption }]}>
          Mengubah jumlah stok di formulir ini otomatis mencatat riwayat penyesuaian di kartu stok.
        </Text>
      ) : null}
    </Card>
  );
}

export function StockMoveScreen({ direction, initialPartId }: { direction: "in" | "out"; initialPartId?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const incoming = direction === "in";
  const partsQuery = useSpareparts();
  const parts = useMemo(() => partsQuery.data?.data ?? [], [partsQuery.data]);

  const [selectedId, setSelectedId] = useState(initialPartId ?? "");
  const [search, setSearch] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitCostInput, setUnitCostInput] = useState<string | null>(null);
  const [supplier, setSupplier] = useState("");
  const [reason, setReason] = useState(incoming ? "Restok pembelian" : "Rusak");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const selected = parts.find((item) => item.id === selectedId) ?? parts[0];
  const unitCost = unitCostInput ?? (selected && incoming ? String(selected.costPrice) : "");

  const filteredParts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return parts.slice(0, 12);
    return parts
      .filter((item) => `${item.sku} ${item.name} ${item.category}`.toLowerCase().includes(q))
      .slice(0, 15);
  }, [parts, search]);

  const qtyNum = Number(quantity.replace(/[^\d]/g, "")) || 0;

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
        ...(incoming && unitCost ? { unitCost: Number(unitCost.replace(/[^\d]/g, "")) || 0, updateCostPrice: true } : {}),
        ...(incoming && supplier.trim() ? { supplier: supplier.trim() } : {}),
        reason: reason.trim() || undefined,
        note: note.trim() || undefined,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["spareparts"] }),
        queryClient.invalidateQueries({ queryKey: ["sparepart", selected.id] }),
        queryClient.invalidateQueries({ queryKey: ["sparepart-movements", selected.id] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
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
    <PageFrame
      screen={incoming ? "stock-in" : "stock-out"}
      eyebrow="Mutasi stok"
      title={incoming ? "Barang masuk" : "Barang keluar"}
      description={
        incoming
          ? "Catat pembelian atau restok barang dengan cepat."
          : "Catat pengeluaran sparepart di luar transaksi servis (rusak, hilang, retur)."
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
          <Field
            label="Cari barang (SKU atau nama)"
            value={search}
            onChangeText={setSearch}
            placeholder="Ketik SKU atau nama barang..."
            returnKeyType="search"
            keyboardScrollOffset={170}
          />
          <View style={styles.pickerList}>
            {filteredParts.map((item) => {
              const active = item.id === selected.id;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  onPress={() => {
                    Keyboard.dismiss();
                    setSelectedId(item.id);
                    setUnitCostInput(null);
                  }}
                  style={[
                    styles.pickerRow,
                    { borderColor: active ? palette.dark : palette.border, backgroundColor: active ? palette.yellowSoft : palette.bg },
                  ]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.rowTitle, { color: palette.text }]} numberOfLines={1}>
                      {item.sku} · {item.name}
                    </Text>
                    <Text style={[styles.rowSub, { color: palette.caption }]}>
                      Stok {item.stockQty} unit · Modal {formatRupiah(item.costPrice)}
                    </Text>
                  </View>
                  {active ? <Check size={16} color={palette.primary} /> : null}
                </Pressable>
              );
            })}
          </View>

          <Callout
            title={`Stok saat ini: ${selected.stockQty} unit`}
            message={`Setelah disimpan: ${incoming ? selected.stockQty + qtyNum : Math.max(0, selected.stockQty - qtyNum)} unit (${selected.sku}).`}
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
                onChangeText={(v) => setUnitCostInput(cleanDigits(v))}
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

          <View style={styles.buttonRow}>
            <Button label="Batal" variant="ghost" onPress={() => router.back()} />
            <Button
              label={incoming ? "Simpan stok masuk" : "Simpan stok keluar"}
              icon={incoming ? ArrowDownLeft : ArrowUpRight}
              loading={saving}
              onPress={() => void submit()}
            />
          </View>
        </Card>
      )}
    </PageFrame>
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

  return (
    <PageFrame
      screen="stock-card"
      eyebrow="Kartu stok"
      title={part ? part.sku : "Kartu stok"}
      description={part?.name ?? "Riwayat mutasi masuk, keluar, retur, dan penyesuaian per sparepart."}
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
          message="Pilih sparepart dari Master Sparepart untuk melihat kartu stoknya."
          actionLabel="Buka daftar sparepart"
          onAction={() => router.push(route("spareparts"))}
        />
      ) : (
        <>
          <Card>
            <SectionTitle title="Ringkasan barang" action="Edit barang" onAction={() => router.push(route("part-form", { id: part.id }))} />
            <Text style={[styles.modelTitle, { color: palette.text }]}>{part.name}</Text>
            <Text style={[styles.rowSub, { color: palette.caption }]}>
              {part.sku} · {part.category}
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
                label="Modal / Jual"
                value={part.sellPriceMissing ? "Jual belum diisi" : formatRupiah(part.sellPrice)}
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
              title={`Kompatibel dengan ${part.compatibleModels.length} tipe HP`}
              action="Atur manual"
              onAction={openCompatModal}
            />
            {part.compatibleModels.length === 0 ? (
              <BodyText muted style={{ fontSize: 13 }}>
                Belum ada tipe HP yang terhubung ke sparepart ini.
              </BodyText>
            ) : (
              <View style={styles.wrapRow}>
                {part.compatibleModels.map((model) => (
                  <Chip
                    key={model.id}
                    label={`${model.brand} ${model.modelName}`}
                    small
                  />
                ))}
              </View>
            )}
            <View style={styles.wrapRow}>
              <Button label="Atur tipe HP" variant="secondary" compact onPress={openCompatModal} />
              <Button label="Cocokkan otomatis" variant="ghost" compact onPress={() => router.push(route("compatibility-extract"))} />
            </View>
          </Card>

          <Card>
            <SectionTitle title="Riwayat mutasi" />
            <View style={styles.wrapRow}>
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
            </View>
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
              movements.map((movement) => {
                const positive = movement.movement_type === "in" || movement.movement_type === "return";
                const tone =
                  movement.movement_type === "out"
                    ? palette.warning
                    : movement.movement_type === "adjust"
                      ? palette.primary
                      : palette.success;
                return (
                  <View key={movement.id} style={[styles.movement, { borderBottomColor: palette.border }]}>
                    <View style={[styles.movementIcon, { borderColor: `${tone}88` }]}>
                      <Text style={{ color: tone, fontWeight: "800" }}>
                        {movement.movement_type === "out" ? "-" : movement.movement_type === "adjust" ? "~" : "+"}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.rowTitle, { color: palette.text }]}>
                        {movement.reason || movement.movement_type.toUpperCase()}
                      </Text>
                      <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
                        Dicatat oleh {movement.recorded_by}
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
                <BodyText muted style={{ fontSize: 12 }}>
                  Pilih satu atau beberapa tipe HP untuk {part.sku} ({compatSelected.length} dipilih).
                </BodyText>
                <Field
                  label="Cari tipe HP atau kode model"
                  value={compatQuery}
                  onChangeText={setCompatQuery}
                  placeholder="Contoh: Galaxy A12, Redmi Note 10, OPPO A57"
                  returnKeyType="search"
                  keyboardScrollOffset={120}
                />
                <View style={styles.pickerList}>
                  {filteredModels.map((model) => {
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
                          {
                            borderColor: checked ? palette.dark : palette.border,
                            backgroundColor: checked ? palette.yellowSoft : palette.bg,
                          },
                        ]}
                      >
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[styles.rowTitle, { color: palette.text }]} numberOfLines={1}>
                            {model.brand} {model.model_name}
                          </Text>
                          <Text style={[styles.rowSub, { color: palette.caption }]} numberOfLines={1}>
                            {model.model_codes || "Tanpa kode"}
                          </Text>
                        </View>
                        {checked ? <Check size={16} color={palette.dark} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.buttonRow}>
                  <Button
                    label="Batal"
                    variant="ghost"
                    onPress={() => {
                      Keyboard.dismiss();
                      setCompatOpen(false);
                    }}
                  />
                  <Button label="Simpan" loading={savingCompat} onPress={() => void saveCompatibility()} />
                </View>
              </View>
            </ModalKeyboardFrame>
          </Modal>
        </>
      )}
    </PageFrame>
  );
}

export function ImportScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const [pickedFile, setPickedFile] = useState<{ uri: string; name: string; mimeType?: string | null } | null>(null);
  const [preview, setPreview] = useState<ImportPreviewDto | null>(null);
  const [mode, setMode] = useState<"skip" | "update">("update");
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);

  async function chooseFile() {
    const result = await DocumentPicker.getDocumentAsync({
      type: ["text/csv", "text/comma-separated-values", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "*/*"],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setPickedFile({ uri: asset.uri, name: asset.name, mimeType: asset.mimeType });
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
        shop: row.shop ?? "Kyy",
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
      Alert.alert("Tidak ada baris valid", "Perbaiki kolom SKU atau angka pada file Anda lalu coba lagi.");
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
        [{ text: "Buka Master Sparepart", onPress: () => router.replace(route("spareparts")) }],
      );
    } catch (error) {
      Alert.alert("Impor gagal", errorMessage(error));
    } finally {
      setCommitting(false);
    }
  }

  return (
    <PageFrame
      screen="spareparts-import"
      eyebrow="Master sparepart"
      title="Impor CSV / Excel"
      description="Unggah file berkolom Toko, SKU, Nama, Kategori, Merek HP, Merek Part, Stok, Menipis, Aman, Modal, Jual."
    >
      <Card>
        <SectionTitle title="1. Pilih file spreadsheet" />
        <Callout
          title={pickedFile ? pickedFile.name : "Belum ada file dipilih"}
          message="Margin dan status dihitung otomatis. SKU dipakai agar barang tidak ganda."
          tone={pickedFile ? "success" : "info"}
        />
        <View style={styles.buttonRow}>
          <Button label="Pilih file CSV / Excel" icon={FileSpreadsheet} variant="secondary" onPress={() => void chooseFile()} />
          <Button label="Pratinjau isi file" loading={loading} disabled={!pickedFile} onPress={() => void runPreview()} />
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
            <SectionTitle title="2. Aturan SKU yang sudah ada" />
            <View style={styles.wrapRow}>
              <Chip label="Perbarui yang sudah ada" selected={mode === "update"} onPress={() => setMode("update")} />
              <Chip label="Lewati SKU yang sudah ada" selected={mode === "skip"} onPress={() => setMode("skip")} />
            </View>
            <Divider />
            <SectionTitle title={`Pratinjau (${Math.min(preview.rows.length, 15)} dari ${preview.totalRows} baris)`} />
            {preview.rows.slice(0, 15).map((row) => (
              <View key={`${row.rowNumber}-${row.sku}`} style={[styles.previewRow, { borderBottomColor: palette.border }]}>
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
              loading={committing}
              onPress={() => void commitImport()}
            />
          </Card>
        </>
      ) : null}
    </PageFrame>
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
      Alert.alert("Kompatibilitas disimpan", `${res.linksAttempted} tautan kompatibilitas ditambahkan untuk ${res.processedParts} barang.`, [
        { text: "Kembali ke stok", onPress: () => router.replace(route("spareparts")) },
      ]);
    } catch (error) {
      Alert.alert("Gagal menyimpan", errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageFrame
      screen="compatibility-extract"
      eyebrow="Kompatibilitas"
      title="Cocokkan dari nama barang"
      description="Tinjau pasangan tipe HP yang dibaca otomatis dari nama sparepart sebelum disimpan."
      refreshing={proposalsQuery.isRefetching}
      onRefresh={() => void proposalsQuery.refetch()}
    >
      <Callout
        title="Pratinjau sebelum simpan"
        message="Tidak ada tautan yang disimpan otomatis. Centang barang yang usulannya sesuai, lalu simpan sekaligus."
        tone="info"
      />
      {proposalsQuery.isLoading ? (
        <StateView kind="loading" title="Mencocokkan nama sparepart" message="Mencari tipe HP yang cocok dengan nama barang." />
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
          actionLabel="Kembali ke Master Sparepart"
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
          {entries.map((entry) => {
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
                style={[styles.suggestionCard, { borderBottomColor: palette.border }]}
              >
                <View
                  style={[
                    styles.checkBox,
                    { borderColor: checked ? palette.dark : palette.borderStrong, backgroundColor: checked ? palette.yellow : "transparent" },
                  ]}
                >
                  {checked ? <Check size={14} color={palette.dark} /> : null}
                </View>
                <View style={{ flex: 1, gap: 6, minWidth: 0 }}>
                  <Text style={[styles.rowTitle, { color: palette.text }]}>{entry.name}</Text>
                  <Text style={[styles.rowSub, { color: palette.caption }]}>{entry.sku}</Text>
                  <View style={styles.wrapRow}>
                    {newModels.map((model) => (
                      <Chip key={model.modelId} label={`${model.brand} ${model.modelName}`} tone="warning" small />
                    ))}
                  </View>
                </View>
              </Pressable>
            );
          })}
          <Button
            label={`Simpan ${selectedIds.length} usulan terpilih`}
            loading={saving}
            disabled={selectedIds.length === 0}
            onPress={() => void applySelected()}
          />
        </Card>
      )}
    </PageFrame>
  );
}

const styles = StyleSheet.create({
  heroBand: {
    position: "relative",
    width: "100%",
    paddingBottom: 6,
  },
  heroYellowBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 108,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  heroInner: {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    paddingHorizontal: space[4],
    paddingTop: 4,
    gap: 16,
  },
  folderTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  todayPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.chip,
  },
  todayPillText: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  miniPeriodRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  miniPeriodBtn: {
    minWidth: 36,
    minHeight: 28,
    paddingHorizontal: 9,
    borderRadius: radius.chip,
    alignItems: "center",
    justifyContent: "center",
  },
  miniPeriodText: {
    fontSize: 10,
    fontWeight: "700",
  },
  inlineLinkHit: {
    minHeight: 34,
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  inlineLinkText: {
    fontSize: 12,
    fontWeight: "700",
  },
  folderSubtitle: {
    fontSize: 12,
    fontWeight: "500",
    marginTop: -6,
  },
  ringsRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingVertical: 2,
  },
  folderFootStrip: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: 1,
    paddingTop: 12,
    marginTop: 2,
  },
  folderFootCell: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  folderFootDiv: {
    width: 1,
    height: 28,
  },
  folderFootLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  folderFootVal: {
    fontSize: 15,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  catSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 2,
  },
  catSectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  catCountPill: {
    minWidth: 22,
    height: 20,
    borderRadius: radius.chip,
    borderWidth: 1,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  catCountText: {
    fontSize: 11,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  catCardsRow: {
    flexDirection: "row",
    gap: 14,
  },
  featuredCatCard: {
    borderRadius: radius.card,
    padding: 16,
    minHeight: 206,
    justifyContent: "space-between",
    gap: 10,
  },
  catIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  catBadgeDark: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: radius.chip,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  catBadgeDarkText: {
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  catBadgeLight: {
    alignSelf: "flex-start",
    borderRadius: radius.chip,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  catBadgeLightText: {
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  catTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "700",
  },
  catProgressWrap: {
    gap: 7,
  },
  catMetric: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.3,
    fontVariant: ["tabular-nums"],
  },
  recentSection: {
    gap: 10,
  },
  ordersCard: {
    borderRadius: radius.row,
    borderWidth: 1,
    overflow: "hidden",
  },
  orderRow: {
    minHeight: 62,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  orderIconTile: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  orderNo: {
    fontSize: 13,
    fontWeight: "700",
  },
  orderCustomer: {
    fontSize: 13,
    fontWeight: "400",
  },
  orderRight: {
    alignItems: "flex-end",
    gap: 4,
  },
  orderPrice: {
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  seeAllPill: {
    alignSelf: "center",
    minHeight: 36,
    paddingHorizontal: 20,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  seeAllText: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  pressedScale: {
    transform: [{ scale: 0.97 }],
    opacity: 0.92,
  },
  stockToolbar: { gap: 10 },
  toolbarPair: { flexDirection: "row", gap: 10 },
  utilityChipsRow: { flexDirection: "row", gap: 8, paddingVertical: 2 },
  formActionsStack: { gap: 10, marginTop: 4 },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  periodRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chartBars: { height: 150, flexDirection: "row", alignItems: "flex-end", gap: 8, paddingTop: 8 },
  chartColumn: { flex: 1, minWidth: 0, alignItems: "center", gap: 6, height: "100%", justifyContent: "flex-end" },
  barTrack: { flex: 1, width: "100%", maxWidth: 28, borderBottomWidth: 1, justifyContent: "flex-end" },
  bar: { width: "100%", borderTopLeftRadius: 8, borderTopRightRadius: 8, minHeight: 5 },
  chartLabel: { fontSize: 10, fontWeight: "700", fontVariant: ["tabular-nums"] },
  dayDetail: {
    borderWidth: 1,
    borderRadius: radius.field,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  dayDetailDate: { fontSize: 11, fontWeight: "700", fontVariant: ["tabular-nums"] },
  dayDetailVal: { fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  alertRow: {
    minHeight: 58,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: 1,
  },
  rowTitle: { fontSize: 13, fontWeight: "700", lineHeight: 18 },
  rowSub: { fontSize: 12, lineHeight: 17 },
  rowValue: { fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  twoCols: { flexDirection: "row", flexWrap: "wrap", gap: space[3] },
  halfCard: { flex: 1, minWidth: 220 },
  donutWrap: { alignItems: "center", justifyContent: "center", alignSelf: "center", marginVertical: 4 },
  donutCenter: { position: "absolute", alignItems: "center", justifyContent: "center" },
  donutValue: { fontSize: 12, fontWeight: "800", fontVariant: ["tabular-nums"] },
  miniRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  actionGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  actionTile: {
    width: "46%",
    flexGrow: 1,
    minHeight: 56,
    padding: 10,
    borderWidth: 1,
    borderRadius: radius.tile,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  actionTileIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  actionText: { fontSize: 12, fontWeight: "700", flexShrink: 1 },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7 },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  statusWrap: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7 },
  hudLabel: { fontFamily: "monospace", fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  folderGroup: { borderWidth: 1, borderRadius: radius.field, overflow: "hidden" },
  folderHead: { minHeight: 48, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 8 },
  folderBody: { padding: 10, gap: 10 },
  folderTitle: { fontSize: 13, fontWeight: "800" },
  folderCount: { fontSize: 11, flex: 1 },
  folderTotal: { fontSize: 11, fontFamily: "monospace" },
  emptyFolder: { fontSize: 12, padding: 8 },
  buttonRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8, marginTop: 4 },
  modelTitle: { fontSize: 15, fontWeight: "700", lineHeight: 21 },
  movement: {
    minHeight: 72,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  movementIcon: { width: 34, height: 34, borderWidth: 1, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  previewRow: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, gap: 4 },
  suggestionCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  checkBox: { width: 24, height: 24, borderWidth: 1, borderRadius: 6, alignItems: "center", justifyContent: "center", marginTop: 2 },
  pickerList: { gap: 7 },
  pickerRow: {
    minHeight: 54,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderRadius: radius.field,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  kpiStrip: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: radius.field,
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  kpiCell: { flex: 1, alignItems: "center", gap: 2, minWidth: 0, paddingHorizontal: 4 },
  kpiDiv: { width: 1, height: 26 },
  kpiLabel: { fontSize: 9, fontWeight: "700", letterSpacing: 0.4 },
  kpiValue: { fontSize: 13, fontWeight: "800", fontVariant: ["tabular-nums"] },
  rankBarItem: { gap: 4, paddingVertical: 4 },
  syncFootNote: { fontSize: 11, textAlign: "center", paddingBottom: 4 },
  compatModalCard: { borderWidth: 1, borderRadius: radius.sheet, padding: space[5], gap: space[3] },
  compatModalTitle: { fontSize: 18, fontWeight: "700" },
});

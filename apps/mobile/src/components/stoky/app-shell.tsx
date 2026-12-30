import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Animated,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePathname, useRouter } from "expo-router";
import {
  ArrowRight,
  ChevronLeft,
  Clock3,
  CloudOff,
  House,
  Package,
  ReceiptText,
  ScanLine,
  Search,
  UserRound,
  X,
} from "lucide-react-native";
import { useReducedMotion } from "@/components/logix/design-widgets";
import { StorefrontMark } from "@/components/logix/logo";
import { useSpareparts, useTransactions } from "@/features/logix/hooks";
import { statusLabel } from "@/features/logix/types";
import { useAccessibility, useThemeColors } from "@/lib/accessibility-context";
import { resolveMediaUrl } from "@/lib/api/client";
import { authClient } from "@/lib/auth-client";
import { KeyboardAwareScrollView } from "@/lib/keyboard-scroll";
import { useOfflineStatus } from "@/lib/offline-store";
import { useKeyboardInset } from "@/lib/use-keyboard-inset";
import { radius, shadows, space } from "@/theme/tokens";

const FAB_OVERHANG = 26;

const NAV_GROUPS = {
  home: ["/", "dashboard"],
  stock: [
    "spareparts",
    "part-form",
    "stock-in",
    "stock-out",
    "stock-card",
    "services",
    "spareparts-import",
    "compatibility-extract",
  ],
  payments: ["transactions", "cashier", "transaction-detail", "customers", "offline-queue", "receipt"],
  scan: ["scan-camera", "scan-result", "scan-history", "learning-summary"],
  account: ["shop-settings", "profile", "reports"],
};

export function AppShell({
  screen,
  eyebrow,
  title,
  description,
  refreshing = false,
  onRefresh,
  headerTone = "light",
  hidePageIntro = false,
  showSearchBar,
  heroHeader,
  children,
}: {
  screen: string;
  eyebrow: string;
  title: string;
  description?: string;
  refreshing?: boolean;
  onRefresh?: () => void;
  headerTone?: "light" | "yellow";
  hidePageIntro?: boolean;
  showSearchBar?: boolean;
  heroHeader?: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const palette = useThemeColors();
  const { highContrast } = useAccessibility();
  const reducedMotion = useReducedMotion();
  const { data: session } = authClient.useSession();
  const offline = useOfflineStatus();

  const [query, setQuery] = useState("");
  const [pullRefreshing, setPullRefreshing] = useState(false);
  const topInset = Math.max(insets.top, Platform.OS === "android" ? RNStatusBar.currentHeight ?? 0 : 0);
  const keyboard = useKeyboardInset({ topOffset: topInset });
  const [fabScale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!pullRefreshing || refreshing) return;
    const timer = setTimeout(() => setPullRefreshing(false), 450);
    return () => clearTimeout(timer);
  }, [pullRefreshing, refreshing]);

  function handlePullRefresh() {
    if (!onRefresh) return;
    setPullRefreshing(true);
    onRefresh();
  }

  const searchEnabled = showSearchBar ?? screen === "dashboard";

  const normalized = query.trim().toLowerCase();
  const sparepartsQuery = useSpareparts();
  const txQuery = useTransactions();

  const allParts = useMemo(() => sparepartsQuery.data?.data ?? [], [sparepartsQuery.data]);
  const allTx = useMemo(() => txQuery.data?.data ?? [], [txQuery.data]);

  const lowStockCount = useMemo(
    () => allParts.filter((part) => part.stockStatus !== "aman").length,
    [allParts],
  );
  const unpaidCount = useMemo(
    () => allTx.filter((item) => item.status === "unpaid").length,
    [allTx],
  );
  const hasAvatarAlert = lowStockCount > 0 || !offline.isOnline || offline.queue.length > 0;
  const hasReceiptAlert = unpaidCount > 0 || offline.queue.length > 0;

  const suggestions = useMemo(() => {
    if (normalized.length < 2) return [];
    const partHits = allParts
      .filter((part) =>
        `${part.name} ${part.sku} ${part.category} ${part.phoneBrands} ${part.partBrand} ${part.supplierCode}`
          .toLowerCase()
          .includes(normalized),
      )
      .slice(0, 3)
      .map((part) => ({
        key: `part-${part.id}`,
        title: part.name,
        note: `${part.sku} · ${part.category} · Stok ${part.stockQty}`,
        onPress: () => router.push({ pathname: "/[screen]", params: { screen: "stock-card", id: part.id } }),
      }));

    const txHits = allTx
      .filter((item) =>
        `${item.invoice_no} ${item.customer_name ?? ""} ${item.phone_model ?? ""}`.toLowerCase().includes(normalized),
      )
      .slice(0, 3)
      .map((item) => ({
        key: `tx-${item.id}`,
        title: item.invoice_no,
        note: `${item.customer_name ?? "Pelanggan umum"} · ${statusLabel(item.status)}`,
        onPress: () => router.push({ pathname: "/[screen]", params: { screen: "transaction-detail", id: item.id } }),
      }));

    return [...partHits, ...txHits];
  }, [normalized, allParts, allTx, router]);

  function submitSearch() {
    const text = query.trim();
    if (!text) return;
    Keyboard.dismiss();
    setQuery("");
    router.push({ pathname: "/[screen]", params: { screen: "spareparts", q: text } });
  }

  const pathKey = pathname === "/" ? "/" : pathname.split("/").filter(Boolean).at(-1) ?? screen;
  const activeKey = NAV_GROUPS.home.includes(pathKey) || NAV_GROUPS.home.includes(screen)
    ? "home"
    : NAV_GROUPS.stock.includes(pathKey) || NAV_GROUPS.stock.includes(screen)
      ? "stock"
      : NAV_GROUPS.payments.includes(pathKey) || NAV_GROUPS.payments.includes(screen)
        ? "payments"
        : NAV_GROUPS.scan.includes(pathKey) || NAV_GROUPS.scan.includes(screen)
          ? "scan"
          : "account";

  const isDashboard = activeKey === "home";
  const userName = session?.user.name ?? "Pengguna";
  const avatarUri = resolveMediaUrl(session?.user.avatarUrl);
  const topBg = headerTone === "yellow" ? palette.yellow : palette.bg;

  function handleBackPress() {
    Keyboard.dismiss();
    if (!isDashboard && router.canGoBack()) {
      router.back();
    } else if (!isDashboard) {
      router.push("/");
    } else {
      router.push({ pathname: "/[screen]", params: { screen: "shop-settings" } });
    }
  }

  function pressFabIn() {
    if (reducedMotion) return;
    Animated.timing(fabScale, { toValue: 0.92, duration: 110, useNativeDriver: true }).start();
  }

  function pressFabOut() {
    if (reducedMotion) return;
    Animated.spring(fabScale, { toValue: 1, friction: 5, tension: 200, useNativeDriver: true }).start();
  }

  const headerTitle = (title || eyebrow).toUpperCase();
  const navBottomPad = Math.max(insets.bottom, 8);
  const navBarHeight = 62 + navBottomPad;
  const navFullHeight = navBarHeight + FAB_OVERHANG;
  const navSlotHeight = keyboard.navCollapse.interpolate({
    inputRange: [0, 1],
    outputRange: [0, navFullHeight],
  });
  const navSlotMarginTop = keyboard.navCollapse.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -FAB_OVERHANG],
  });
  const navTranslateY = keyboard.progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, navFullHeight],
  });

  return (
    <View style={[styles.safe, { backgroundColor: topBg, paddingTop: topInset }]}>
      <Animated.View
        onLayout={keyboard.onLayout}
        style={[
          styles.bodyStage,
          { backgroundColor: palette.bg, paddingBottom: keyboard.animatedInset },
        ]}
      >
        <KeyboardAvoidingView
          style={styles.scroll}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          keyboardVerticalOffset={Platform.OS === "ios" ? topInset : 0}
        >
        <KeyboardAwareScrollView
          keyboard={keyboard}
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: keyboard.visible ? 72 : 48 },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "none"}
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={pullRefreshing}
                onRefresh={handlePullRefresh}
                tintColor={palette.dark}
                colors={[palette.dark]}
              />
            ) : undefined
          }
        >
          <View style={{ backgroundColor: topBg }}>
            <View style={styles.topbar}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isDashboard ? "Buka pengaturan toko" : "Kembali"}
                onPress={handleBackPress}
                style={styles.backBtn}
              >
                <ChevronLeft size={24} color={palette.text} strokeWidth={2.5} />
              </Pressable>

              <View style={styles.centerTitleWrap}>
                <Text accessibilityRole="header" style={[styles.headerTitle, { color: palette.text }]} numberOfLines={1}>
                  {headerTitle}
                </Text>
                {!offline.isOnline || offline.queue.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Lihat antrean transaksi offline"
                    onPress={() => router.push({ pathname: "/[screen]", params: { screen: "offline-queue" } })}
                    style={[
                      styles.offlinePill,
                      {
                        backgroundColor: !offline.isOnline ? palette.dangerSoft : palette.warningSoft,
                        borderColor: !offline.isOnline ? `${palette.danger}44` : `${palette.warning}55`,
                      },
                    ]}
                  >
                    {!offline.isOnline ? (
                      <CloudOff size={11} color={palette.danger} />
                    ) : (
                      <Clock3 size={11} color={palette.warning} />
                    )}
                    <Text
                      style={[
                        styles.offlinePillText,
                        { color: !offline.isOnline ? palette.danger : palette.warning },
                      ]}
                    >
                      {!offline.isOnline
                        ? offline.queue.length
                          ? `OFFLINE · ${offline.queue.length}`
                          : "OFFLINE"
                        : `ANTREAN ${offline.queue.length}`}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Buka profil ${userName}`}
                onPress={() => router.push({ pathname: "/[screen]", params: { screen: "profile" } })}
                style={styles.avatarWrap}
              >
                <View
                  style={[
                    styles.avatar,
                    {
                      backgroundColor: palette.surface,
                      borderColor: highContrast ? palette.borderStrong : "transparent",
                    },
                    !highContrast && shadows.soft,
                  ]}
                >
                  {avatarUri ? (
                    <Image source={{ uri: avatarUri }} style={styles.avatarImage} resizeMode="cover" />
                  ) : (
                    <StorefrontMark size={26} />
                  )}
                </View>
                {hasAvatarAlert ? (
                  <View
                    style={[
                      styles.notifDot,
                      { backgroundColor: palette.orange, borderColor: topBg },
                    ]}
                  />
                ) : null}
              </Pressable>
            </View>

            {searchEnabled ? (
              <View style={styles.searchWrap}>
                <View
                  style={[
                    styles.searchBox,
                    {
                      backgroundColor: palette.surface,
                      borderColor: highContrast ? palette.borderStrong : palette.border,
                    },
                    !highContrast && shadows.soft,
                  ]}
                >
                  <Search size={17} color={palette.caption} strokeWidth={2.2} />
                  <TextInput
                    accessibilityLabel="Cari sparepart, SKU, atau invoice"
                    placeholder="Cari stok, SKU, atau invoice..."
                    placeholderTextColor={palette.textMuted}
                    value={query}
                    onChangeText={setQuery}
                    onSubmitEditing={submitSearch}
                    returnKeyType="search"
                    style={[styles.searchInput, { color: palette.text }]}
                  />
                  {query ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Hapus pencarian"
                      onPress={() => setQuery("")}
                      style={styles.clearSearch}
                    >
                      <X size={16} color={palette.textSecondary} />
                    </Pressable>
                  ) : null}
                </View>
                {suggestions.length > 0 ? (
                  <View
                    style={[
                      styles.suggestions,
                      { backgroundColor: palette.surface, borderColor: palette.borderStrong },
                      !highContrast && shadows.card,
                    ]}
                  >
                    {suggestions.map((item) => (
                      <Pressable
                        key={item.key}
                        accessibilityRole="button"
                        onPress={() => {
                          Keyboard.dismiss();
                          setQuery("");
                          item.onPress();
                        }}
                        style={[styles.suggestion, { borderBottomColor: palette.border }]}
                      >
                        <View style={styles.suggestionCopy}>
                          <Text style={[styles.suggestionTitle, { color: palette.text }]} numberOfLines={1}>
                            {item.title}
                          </Text>
                          <Text style={[styles.suggestionNote, { color: palette.caption }]} numberOfLines={1}>
                            {item.note}
                          </Text>
                        </View>
                        <ArrowRight size={15} color={palette.yellowText} />
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>

          {heroHeader}

          <View style={styles.content}>
            {!hidePageIntro && description ? (
              <View style={styles.pageIntro}>
                <Text style={[styles.description, { color: palette.textSecondary }]}>{description}</Text>
              </View>
            ) : null}
            {children}
          </View>
        </KeyboardAwareScrollView>
        </KeyboardAvoidingView>

        <Animated.View
          pointerEvents={keyboard.visible ? "none" : "box-none"}
          style={{
            height: navSlotHeight,
            marginTop: navSlotMarginTop,
            opacity: keyboard.navCollapse,
            overflow: "hidden",
          }}
        >
          <Animated.View
            pointerEvents="box-none"
            style={[
              styles.navBar,
              {
                height: navFullHeight,
                transform: [{ translateY: navTranslateY }],
              },
            ]}
          >
            <View
              style={[
                styles.navBackdrop,
                {
                  top: FAB_OVERHANG,
                  backgroundColor: palette.surface,
                  borderTopColor: highContrast ? palette.borderStrong : palette.border,
                },
              ]}
            />
            <View style={[styles.navRow, { marginBottom: navBottomPad }]} pointerEvents="box-none">
              <NavTabButton
                label="Beranda"
                active={activeKey === "home"}
                icon={House}
                onPress={() => {
                  Keyboard.dismiss();
                  router.push("/");
                }}
              />
              <NavTabButton
                label="Stok"
                active={activeKey === "stock"}
                icon={Package}
                onPress={() => {
                  Keyboard.dismiss();
                  router.push("/spareparts");
                }}
              />

              <View style={styles.fabSlot} pointerEvents="box-none">
                <Animated.View style={[styles.fabContainer, { transform: [{ scale: fabScale }] }]}>
                  <TouchableOpacity
                    activeOpacity={0.86}
                    accessibilityRole="button"
                    accessibilityLabel="Pindai tipe HP dengan kamera"
                    onPressIn={pressFabIn}
                    onPressOut={pressFabOut}
                    onPress={() => {
                      Keyboard.dismiss();
                      router.push({ pathname: "/[screen]", params: { screen: "scan-camera" } });
                    }}
                    style={[
                      styles.fabOuterRing,
                      {
                        backgroundColor: palette.surface,
                        borderColor: highContrast ? palette.borderStrong : palette.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.fabCore,
                        {
                          backgroundColor: activeKey === "scan" ? palette.dark : palette.yellow,
                        },
                      ]}
                    >
                      <ScanLine
                        size={23}
                        color={activeKey === "scan" ? palette.yellow : palette.dark}
                        strokeWidth={2.5}
                      />
                    </View>
                  </TouchableOpacity>
                </Animated.View>
              </View>

              <NavTabButton
                label="Transaksi"
                active={activeKey === "payments"}
                icon={ReceiptText}
                showDot={hasReceiptAlert}
                onPress={() => {
                  Keyboard.dismiss();
                  router.push({ pathname: "/[screen]", params: { screen: "transactions" } });
                }}
              />
              <NavTabButton
                label="Toko"
                active={activeKey === "account"}
                icon={UserRound}
                onPress={() => {
                  Keyboard.dismiss();
                  router.push({ pathname: "/[screen]", params: { screen: "shop-settings" } });
                }}
              />
            </View>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

function NavTabButton({
  label,
  active,
  icon: Icon,
  showDot = false,
  onPress,
}: {
  label: string;
  active: boolean;
  icon: typeof House;
  showDot?: boolean;
  onPress: () => void;
}) {
  const palette = useThemeColors();
  const color = active ? palette.dark : palette.caption;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.tab}
    >
      <View style={styles.tabIconWrap}>
        <Icon size={22} color={color} strokeWidth={active ? 2.5 : 1.9} />
        {showDot ? (
          <View style={[styles.tabDot, { backgroundColor: palette.orange, borderColor: palette.surface }]} />
        ) : null}
      </View>
      <Text style={[styles.tabText, { color, fontWeight: active ? "700" : "600" }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  bodyStage: { flex: 1, position: "relative" },
  scroll: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
  },
  topbar: {
    minHeight: 62,
    paddingHorizontal: space[4],
    paddingTop: 6,
    paddingBottom: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  backBtn: {
    width: 44,
    height: 44,
    marginLeft: -8,
    alignItems: "center",
    justifyContent: "center",
  },
  centerTitleWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 8,
  },
  headerTitle: {
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: 0.6,
    textAlign: "center",
  },
  offlinePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  offlinePillText: {
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  avatarWrap: {
    width: 50,
    height: 50,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: { width: 48, height: 48 },
  notifDot: {
    position: "absolute",
    top: 2,
    right: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
  },
  searchWrap: {
    zIndex: 10,
    paddingHorizontal: space[4],
    paddingBottom: 10,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  searchBox: {
    minHeight: 46,
    borderRadius: radius.field,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 14,
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: 16, paddingVertical: 8 },
  clearSearch: { width: 34, height: 34, alignItems: "center", justifyContent: "center" },
  suggestions: {
    marginTop: 6,
    borderWidth: 1,
    borderRadius: radius.row,
    overflow: "hidden",
  },
  suggestion: {
    minHeight: 54,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderBottomWidth: 1,
  },
  suggestionCopy: { flex: 1, gap: 2, minWidth: 0 },
  suggestionTitle: { fontSize: 13, fontWeight: "700" },
  suggestionNote: { fontSize: 11 },
  content: {
    paddingHorizontal: space[4],
    paddingTop: space[3],
    gap: space[4],
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  pageIntro: { marginTop: -4 },
  description: { fontSize: 13, lineHeight: 19 },
  navBar: {
    position: "relative",
    zIndex: 20,
  },
  navBackdrop: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
  },
  navRow: {
    height: 62 + FAB_OVERHANG,
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 8,
  },
  fabSlot: {
    width: 76,
    height: 62 + FAB_OVERHANG,
    alignItems: "center",
    justifyContent: "flex-start",
    paddingTop: 4,
  },
  tab: {
    flex: 1,
    height: 62,
    paddingTop: 4,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  tabIconWrap: {
    position: "relative",
    width: 28,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  tabDot: {
    position: "absolute",
    top: -1,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
  tabText: {
    fontSize: 10,
    letterSpacing: 0.2,
  },
  fabContainer: {
    width: 66,
    height: 66,
    alignItems: "center",
    justifyContent: "center",
  },
  fabOuterRing: {
    width: 66,
    height: 66,
    borderRadius: 33,
    borderWidth: 1,
    padding: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  fabCore: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
  },
});

import { useEffect, useState, type ReactNode } from "react";
import {
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePathname, useRouter } from "expo-router";
import {
  ArrowLeftRight,
  ChevronLeft,
  Clock3,
  CloudOff,
  House,
  Package,
  ScanLine,
  Store,
} from "lucide-react-native";
import { ScalePressable, useReducedMotion } from "@/components/logix/design-widgets";
import { buildAppRoute, isRootTabKey, useRootTabs } from "@/components/logix/root-tabs-context";
import { ThemeBackgroundWave } from "@/components/logix/theme-reveal-overlay";
import { useAccessibility, useThemeColors } from "@/lib/accessibility-context";
import { KeyboardAwareScrollView } from "@/lib/keyboard-scroll";
import { refreshConnectivity, useOfflineStatus } from "@/lib/offline-store";
import { useKeyboardInset } from "@/lib/use-keyboard-inset";
import { fonts, radius, shadows, space } from "@/theme/tokens";

const ROOT_SCREENS = new Set(["dashboard", "spareparts", "scan-camera", "transactions", "shop-settings"]);

const NAV_GROUPS = {
  home: ["/", "dashboard"],
  stock: ["spareparts"],
  payments: ["transactions"],
  scan: ["scan-camera"],
  account: ["shop-settings"],
};

export function AppShell({
  screen,
  title,
  refreshing = false,
  onRefresh,
  headerLeft,
  headerRight,
  hideHeader = false,
  hideBottomNav,
  bottomBarOverride,
  stickyFooter,
  children,
}: {
  screen: string;
  eyebrow?: string;
  title: string;
  description?: string;
  refreshing?: boolean;
  onRefresh?: () => void;
  headerLeft?: ReactNode;
  headerRight?: ReactNode;
  hideHeader?: boolean;
  hideBottomNav?: boolean;
  bottomBarOverride?: ReactNode;
  stickyFooter?: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const palette = useThemeColors();
  const { highContrast, backdropBg, themeWave, completeThemeWave } = useAccessibility();
  const reducedMotion = useReducedMotion();
  const offline = useOfflineStatus();
  const rootTabs = useRootTabs();
  const hostedRootTab = rootTabs.inHost && isRootTabKey(screen) ? screen : null;

  const [pullRefreshing, setPullRefreshing] = useState(false);
  const topInset = Math.max(insets.top, Platform.OS === "android" ? RNStatusBar.currentHeight ?? 0 : 0);
  const keyboard = useKeyboardInset({ topOffset: topInset });
  const [fabScale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!pullRefreshing || refreshing) return;
    const timer = setTimeout(() => setPullRefreshing(false), 420);
    return () => clearTimeout(timer);
  }, [pullRefreshing, refreshing]);

  function handlePullRefresh() {
    if (!onRefresh) return;
    setPullRefreshing(true);
    if (!offline.isOnline) {
      void refreshConnectivity().finally(() => onRefresh());
      return;
    }
    onRefresh();
  }

  const isRootTab = ROOT_SCREENS.has(screen);
  const showBottomDock =
    hostedRootTab !== null
      ? false
      : hideBottomNav !== undefined
        ? !hideBottomNav
        : isRootTab && !stickyFooter;

  useEffect(() => {
    if (!hostedRootTab) return;
    rootTabs.setTabDockOverride(hostedRootTab, bottomBarOverride ?? null);
    return () => rootTabs.setTabDockOverride(hostedRootTab, null);
  }, [bottomBarOverride, hostedRootTab, rootTabs]);

  useEffect(() => {
    if (!hostedRootTab) return;
    rootTabs.setTabKeyboardVisible(hostedRootTab, keyboard.visible);
    return () => rootTabs.setTabKeyboardVisible(hostedRootTab, false);
  }, [hostedRootTab, keyboard.visible, rootTabs]);

  const pathKey = pathname === "/" ? "/" : pathname.split("/").filter(Boolean).at(-1) ?? screen;
  const activeKey =
    NAV_GROUPS.home.includes(pathKey) || NAV_GROUPS.home.includes(screen)
      ? "home"
      : NAV_GROUPS.stock.includes(pathKey) || NAV_GROUPS.stock.includes(screen)
        ? "stock"
        : NAV_GROUPS.payments.includes(pathKey) || NAV_GROUPS.payments.includes(screen)
          ? "payments"
          : NAV_GROUPS.scan.includes(pathKey) || NAV_GROUPS.scan.includes(screen)
            ? "scan"
            : "account";

  function handleBackPress() {
    Keyboard.dismiss();
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  function pressFabIn() {
    if (reducedMotion) return;
    Animated.timing(fabScale, { toValue: 0.91, duration: 85, useNativeDriver: true }).start();
  }

  function pressFabOut() {
    if (reducedMotion) return;
    Animated.spring(fabScale, {
      toValue: 1,
      damping: 16,
      stiffness: 320,
      mass: 0.7,
      useNativeDriver: true,
    }).start();
  }

  const dockBottomPad = 20 + Math.max(insets.bottom, 6);
  const dockHeight = 76 + dockBottomPad;
  const dockSlotHeight = keyboard.navCollapse.interpolate({
    inputRange: [0, 1],
    outputRange: [0, dockHeight],
  });
  const dockTranslateY = keyboard.progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, dockHeight + 24],
  });

  const showOfflineBanner = !offline.isOnline || offline.queue.length > 0;
  const shouldRenderWave = !hostedRootTab || rootTabs.activeTab === hostedRootTab;

  return (
    <View style={[styles.safe, { backgroundColor: backdropBg, paddingTop: topInset }]}>
      {shouldRenderWave ? <ThemeBackgroundWave wave={themeWave} onComplete={completeThemeWave} /> : null}
      <Animated.View
        onLayout={keyboard.onLayout}
        style={[
          styles.bodyStage,
          { paddingBottom: keyboard.animatedInset },
        ]}
      >
        {!hideHeader ? (
          <View style={styles.headerWrap}>
            {headerLeft ? (
              <View style={styles.headerCustomLeft}>{headerLeft}</View>
            ) : isRootTab ? (
              <Text accessibilityRole="header" style={[styles.rootTitle, { color: palette.text }]} numberOfLines={1}>
                {title}
              </Text>
            ) : (
              <View style={styles.subHeaderLeft}>
                <ScalePressable
                  scaleTo={0.9}
                  accessibilityRole="button"
                  accessibilityLabel="Kembali"
                  onPress={handleBackPress}
                  style={styles.backBtn}
                >
                  <ChevronLeft size={24} color={palette.text} strokeWidth={2.2} />
                </ScalePressable>
                <Text accessibilityRole="header" style={[styles.subTitle, { color: palette.text }]} numberOfLines={1}>
                  {title}
                </Text>
              </View>
            )}
            {headerRight ? <View style={styles.headerRight}>{headerRight}</View> : null}
          </View>
        ) : null}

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
              {
                paddingBottom: keyboard.visible
                  ? 48
                  : stickyFooter
                    ? 24
                    : hostedRootTab
                      ? 136 + insets.bottom
                      : showBottomDock || bottomBarOverride
                        ? 28
                        : Math.max(24, insets.bottom + 16),
              },
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "none"}
            refreshControl={
              onRefresh ? (
                <RefreshControl
                  refreshing={pullRefreshing}
                  onRefresh={handlePullRefresh}
                  tintColor={palette.primary}
                  colors={[palette.primary]}
                />
              ) : undefined
            }
          >
            <View style={styles.content}>
              {showOfflineBanner && screen !== "offline-queue" ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Lihat antrean transaksi offline"
                  onPress={() => router.push({ pathname: "/[screen]", params: { screen: "offline-queue" } })}
                  style={[
                    styles.offlineBanner,
                    {
                      backgroundColor: !offline.isOnline ? palette.dangerSoft : palette.warningSoft,
                      borderColor: !offline.isOnline ? `${palette.danger}33` : `${palette.warning}33`,
                    },
                  ]}
                >
                  {!offline.isOnline ? (
                    <CloudOff size={15} color={palette.danger} />
                  ) : (
                    <Clock3 size={15} color={palette.warning} />
                  )}
                  <Text
                    style={[
                      styles.offlineBannerText,
                      { color: !offline.isOnline ? palette.danger : palette.warning },
                    ]}
                    numberOfLines={1}
                  >
                    {!offline.isOnline
                      ? offline.queue.length
                        ? `Offline · ${offline.queue.length} transaksi menunggu`
                        : "Perangkat sedang offline"
                      : `${offline.queue.length} transaksi offline menunggu dikirim`}
                  </Text>
                </Pressable>
              ) : null}
              {children}
            </View>
          </KeyboardAwareScrollView>
        </KeyboardAvoidingView>

        {stickyFooter ? (
          <View
            style={[
              styles.stickyFooter,
              {
                backgroundColor: palette.surface,
                borderTopColor: highContrast ? palette.borderStrong : palette.border,
                paddingBottom: keyboard.visible ? 12 : Math.max(14, insets.bottom + 8),
              },
            ]}
          >
            <View style={styles.stickyFooterInner}>{stickyFooter}</View>
          </View>
        ) : bottomBarOverride && !hostedRootTab ? (
          <View
            style={[
              styles.overrideWrap,
              { paddingBottom: keyboard.visible ? 10 : dockBottomPad },
            ]}
          >
            <View
              style={[
                styles.overridePill,
                {
                  backgroundColor: palette.dockBg,
                  borderColor: highContrast ? palette.borderStrong : palette.dockBorder,
                  borderWidth: highContrast ? 1.5 : 1,
                },
                !highContrast && shadows.dock,
              ]}
            >
              {bottomBarOverride}
            </View>
          </View>
        ) : showBottomDock ? (
          <Animated.View
            pointerEvents={keyboard.visible ? "none" : "box-none"}
            style={{
              height: dockSlotHeight,
              opacity: keyboard.navCollapse,
              overflow: "visible",
            }}
          >
            <Animated.View
              pointerEvents="box-none"
              style={[
                styles.dockOuter,
                {
                  paddingBottom: dockBottomPad,
                  transform: [{ translateY: dockTranslateY }],
                },
              ]}
            >
              <View
                style={[
                  styles.dockPill,
                  {
                    backgroundColor: palette.dockBg,
                    borderColor: highContrast ? palette.borderStrong : palette.dockBorder,
                    borderWidth: highContrast ? 1.5 : 1,
                  },
                  !highContrast && shadows.dock,
                ]}
              >
                <NavTabButton
                  label="Beranda"
                  active={activeKey === "home"}
                  icon={House}
                  onPress={() => {
                    Keyboard.dismiss();
                    if (activeKey === "home") return;
                    router.replace("/");
                  }}
                />
                <NavTabButton
                  label="Stok"
                  active={activeKey === "stock"}
                  icon={Package}
                  onPress={() => {
                    Keyboard.dismiss();
                    if (activeKey === "stock") return;
                    router.replace(buildAppRoute("spareparts"));
                  }}
                />

                <View style={styles.fabSpacer} pointerEvents="box-none">
                  <Animated.View style={[styles.fabLift, { transform: [{ scale: fabScale }] }]}>
                    <TouchableOpacity
                      activeOpacity={0.86}
                      accessibilityRole="button"
                      accessibilityLabel="Pindai tipe HP dengan kamera"
                      onPressIn={pressFabIn}
                      onPressOut={pressFabOut}
                      onPress={() => {
                        Keyboard.dismiss();
                        if (activeKey === "scan") return;
                        router.replace(buildAppRoute("scan-camera"));
                      }}
                      style={[
                        styles.fabCircle,
                        {
                          backgroundColor: palette.copper,
                          borderColor: palette.dockBg,
                        },
                        !highContrast && styles.fabElevation,
                      ]}
                    >
                      <ScanLine
                        size={22}
                        color={palette.onCopper}
                        strokeWidth={2.4}
                      />
                    </TouchableOpacity>
                  </Animated.View>
                </View>

                <NavTabButton
                  label="Transaksi"
                  active={activeKey === "payments"}
                  icon={ArrowLeftRight}
                  onPress={() => {
                    Keyboard.dismiss();
                    if (activeKey === "payments") return;
                    router.replace(buildAppRoute("transactions"));
                  }}
                />
                <NavTabButton
                  label="Toko"
                  active={activeKey === "account"}
                  icon={Store}
                  onPress={() => {
                    Keyboard.dismiss();
                    if (activeKey === "account") return;
                    router.replace(buildAppRoute("shop-settings"));
                  }}
                />
              </View>
            </Animated.View>
          </Animated.View>
        ) : null}
      </Animated.View>
    </View>
  );
}

function NavTabButton({
  label,
  active,
  icon: Icon,
  onPress,
}: {
  label: string;
  active: boolean;
  icon: typeof House;
  onPress: () => void;
}) {
  const palette = useThemeColors();
  const color = active ? palette.navActive : palette.caption;
  return (
    <ScalePressable
      scaleTo={0.92}
      containerStyle={styles.tabWrap}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.tab}
    >
      <Icon size={21} color={color} strokeWidth={active ? 2.4 : 1.8} />
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        style={[
          styles.tabText,
          { color, fontFamily: active ? fonts.bold : fonts.medium, fontWeight: active ? "700" : "500" },
        ]}
      >
        {label}
      </Text>
    </ScalePressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, overflow: "hidden" },
  bodyStage: { flex: 1, position: "relative", backgroundColor: "transparent", zIndex: 1 },
  scroll: { flex: 1, backgroundColor: "transparent" },
  scrollContent: { flexGrow: 1 },
  headerWrap: {
    backgroundColor: "transparent",
    minHeight: 58,
    paddingHorizontal: space[4],
    paddingTop: 8,
    paddingBottom: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  headerCustomLeft: {
    flex: 1,
    minWidth: 0,
  },
  rootTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 23,
    fontFamily: fonts.bold,
    fontWeight: "700",
    letterSpacing: -0.46,
  },
  subHeaderLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  backBtn: {
    width: 44,
    height: 44,
    marginLeft: -10,
    alignItems: "center",
    justifyContent: "center",
  },
  subTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.bold,
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  content: {
    paddingHorizontal: space[4],
    paddingTop: space[2],
    gap: space[4],
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  offlineBanner: {
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.field,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  offlineBannerText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    fontWeight: "700",
    flex: 1,
  },
  stickyFooter: {
    borderTopWidth: 1,
    paddingTop: 12,
    paddingHorizontal: space[4],
  },
  stickyFooterInner: {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  overrideWrap: {
    paddingHorizontal: 22,
    paddingTop: 8,
  },
  overridePill: {
    width: "100%",
    maxWidth: 376,
    alignSelf: "center",
    minHeight: 62,
    borderRadius: 31,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  dockOuter: {
    paddingHorizontal: 22,
    paddingTop: 14,
    justifyContent: "flex-end",
  },
  dockPill: {
    width: "100%",
    maxWidth: 376,
    alignSelf: "center",
    height: 62,
    borderRadius: 31,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
  },
  tabWrap: {
    flex: 1,
  },
  tab: {
    width: "100%",
    height: 58,
    paddingHorizontal: 2,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  tabText: {
    fontSize: 11,
    includeFontPadding: false,
    textAlign: "center",
  },
  fabSpacer: {
    width: 64,
    height: 62,
    alignItems: "center",
    justifyContent: "center",
  },
  fabLift: {
    marginTop: -24,
  },
  fabCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  fabElevation: {
    shadowColor: "#0E3A3B",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 10,
  },
});

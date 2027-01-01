import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Animated,
  Dimensions,
  Easing,
  Keyboard,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "expo-router";
import { ArrowLeftRight, House, Package, ScanLine, Store } from "lucide-react-native";
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";
import { ScalePressable } from "@/components/logix/design-widgets";
import {
  ROOT_TAB_ORDER,
  RootTabsContext,
  type RootTabKey,
  type RootTabParams,
} from "@/components/logix/root-tabs-context";
import { DashboardScreen, SparepartsScreen } from "@/features/stoky/screens/inventory";
import { TransactionsScreen } from "@/features/stoky/screens/cashier";
import { ShopSettingsScreen } from "@/features/stoky/screens/misc";
import { ScanCameraScreen } from "@/features/stoky/screens/scanner";
import { useAccessibility, useThemeColors } from "@/lib/accessibility-context";
import { useAppUpdate } from "@/lib/app-update-context";
import { fonts } from "@/theme/tokens";

const RAIL_EASE = Easing.bezier(0.32, 0.72, 0, 1);
const IRIS_CLOSE_EASE = Easing.bezier(0.4, 0, 1, 1);
const DOCK_HIDE_EASE = Easing.bezier(0.22, 1, 0.36, 1);

const SWIPE_DISTANCE_THRESHOLD = 56;
const SWIPE_VELOCITY_THRESHOLD = 0.35;

type LayerMotion = {
  translateX: Animated.Value;
  translateY: Animated.Value;
  scale: Animated.Value;
  opacity: Animated.Value;
};

function createLayerMotion(active: boolean): LayerMotion {
  return {
    translateX: new Animated.Value(0),
    translateY: new Animated.Value(0),
    scale: new Animated.Value(1),
    opacity: new Animated.Value(active ? 1 : 0),
  };
}

export function RootTabsHost({
  initialTab = "dashboard",
  initialParams,
}: {
  initialTab?: RootTabKey;
  initialParams?: RootTabParams;
}) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const palette = useThemeColors();
  const { highContrast, backdropBg, reducedMotion } = useAccessibility();
  const { updateAvailable } = useAppUpdate();

  const [activeTab, setActiveTab] = useState<RootTabKey>(initialTab);
  const [transitioningOut, setTransitioningOut] = useState<RootTabKey | null>(null);
  const [isHostFocused, setIsHostFocused] = useState(true);
  const [tabParams, setTabParams] = useState<Partial<Record<RootTabKey, RootTabParams>>>(() =>
    initialParams ? { [initialTab]: initialParams } : {},
  );
  const [paramVersion, setParamVersion] = useState(0);
  const [dockOverrides, setDockOverrides] = useState<Partial<Record<RootTabKey, ReactNode | null>>>({});
  const [keyboardByTab, setKeyboardByTab] = useState<Partial<Record<RootTabKey, boolean>>>({});
  const [swipeLocks, setSwipeLocks] = useState<Record<string, boolean>>({});

  const [viewportWidth, setViewportWidth] = useState(() => Math.max(360, Dimensions.get("window").width));

  const [layers] = useState<Record<RootTabKey, LayerMotion>>(() => ({
    dashboard: createLayerMotion(initialTab === "dashboard"),
    spareparts: createLayerMotion(initialTab === "spareparts"),
    "scan-camera": createLayerMotion(initialTab === "scan-camera"),
    transactions: createLayerMotion(initialTab === "transactions"),
    "shop-settings": createLayerMotion(initialTab === "shop-settings"),
  }));

  const [dragX] = useState(() => new Animated.Value(0));
  const [dockHiddenAnim] = useState(() => new Animated.Value(0));
  const [overrideAnim] = useState(() => new Animated.Value(0));

  // Dock slider and copper pulse positions measured dynamically for accurate 5-slot alignment.
  const [dockInnerWidth, setDockInnerWidth] = useState(0);
  const [slotMetrics, setSlotMetrics] = useState<Partial<Record<RootTabKey, { x: number; width: number }>>>({});

  const [sliderX] = useState(() => new Animated.Value(0));
  const [sliderOpacity] = useState(() => new Animated.Value(initialTab === "scan-camera" ? 0 : 1));
  const sliderInitRef = useRef(false);
  const [pulseX] = useState(() => new Animated.Value(0));
  const [pulseOpacity] = useState(() => new Animated.Value(0));
  const [fabScale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const onFocus = navigation.addListener("focus", () => setIsHostFocused(true));
    const onBlur = navigation.addListener("blur", () => setIsHostFocused(false));
    return () => {
      onFocus();
      onBlur();
    };
  }, [navigation]);

  const activeDockOverride = dockOverrides[activeTab] ?? null;
  const activeKeyboardVisible = Boolean(keyboardByTab[activeTab]);
  const hideMainDock = Boolean(activeDockOverride) || activeKeyboardVisible;
  const hasSwipeLock = Object.keys(swipeLocks).length > 0;

  useEffect(() => {
    const duration = reducedMotion ? 0 : 220;
    const anim = Animated.parallel([
      Animated.timing(dockHiddenAnim, {
        toValue: hideMainDock ? 1 : 0,
        duration,
        easing: DOCK_HIDE_EASE,
        useNativeDriver: true,
      }),
      Animated.timing(overrideAnim, {
        toValue: activeDockOverride && !activeKeyboardVisible ? 1 : 0,
        duration,
        easing: DOCK_HIDE_EASE,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [activeDockOverride, activeKeyboardVisible, dockHiddenAnim, hideMainDock, overrideAnim, reducedMotion]);

  const fireCopperPulse = useCallback(
    (fromTab: RootTabKey, toTab: RootTabKey) => {
      if (reducedMotion) return;
      const fromSlot = slotMetrics[fromTab];
      const toSlot = slotMetrics[toTab];
      if (!fromSlot || !toSlot) return;

      const traceInset = 22;
      const startX = Math.max(0, fromSlot.x + fromSlot.width / 2 - traceInset - 18);
      const endX = Math.max(0, toSlot.x + toSlot.width / 2 - traceInset - 18);

      pulseX.setValue(startX);
      pulseOpacity.setValue(0);

      Animated.parallel([
        Animated.timing(pulseX, {
          toValue: endX,
          duration: 320,
          easing: RAIL_EASE,
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.timing(pulseOpacity, {
            toValue: 1,
            duration: 90,
            useNativeDriver: true,
          }),
          Animated.timing(pulseOpacity, {
            toValue: 0,
            duration: 230,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      ]).start();
    },
    [pulseOpacity, pulseX, reducedMotion, slotMetrics],
  );

  // Sync sliding active pill when layout measurements or active tab change.
  const activeSlot = activeTab !== "scan-camera" ? slotMetrics[activeTab] : undefined;
  const activePillWidth = activeSlot ? Math.max(48, activeSlot.width - 4) : 0;

  useEffect(() => {
    if (activeTab === "scan-camera") {
      Animated.timing(sliderOpacity, {
        toValue: 0,
        duration: reducedMotion ? 0 : 180,
        useNativeDriver: true,
      }).start();
      return;
    }
    if (!activeSlot) return;
    const targetX = activeSlot.x + 2;
    if (!sliderInitRef.current || reducedMotion) {
      sliderInitRef.current = true;
      sliderX.setValue(targetX);
      sliderOpacity.setValue(1);
      return;
    }
    Animated.parallel([
      Animated.timing(sliderX, {
        toValue: targetX,
        duration: 340,
        easing: RAIL_EASE,
        useNativeDriver: true,
      }),
      Animated.timing(sliderOpacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  }, [activeSlot, activeTab, reducedMotion, sliderOpacity, sliderX]);

  const switchTab = useCallback(
    (nextTab: RootTabKey, params?: RootTabParams) => {
      if (params) {
        setTabParams((prev) => ({ ...prev, [nextTab]: params }));
        setParamVersion((v) => v + 1);
      }

      const prevTab = activeTab;
      if (prevTab === nextTab) return;

      Keyboard.dismiss();
      setActiveTab(nextTab);
      setTransitioningOut(prevTab);

      dragX.setValue(0);

      const prevLayer = layers[prevTab];
      const nextLayer = layers[nextTab];

      // Reset any unrelated layers cleanly off-screen so only prev and next participate.
      for (const key of ROOT_TAB_ORDER) {
        if (key !== prevTab && key !== nextTab) {
          layers[key].opacity.setValue(0);
          layers[key].translateX.setValue(0);
          layers[key].translateY.setValue(0);
          layers[key].scale.setValue(1);
        }
      }

      fireCopperPulse(prevTab, nextTab);

      if (reducedMotion) {
        prevLayer.opacity.setValue(0);
        prevLayer.translateX.setValue(0);
        prevLayer.translateY.setValue(0);
        prevLayer.scale.setValue(1);
        nextLayer.opacity.setValue(1);
        nextLayer.translateX.setValue(0);
        nextLayer.translateY.setValue(0);
        nextLayer.scale.setValue(1);
        setTransitioningOut(null);
        return;
      }

      const openingScan = nextTab === "scan-camera";
      const closingScan = prevTab === "scan-camera";

      let anim: Animated.CompositeAnimation;
      if (openingScan) {
        // Camera Shutter Bloom: camera viewfinder blooms up from center Copper scan button.
        nextLayer.translateX.setValue(0);
        nextLayer.translateY.setValue(22);
        nextLayer.scale.setValue(0.9);
        nextLayer.opacity.setValue(0);

        anim = Animated.parallel([
          Animated.timing(nextLayer.translateY, {
            toValue: 0,
            duration: 320,
            easing: RAIL_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(nextLayer.scale, {
            toValue: 1,
            duration: 320,
            easing: RAIL_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(nextLayer.opacity, {
            toValue: 1,
            duration: 240,
            easing: RAIL_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(prevLayer.opacity, {
            toValue: 0,
            duration: 220,
            easing: RAIL_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(prevLayer.scale, {
            toValue: 0.975,
            duration: 240,
            easing: RAIL_EASE,
            useNativeDriver: true,
          }),
        ]);
      } else if (closingScan) {
        // Camera Shutter Close: iris retracts back toward the scan button while destination glides in.
        nextLayer.translateX.setValue(0);
        nextLayer.translateY.setValue(0);
        nextLayer.scale.setValue(0.975);
        nextLayer.opacity.setValue(0);

        anim = Animated.parallel([
          Animated.timing(prevLayer.translateY, {
            toValue: 20,
            duration: 220,
            easing: IRIS_CLOSE_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(prevLayer.scale, {
            toValue: 0.91,
            duration: 220,
            easing: IRIS_CLOSE_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(prevLayer.opacity, {
            toValue: 0,
            duration: 180,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(nextLayer.scale, {
            toValue: 1,
            duration: 260,
            easing: RAIL_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(nextLayer.opacity, {
            toValue: 1,
            duration: 240,
            easing: RAIL_EASE,
            useNativeDriver: true,
          }),
        ]);
      } else {
        // Precision Rail Slide for the 4 main tabs.
        const prevIdx = ROOT_TAB_ORDER.indexOf(prevTab);
        const nextIdx = ROOT_TAB_ORDER.indexOf(nextTab);
        const dir = nextIdx > prevIdx ? 1 : -1;
        const w = viewportWidth;

        nextLayer.translateX.setValue(dir * w * 0.38);
        nextLayer.translateY.setValue(0);
        nextLayer.scale.setValue(1);
        nextLayer.opacity.setValue(0);

        anim = Animated.parallel([
          Animated.timing(nextLayer.translateX, {
            toValue: 0,
            duration: 300,
            easing: RAIL_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(nextLayer.opacity, {
            toValue: 1,
            duration: 240,
            easing: RAIL_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(prevLayer.translateX, {
            toValue: -dir * w * 0.18,
            duration: 300,
            easing: RAIL_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(prevLayer.scale, {
            toValue: 0.975,
            duration: 300,
            easing: RAIL_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(prevLayer.opacity, {
            toValue: 0,
            duration: 240,
            easing: RAIL_EASE,
            useNativeDriver: true,
          }),
        ]);
      }

      anim.start(({ finished }) => {
        if (finished) {
          prevLayer.translateX.setValue(0);
          prevLayer.translateY.setValue(0);
          prevLayer.scale.setValue(1);
          setTransitioningOut((curr) => (curr === prevTab ? null : curr));
        }
      });
    },
    [activeTab, dragX, fireCopperPulse, layers, reducedMotion, viewportWidth],
  );

  // Sync incoming route params when returning from a sub-page to a specific root tab.
  const initialParamsKey = `${initialTab}|${initialParams?.q ?? ""}|${initialParams?.category ?? ""}|${initialParams?.status ?? ""}`;
  const lastInitialKeyRef = useRef(initialParamsKey);
  useEffect(() => {
    if (initialParamsKey === lastInitialKeyRef.current) return;
    lastInitialKeyRef.current = initialParamsKey;
    switchTab(initialTab, initialParams);
  }, [initialParams, initialParamsKey, initialTab, switchTab]);

  const setSwipeLocked = useCallback((key: string, locked: boolean) => {
    setSwipeLocks((prev) => {
      const exists = Boolean(prev[key]);
      if (exists === locked) return prev;
      const next = { ...prev };
      if (locked) next[key] = true;
      else delete next[key];
      return next;
    });
  }, []);

  const setTabDockOverride = useCallback((tab: RootTabKey, node: ReactNode | null) => {
    setDockOverrides((prev) => {
      if ((prev[tab] ?? null) === node) return prev;
      return { ...prev, [tab]: node };
    });
  }, []);

  const setTabKeyboardVisible = useCallback((tab: RootTabKey, visible: boolean) => {
    setKeyboardByTab((prev) => {
      if (Boolean(prev[tab]) === visible) return prev;
      return { ...prev, [tab]: visible };
    });
  }, []);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gesture) => {
          if (hasSwipeLock || hideMainDock) return false;
          const absX = Math.abs(gesture.dx);
          const absY = Math.abs(gesture.dy);
          return absX >= 18 && absX > absY * 1.35;
        },
        onPanResponderMove: (_evt, gesture) => {
          const idx = ROOT_TAB_ORDER.indexOf(activeTab);
          const atEdge = (idx === 0 && gesture.dx > 0) || (idx === ROOT_TAB_ORDER.length - 1 && gesture.dx < 0);
          const factor = atEdge ? 0.12 : 0.28;
          dragX.setValue(gesture.dx * factor);
        },
        onPanResponderRelease: (_evt, gesture) => {
          const idx = ROOT_TAB_ORDER.indexOf(activeTab);
          const absX = Math.abs(gesture.dx);
          const absVx = Math.abs(gesture.vx);
          const shouldSwitch = absX >= SWIPE_DISTANCE_THRESHOLD || absVx > SWIPE_VELOCITY_THRESHOLD;

          if (shouldSwitch && gesture.dx < 0 && idx < ROOT_TAB_ORDER.length - 1) {
            switchTab(ROOT_TAB_ORDER[idx + 1]);
            return;
          }
          if (shouldSwitch && gesture.dx > 0 && idx > 0) {
            switchTab(ROOT_TAB_ORDER[idx - 1]);
            return;
          }

          Animated.spring(dragX, {
            toValue: 0,
            damping: 24,
            stiffness: 320,
            mass: 0.7,
            useNativeDriver: true,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(dragX, {
            toValue: 0,
            damping: 24,
            stiffness: 320,
            mass: 0.7,
            useNativeDriver: true,
          }).start();
        },
      }),
    [activeTab, dragX, hasSwipeLock, hideMainDock, switchTab],
  );

  const contextValue = useMemo(
    () => ({
      inHost: true,
      activeTab,
      isHostFocused,
      switchTab,
      setSwipeLocked,
      setTabDockOverride,
      setTabKeyboardVisible,
    }),
    [activeTab, isHostFocused, setSwipeLocked, setTabDockOverride, setTabKeyboardVisible, switchTab],
  );

  function recordSlotLayout(tab: RootTabKey) {
    return (event: LayoutChangeEvent) => {
      const { x, width } = event.nativeEvent.layout;
      setSlotMetrics((prev) => {
        const cur = prev[tab];
        if (cur && Math.abs(cur.x - x) < 1 && Math.abs(cur.width - width) < 1) return prev;
        return { ...prev, [tab]: { x, width } };
      });
    };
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

  const dockBottom = 20 + Math.max(insets.bottom, 6);
  const dockTranslateY = dockHiddenAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 124 + insets.bottom],
  });
  const dockOpacity = dockHiddenAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });
  const overrideTranslateY = overrideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [112 + insets.bottom, 0],
  });

  const sparepartsParams = tabParams.spareparts;
  const txParams = tabParams.transactions;

  const renderLayer = (tab: RootTabKey, content: ReactNode) => {
    const motion = layers[tab];
    const isActive = activeTab === tab;
    const isLeaving = transitioningOut === tab;
    const zIndex = tab === "scan-camera" && (isActive || isLeaving) ? 3 : isActive ? 2 : isLeaving ? 1 : 0;

    return (
      <Animated.View
        key={tab}
        renderToHardwareTextureAndroid
        pointerEvents={isActive ? "auto" : "none"}
        accessibilityElementsHidden={!isActive}
        importantForAccessibility={isActive ? "yes" : "no-hide-descendants"}
        style={[
          styles.layer,
          {
            zIndex,
            opacity: motion.opacity,
            ...(tab === "scan-camera" ? { transformOrigin: "50% 94%" } : {}),
            transform: [
              { translateX: isActive ? Animated.add(motion.translateX, dragX) : motion.translateX },
              { translateY: motion.translateY },
              { scale: motion.scale },
            ],
          },
        ]}
      >
        {content}
      </Animated.View>
    );
  };

  return (
    <RootTabsContext.Provider value={contextValue}>
      <View
        style={[styles.root, { backgroundColor: backdropBg }]}
        onLayout={(event) => {
          const w = Math.round(event.nativeEvent.layout.width);
          if (w > 100 && w !== viewportWidth) setViewportWidth(w);
        }}
        {...panResponder.panHandlers}
      >
        {renderLayer("dashboard", <DashboardScreen />)}
        {renderLayer(
          "spareparts",
          <SparepartsScreen
            key={`sp-host-${paramVersion}-${sparepartsParams?.q ?? ""}-${sparepartsParams?.category ?? ""}-${sparepartsParams?.status ?? ""}`}
            initialQuery={sparepartsParams?.q ?? ""}
            initialCategory={sparepartsParams?.category ?? ""}
            initialStatus={sparepartsParams?.status ?? ""}
          />,
        )}
        {renderLayer("scan-camera", <ScanCameraScreen />)}
        {renderLayer(
          "transactions",
          <TransactionsScreen
            key={`tx-host-${paramVersion}-${txParams?.q ?? ""}`}
            initialQuery={txParams?.q ?? ""}
          />,
        )}
        {renderLayer("shop-settings", <ShopSettingsScreen />)}

        {/* Minimal bottom edge feather only along the gesture bar so content visibly slides beneath the floating pill */}
        {!hideMainDock || Boolean(activeDockOverride && !activeKeyboardVisible) ? (
          <View
            pointerEvents="none"
            style={[styles.dockBottomShield, { height: 42 + insets.bottom }]}
          >
            <Svg width="100%" height="100%" preserveAspectRatio="none">
              <Defs>
                <LinearGradient id="logixDockFade" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0%" stopColor={palette.bg} stopOpacity="0" />
                  <Stop offset="62%" stopColor={palette.bg} stopOpacity="0.62" />
                  <Stop offset="100%" stopColor={palette.bg} stopOpacity="0.94" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" fill="url(#logixDockFade)" />
            </Svg>
          </View>
        ) : null}

        {/* Floating Bulk Delete Bar when active in Stok */}
        {activeDockOverride ? (
          <Animated.View
            pointerEvents={activeKeyboardVisible ? "none" : "box-none"}
            style={[
              styles.dockFloatingWrap,
              {
                bottom: dockBottom,
                opacity: overrideAnim,
                transform: [{ translateY: overrideTranslateY }],
              },
            ]}
          >
            <View style={styles.dockShellBox}>
              {!highContrast ? (
                <View pointerEvents="none" style={styles.dockFloatShadowWrap}>
                  <Svg width="100%" height="100%" viewBox="0 0 360 56" preserveAspectRatio="none">
                    <Defs>
                      <RadialGradient id="logixOverrideFloatShadow" cx="50%" cy="46%" rx="48%" ry="46%">
                        <Stop
                          offset="0%"
                          stopColor={palette.isDark ? "#000000" : "#0E3A3B"}
                          stopOpacity={palette.isDark ? "0.66" : "0.24"}
                        />
                        <Stop
                          offset="58%"
                          stopColor={palette.isDark ? "#000000" : "#0E3A3B"}
                          stopOpacity={palette.isDark ? "0.28" : "0.09"}
                        />
                        <Stop offset="100%" stopColor={palette.isDark ? "#000000" : "#0E3A3B"} stopOpacity="0" />
                      </RadialGradient>
                    </Defs>
                    <Ellipse cx="180" cy="28" rx="172" ry="24" fill="url(#logixOverrideFloatShadow)" />
                  </Svg>
                </View>
              ) : null}
              <View
                style={[
                  styles.overridePill,
                  {
                    backgroundColor: palette.dockBg,
                    borderColor: highContrast ? palette.borderStrong : palette.dockBorder,
                    borderWidth: highContrast ? 1.5 : 1,
                  },
                  !highContrast && (palette.isDark ? styles.dockShadowDark : styles.dockShadowLight),
                ]}
              >
                {activeDockOverride}
              </View>
            </View>
          </Animated.View>
        ) : null}

        {/* Floating Capsule Bottom Dock (elevated solid pill + diffused floor shadow + raised Copper scan crown) */}
        <Animated.View
          pointerEvents={hideMainDock ? "none" : "box-none"}
          style={[
            styles.dockFloatingWrap,
            {
              bottom: dockBottom,
              opacity: dockOpacity,
              transform: [{ translateY: dockTranslateY }],
            },
          ]}
        >
          <View style={styles.dockShellBox}>
            {!highContrast ? (
              <View pointerEvents="none" style={styles.dockFloatShadowWrap}>
                <Svg width="100%" height="100%" viewBox="0 0 360 56" preserveAspectRatio="none">
                  <Defs>
                    <RadialGradient id="logixDockFloatShadow" cx="50%" cy="46%" rx="48%" ry="46%">
                      <Stop
                        offset="0%"
                        stopColor={palette.isDark ? "#000000" : "#0E3A3B"}
                        stopOpacity={palette.isDark ? "0.72" : "0.25"}
                      />
                      <Stop
                        offset="58%"
                        stopColor={palette.isDark ? "#000000" : "#0E3A3B"}
                        stopOpacity={palette.isDark ? "0.3" : "0.1"}
                      />
                      <Stop offset="100%" stopColor={palette.isDark ? "#000000" : "#0E3A3B"} stopOpacity="0" />
                    </RadialGradient>
                  </Defs>
                  <Ellipse cx="180" cy="28" rx="172" ry="24" fill="url(#logixDockFloatShadow)" />
                </Svg>
              </View>
            ) : null}

            <View
              onLayout={(e) => {
                const w = Math.round(e.nativeEvent.layout.width);
                if (w > 0 && w !== dockInnerWidth) setDockInnerWidth(w);
              }}
              style={[
                styles.dockPill,
                {
                  backgroundColor: palette.dockBg,
                  borderColor: highContrast ? palette.borderStrong : palette.dockBorder,
                  borderWidth: highContrast ? 1.5 : 1,
                },
                !highContrast && (palette.isDark ? styles.dockShadowDark : styles.dockShadowLight),
              ]}
            >
              {palette.isDark && !highContrast ? (
                <View pointerEvents="none" style={styles.dockTopHighlight} />
              ) : null}

              {activePillWidth > 0 ? (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.dockActivePill,
                    {
                      width: activePillWidth,
                      backgroundColor: palette.dockActiveBg,
                      opacity: sliderOpacity,
                      transform: [{ translateX: sliderX }],
                    },
                  ]}
                />
              ) : null}

              <View pointerEvents="none" style={styles.copperTraceTrack}>
                <Animated.View
                  style={[
                    styles.copperPulse,
                    {
                      backgroundColor: palette.copper,
                      opacity: pulseOpacity,
                      transform: [{ translateX: pulseX }],
                    },
                  ]}
                />
              </View>

              <DockTabItem
                label="Beranda"
                active={activeTab === "dashboard"}
                icon={House}
                onLayout={recordSlotLayout("dashboard")}
                onPress={() => switchTab("dashboard")}
              />
              <DockTabItem
                label="Stok"
                active={activeTab === "spareparts"}
                icon={Package}
                onLayout={recordSlotLayout("spareparts")}
                onPress={() => switchTab("spareparts")}
              />

              <View style={styles.fabSlot} onLayout={recordSlotLayout("scan-camera")} pointerEvents="box-none">
                <Animated.View style={[styles.fabAnchor, { transform: [{ scale: fabScale }] }]}>
                  <TouchableOpacity
                    activeOpacity={0.86}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: activeTab === "scan-camera" }}
                    accessibilityLabel="Pindai tipe HP dengan kamera"
                    onPressIn={pressFabIn}
                    onPressOut={pressFabOut}
                    onPress={() => switchTab("scan-camera")}
                    style={[
                      styles.fabCircle,
                      {
                        backgroundColor: palette.copper,
                        borderColor: palette.dockBg,
                      },
                      !highContrast && (palette.isDark ? styles.fabShadowDark : styles.fabShadowLight),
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

              <DockTabItem
                label="Transaksi"
                active={activeTab === "transactions"}
                icon={ArrowLeftRight}
                onLayout={recordSlotLayout("transactions")}
                onPress={() => switchTab("transactions")}
              />
              <DockTabItem
                label="Toko"
                active={activeTab === "shop-settings"}
                icon={Store}
                badge={updateAvailable}
                onLayout={recordSlotLayout("shop-settings")}
                onPress={() => switchTab("shop-settings")}
              />
            </View>
          </View>
        </Animated.View>
      </View>
    </RootTabsContext.Provider>
  );
}

function DockTabItem({
  label,
  active,
  icon: Icon,
  badge = false,
  onLayout,
  onPress,
}: {
  label: string;
  active: boolean;
  icon: typeof House;
  badge?: boolean;
  onLayout: (event: LayoutChangeEvent) => void;
  onPress: () => void;
}) {
  const palette = useThemeColors();
  const { reducedMotion } = useAccessibility();
  const color = active ? palette.navActive : palette.caption;
  const [liftAnim] = useState(() => new Animated.Value(active ? 1 : 0));

  useEffect(() => {
    if (reducedMotion) {
      liftAnim.setValue(active ? 1 : 0);
      return;
    }
    const anim = Animated.timing(liftAnim, {
      toValue: active ? 1 : 0,
      duration: 220,
      easing: RAIL_EASE,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [active, liftAnim, reducedMotion]);

  const iconTranslateY = liftAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -1.5],
  });
  const iconScale = liftAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.07],
  });

  return (
    <View onLayout={onLayout} style={styles.tabSlot}>
      <ScalePressable
        scaleTo={0.92}
        containerStyle={styles.tabFlex}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        accessibilityLabel={label}
        onPress={onPress}
        style={styles.tabHit}
      >
        <Animated.View style={[styles.tabIconWrap, { transform: [{ translateY: iconTranslateY }, { scale: iconScale }] }]}>
          <Icon size={20} color={color} strokeWidth={active ? 2.4 : 1.85} />
          {badge ? (
            <View
              style={[
                styles.tabBadgeDot,
                { backgroundColor: palette.copper, borderColor: palette.dockBg },
              ]}
            />
          ) : null}
        </Animated.View>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          style={[
            styles.tabLabel,
            { color, fontFamily: active ? fonts.bold : fonts.medium, fontWeight: active ? "700" : "500" },
          ]}
        >
          {label}
        </Text>
      </ScalePressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: "hidden",
  },
  layer: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  dockBottomShield: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 35,
  },
  dockFloatingWrap: {
    position: "absolute",
    left: 22,
    right: 22,
    alignItems: "center",
    zIndex: 40,
  },
  dockShellBox: {
    width: "100%",
    maxWidth: 376,
    position: "relative",
    overflow: "visible",
  },
  dockFloatShadowWrap: {
    position: "absolute",
    left: -10,
    right: -10,
    bottom: -19,
    height: 44,
    zIndex: 0,
  },
  dockPill: {
    width: "100%",
    height: 62,
    borderRadius: 31,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    position: "relative",
    overflow: "visible",
    zIndex: 1,
  },
  dockTopHighlight: {
    position: "absolute",
    top: 0.5,
    left: 28,
    right: 28,
    height: 1,
    borderRadius: 1,
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    zIndex: 2,
  },
  overridePill: {
    width: "100%",
    minHeight: 62,
    borderRadius: 31,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    zIndex: 1,
  },
  dockShadowLight: {
    shadowColor: "#0E3A3B",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 14,
  },
  dockShadowDark: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.52,
    shadowRadius: 26,
    elevation: 16,
  },
  dockActivePill: {
    position: "absolute",
    top: 6,
    left: 0,
    height: 48,
    borderRadius: 24,
    zIndex: 0,
  },
  copperTraceTrack: {
    position: "absolute",
    left: 24,
    right: 24,
    bottom: 4,
    height: 2,
    borderRadius: 99,
    overflow: "hidden",
    zIndex: 2,
  },
  copperPulse: {
    position: "absolute",
    top: 0,
    left: 0,
    height: 2,
    width: 36,
    borderRadius: 99,
  },
  tabSlot: {
    flex: 1,
    height: 62,
    zIndex: 1,
  },
  tabFlex: {
    flex: 1,
  },
  tabHit: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingHorizontal: 2,
  },
  tabLabel: {
    fontSize: 11,
    includeFontPadding: false,
    textAlign: "center",
  },
  tabIconWrap: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  tabBadgeDot: {
    position: "absolute",
    top: -2,
    right: -5,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
  },
  fabSlot: {
    width: 64,
    height: 62,
    alignItems: "center",
    zIndex: 3,
    overflow: "visible",
  },
  fabAnchor: {
    position: "absolute",
    top: -13,
  },
  fabCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  fabShadowLight: {
    shadowColor: "#0E3A3B",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 10,
  },
  fabShadowDark: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 12,
  },
});

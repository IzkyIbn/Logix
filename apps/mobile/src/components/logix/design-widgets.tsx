import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Svg, { Polygon } from "react-native-svg";
import type { DailyPulsePoint } from "@/features/logix/daily-pulse";
import { formatRupiah } from "@/features/logix/types";
import { useThemeColors } from "@/lib/accessibility-context";
import { fonts, radius } from "@/theme/tokens";

export const PRECISION_EASE = Easing.bezier(0.22, 1, 0.36, 1);

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (mounted) setReduced(Boolean(value));
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      setReduced(Boolean(value));
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  return reduced;
}

export function ScalePressable({
  children,
  scaleTo = 0.97,
  disabled,
  style,
  containerStyle,
  onPressIn,
  onPressOut,
  ...props
}: PressableProps & {
  children: ReactNode;
  scaleTo?: number;
  containerStyle?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));

  function handlePressIn(event: Parameters<NonNullable<PressableProps["onPressIn"]>>[0]) {
    if (!disabled && !reduced) {
      Animated.timing(scale, {
        toValue: scaleTo,
        duration: 85,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    }
    onPressIn?.(event);
  }

  function handlePressOut(event: Parameters<NonNullable<PressableProps["onPressOut"]>>[0]) {
    if (!reduced) {
      Animated.spring(scale, {
        toValue: 1,
        damping: 18,
        stiffness: 320,
        mass: 0.7,
        useNativeDriver: true,
      }).start();
    } else {
      scale.setValue(1);
    }
    onPressOut?.(event);
  }

  return (
    <Animated.View style={[containerStyle, { transform: [{ scale }] }]}>
      <Pressable
        disabled={disabled}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={style}
        {...props}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

export function SheetEnterView({
  children,
  style,
  distance = 16,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  distance?: number;
}) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(reduced ? 1 : 0));

  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: 210,
      easing: PRECISION_EASE,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [progress, reduced]);

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [distance, 0],
  });
  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.97, 1],
  });

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      style={[style, { opacity: progress, transform: [{ translateY }, { scale }] }]}
    >
      {children}
    </Animated.View>
  );
}

export function AnimatedReveal({
  children,
  delay = 0,
  distance = 10,
  duration = 240,
  style,
}: {
  children: ReactNode;
  delay?: number;
  distance?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(reduced ? 1 : 0));

  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration,
      delay,
      easing: PRECISION_EASE,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [delay, duration, progress, reduced]);

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [distance, 0],
  });

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      style={[style, { opacity: progress, transform: [{ translateY }] }]}
    >
      {children}
    </Animated.View>
  );
}

export function ProportionalSplitBar({
  leftLabel,
  leftValue,
  rightLabel,
  rightValue,
}: {
  leftLabel: string;
  leftValue: number;
  rightLabel: string;
  rightValue: number;
}) {
  const palette = useThemeColors();
  const reduced = useReducedMotion();
  const total = Math.max(0, leftValue) + Math.max(0, rightValue);
  const leftPct = total > 0 ? Math.round((leftValue / total) * 100) : 0;
  const rightPct = total > 0 ? 100 - leftPct : 0;
  const targetRatio = total > 0 ? Math.max(0.08, Math.min(0.92, leftValue / total)) : 0.5;

  const [trackWidth, setTrackWidth] = useState(280);
  const w = Math.max(120, trackWidth);
  const targetNodeX = total > 0 ? Math.max(16, Math.min(w - 16, w * targetRatio)) : w / 2;

  const [nodeXAnim] = useState(() => new Animated.Value(targetNodeX));
  const [sweepAnim] = useState(() => new Animated.Value(0));
  const initializedRef = useRef(false);

  useEffect(() => {
    if (reduced || !initializedRef.current) {
      initializedRef.current = true;
      nodeXAnim.setValue(targetNodeX);
      return;
    }
    const anim = Animated.timing(nodeXAnim, {
      toValue: targetNodeX,
      duration: 420,
      easing: PRECISION_EASE,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [nodeXAnim, reduced, targetNodeX]);

  // Run one sweep when data updates instead of looping indefinitely.
  useEffect(() => {
    if (reduced || total <= 0) {
      sweepAnim.setValue(0);
      return;
    }
    sweepAnim.setValue(0);
    const anim = Animated.timing(sweepAnim, {
      toValue: 1,
      duration: 780,
      easing: PRECISION_EASE,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [reduced, sweepAnim, total, targetRatio]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextW = Math.round(event.nativeEvent.layout.width);
    if (nextW > 40 && nextW !== trackWidth) {
      setTrackWidth(nextW);
      const nextNode = total > 0 ? Math.max(16, Math.min(nextW - 16, nextW * targetRatio)) : nextW / 2;
      nodeXAnim.setValue(nextNode);
    }
  };

  // GPU translateX shifts the full-width left fill inside an overflow-hidden rail without JS layout work.
  const leftFillShift = Animated.subtract(nodeXAnim, w + 8);
  const nodeTranslateX = Animated.subtract(nodeXAnim, 8);
  const sweepTranslateX = sweepAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-32, w + 16],
  });
  const sweepOpacity = sweepAnim.interpolate({
    inputRange: [0, 0.15, 0.85, 1],
    outputRange: [0, 0.55, 0.55, 0],
  });

  return (
    <View style={styles.splitWrap}>
      <View onLayout={handleLayout} style={styles.pcbCanvas}>
        {total > 0 ? (
          <>
            <View style={[styles.pcbTrack, { backgroundColor: palette.copper }]}>
              <Animated.View
                style={[
                  styles.pcbLeftFill,
                  {
                    width: w,
                    backgroundColor: palette.mint,
                    transform: [{ translateX: leftFillShift }],
                  },
                ]}
              />
              {!reduced ? (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.pcbSweep,
                    {
                      opacity: sweepOpacity,
                      transform: [{ translateX: sweepTranslateX }],
                    },
                  ]}
                />
              ) : null}
            </View>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.solderNode,
                {
                  backgroundColor: palette.heroBg,
                  borderColor: palette.copper,
                  transform: [{ translateX: nodeTranslateX }],
                },
              ]}
            >
              <View style={[styles.solderCore, { backgroundColor: palette.mint }]} />
            </Animated.View>
          </>
        ) : (
          <>
            <View style={[styles.pcbTrack, { backgroundColor: palette.darkTrack }]} />
            <View
              pointerEvents="none"
              style={[
                styles.solderNode,
                {
                  left: w / 2 - 8,
                  backgroundColor: palette.heroBg,
                  borderColor: palette.darkLine,
                },
              ]}
            />
          </>
        )}
      </View>

      <View style={styles.splitLabels}>
        <Text style={[styles.splitText, { color: palette.darkCaption }]}>
          {total > 0 ? `${leftLabel} ${leftPct}%` : `${leftLabel} 0%`}
        </Text>
        <Text style={[styles.splitText, { color: palette.darkCaption }]}>
          {total > 0 ? `${rightLabel} ${rightPct}%` : `${rightLabel} 0%`}
        </Text>
      </View>
    </View>
  );
}

const DAY_NAMES = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

function shortDayName(isoDay: string) {
  const parsed = new Date(`${isoDay}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDay.slice(-2);
  return DAY_NAMES[parsed.getUTCDay()] ?? isoDay.slice(-2);
}

const SCREW_MIN_SHAFT = 12;
const SCREW_MAX_SHAFT = 60;
const SCREW_HEAD_H = 8;
const SCREW_WELL_TOP_PAD = 4;
const SCREW_WELL_H = SCREW_MAX_SHAFT + SCREW_HEAD_H + SCREW_WELL_TOP_PAD;
const SEATED_ASSEMBLY_Y = SCREW_WELL_TOP_PAD + (SCREW_MAX_SHAFT - SCREW_MIN_SHAFT);
const THREAD_PITCH = 6;
const THREAD_CENTER_Y = -120;
const THREAD_SVG_H = 300;
const THREAD_BANDS = Array.from({ length: 56 }, (_, idx) => idx * THREAD_PITCH - 18);

function normalizeThreadOffset(nextVal: number, anim: Animated.Value): number {
  // Re-center modulo one thread pitch so repeated movements never run off the repeating SVG strip.
  if (nextVal < -200 || nextVal > -40) {
    const normalized =
      THREAD_CENTER_Y + (((nextVal - THREAD_CENTER_Y) % THREAD_PITCH) + THREAD_PITCH) % THREAD_PITCH;
    anim.setValue(normalized);
    return normalized;
  }
  return nextVal;
}

// Screw rotation illusion built from 3 GPU-driven variables (shaft height, -18deg thread shift, head slot shift) without transform: rotate().
function ThreadedScrewBar({
  ratio,
  active,
  reduced,
  columnIndex,
  animationKey,
  spinToken,
}: {
  ratio: number;
  active: boolean;
  reduced: boolean;
  columnIndex: number;
  animationKey?: string;
  spinToken: number;
}) {
  const palette = useThemeColors();
  const targetShaft = Math.round(
    SCREW_MIN_SHAFT + Math.max(0, Math.min(1, ratio)) * (SCREW_MAX_SHAFT - SCREW_MIN_SHAFT),
  );
  const targetAssemblyY = SCREW_WELL_TOP_PAD + (SCREW_MAX_SHAFT - targetShaft);

  const [assemblyYAnim] = useState(() => new Animated.Value(reduced ? targetAssemblyY : SEATED_ASSEMBLY_Y));
  const [threadYAnim] = useState(() => new Animated.Value(THREAD_CENTER_Y));
  const [slotXAnim] = useState(() => new Animated.Value(0));

  const mountedRef = useRef(false);
  const prevShaftRef = useRef(SCREW_MIN_SHAFT);
  const prevAnimKeyRef = useRef(animationKey);
  const threadOffsetRef = useRef(THREAD_CENTER_Y);
  const slotXRef = useRef(0);
  const prevSpinRef = useRef(spinToken);

  useEffect(() => {
    const isInitialMount = !mountedRef.current;
    const periodChanged = !isInitialMount && animationKey !== prevAnimKeyRef.current;
    const delta = targetShaft - prevShaftRef.current;
    mountedRef.current = true;
    prevShaftRef.current = targetShaft;
    prevAnimKeyRef.current = animationKey;

    if (reduced) {
      assemblyYAnim.setValue(targetAssemblyY);
      slotXAnim.setValue(0);
      slotXRef.current = 0;
      return;
    }

    if (!isInitialMount && !periodChanged && delta === 0) return;

    const staggerDelay = isInitialMount || periodChanged ? columnIndex * 42 : 0;
    const baseThread = normalizeThreadOffset(threadOffsetRef.current, threadYAnim);

    if (delta !== 0) {
      const travel = Math.max(24, Math.abs(delta) * 2.2);
      const nextThread = delta > 0 ? baseThread - travel : baseThread + travel;
      const nextSlot = delta > 0 ? -6 : 6;
      threadOffsetRef.current = nextThread;
      slotXRef.current = nextSlot;

      const anim = Animated.sequence([
        ...(staggerDelay > 0 ? [Animated.delay(staggerDelay)] : []),
        Animated.parallel([
          Animated.timing(assemblyYAnim, {
            toValue: targetAssemblyY,
            duration: 650,
            easing: PRECISION_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(threadYAnim, {
            toValue: nextThread,
            duration: 650,
            easing: PRECISION_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(slotXAnim, {
            toValue: nextSlot,
            duration: 650,
            easing: PRECISION_EASE,
            useNativeDriver: true,
          }),
        ]),
      ]);
      anim.start();
      return () => anim.stop();
    }

    // Even screws whose height matches the previous period perform a subtle staggered torque turn so all 7 respond.
    const nextThread = baseThread + (isInitialMount ? 15 : -15);
    const nextSlot = slotXRef.current >= 0 ? -5 : 5;
    threadOffsetRef.current = nextThread;
    slotXRef.current = nextSlot;
    const liftY = Math.max(0, targetAssemblyY - 3);

    const anim = Animated.sequence([
      ...(staggerDelay > 0 ? [Animated.delay(staggerDelay)] : []),
      Animated.parallel([
        Animated.sequence([
          Animated.timing(assemblyYAnim, {
            toValue: liftY,
            duration: 180,
            easing: PRECISION_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(assemblyYAnim, {
            toValue: targetAssemblyY,
            duration: 280,
            easing: PRECISION_EASE,
            useNativeDriver: true,
          }),
        ]),
        Animated.timing(threadYAnim, {
          toValue: nextThread,
          duration: 460,
          easing: PRECISION_EASE,
          useNativeDriver: true,
        }),
        Animated.timing(slotXAnim, {
          toValue: nextSlot,
          duration: 460,
          easing: PRECISION_EASE,
          useNativeDriver: true,
        }),
      ]),
    ]);
    anim.start();
    return () => anim.stop();
  }, [animationKey, assemblyYAnim, columnIndex, reduced, slotXAnim, targetAssemblyY, targetShaft, threadYAnim]);

  useEffect(() => {
    if (spinToken === prevSpinRef.current) return;
    prevSpinRef.current = spinToken;
    if (reduced || spinToken === 0) return;

    const baseThread = normalizeThreadOffset(threadOffsetRef.current, threadYAnim);
    const nextThread = baseThread - 15;
    const nextSlot = slotXRef.current >= 0 ? -5 : 5;
    const liftY = Math.max(0, targetAssemblyY - 4);
    threadOffsetRef.current = nextThread;
    slotXRef.current = nextSlot;

    const anim = Animated.parallel([
      Animated.sequence([
        Animated.timing(assemblyYAnim, {
          toValue: liftY,
          duration: 140,
          easing: PRECISION_EASE,
          useNativeDriver: true,
        }),
        Animated.timing(assemblyYAnim, {
          toValue: targetAssemblyY,
          duration: 220,
          easing: PRECISION_EASE,
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(threadYAnim, {
        toValue: nextThread,
        duration: 360,
        easing: PRECISION_EASE,
        useNativeDriver: true,
      }),
      Animated.timing(slotXAnim, {
        toValue: nextSlot,
        duration: 360,
        easing: PRECISION_EASE,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [assemblyYAnim, reduced, slotXAnim, spinToken, targetAssemblyY, threadYAnim]);

  const barColor = active ? palette.copper : palette.screwInactiveHead;
  const shaftGapColor = active
    ? palette.isDark
      ? "rgba(236,160,75,0.22)"
      : "rgba(224,137,43,0.22)"
    : palette.surface;

  return (
    <View style={styles.screwStage}>
      <View style={styles.screwWell}>
        <Animated.View
          style={[styles.screwAssembly, { transform: [{ translateY: assemblyYAnim }] }]}
        >
          <View style={[styles.screwHead, { backgroundColor: barColor }]}>
            <Animated.View
              style={[
                styles.screwSlot,
                {
                  backgroundColor: palette.canvas,
                  transform: [{ translateX: slotXAnim }],
                },
              ]}
            />
          </View>
          <View
            style={[
              styles.screwShaft,
              {
                borderColor: barColor,
                backgroundColor: shaftGapColor,
              },
            ]}
          >
            <Animated.View
              pointerEvents="none"
              style={{ transform: [{ translateY: threadYAnim }] }}
            >
              <Svg width={10} height={THREAD_SVG_H}>
                {THREAD_BANDS.map((y) => (
                  <Polygon
                    key={y}
                    points={`0,${y + 3.2} 10,${y} 10,${y + 3} 0,${y + 6.2}`}
                    fill={barColor}
                  />
                ))}
              </Svg>
            </Animated.View>
          </View>
        </Animated.View>
      </View>
      <View style={[styles.screwSocketBar, { backgroundColor: palette.screwSocket }]} />
    </View>
  );
}

export function DailyPulseChart({
  data,
  selectedIndex,
  onSelectIndex,
  title,
  subtitle,
  animationKey,
}: {
  data: DailyPulsePoint[];
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  title?: string;
  subtitle?: string;
  animationKey?: string;
}) {
  const palette = useThemeColors();
  const reduced = useReducedMotion();
  const visible = data.slice(-7);
  const safeIndex = Math.max(0, Math.min(visible.length - 1, selectedIndex));
  const picked = visible[safeIndex];
  const maxVal = Math.max(1, ...visible.map((item) => item.total));
  const [spinTokens, setSpinTokens] = useState<Record<number, number>>({});

  if (!visible.length) return null;

  const pickedLabel = picked ? (picked.pillLabel ?? picked.label ?? shortDayName(picked.day)) : "";

  return (
    <View style={styles.pulseWrap}>
      {title || picked ? (
        <View style={styles.pulseHeaderRow}>
          {title ? (
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={[styles.pulseHeading, { color: palette.text }]}>{title}</Text>
              {subtitle ? (
                <Text style={[styles.pulseSub, { color: palette.caption }]}>{subtitle}</Text>
              ) : null}
            </View>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          {picked ? (
            <View style={[styles.pulsePill, { backgroundColor: palette.copper }]}>
              <Text style={[styles.pulsePillText, { color: palette.onCopper }]} numberOfLines={1}>
                {pickedLabel} · {formatRupiah(picked.total)}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.pulseBars}>
        {visible.map((item, idx) => {
          const active = idx === safeIndex;
          const ratio = item.total > 0 ? Math.max(0.18, item.total / maxVal) : 0;
          const axisLabel = item.label ?? shortDayName(item.day);
          const pillLabel = item.pillLabel ?? axisLabel;
          return (
            <Pressable
              key={`slot-${idx}`}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${pillLabel}: ${formatRupiah(item.total)}, ${item.count} transaksi`}
              onPress={() => {
                setSpinTokens((prev) => ({ ...prev, [idx]: (prev[idx] ?? 0) + 1 }));
                onSelectIndex(idx);
              }}
              style={({ pressed }) => [styles.pulseCol, pressed && { opacity: 0.72 }]}
            >
              <ThreadedScrewBar
                ratio={ratio}
                active={active}
                reduced={reduced}
                columnIndex={idx}
                animationKey={animationKey}
                spinToken={spinTokens[idx] ?? 0}
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.pulseDay,
                  {
                    color: active ? palette.text : palette.caption,
                    fontFamily: active ? fonts.bold : fonts.medium,
                    fontWeight: active ? "700" : "500",
                  },
                ]}
              >
                {axisLabel}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function StockHealthBar({
  safe,
  low,
  out,
  onSelectStatus,
}: {
  safe: number;
  low: number;
  out: number;
  onSelectStatus: (status: "Aman" | "Menipis" | "Habis") => void;
}) {
  const palette = useThemeColors();
  const reduced = useReducedMotion();
  const total = safe + low + out;
  const safePct = total > 0 ? Math.round((safe / total) * 100) : 0;
  const lowPct = total > 0 ? Math.round((low / total) * 100) : 0;
  const outPct = total > 0 ? Math.max(0, 100 - safePct - lowPct) : 0;

  const [shimmerAnim] = useState(() => new Animated.Value(0));
  const [safeWidth, setSafeWidth] = useState(140);

  // Single entrance sweep on data change; never runs as a perpetual loop.
  useEffect(() => {
    if (reduced || safe <= 0) {
      shimmerAnim.setValue(0);
      return;
    }
    shimmerAnim.setValue(0);
    const anim = Animated.timing(shimmerAnim, {
      toValue: 1,
      duration: 900,
      easing: PRECISION_EASE,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [reduced, safe, low, out, shimmerAnim]);

  const shimmerX = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-36, safeWidth + 24],
  });
  const shimmerOpacity = shimmerAnim.interpolate({
    inputRange: [0, 0.15, 0.85, 1],
    outputRange: [0, 0.28, 0.28, 0],
  });

  const safeCellBg = "#22C55E";
  const lowCellBg = palette.copper;
  const outCellBg = "#DC2626";

  return (
    <View style={styles.healthWrap}>
      <View style={styles.batteryRow}>
        <View
          style={[
            styles.batteryBody,
            {
              borderColor: palette.batteryFrame,
              backgroundColor: palette.batteryEmptyBg,
            },
          ]}
        >
          {total === 0 ? (
            <View style={[styles.healthSeg, { flex: 1, backgroundColor: palette.raised }]} />
          ) : (
            <>
              {safe > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Filter stok aman: ${safe} barang, ${safePct} persen`}
                  onLayout={(e) => {
                    const nextW = Math.round(e.nativeEvent.layout.width);
                    if (nextW > 0 && nextW !== safeWidth) setSafeWidth(nextW);
                  }}
                  onPress={() => onSelectStatus("Aman")}
                  style={({ pressed }) => [
                    styles.healthSeg,
                    styles.safeCellClip,
                    { flex: Math.max(safePct, 12), backgroundColor: safeCellBg },
                    pressed && { opacity: 0.82 },
                  ]}
                >
                  {!reduced ? (
                    <Animated.View
                      pointerEvents="none"
                      style={[
                        styles.chargeShimmer,
                        {
                          opacity: shimmerOpacity,
                          transform: [{ translateX: shimmerX }],
                        },
                      ]}
                    />
                  ) : null}
                  {safePct >= 14 ? (
                    <Text style={[styles.healthSegText, { color: "#0B1112" }]}>{safePct}%</Text>
                  ) : null}
                </Pressable>
              ) : null}
              {low > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Filter stok menipis: ${low} barang, ${lowPct} persen`}
                  onPress={() => onSelectStatus("Menipis")}
                  style={({ pressed }) => [
                    styles.healthSeg,
                    { flex: Math.max(lowPct, 12), backgroundColor: lowCellBg },
                    pressed && { opacity: 0.82 },
                  ]}
                >
                  {lowPct >= 14 ? (
                    <Text style={[styles.healthSegText, { color: "#0B1112" }]}>{lowPct}%</Text>
                  ) : null}
                </Pressable>
              ) : null}
              {out > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Filter stok habis: ${out} barang, ${outPct} persen`}
                  onPress={() => onSelectStatus("Habis")}
                  style={({ pressed }) => [
                    styles.healthSeg,
                    { flex: Math.max(outPct, 12), backgroundColor: outCellBg },
                    pressed && { opacity: 0.82 },
                  ]}
                >
                  {outPct >= 5 ? (
                    <Text style={[styles.healthSegText, { color: "#FFFFFF" }]}>{outPct}%</Text>
                  ) : null}
                </Pressable>
              ) : null}
            </>
          )}
        </View>
        <View style={[styles.batteryCap, { backgroundColor: palette.batteryFrame }]} />
      </View>

      <View style={styles.healthLegend}>
        <Pressable
          accessibilityRole="button"
          onPress={() => onSelectStatus("Aman")}
          style={({ pressed }) => [styles.legendHit, pressed && { opacity: 0.68 }]}
        >
          <View style={[styles.legendDot, { backgroundColor: safeCellBg }]} />
          <Text style={[styles.legendText, { color: palette.textSecondary }]}>Aman ({safe})</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => onSelectStatus("Menipis")}
          style={({ pressed }) => [styles.legendHit, pressed && { opacity: 0.68 }]}
        >
          <View style={[styles.legendDot, { backgroundColor: lowCellBg }]} />
          <Text style={[styles.legendText, { color: palette.textSecondary }]}>Menipis ({low})</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => onSelectStatus("Habis")}
          style={({ pressed }) => [styles.legendHit, pressed && { opacity: 0.68 }]}
        >
          <View style={[styles.legendDot, { backgroundColor: outCellBg }]} />
          <Text style={[styles.legendText, { color: palette.textSecondary }]}>Habis ({out})</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  splitWrap: {
    gap: 6,
  },
  pcbCanvas: {
    height: 24,
    width: "100%",
    position: "relative",
    justifyContent: "center",
  },
  pcbTrack: {
    height: 6,
    width: "100%",
    borderRadius: 3,
    overflow: "hidden",
    position: "relative",
  },
  pcbLeftFill: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 3,
  },
  pcbSweep: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: 28,
    borderRadius: 3,
    backgroundColor: "#ECFDF5",
  },
  solderNode: {
    position: "absolute",
    left: 0,
    top: 4,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2.5,
    alignItems: "center",
    justifyContent: "center",
  },
  solderCore: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.5,
  },
  splitLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  splitText: {
    fontSize: 12,
    fontFamily: fonts.semibold,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  screwStage: {
    width: 28,
    height: SCREW_WELL_H + 4,
    alignItems: "center",
    justifyContent: "flex-end",
  },
  screwWell: {
    width: 24,
    height: SCREW_WELL_H,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "flex-start",
  },
  screwAssembly: {
    alignItems: "center",
  },
  screwHead: {
    width: 20,
    height: SCREW_HEAD_H,
    borderTopLeftRadius: 999,
    borderTopRightRadius: 999,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  screwSlot: {
    width: 2,
    height: 4,
    borderRadius: 1,
  },
  screwShaft: {
    width: 10,
    height: SCREW_MAX_SHAFT,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    overflow: "hidden",
  },
  screwSocketBar: {
    width: 16,
    height: 3,
    borderRadius: 999,
    marginTop: 1,
  },
  pulseWrap: {
    gap: 10,
  },
  pulseHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  pulseHeading: {
    fontSize: 16,
    fontFamily: fonts.bold,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  pulseSub: {
    fontSize: 12,
    fontFamily: fonts.medium,
    fontWeight: "500",
  },
  pulsePill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radius.pill,
    flexShrink: 0,
  },
  pulsePillText: {
    fontSize: 12,
    fontFamily: fonts.bold,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  pulseBars: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 4,
    paddingTop: 2,
  },
  pulseCol: {
    flex: 1,
    alignItems: "center",
    gap: 5,
    minHeight: 44,
  },
  pulseDay: {
    fontSize: 11.5,
    fontVariant: ["tabular-nums"],
  },
  healthWrap: {
    gap: 10,
  },
  batteryRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  batteryBody: {
    flex: 1,
    height: 28,
    borderRadius: 9,
    borderWidth: 1.5,
    padding: 3,
    flexDirection: "row",
    gap: 2.5,
    overflow: "hidden",
  },
  batteryCap: {
    width: 4,
    height: 12,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
    marginLeft: 2,
  },
  healthSeg: {
    height: "100%",
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  safeCellClip: {
    overflow: "hidden",
    position: "relative",
  },
  chargeShimmer: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: 32,
    backgroundColor: "#FFFFFF",
  },
  healthSegText: {
    fontSize: 11,
    fontFamily: fonts.bold,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  healthLegend: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 14,
  },
  legendHit: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 42,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 12,
    fontFamily: fonts.semibold,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
});

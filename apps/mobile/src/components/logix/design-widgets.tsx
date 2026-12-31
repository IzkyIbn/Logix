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
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";
import { formatRupiah } from "@/features/logix/types";
import { useThemeColors } from "@/lib/accessibility-context";
import { fonts, radius } from "@/theme/tokens";

const PRECISION_EASE = Easing.bezier(0.22, 1, 0.36, 1);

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

export function AnimatedReveal({
  children,
  delay = 0,
  distance = 12,
  duration = 280,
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
    <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

/**
 * Hero Card: Dual PCB Trace Conduit with animated solder ring node.
 * Strictly flat crisp geometry without outer glow or neon bloom.
 */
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
  const [displayRatio, setDisplayRatio] = useState(targetRatio);
  const [ratioAnim] = useState(() => new Animated.Value(targetRatio));
  const [pulseAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const subId = ratioAnim.addListener(({ value }) => {
      setDisplayRatio(value);
    });
    return () => ratioAnim.removeListener(subId);
  }, [ratioAnim]);

  useEffect(() => {
    if (reduced) {
      ratioAnim.setValue(targetRatio);
      return;
    }
    const anim = Animated.timing(ratioAnim, {
      toValue: targetRatio,
      duration: 650,
      easing: PRECISION_EASE,
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [ratioAnim, reduced, targetRatio]);

  useEffect(() => {
    if (reduced || total <= 0) {
      pulseAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(pulseAnim, {
        toValue: 1,
        duration: 2800,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim, reduced, total]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextW = Math.round(event.nativeEvent.layout.width);
    if (nextW > 40 && nextW !== trackWidth) setTrackWidth(nextW);
  };

  const w = Math.max(120, trackWidth);
  const centerY = 12;
  const nodeX = total > 0 ? Math.max(16, Math.min(w - 16, w * displayRatio)) : w / 2;
  const leftEnd = Math.max(0, nodeX - 9);
  const rightStart = Math.min(w, nodeX + 9);

  const leftPulseX = pulseAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, Math.max(0, leftEnd - 24), Math.max(0, leftEnd - 24)],
  });
  const leftPulseOpacity = pulseAnim.interpolate({
    inputRange: [0, 0.12, 0.45, 0.52, 1],
    outputRange: [0, 0.9, 0.9, 0, 0],
  });
  const rightPulseX = pulseAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [w - 24, w - 24, Math.min(w - 24, rightStart)],
  });
  const rightPulseOpacity = pulseAnim.interpolate({
    inputRange: [0, 0.5, 0.62, 0.92, 1],
    outputRange: [0, 0, 0.9, 0.9, 0],
  });

  return (
    <View style={styles.splitWrap}>
      <View onLayout={handleLayout} style={styles.pcbCanvas}>
        <Svg width={w} height={24}>
          {total > 0 ? (
            <>
              <Rect x={0} y={centerY - 3} width={leftEnd} height={6} rx={3} fill={palette.mint} />
              <Rect
                x={rightStart}
                y={centerY - 3}
                width={Math.max(0, w - rightStart)}
                height={6}
                rx={3}
                fill={palette.copper}
              />
              {/* Crisp flat solder ring at the split point */}
              <Circle
                cx={nodeX}
                cy={centerY}
                r={7}
                fill={palette.heroBg}
                stroke={palette.copper}
                strokeWidth={2.5}
              />
              <Circle cx={nodeX} cy={centerY} r={2.2} fill={palette.mint} />
            </>
          ) : (
            <>
              <Rect x={0} y={centerY - 3} width={w} height={6} rx={3} fill={palette.darkTrack} />
              <Circle
                cx={w / 2}
                cy={centerY}
                r={6.5}
                fill={palette.heroBg}
                stroke={palette.darkLine}
                strokeWidth={2}
              />
            </>
          )}
        </Svg>

        {!reduced && total > 0 ? (
          <>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pcbPulse,
                {
                  top: centerY - 2,
                  backgroundColor: "#ECFDF5",
                  opacity: leftPulseOpacity,
                  transform: [{ translateX: leftPulseX }],
                },
              ]}
            />
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pcbPulse,
                {
                  top: centerY - 2,
                  backgroundColor: "#FFF7ED",
                  opacity: rightPulseOpacity,
                  transform: [{ translateX: rightPulseX }],
                },
              ]}
            />
          </>
        ) : null}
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

function ThreadedScrewBar({
  ratio,
  active,
  reduced,
  spinToken,
}: {
  ratio: number;
  active: boolean;
  reduced: boolean;
  spinToken: number;
}) {
  const palette = useThemeColors();
  const minShaft = 16;
  const maxShaft = 50;
  const targetShaft = Math.round(minShaft + Math.max(0, Math.min(1, ratio)) * (maxShaft - minShaft));

  const [shaftHeight, setShaftHeight] = useState(targetShaft);
  const [threadPhase, setThreadPhase] = useState(0);
  const [shaftAnim] = useState(() => new Animated.Value(targetShaft));
  const [phaseAnim] = useState(() => new Animated.Value(0));
  const prevTargetRef = useRef(targetShaft);
  const [spinAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const sId = shaftAnim.addListener(({ value }) => setShaftHeight(value));
    const pId = phaseAnim.addListener(({ value }) => setThreadPhase(value));
    return () => {
      shaftAnim.removeListener(sId);
      phaseAnim.removeListener(pId);
    };
  }, [phaseAnim, shaftAnim]);

  useEffect(() => {
    const delta = targetShaft - prevTargetRef.current;
    prevTargetRef.current = targetShaft;
    if (reduced) {
      shaftAnim.setValue(targetShaft);
      return;
    }
    // Positive delta unscrews upward; negative delta tightens downward.
    const nextPhase = delta >= 0 ? 12 : -12;
    phaseAnim.setValue(0);
    Animated.parallel([
      Animated.timing(shaftAnim, {
        toValue: targetShaft,
        duration: 650,
        easing: PRECISION_EASE,
        useNativeDriver: false,
      }),
      Animated.timing(phaseAnim, {
        toValue: nextPhase,
        duration: 650,
        easing: PRECISION_EASE,
        useNativeDriver: false,
      }),
    ]).start();
  }, [phaseAnim, reduced, shaftAnim, targetShaft]);

  useEffect(() => {
    if (reduced || spinToken === 0) return;
    spinAnim.setValue(0);
    Animated.sequence([
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 140,
        easing: PRECISION_EASE,
        useNativeDriver: true,
      }),
      Animated.timing(spinAnim, {
        toValue: 0,
        duration: 140,
        easing: PRECISION_EASE,
        useNativeDriver: true,
      }),
    ]).start();
  }, [reduced, spinAnim, spinToken]);

  const headColor = active ? palette.copper : palette.screwInactiveHead;
  const bodyColor = active ? (palette.isDark ? "#D98C36" : "#D47B1E") : palette.screwInactiveBody;
  const slotColor = active ? "#7C3905" : palette.screwInactiveSlot;
  const threadColor = active ? "#9A4A0B" : palette.screwInactiveSlot;

  const svgHeight = 68;
  const baseY = 64;
  const tipH = 4;
  const headH = 9;
  const currentShaft = Math.max(minShaft, Math.min(maxShaft, shaftHeight));
  const shaftBottom = baseY - tipH;
  const shaftTop = shaftBottom - currentShaft;
  const headTop = Math.max(2, shaftTop - headH);
  const slotShift = Math.sin((threadPhase / 12) * Math.PI) * 1.4;

  const threadLines: number[] = [];
  const step = 5.5;
  const offset = ((threadPhase % step) + step) % step;
  for (let y = shaftTop + 3 + (offset % step) * 0.4; y < shaftBottom - 1.5; y += step) {
    threadLines.push(y);
  }

  const scaleX = spinAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 0.88, 1],
  });

  return (
    <Animated.View style={{ transform: [{ scaleX }] }}>
      <Svg width={28} height={svgHeight}>
        {/* Mounting socket slot */}
        <Rect x={5} y={baseY - 1} width={18} height={3} rx={1.5} fill={palette.screwSocket} />
        {/* Threaded shaft */}
        <Rect x={10} y={shaftTop} width={8} height={currentShaft} fill={bodyColor} />
        {/* Helical angled thread cuts */}
        {threadLines.map((y, idx) => (
          <Line
            key={idx}
            x1={9.4}
            y1={y + 1.4}
            x2={18.6}
            y2={y - 1.2}
            stroke={threadColor}
            strokeWidth={1.35}
            strokeLinecap="round"
          />
        ))}
        {/* Tapered tip */}
        <Path d={`M10 ${shaftBottom} L18 ${shaftBottom} L16 ${baseY} L12 ${baseY} Z`} fill={bodyColor} />
        {/* Flat precision screw head */}
        <Rect x={5} y={headTop} width={18} height={headH} rx={3} fill={headColor} />
        {/* Center drive slot */}
        <Rect x={12.4 + slotShift} y={headTop} width={3.2} height={4.6} rx={0.8} fill={slotColor} />
      </Svg>
    </Animated.View>
  );
}

export function DailyPulseChart({
  data,
  selectedIndex,
  onSelectIndex,
  title,
  subtitle,
}: {
  data: { day: string; total: number; count: number }[];
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  title?: string;
  subtitle?: string;
}) {
  const palette = useThemeColors();
  const reduced = useReducedMotion();
  const visible = data.slice(-7);
  const safeIndex = Math.max(0, Math.min(visible.length - 1, selectedIndex));
  const picked = visible[safeIndex];
  const maxVal = Math.max(1, ...visible.map((item) => item.total));
  const [spinTokens, setSpinTokens] = useState<Record<number, number>>({});

  if (!visible.length) return null;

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
                {shortDayName(picked.day)} · {formatRupiah(picked.total)}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.pulseBars}>
        {visible.map((item, idx) => {
          const active = idx === safeIndex;
          const ratio = item.total > 0 ? Math.max(0.18, item.total / maxVal) : 0;
          const dayLabel = shortDayName(item.day);
          return (
            <Pressable
              key={item.day}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${dayLabel}: ${formatRupiah(item.total)}, ${item.count} transaksi`}
              onPress={() => {
                setSpinTokens((prev) => ({ ...prev, [idx]: (prev[idx] ?? 0) + 1 }));
                onSelectIndex(idx);
              }}
              style={styles.pulseCol}
            >
              <ThreadedScrewBar
                ratio={ratio}
                active={active}
                reduced={reduced}
                spinToken={spinTokens[idx] ?? 0}
              />
              <Text
                style={[
                  styles.pulseDay,
                  {
                    color: active ? palette.text : palette.caption,
                    fontFamily: active ? fonts.bold : fonts.medium,
                    fontWeight: active ? "700" : "500",
                  },
                ]}
              >
                {dayLabel}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Kesehatan Stok: Segmented Phone Battery Cell Meter with subtle 3.2s charging shimmer.
 */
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

  useEffect(() => {
    if (reduced || safe <= 0) {
      shimmerAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(1800),
        Animated.timing(shimmerAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduced, safe, shimmerAnim]);

  const shimmerX = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-36, safeWidth + 24],
  });
  const shimmerOpacity = shimmerAnim.interpolate({
    inputRange: [0, 0.15, 0.85, 1],
    outputRange: [0, 0.32, 0.32, 0],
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
                  style={[styles.healthSeg, styles.safeCellClip, { flex: Math.max(safePct, 12), backgroundColor: safeCellBg }]}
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
                  style={[styles.healthSeg, { flex: Math.max(lowPct, 12), backgroundColor: lowCellBg }]}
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
                  style={[styles.healthSeg, { flex: Math.max(outPct, 10), backgroundColor: outCellBg }]}
                >
                  {outPct >= 10 ? (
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
          style={styles.legendHit}
        >
          <View style={[styles.legendDot, { backgroundColor: safeCellBg }]} />
          <Text style={[styles.legendText, { color: palette.textSecondary }]}>Aman ({safe})</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => onSelectStatus("Menipis")}
          style={styles.legendHit}
        >
          <View style={[styles.legendDot, { backgroundColor: lowCellBg }]} />
          <Text style={[styles.legendText, { color: palette.textSecondary }]}>Menipis ({low})</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => onSelectStatus("Habis")}
          style={styles.legendHit}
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
  pcbPulse: {
    position: "absolute",
    left: 0,
    width: 24,
    height: 4,
    borderRadius: 2,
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
    fontSize: 12,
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
    minHeight: 36,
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

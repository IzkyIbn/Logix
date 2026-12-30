import { useEffect, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useThemeColors } from "@/lib/accessibility-context";
import { formatRupiah } from "@/features/logix/types";
import { radius } from "@/theme/tokens";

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
      easing: Easing.bezier(0.22, 1, 0.36, 1),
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
  const total = Math.max(0, leftValue) + Math.max(0, rightValue);
  const leftPct = total > 0 ? Math.round((leftValue / total) * 100) : 0;
  const rightPct = total > 0 ? 100 - leftPct : 0;

  return (
    <View style={styles.splitWrap}>
      <View style={styles.splitTrack}>
        {total > 0 ? (
          <>
            {leftPct > 0 ? (
              <View
                style={[
                  styles.splitSeg,
                  {
                    flex: Math.max(leftPct, 6),
                    backgroundColor: palette.mint,
                  },
                ]}
              />
            ) : null}
            {rightPct > 0 ? (
              <View
                style={[
                  styles.splitSeg,
                  {
                    flex: Math.max(rightPct, 6),
                    backgroundColor: palette.copper,
                  },
                ]}
              />
            ) : null}
          </>
        ) : (
          <View style={[styles.splitSeg, { flex: 1, backgroundColor: palette.darkTrack }]} />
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

export function DailyPulseChart({
  data,
  selectedIndex,
  onSelectIndex,
}: {
  data: { day: string; total: number; count: number }[];
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
}) {
  const palette = useThemeColors();
  const visible = data.slice(-7);
  const safeIndex = Math.max(0, Math.min(visible.length - 1, selectedIndex));
  const picked = visible[safeIndex];
  const maxVal = Math.max(1, ...visible.map((item) => item.total));

  if (!visible.length) return null;

  return (
    <View style={styles.pulseWrap}>
      {picked ? (
        <View style={styles.pulsePillRow}>
          <View style={[styles.pulsePill, { backgroundColor: palette.text }]}>
            <Text style={[styles.pulsePillText, { color: palette.surface }]}>
              {shortDayName(picked.day)} · {formatRupiah(picked.total)}
            </Text>
          </View>
        </View>
      ) : null}

      <View style={styles.pulseBars}>
        {visible.map((item, idx) => {
          const active = idx === safeIndex;
          const heightPct = item.total > 0 ? Math.max(24, Math.round((item.total / maxVal) * 100)) : 22;
          const dayLabel = shortDayName(item.day);
          return (
            <Pressable
              key={item.day}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${dayLabel}: ${formatRupiah(item.total)}, ${item.count} transaksi`}
              onPress={() => onSelectIndex(idx)}
              style={styles.pulseCol}
            >
              <View style={styles.pulseBarTrack}>
                <View
                  style={[
                    styles.pulseCapsule,
                    {
                      height: `${heightPct}%`,
                      backgroundColor: active ? palette.copper : "#E2E5E3",
                    },
                  ]}
                />
              </View>
              <Text
                style={[
                  styles.pulseDay,
                  {
                    color: active ? palette.text : palette.caption,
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
  const total = safe + low + out;
  const safePct = total > 0 ? Math.round((safe / total) * 100) : 0;
  const lowPct = total > 0 ? Math.round((low / total) * 100) : 0;
  const outPct = total > 0 ? Math.max(0, 100 - safePct - lowPct) : 0;

  return (
    <View style={styles.healthWrap}>
      <View style={styles.healthBar}>
        {total === 0 ? (
          <View style={[styles.healthSeg, { flex: 1, backgroundColor: palette.raised }]} />
        ) : (
          <>
            {safe > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Filter stok aman: ${safe} barang, ${safePct} persen`}
                onPress={() => onSelectStatus("Aman")}
                style={[styles.healthSeg, { flex: Math.max(safePct, 10), backgroundColor: palette.success }]}
              >
                {safePct >= 14 ? (
                  <Text style={styles.healthSegText}>{safePct}%</Text>
                ) : null}
              </Pressable>
            ) : null}
            {low > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Filter stok menipis: ${low} barang, ${lowPct} persen`}
                onPress={() => onSelectStatus("Menipis")}
                style={[styles.healthSeg, { flex: Math.max(lowPct, 10), backgroundColor: palette.warning }]}
              >
                {lowPct >= 14 ? (
                  <Text style={styles.healthSegText}>{lowPct}%</Text>
                ) : null}
              </Pressable>
            ) : null}
            {out > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Filter stok habis: ${out} barang, ${outPct} persen`}
                onPress={() => onSelectStatus("Habis")}
                style={[styles.healthSeg, { flex: Math.max(outPct, 10), backgroundColor: palette.danger }]}
              >
                {outPct >= 10 ? (
                  <Text style={styles.healthSegText}>{outPct}%</Text>
                ) : null}
              </Pressable>
            ) : null}
          </>
        )}
      </View>

      <View style={styles.healthLegend}>
        <Pressable
          accessibilityRole="button"
          onPress={() => onSelectStatus("Aman")}
          style={styles.legendHit}
        >
          <View style={[styles.legendDot, { backgroundColor: palette.success }]} />
          <Text style={[styles.legendText, { color: palette.textSecondary }]}>Aman ({safe})</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => onSelectStatus("Menipis")}
          style={styles.legendHit}
        >
          <View style={[styles.legendDot, { backgroundColor: palette.warning }]} />
          <Text style={[styles.legendText, { color: palette.textSecondary }]}>Menipis ({low})</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => onSelectStatus("Habis")}
          style={styles.legendHit}
        >
          <View style={[styles.legendDot, { backgroundColor: palette.danger }]} />
          <Text style={[styles.legendText, { color: palette.textSecondary }]}>Habis ({out})</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  splitWrap: {
    gap: 8,
  },
  splitTrack: {
    height: 9,
    flexDirection: "row",
    gap: 2,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  splitSeg: {
    height: "100%",
    borderRadius: radius.pill,
  },
  splitLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  splitText: {
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  pulseWrap: {
    gap: 10,
  },
  pulsePillRow: {
    alignItems: "center",
  },
  pulsePill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  pulsePillText: {
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  pulseBars: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 8,
  },
  pulseCol: {
    flex: 1,
    alignItems: "center",
    gap: 6,
    minHeight: 44,
  },
  pulseBarTrack: {
    width: 14,
    height: 68,
    justifyContent: "flex-end",
    alignItems: "center",
  },
  pulseCapsule: {
    width: 14,
    borderRadius: radius.pill,
  },
  pulseDay: {
    fontSize: 12,
  },
  healthWrap: {
    gap: 10,
  },
  healthBar: {
    height: 22,
    flexDirection: "row",
    gap: 2,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  healthSeg: {
    height: "100%",
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  healthSegText: {
    color: "#FFFFFF",
    fontSize: 11,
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
    minHeight: 32,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
});

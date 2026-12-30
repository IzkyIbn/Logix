import { useEffect, useMemo, useState, type ReactNode } from "react";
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
import Svg, { Circle, Path } from "react-native-svg";
import { useAccessibility, useThemeColors } from "@/lib/accessibility-context";
import { shadows } from "@/theme/tokens";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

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
  distance = 16,
  duration = 380,
  scaleFrom,
  style,
}: {
  children: ReactNode;
  delay?: number;
  distance?: number;
  duration?: number;
  scaleFrom?: number;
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

  const scale =
    scaleFrom !== undefined
      ? progress.interpolate({
          inputRange: [0, 1],
          outputRange: [scaleFrom, 1],
        })
      : undefined;

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: scale ? [{ translateY }, { scale }] : [{ translateY }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export function ProgressRing({
  size = 54,
  strokeWidth = 3.5,
  progress,
  trackColor = "#DDDDDD",
  arcColor = "#FDC953",
  valueText,
  unitLabel,
  valueColor = "#1C1C1C",
  unitColor = "#4A4A4A",
  compact = false,
}: {
  size?: number;
  strokeWidth?: number;
  progress: number;
  trackColor?: string;
  arcColor?: string;
  valueText: string;
  unitLabel?: string;
  valueColor?: string;
  unitColor?: string;
  compact?: boolean;
}) {
  const reduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(1, progress));
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const [animVal] = useState(() => new Animated.Value(reduced ? clamped : 0));

  useEffect(() => {
    if (reduced) {
      animVal.setValue(clamped);
      return;
    }
    const anim = Animated.timing(animVal, {
      toValue: clamped,
      duration: 720,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [animVal, clamped, reduced]);

  const strokeDashoffset = animVal.interpolate({
    inputRange: [0, 1],
    outputRange: [circumference, 0],
  });

  return (
    <View style={styles.ringOuter}>
      <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={trackColor}
            strokeWidth={strokeWidth}
            fill="none"
          />
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={arcColor}
            strokeWidth={strokeWidth}
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            rotation={-90}
            origin={`${size / 2}, ${size / 2}`}
            fill="none"
          />
        </Svg>
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <View style={styles.ringCenter}>
            <Text
              style={[
                compact ? styles.ringValueCompact : styles.ringValue,
                { color: valueColor },
              ]}
              numberOfLines={1}
            >
              {valueText}
            </Text>
          </View>
        </View>
      </View>
      {unitLabel ? (
        <Text style={[compact ? styles.ringUnitCompact : styles.ringUnit, { color: unitColor }]} numberOfLines={1}>
          {unitLabel}
        </Text>
      ) : null}
    </View>
  );
}

export function SmoothProgressBar({
  progress,
  trackColor,
  fillColor,
  height = 6,
}: {
  progress: number;
  trackColor: string;
  fillColor: string;
  height?: number;
}) {
  const reduced = useReducedMotion();
  const clamped = Math.max(0.06, Math.min(1, progress));
  const [trackWidth, setTrackWidth] = useState(120);
  const [anim] = useState(() => new Animated.Value(reduced ? clamped : 0));

  useEffect(() => {
    if (reduced) {
      anim.setValue(clamped);
      return;
    }
    const t = Animated.timing(anim, {
      toValue: clamped,
      duration: 720,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    });
    t.start();
    return () => t.stop();
  }, [anim, clamped, reduced]);

  // Scale from left edge using translateX + scaleX (GPU transform only).
  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [-trackWidth / 2, 0],
  });

  return (
    <View
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0) setTrackWidth(w);
      }}
      style={[styles.barTrack, { height, borderRadius: height / 2, backgroundColor: trackColor }]}
    >
      <Animated.View
        style={{
          width: trackWidth,
          height,
          borderRadius: height / 2,
          backgroundColor: fillColor,
          transform: [{ translateX }, { scaleX: anim }],
        }}
      />
    </View>
  );
}

function buildFolderPath(width: number, height: number, activeSide: "left" | "right"): string {
  const w = Math.max(240, width);
  const h = Math.max(160, height);
  const r = 24;
  const tabH = 54;
  const c = 18;
  const tabW = Math.round(w * 0.48);

  if (activeSide === "left") {
    return [
      `M 0 ${r}`,
      `A ${r} ${r} 0 0 1 ${r} 0`,
      `H ${tabW - r}`,
      `A ${r} ${r} 0 0 1 ${tabW} ${r}`,
      `V ${tabH - c}`,
      `A ${c} ${c} 0 0 0 ${tabW + c} ${tabH}`,
      `H ${w - r}`,
      `A ${r} ${r} 0 0 1 ${w} ${tabH + r}`,
      `V ${h - r}`,
      `A ${r} ${r} 0 0 1 ${w - r} ${h}`,
      `H ${r}`,
      `A ${r} ${r} 0 0 1 0 ${h - r}`,
      "Z",
    ].join(" ");
  }

  const tabX = w - tabW;
  return [
    `M 0 ${tabH + r}`,
    `A ${r} ${r} 0 0 1 ${r} ${tabH}`,
    `H ${tabX - c}`,
    `A ${c} ${c} 0 0 0 ${tabX} ${tabH - c}`,
    `V ${r}`,
    `A ${r} ${r} 0 0 1 ${tabX + r} 0`,
    `H ${w - r}`,
    `A ${r} ${r} 0 0 1 ${w} ${r}`,
    `V ${h - r}`,
    `A ${r} ${r} 0 0 1 ${w - r} ${h}`,
    `H ${r}`,
    `A ${r} ${r} 0 0 1 0 ${h - r}`,
    "Z",
  ].join(" ");
}

export function FolderTabsCard({
  activeTab,
  onChangeTab,
  leftLabel,
  rightLabel,
  rightCount,
  children,
}: {
  activeTab: "left" | "right";
  onChangeTab: (side: "left" | "right") => void;
  leftLabel: string;
  rightLabel: string;
  rightCount?: number;
  children: ReactNode;
}) {
  const palette = useThemeColors();
  const { highContrast } = useAccessibility();
  const [size, setSize] = useState({ width: 358, height: 220 });

  function onLayout(e: LayoutChangeEvent) {
    const { width, height } = e.nativeEvent.layout;
    if (Math.abs(width - size.width) > 1 || Math.abs(height - size.height) > 1) {
      setSize({ width, height });
    }
  }

  const path = useMemo(
    () => buildFolderPath(size.width, size.height, activeTab),
    [size.width, size.height, activeTab],
  );

  return (
    <View onLayout={onLayout} style={[styles.folderOuter, !highContrast && shadows.card]}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width={size.width} height={size.height}>
          <Path
            d={path}
            fill={palette.surface}
            stroke={highContrast ? palette.borderStrong : "none"}
            strokeWidth={highContrast ? 1.5 : 0}
          />
        </Svg>
      </View>

      <View style={styles.folderTabRow}>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === "left" }}
          onPress={() => onChangeTab("left")}
          style={styles.folderTabBtn}
        >
          <Text
            style={[
              activeTab === "left" ? styles.folderTabActive : styles.folderTabInactive,
              { color: palette.text },
            ]}
          >
            {leftLabel}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === "right" }}
          onPress={() => onChangeTab("right")}
          style={styles.folderTabBtn}
        >
          <View style={styles.folderRightRow}>
            <Text
              style={[
                activeTab === "right" ? styles.folderTabActive : styles.folderTabInactive,
                { color: palette.text },
              ]}
            >
              {rightLabel}
            </Text>
            {rightCount !== undefined ? (
              <View
                style={[
                  styles.folderCountBadge,
                  {
                    borderColor: activeTab === "right" ? palette.borderStrong : "#1C1C1C55",
                    backgroundColor: activeTab === "right" ? palette.yellowSoft : "transparent",
                  },
                ]}
              >
                <Text
                  style={[
                    styles.folderCountText,
                    { color: activeTab === "right" ? palette.yellowText : palette.text },
                  ]}
                >
                  {rightCount}
                </Text>
              </View>
            ) : null}
          </View>
        </Pressable>
      </View>

      <View style={styles.folderBody}>{children}</View>
    </View>
  );
}

export function buildNotchBarPath(width: number, height: number): string {
  const w = Math.max(300, width);
  const h = Math.max(64, height);
  const cx = w / 2;
  const notchHalf = 48;
  const dipDepth = 32;

  return [
    `M 0 0`,
    `L ${cx - notchHalf} 0`,
    `C ${cx - 32} 0, ${cx - 34} ${dipDepth}, ${cx} ${dipDepth}`,
    `C ${cx + 34} ${dipDepth}, ${cx + 32} 0, ${cx + notchHalf} 0`,
    `L ${w} 0`,
    `L ${w} ${h}`,
    `L 0 ${h}`,
    `Z`,
  ].join(" ");
}

const styles = StyleSheet.create({
  ringOuter: {
    alignItems: "center",
    gap: 6,
  },
  ringCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  ringValue: {
    fontSize: 16,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  ringValueCompact: {
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  ringUnit: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  ringUnitCompact: {
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 0.3,
    textTransform: "uppercase",
  },
  barTrack: {
    width: "100%",
    overflow: "hidden",
  },
  folderOuter: {
    width: "100%",
    position: "relative",
  },
  folderTabRow: {
    height: 54,
    flexDirection: "row",
    alignItems: "center",
  },
  folderTabBtn: {
    flex: 1,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  folderRightRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  folderTabActive: {
    fontSize: 19,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  folderTabInactive: {
    fontSize: 17,
    fontWeight: "500",
  },
  folderCountBadge: {
    minWidth: 26,
    height: 22,
    borderRadius: 7,
    borderWidth: 1,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  folderCountText: {
    fontSize: 11,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  folderBody: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 18,
    gap: 14,
  },
});

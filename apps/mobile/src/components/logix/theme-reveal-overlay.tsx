import { useEffect, useState } from "react";
import { Animated, Dimensions, Easing, StyleSheet, View } from "react-native";

const BASE_RADIUS = 100;
const BASE_DIAMETER = BASE_RADIUS * 2;
const EXPAND_DURATION_MS = 220;
const DISSOLVE_DURATION_MS = 220;
const PRECISION_EASE = Easing.bezier(0.22, 1, 0.36, 1);

export type ThemeRevealRequest = {
  id: number;
  x: number;
  y: number;
  toBg: string;
  edgeColor: string;
};

export function computeRevealEndRadius(x: number, y: number, width: number, height: number): number {
  return Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
}

function getViewportSize() {
  const win = Dimensions.get("window");
  const scr = Dimensions.get("screen");
  return {
    width: Math.max(win.width, scr.width, 360),
    height: Math.max(win.height, scr.height, 640),
  };
}

/**
 * Pure GPU-composited circular veil transition (100% useNativeDriver: true).
 * Phase 1 expands smoothly on the native RenderThread before React re-renders
 * the theme tree, Phase 2 commits the new palette invisibly behind the veil,
 * and Phase 3 dissolves the veil to reveal the painted screen without jank.
 */
export function ThemeRevealOverlay({
  reveal,
  onCovered,
  onComplete,
}: {
  reveal: ThemeRevealRequest | null;
  onCovered: (id: number) => void;
  onComplete: (id: number) => void;
}) {
  const [scaleAnim] = useState(() => new Animated.Value(0.08));
  const [veilOpacity] = useState(() => new Animated.Value(0));
  const [ringOpacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!reveal) return;
    let cancelled = false;
    let raf1: number | null = null;
    let raf2: number | null = null;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    let dissolveAnim: Animated.CompositeAnimation | null = null;

    const { width, height } = getViewportSize();
    const endRadius = computeRevealEndRadius(reveal.x, reveal.y, width, height) + 36;
    const targetScale = Math.max(1, endRadius / BASE_RADIUS);

    scaleAnim.setValue(0.08);
    veilOpacity.setValue(0.18);
    ringOpacity.setValue(0.45);

    const startDissolve = () => {
      if (cancelled) return;
      dissolveAnim = Animated.timing(veilOpacity, {
        toValue: 0,
        duration: DISSOLVE_DURATION_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      });
      dissolveAnim.start(({ finished }) => {
        if (!cancelled && finished) onComplete(reveal.id);
      });
    };

    const expandAnim = Animated.parallel([
      Animated.timing(scaleAnim, {
        toValue: targetScale,
        duration: EXPAND_DURATION_MS,
        easing: PRECISION_EASE,
        useNativeDriver: true,
      }),
      Animated.timing(veilOpacity, {
        toValue: 1,
        duration: 130,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(ringOpacity, {
        toValue: 0,
        duration: EXPAND_DURATION_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    expandAnim.start(({ finished }) => {
      if (cancelled || !finished) return;
      onCovered(reveal.id);
      if (typeof requestAnimationFrame === "function") {
        raf1 = requestAnimationFrame(() => {
          if (cancelled) return;
          raf2 = requestAnimationFrame(() => {
            startDissolve();
          });
        });
      } else {
        fallbackTimer = setTimeout(startDissolve, 32);
      }
    });

    return () => {
      cancelled = true;
      expandAnim.stop();
      dissolveAnim?.stop();
      if (raf1 !== null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf1);
      if (raf2 !== null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf2);
      if (fallbackTimer !== null) clearTimeout(fallbackTimer);
    };
  }, [onComplete, onCovered, reveal, ringOpacity, scaleAnim, veilOpacity]);

  if (!reveal) return null;

  return (
    <View pointerEvents="none" style={styles.overlay}>
      <Animated.View
        style={[
          styles.veilCircle,
          {
            left: reveal.x - BASE_RADIUS,
            top: reveal.y - BASE_RADIUS,
            backgroundColor: reveal.toBg,
            opacity: veilOpacity,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.edgeCircle,
          {
            left: reveal.x - BASE_RADIUS,
            top: reveal.y - BASE_RADIUS,
            borderColor: reveal.edgeColor,
            opacity: ringOpacity,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: "hidden",
    zIndex: 9999,
    elevation: 9999,
  },
  veilCircle: {
    position: "absolute",
    width: BASE_DIAMETER,
    height: BASE_DIAMETER,
    borderRadius: BASE_RADIUS,
  },
  edgeCircle: {
    position: "absolute",
    width: BASE_DIAMETER,
    height: BASE_DIAMETER,
    borderRadius: BASE_RADIUS,
    borderWidth: 0.8,
  },
});

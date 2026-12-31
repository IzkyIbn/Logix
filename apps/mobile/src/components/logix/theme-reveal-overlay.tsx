import { useEffect, useState } from "react";
import { Animated, Dimensions, Easing, StyleSheet, View } from "react-native";

const BASE_RADIUS = 100;
const BASE_DIAMETER = BASE_RADIUS * 2;
const WAVE_DURATION_MS = 380;
const RING_DURATION_MS = 340;
const PRECISION_EASE = Easing.bezier(0.22, 1, 0.36, 1);

export type ThemeWaveState = {
  id: number;
  x: number;
  y: number;
  fromBg: string;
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
 * Pure GPU-composited circular canvas wave (100% useNativeDriver: true)
 * rendered at the bottom background layer (behind header, cards, and dock)
 * so all UI content stays visible while the new theme flows underneath it.
 */
export function ThemeBackgroundWave({
  wave,
  onComplete,
}: {
  wave: ThemeWaveState | null;
  onComplete: (id: number) => void;
}) {
  const [scaleAnim] = useState(() => new Animated.Value(0.06));
  const [ringOpacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!wave) return;
    let cancelled = false;

    const { width, height } = getViewportSize();
    const endRadius = computeRevealEndRadius(wave.x, wave.y, width, height) + 40;
    const targetScale = Math.max(1, endRadius / BASE_RADIUS);

    scaleAnim.setValue(0.06);
    ringOpacity.setValue(0.42);

    const anim = Animated.parallel([
      Animated.timing(scaleAnim, {
        toValue: targetScale,
        duration: WAVE_DURATION_MS,
        easing: PRECISION_EASE,
        useNativeDriver: true,
      }),
      Animated.timing(ringOpacity, {
        toValue: 0,
        duration: RING_DURATION_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    anim.start(({ finished }) => {
      if (!cancelled && finished) onComplete(wave.id);
    });

    return () => {
      cancelled = true;
      anim.stop();
    };
  }, [onComplete, ringOpacity, scaleAnim, wave]);

  if (!wave) return null;

  return (
    <View pointerEvents="none" style={styles.layer}>
      <Animated.View
        style={[
          styles.waveDisc,
          {
            left: wave.x - BASE_RADIUS,
            top: wave.y - BASE_RADIUS,
            backgroundColor: wave.toBg,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.edgeCircle,
          {
            left: wave.x - BASE_RADIUS,
            top: wave.y - BASE_RADIUS,
            borderColor: wave.edgeColor,
            opacity: ringOpacity,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: "hidden",
    zIndex: 0,
  },
  waveDisc: {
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
    borderWidth: 1,
  },
});

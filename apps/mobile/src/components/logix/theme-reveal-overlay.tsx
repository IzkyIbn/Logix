import { useEffect, useState } from "react";
import { Animated, Dimensions, Easing, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Mask, Rect } from "react-native-svg";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export type ThemeRevealRequest = {
  id: number;
  x: number;
  y: number;
  fromBg: string;
  edgeColor: string;
};

export function computeRevealEndRadius(x: number, y: number, width: number, height: number): number {
  return Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
}

export function ThemeRevealOverlay({
  reveal,
  onComplete,
}: {
  reveal: ThemeRevealRequest | null;
  onComplete: (id: number) => void;
}) {
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!reveal) return;
    progress.setValue(0);
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: 420,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: false,
    });
    anim.start(({ finished }) => {
      if (finished) onComplete(reveal.id);
    });
    return () => anim.stop();
  }, [onComplete, progress, reveal]);

  if (!reveal) return null;

  const { width, height } = Dimensions.get("window");
  const endRadius = computeRevealEndRadius(reveal.x, reveal.y, width, height) + 24;
  const radiusAnim = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, endRadius],
  });
  const ringOpacity = progress.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [0.55, 0.35, 0],
  });

  return (
    <View pointerEvents="none" style={styles.overlay}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <Mask id={`theme-reveal-mask-${reveal.id}`}>
            <Rect x={0} y={0} width={width} height={height} fill="#FFFFFF" />
            <AnimatedCircle cx={reveal.x} cy={reveal.y} r={radiusAnim} fill="#000000" />
          </Mask>
        </Defs>
        <Rect
          x={0}
          y={0}
          width={width}
          height={height}
          fill={reveal.fromBg}
          mask={`url(#theme-reveal-mask-${reveal.id})`}
        />
        <AnimatedCircle
          cx={reveal.x}
          cy={reveal.y}
          r={radiusAnim}
          fill="none"
          stroke={reveal.edgeColor}
          strokeWidth={1.5}
          strokeOpacity={ringOpacity}
        />
      </Svg>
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
    zIndex: 9999,
    elevation: 9999,
  },
});

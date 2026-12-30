import { Image, StyleSheet, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import LOGIX_ICON from "../../../assets/images/logix-logo.png";
import { colors } from "@/theme/tokens";

export function LogixLogo({ size = 40 }: { size?: number }) {
  const corner = Math.round(size * 0.28);
  return (
    <View style={[styles.wrap, { width: size, height: size, borderRadius: corner }]}>
      <Image
        source={LOGIX_ICON}
        accessibilityLabel="Logo Logix"
        style={{ width: size, height: size, borderRadius: corner }}
        resizeMode="cover"
      />
    </View>
  );
}

// Monochrome emblem for white-paper receipts matching the Logix L and circuit mark.
export function LogixReceiptMark({ size = 34, color = colors.ink }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel="Logo Logix">
      <Path
        d="M17 12 H24 A2 2 0 0 1 26 14 V44 H47 A2 2 0 0 1 49 46 V52 A2 2 0 0 1 47 54 H22 A7 7 0 0 1 15 47 V14 A2 2 0 0 1 17 12 Z"
        fill={color}
      />
      <Path
        d="M25.5 41 L32 34.5 V27"
        stroke={color}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <Circle cx="32" cy="23.5" r="3.6" stroke={color} strokeWidth="2.6" fill="none" />
      <Path
        d="M29 44.5 L35.5 38 H42"
        stroke={color}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <Circle cx="45.8" cy="38" r="3.6" stroke={color} strokeWidth="2.6" fill="none" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: "hidden",
    backgroundColor: "#14181F",
  },
});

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

// Monochrome emblem for white-paper receipts matching the geometric split-L circuit mark.
export function LogixReceiptMark({ size = 34, color = colors.ink }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel="Logo Logix">
      <Path
        d="M17 19 L29 7 V36 L17 48 Z"
        fill={color}
      />
      <Path
        d="M20 51 L32 39 H51 L39 51 Z"
        fill={color}
      />
      <Path d="M23 18 V35" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" />
      <Circle cx="23" cy="17" r="2.2" fill="#FFFFFF" />
      <Path d="M35 45 H45" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" />
      <Circle cx="45" cy="45" r="2.2" fill="#FFFFFF" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: "hidden",
    backgroundColor: "#123A3A",
  },
});

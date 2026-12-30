import { Image, StyleSheet, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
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

// Monochrome emblem for white-paper receipts matching the Logix L + circuit mark.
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

// Fallback storefront icon when no shop photo is uploaded.
export function StorefrontMark({ size = 28 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" accessibilityLabel="Ikon Toko">
      <Path
        d="M5 12.5 L7.5 6 H24.5 L27 12.5 Z"
        fill={colors.yellow}
        stroke={colors.dark}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <Path
        d="M7 13 V25 H25 V13"
        fill={colors.surface}
        stroke={colors.dark}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Rect x="13" y="18" width="6" height="7" rx="1" fill={colors.yellowSoft} stroke={colors.dark} strokeWidth="1.8" />
      <Path d="M11.5 6 L10.5 12.5 M16 6 V12.5 M20.5 6 L21.5 12.5" stroke={colors.dark} strokeWidth="1.6" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.dark,
  },
});

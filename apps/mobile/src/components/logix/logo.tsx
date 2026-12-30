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

// Monochrome circuit "L" emblem for white-paper customer receipts.
export function LogixReceiptMark({ size = 34, color = colors.ink }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel="Logo Logix">
      <Rect x="4" y="4" width="56" height="56" rx="14" stroke={color} strokeWidth="3" fill="none" />
      <Circle cx="22" cy="18" r="3.5" stroke={color} strokeWidth="2.5" fill="none" />
      <Path
        d="M22 21.5 V43 L27 48 H44"
        stroke={color}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <Path
        d="M28 19 V39 L31 42 H43"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <Circle cx="46.5" cy="48" r="3.5" stroke={color} strokeWidth="2.5" fill="none" />
    </Svg>
  );
}

// Crisp monochrome-yellow storefront mark used in the circular header avatar when no photo is uploaded.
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

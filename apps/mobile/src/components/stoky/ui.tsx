import type { ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { colors, radius, space, type } from "@/theme/tokens";

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHead}>
      <Text style={styles.hud}>{title.toUpperCase()}</Text>
      {action ? (
        <Pressable accessibilityRole="button" onPress={onAction} style={styles.linkHit}>
          <Text style={styles.linkText}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function BodyText({ children, muted = false, style }: { children: ReactNode; muted?: boolean; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.body, muted && styles.muted, style]}>{children}</Text>;
}

export function Button({
  label,
  onPress,
  icon: Icon,
  variant = "primary",
  disabled = false,
  compact = false,
}: {
  label: string;
  onPress?: () => void;
  icon?: LucideIcon;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  disabled?: boolean;
  compact?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        variant === "primary" && styles.buttonPrimary,
        variant === "secondary" && styles.buttonSecondary,
        variant === "ghost" && styles.buttonGhost,
        variant === "danger" && styles.buttonDanger,
        pressed && !disabled && styles.buttonPressed,
        disabled && styles.disabled,
      ]}
    >
      {Icon ? <Icon size={compact ? 15 : 17} color={variant === "primary" ? colors.onPrimary : variant === "danger" ? colors.danger : colors.primary} strokeWidth={2.2} /> : null}
      <Text style={[styles.buttonText, variant === "primary" && styles.primaryButtonText, variant === "danger" && styles.dangerText]}>{label}</Text>
    </Pressable>
  );
}

export function Chip({
  label,
  selected = false,
  tone = "default",
  onPress,
  small = false,
}: {
  label: string;
  selected?: boolean;
  tone?: "default" | "warning" | "success" | "danger" | "purple";
  onPress?: () => void;
  small?: boolean;
}) {
  const tint = tone === "warning" ? colors.warning : tone === "success" ? colors.success : tone === "danger" ? colors.danger : tone === "purple" ? colors.purple : colors.primary;
  const chipStyle = [
    styles.chip,
    small && styles.chipSmall,
    selected && { backgroundColor: `${tint}20`, borderColor: `${tint}66` },
    !selected && tone !== "default" && { borderColor: `${tint}55`, backgroundColor: `${tint}0D` },
  ];
  const textColor = selected || tone !== "default" ? tint : colors.textSecondary;
  const content = <Text style={[styles.chipText, { color: textColor }, small && styles.chipSmallText]}>{label}</Text>;
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={chipStyle}>{content}</Pressable>
  ) : (
    <View style={chipStyle}>{content}</View>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  keyboardType,
  rightHint,
  ...inputProps
}: {
  label: string;
  value?: string;
  onChangeText?: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
  rightHint?: string;
} & Omit<TextInputProps, "style" | "value" | "onChangeText" | "placeholder" | "multiline" | "keyboardType">) {
  return (
    <View style={styles.fieldWrap}>
      <View style={styles.fieldLabelRow}>
        <Text style={styles.fieldLabel}>{label.toUpperCase()}</Text>
        {rightHint ? <Text style={styles.fieldHint}>{rightHint}</Text> : null}
      </View>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        keyboardType={keyboardType}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
        style={[styles.input, multiline && styles.inputMulti]}
        {...inputProps}
      />
    </View>
  );
}

export function StatCard({ label, value, note, tone = "primary" }: { label: string; value: string; note?: string; tone?: "primary" | "warning" | "success" | "danger" }) {
  const color = tone === "warning" ? colors.warning : tone === "success" ? colors.success : tone === "danger" ? colors.danger : colors.text;
  return (
    <Card style={styles.statCard}>
      <Text style={styles.hud}>{label.toUpperCase()}</Text>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      {note ? <Text style={styles.statNote}>{note}</Text> : null}
    </Card>
  );
}

export function Divider() {
  return <View style={styles.divider} />;
}

export function Callout({ title, message, tone = "warning" }: { title: string; message: string; tone?: "warning" | "success" | "danger" | "info" }) {
  const tint = tone === "success" ? colors.success : tone === "danger" ? colors.danger : tone === "info" ? colors.primary : colors.warning;
  return (
    <View style={[styles.callout, { borderLeftColor: tint, backgroundColor: `${tint}10` }]}>
      <Text style={[styles.calloutTitle, { color: tint }]}>{title}</Text>
      <Text style={styles.calloutBody}>{message}</Text>
    </View>
  );
}

export function KeyValue({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <View style={styles.keyValue}>
      <Text style={styles.keyLabel}>{label}</Text>
      <Text style={[styles.keyValueText, mono && styles.mono]}>{value}</Text>
    </View>
  );
}

export function SmallTextInput({ accessibilityLabel, style, ...props }: TextInputProps) {
  return <TextInput accessibilityLabel={accessibilityLabel} placeholderTextColor={colors.textMuted} style={[styles.smallInput, style]} {...props} />;
}

export const uiStyles = styles;

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.card, padding: space[4], gap: space[3] },
  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space[2] },
  hud: { color: colors.text, fontSize: type.hud, fontWeight: "700", letterSpacing: 1.2 },
  linkHit: { minHeight: 32, justifyContent: "center", paddingHorizontal: 4 },
  linkText: { color: colors.primary, fontSize: type.caption, fontWeight: "700" },
  body: { color: colors.text, fontSize: type.body, lineHeight: 22 },
  muted: { color: colors.textSecondary },
  button: { minHeight: 48, paddingHorizontal: space[4], borderRadius: radius.pill, borderWidth: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space[2] },
  buttonCompact: { minHeight: 38, paddingHorizontal: space[3] },
  buttonPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
  buttonSecondary: { backgroundColor: "transparent", borderColor: colors.primary },
  buttonGhost: { backgroundColor: "transparent", borderColor: "transparent" },
  buttonDanger: { backgroundColor: "transparent", borderColor: `${colors.danger}88` },
  buttonPressed: { opacity: 0.72 },
  disabled: { opacity: 0.45 },
  buttonText: { color: colors.primary, fontSize: 13, fontWeight: "700" },
  primaryButtonText: { color: colors.onPrimary },
  dangerText: { color: colors.danger },
  chip: { minHeight: 32, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.chip, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.raised, alignSelf: "flex-start", justifyContent: "center" },
  chipSmall: { minHeight: 26, paddingHorizontal: 8, paddingVertical: 4 },
  chipText: { fontSize: 11, fontWeight: "600" },
  chipSmallText: { fontSize: 10 },
  fieldWrap: { gap: 7, flex: 1, minWidth: 0 },
  fieldLabelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  fieldLabel: { color: colors.textSecondary, fontSize: 10, fontWeight: "700", letterSpacing: 1.05 },
  fieldHint: { color: colors.textMuted, fontSize: 10 },
  input: { minHeight: 46, paddingHorizontal: 13, paddingVertical: 10, color: colors.text, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, borderRadius: radius.field, fontSize: 14 },
  inputMulti: { minHeight: 92, paddingTop: 12 },
  statCard: { flex: 1, minWidth: 132, padding: 14, gap: 8 },
  statValue: { fontFamily: "monospace", fontSize: 20, fontWeight: "700" },
  statNote: { color: colors.textMuted, fontSize: 11, lineHeight: 16 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, width: "100%" },
  callout: { borderLeftWidth: 3, borderRadius: radius.field, padding: 12, gap: 4 },
  calloutTitle: { fontSize: 12, fontWeight: "700" },
  calloutBody: { color: colors.textSecondary, fontSize: 12, lineHeight: 17 },
  keyValue: { minHeight: 34, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  keyLabel: { color: colors.textSecondary, fontSize: 12, flexShrink: 1 },
  keyValueText: { color: colors.text, fontSize: 13, fontWeight: "600", textAlign: "right", flexShrink: 1 },
  mono: { fontFamily: "monospace" },
  smallInput: { minHeight: 42, borderColor: colors.border, borderWidth: 1, borderRadius: radius.field, paddingHorizontal: 12, color: colors.text, backgroundColor: colors.bg, fontSize: 14 },
});

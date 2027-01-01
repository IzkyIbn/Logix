import { useRef, useState, type ReactNode, type RefObject } from "react";
import {
  ActivityIndicator,
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AlertCircle, Eye, EyeOff, Inbox, RefreshCw, type LucideIcon } from "lucide-react-native";
import { ScalePressable, SheetEnterView } from "@/components/logix/design-widgets";
import { useAccessibility, useThemeColors } from "@/lib/accessibility-context";
import {
  KeyboardAwareScrollView,
  useKeyboardScroll,
  type TextInputRef,
  type ViewRef,
} from "@/lib/keyboard-scroll";
import { useKeyboardInset } from "@/lib/use-keyboard-inset";
import { formatDigitsWithDots } from "@/features/logix/types";
import { colors, fonts, radius, shadows, space, type } from "@/theme/tokens";

export { formatDigitsWithDots };

export function Card({
  children,
  style,
  tone = "light",
  flat = false,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: "light" | "dark" | "teal";
  flat?: boolean;
}) {
  const palette = useThemeColors();
  const { highContrast } = useAccessibility();
  const isHero = tone === "dark" || tone === "teal";
  const bg = isHero ? palette.heroBg : palette.surface;
  const border = isHero
    ? palette.heroBorder
    : highContrast
      ? palette.borderStrong
      : palette.border;
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: bg, borderColor: border },
        !flat && !highContrast && !palette.isDark && !isHero && shadows.card,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function SectionTitle({
  title,
  count,
  action,
  onAction,
  tone = "light",
}: {
  title: string;
  count?: number;
  action?: string;
  onAction?: () => void;
  tone?: "light" | "dark";
}) {
  const palette = useThemeColors();
  const titleColor = tone === "dark" ? palette.darkText : palette.text;
  const actionColor = tone === "dark" ? palette.darkCaption : palette.isDark ? palette.copper : palette.caption;
  return (
    <View style={styles.sectionHead}>
      <View style={styles.sectionTitleGroup}>
        <Text style={[styles.sectionLabel, { color: titleColor }]}>{title}</Text>
        {count !== undefined ? (
          <View
            style={[
              styles.countBadge,
              {
                borderColor: tone === "dark" ? palette.darkLine : palette.border,
                backgroundColor: tone === "dark" ? "transparent" : palette.raised,
              },
            ]}
          >
            <Text style={[styles.countBadgeText, { color: titleColor }]}>{count}</Text>
          </View>
        ) : null}
      </View>
      {action && onAction ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          style={({ pressed }) => [styles.linkHit, pressed && { opacity: 0.65 }]}
        >
          <Text style={[styles.linkText, { color: actionColor }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function BodyText({
  children,
  muted = false,
  style,
}: {
  children: ReactNode;
  muted?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  const palette = useThemeColors();
  return (
    <Text style={[styles.body, { color: muted ? palette.textSecondary : palette.text }, style]}>{children}</Text>
  );
}

export function Button({
  label,
  onPress,
  icon: Icon,
  variant = "primary",
  disabled = false,
  compact = false,
  pill = false,
  fullWidth = false,
  loading = false,
}: {
  label: string;
  onPress?: () => void;
  icon?: LucideIcon;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "dangerSolid" | "dark";
  disabled?: boolean;
  compact?: boolean;
  pill?: boolean;
  fullWidth?: boolean;
  loading?: boolean;
}) {
  const palette = useThemeColors();
  const isDisabled = disabled || loading;
  const fg =
    variant === "primary" || variant === "dark"
      ? palette.onPrimary
      : variant === "dangerSolid"
        ? "#FFFFFF"
        : variant === "danger"
          ? palette.danger
          : variant === "secondary"
            ? palette.isDark
              ? palette.mint
              : palette.primary
            : palette.textSecondary;
  const bg =
    variant === "primary" || variant === "dark"
      ? palette.primary
      : variant === "dangerSolid"
        ? palette.dangerSolid
        : variant === "secondary"
          ? palette.tealSoft
          : variant === "danger"
            ? palette.dangerSoft
            : palette.raised;
  const border =
    variant === "primary" || variant === "dark"
      ? palette.primary
      : variant === "dangerSolid"
        ? palette.dangerSolid
        : variant === "secondary"
          ? palette.isDark
            ? "rgba(52,211,153,0.28)"
            : `${palette.primary}22`
          : variant === "danger"
            ? `${palette.danger}33`
            : palette.border;

  return (
    <ScalePressable
      scaleTo={0.97}
      containerStyle={fullWidth ? styles.buttonFullWidth : styles.buttonNoShrink}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        pill && styles.buttonPill,
        fullWidth ? styles.buttonFullWidth : styles.buttonNoShrink,
        { backgroundColor: bg, borderColor: border },
        pressed && !isDisabled && styles.pressedFade,
        isDisabled && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : Icon ? (
        <Icon size={compact ? 15 : 17} color={fg} strokeWidth={2.2} />
      ) : null}
      <Text
        style={[styles.buttonText, compact && styles.buttonTextCompact, { color: fg }]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </ScalePressable>
  );
}

export function Chip({
  label,
  selected = false,
  tone = "default",
  dotColor,
  onPress,
  small = false,
}: {
  label: string;
  selected?: boolean;
  tone?: "default" | "warning" | "success" | "danger" | "purple";
  dotColor?: string;
  onPress?: () => void;
  small?: boolean;
}) {
  const palette = useThemeColors();
  const fg = selected
    ? palette.chipSelectedText
    : tone === "warning"
      ? palette.warning
      : tone === "success"
        ? palette.success
        : tone === "danger"
          ? palette.danger
          : tone === "purple"
            ? palette.isDark
              ? palette.mint
              : palette.primary
            : palette.textSecondary;
  const bg = selected
    ? palette.chipSelectedBg
    : tone === "warning"
      ? palette.warningSoft
      : tone === "success"
        ? palette.successSoft
        : tone === "danger"
          ? palette.dangerSoft
          : tone === "purple"
            ? palette.tealSoft
            : palette.raised;
  const border = selected
    ? palette.chipSelectedBg
    : tone === "warning"
      ? `${palette.warning}2A`
      : tone === "success"
        ? `${palette.success}2A`
        : tone === "danger"
          ? `${palette.danger}2A`
          : tone === "purple"
            ? `${palette.teal}3A`
            : palette.border;

  const chipStyle = [
    styles.chip,
    { borderColor: border, backgroundColor: bg },
    small && styles.chipSmall,
  ];
  const content = (
    <View style={styles.chipInner}>
      {dotColor ? <View style={[styles.chipDot, { backgroundColor: selected ? palette.chipSelectedText : dotColor }]} /> : null}
      <Text style={[styles.chipText, { color: fg }, small && styles.chipSmallText]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
  return onPress ? (
    <ScalePressable
      scaleTo={0.95}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={chipStyle}
    >
      {content}
    </ScalePressable>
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
  secureTextEntry,
  inputRef,
  keyboardScrollOffset,
  onFocus,
  onBlur,
  onContentSizeChange,
  ...inputProps
}: {
  label: string;
  value?: string;
  onChangeText?: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
  rightHint?: string;
  inputRef?: RefObject<TextInputRef | null>;
  keyboardScrollOffset?: number;
} & Omit<TextInputProps, "style" | "value" | "onChangeText" | "placeholder" | "multiline" | "keyboardType">) {
  const palette = useThemeColors();
  const keyboardScroll = useKeyboardScroll();
  const containerRef = useRef<ViewRef>(null);
  const [revealed, setRevealed] = useState(false);
  const [focused, setFocused] = useState(false);
  const isPasswordField = Boolean(secureTextEntry);
  const scrollExtra = keyboardScrollOffset ?? (multiline ? 64 : 48);
  const borderColor = focused ? palette.focus : palette.borderStrong;

  return (
    <View ref={containerRef} style={styles.fieldWrap}>
      <View style={styles.fieldLabelRow}>
        <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{label}</Text>
        {rightHint ? <Text style={[styles.fieldHint, { color: palette.caption }]}>{rightHint}</Text> : null}
      </View>
      {isPasswordField ? (
        <View
          style={[
            styles.passwordRow,
            { backgroundColor: palette.elevated, borderColor },
          ]}
        >
          <TextInput
            ref={inputRef}
            accessibilityLabel={label}
            value={value}
            onChangeText={onChangeText}
            placeholder={placeholder}
            placeholderTextColor={palette.placeholder}
            keyboardType={keyboardType}
            secureTextEntry={!revealed}
            onFocus={(event) => {
              setFocused(true);
              keyboardScroll?.onInputFocus(containerRef.current, scrollExtra);
              onFocus?.(event);
            }}
            onBlur={(event) => {
              setFocused(false);
              keyboardScroll?.onInputBlur(containerRef.current);
              onBlur?.(event);
            }}
            style={[styles.passwordInput, { color: palette.text }]}
            {...inputProps}
          />
          <TouchableOpacity
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={revealed ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
            onPress={() => setRevealed((prev) => !prev)}
            style={styles.eyeBtn}
          >
            {revealed ? (
              <EyeOff size={19} color={palette.textSecondary} strokeWidth={2.1} />
            ) : (
              <Eye size={19} color={palette.textSecondary} strokeWidth={2.1} />
            )}
          </TouchableOpacity>
        </View>
      ) : (
        <TextInput
          ref={inputRef}
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={palette.placeholder}
          keyboardType={keyboardType}
          multiline={multiline}
          textAlignVertical={multiline ? "top" : "center"}
          onFocus={(event) => {
            setFocused(true);
            keyboardScroll?.onInputFocus(containerRef.current, scrollExtra);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            keyboardScroll?.onInputBlur(containerRef.current);
            onBlur?.(event);
          }}
          onContentSizeChange={(event) => {
            if (multiline) keyboardScroll?.onInputGrow(containerRef.current, scrollExtra);
            onContentSizeChange?.(event);
          }}
          style={[
            styles.input,
            { color: palette.text, backgroundColor: palette.elevated, borderColor },
            multiline && styles.inputMulti,
          ]}
          {...inputProps}
        />
      )}
    </View>
  );
}

export function StatCard({
  label,
  value,
  note,
  tone = "primary",
  onPress,
}: {
  label: string;
  value: string;
  note?: string;
  tone?: "primary" | "warning" | "success" | "danger";
  onPress?: () => void;
}) {
  const palette = useThemeColors();
  const { highContrast } = useAccessibility();
  const color =
    tone === "warning"
      ? palette.warning
      : tone === "success"
        ? palette.success
        : tone === "danger"
          ? palette.danger
          : palette.text;
  const inner = (
    <>
      <Text style={[styles.statLabel, { color: palette.caption }]}>{label}</Text>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      {note ? <Text style={[styles.statNote, { color: palette.textSecondary }]}>{note}</Text> : null}
    </>
  );
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [
          styles.card,
          styles.statCard,
          { backgroundColor: palette.surface, borderColor: highContrast ? palette.borderStrong : palette.border },
          !highContrast && !palette.isDark && shadows.soft,
          pressed && { opacity: 0.8 },
        ]}
      >
        {inner}
      </Pressable>
    );
  }
  return <Card style={styles.statCard}>{inner}</Card>;
}

export function Divider({ tone = "light" }: { tone?: "light" | "dark" }) {
  const palette = useThemeColors();
  return (
    <View
      style={[
        styles.divider,
        { backgroundColor: tone === "dark" ? palette.darkLine : palette.raised },
      ]}
    />
  );
}

export function Callout({
  title,
  message,
  tone = "warning",
}: {
  title: string;
  message: string;
  tone?: "warning" | "success" | "danger" | "info";
}) {
  const palette = useThemeColors();
  const accent =
    tone === "success"
      ? palette.success
      : tone === "danger"
        ? palette.danger
        : tone === "info"
          ? palette.primary
          : palette.warning;
  const bg =
    tone === "success"
      ? palette.successSoft
      : tone === "danger"
        ? palette.dangerSoft
        : tone === "info"
          ? palette.tealSoft
          : palette.warningSoft;
  return (
    <View style={[styles.callout, { borderColor: `${accent}2B`, backgroundColor: bg }]}>
      <Text style={[styles.calloutTitle, { color: accent }]}>{title}</Text>
      <Text style={[styles.calloutBody, { color: palette.textSecondary }]}>{message}</Text>
    </View>
  );
}

export function KeyValue({
  label,
  value,
  mono = false,
  code = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
  code?: boolean;
}) {
  const palette = useThemeColors();
  return (
    <View style={styles.keyValue}>
      <Text style={[styles.keyLabel, { color: palette.textSecondary }]}>{label}</Text>
      <Text
        style={[
          styles.keyValueText,
          { color: palette.text },
          mono && styles.tabular,
          code && styles.codeText,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

export function StateView({
  kind,
  title,
  message,
  actionLabel,
  onAction,
}: {
  kind: "loading" | "empty" | "error";
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const palette = useThemeColors();
  return (
    <Card style={styles.stateBox}>
      {kind === "loading" ? (
        <ActivityIndicator size="small" color={palette.primary} />
      ) : kind === "error" ? (
        <AlertCircle size={24} color={palette.danger} />
      ) : (
        <Inbox size={24} color={palette.caption} />
      )}
      <Text style={[styles.stateTitle, { color: kind === "error" ? palette.danger : palette.text }]}>{title}</Text>
      {message ? <Text style={[styles.stateMessage, { color: palette.textSecondary }]}>{message}</Text> : null}
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          icon={kind === "error" ? RefreshCw : undefined}
          variant={kind === "error" ? "secondary" : "primary"}
          compact
          pill
          onPress={onAction}
        />
      ) : null}
    </Card>
  );
}

export function SmallTextInput({
  accessibilityLabel,
  style,
  onFocus,
  onBlur,
  ...props
}: TextInputProps) {
  const palette = useThemeColors();
  const keyboardScroll = useKeyboardScroll();
  const inputRef = useRef<TextInputRef>(null);
  return (
    <TextInput
      ref={inputRef}
      accessibilityLabel={accessibilityLabel}
      placeholderTextColor={palette.placeholder}
      onFocus={(event) => {
        keyboardScroll?.onInputFocus(inputRef.current);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        keyboardScroll?.onInputBlur(inputRef.current);
        onBlur?.(event);
      }}
      style={[
        styles.smallInput,
        { borderColor: palette.borderStrong, color: palette.text, backgroundColor: palette.elevated },
        style,
      ]}
      {...props}
    />
  );
}

export function ModalKeyboardFrame({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset({ topOffset: 0 });
  const modalLift = keyboard.progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -8],
  });
  return (
    <Animated.View
      onLayout={keyboard.onLayout}
      style={[styles.modalKeyboardRoot, { paddingBottom: keyboard.animatedInset }]}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.modalKeyboardFlex}
      >
        <KeyboardAwareScrollView
          keyboard={keyboard}
          contentContainerStyle={[
            styles.modalKeyboardScroll,
            {
              paddingTop: Math.max(space[4], insets.top + 12),
              paddingBottom: keyboard.visible ? 44 : Math.max(space[4], insets.bottom + 16),
            },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "none"}
        >
          <Pressable
            accessible={false}
            onPress={() => {
              if (keyboard.visible) Keyboard.dismiss();
            }}
            style={styles.modalKeyboardTapCatch}
          >
            <Animated.View style={{ transform: [{ translateY: modalLift }] }}>
              <SheetEnterView distance={14}>{children}</SheetEnterView>
            </Animated.View>
          </Pressable>
        </KeyboardAwareScrollView>
      </KeyboardAvoidingView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  modalKeyboardRoot: {
    flex: 1,
    backgroundColor: "rgba(20,24,31,0.52)",
  },
  modalKeyboardFlex: {
    flex: 1,
  },
  modalKeyboardScroll: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: space[4],
  },
  modalKeyboardTapCatch: {
    flexGrow: 1,
    justifyContent: "center",
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space[4],
    gap: space[3],
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space[2],
  },
  sectionTitleGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1,
  },
  sectionLabel: {
    fontFamily: fonts.bold,
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: -0.1,
  },
  countBadge: {
    minWidth: 24,
    height: 22,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  countBadgeText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    fontWeight: "700",
    includeFontPadding: false,
    fontVariant: ["tabular-nums"],
  },
  linkHit: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  linkText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    fontWeight: "600",
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: type.body,
    lineHeight: 20,
  },
  button: {
    minHeight: 48,
    paddingHorizontal: space[4],
    borderRadius: radius.tile,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space[2],
  },
  buttonNoShrink: {
    flexShrink: 0,
  },
  buttonCompact: {
    minHeight: 42,
    paddingHorizontal: 14,
  },
  buttonPill: {
    borderRadius: radius.pill,
  },
  buttonFullWidth: {
    width: "100%",
  },
  pressedFade: { opacity: 0.88 },
  disabled: { opacity: 0.45 },
  buttonText: { fontFamily: fonts.bold, fontSize: 14, fontWeight: "700", includeFontPadding: false },
  buttonTextCompact: { fontFamily: fonts.bold, fontSize: 13, fontWeight: "700", includeFontPadding: false },
  chip: {
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignSelf: "flex-start",
    flexShrink: 0,
    justifyContent: "center",
  },
  chipSmall: { minHeight: 28, paddingHorizontal: 10, paddingVertical: 4 },
  chipInner: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0 },
  chipDot: { width: 7, height: 7, borderRadius: 4, flexShrink: 0 },
  chipText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    fontWeight: "600",
    includeFontPadding: false,
    fontVariant: ["tabular-nums"],
  },
  chipSmallText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    fontWeight: "600",
    includeFontPadding: false,
    fontVariant: ["tabular-nums"],
  },
  fieldWrap: { gap: 6, flex: 1, minWidth: 0 },
  fieldLabelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 6 },
  fieldLabel: { fontFamily: fonts.semibold, fontSize: 13, fontWeight: "600", flexShrink: 1 },
  fieldHint: { fontFamily: fonts.regular, fontSize: 12, flexShrink: 0 },
  input: {
    fontFamily: fonts.regular,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1.5,
    borderRadius: radius.field,
    fontSize: 16,
  },
  passwordRow: {
    minHeight: 48,
    borderWidth: 1.5,
    borderRadius: radius.field,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 14,
    paddingRight: 4,
  },
  passwordInput: {
    fontFamily: fonts.regular,
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    paddingVertical: 10,
    fontSize: 16,
  },
  eyeBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  inputMulti: { minHeight: 92, paddingTop: 12 },
  statCard: { flex: 1, minWidth: 140, padding: 14, gap: 6, borderRadius: radius.row },
  statLabel: { fontFamily: fonts.semibold, fontSize: 12, fontWeight: "600" },
  statValue: { fontFamily: fonts.bold, fontSize: 18, fontWeight: "700", fontVariant: ["tabular-nums"] },
  statNote: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  divider: { height: 1, width: "100%" },
  callout: { borderWidth: 1, borderRadius: radius.field, padding: 12, gap: 4 },
  calloutTitle: { fontFamily: fonts.bold, fontSize: 13, fontWeight: "700" },
  calloutBody: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18 },
  keyValue: { minHeight: 36, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  keyLabel: { fontFamily: fonts.regular, fontSize: 13, flexShrink: 1 },
  keyValueText: { fontFamily: fonts.bold, fontSize: 13, fontWeight: "700", textAlign: "right", flexShrink: 1 },
  tabular: { fontVariant: ["tabular-nums"] },
  codeText: { fontFamily: fonts.mono, fontVariant: ["tabular-nums"] },
  smallInput: {
    fontFamily: fonts.regular,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: radius.field,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  stateBox: {
    alignItems: "center",
    paddingVertical: space[6],
    gap: space[2],
  },
  stateTitle: {
    fontFamily: fonts.bold,
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
    alignSelf: "stretch",
  },
  stateMessage: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    alignSelf: "stretch",
  },
});

export const uiStyles = styles;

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
import { useAccessibility, useThemeColors } from "@/lib/accessibility-context";
import {
  KeyboardAwareScrollView,
  useKeyboardScroll,
  type TextInputRef,
  type ViewRef,
} from "@/lib/keyboard-scroll";
import { useKeyboardInset } from "@/lib/use-keyboard-inset";
import { colors, radius, shadows, space, type } from "@/theme/tokens";

export function Card({
  children,
  style,
  tone = "light",
  flat = false,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: "light" | "dark" | "yellow";
  flat?: boolean;
}) {
  const palette = useThemeColors();
  const { highContrast } = useAccessibility();
  const bg =
    tone === "dark" ? palette.dark : tone === "yellow" ? palette.yellow : palette.surface;
  const border =
    tone === "dark"
      ? palette.darkLine
      : tone === "yellow"
        ? palette.yellow
        : highContrast
          ? palette.borderStrong
          : palette.border;
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: bg, borderColor: border },
        !flat && !highContrast && tone === "light" && shadows.card,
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
  const actionColor = tone === "dark" ? palette.yellow : palette.yellowText;
  return (
    <View style={styles.sectionHead}>
      <View style={styles.sectionTitleGroup}>
        <Text style={[styles.sectionLabel, { color: titleColor }]}>{title.toUpperCase()}</Text>
        {count !== undefined ? (
          <View
            style={[
              styles.countBadge,
              {
                borderColor: tone === "dark" ? palette.darkLine : palette.borderStrong,
                backgroundColor: tone === "dark" ? "transparent" : palette.surface,
              },
            ]}
          >
            <Text style={[styles.countBadgeText, { color: titleColor }]}>{count}</Text>
          </View>
        ) : null}
      </View>
      {action && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} style={styles.linkHit}>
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
  fullWidth = false,
  loading = false,
}: {
  label: string;
  onPress?: () => void;
  icon?: LucideIcon;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "dark";
  disabled?: boolean;
  compact?: boolean;
  fullWidth?: boolean;
  loading?: boolean;
}) {
  const palette = useThemeColors();
  const isDisabled = disabled || loading;
  const fg =
    variant === "primary"
      ? palette.text
      : variant === "dark"
        ? palette.yellow
        : variant === "danger"
          ? palette.danger
          : variant === "secondary"
            ? palette.yellowText
            : palette.textSecondary;
  const bg =
    variant === "primary"
      ? palette.yellow
      : variant === "dark"
        ? palette.dark
        : variant === "secondary"
          ? palette.yellowSoft
          : variant === "danger"
            ? palette.dangerSoft
            : palette.raised;
  const border =
    variant === "primary"
      ? palette.yellow
      : variant === "dark"
        ? palette.dark
        : variant === "secondary"
          ? `${palette.yellow}AA`
          : variant === "danger"
            ? `${palette.danger}55`
            : palette.borderStrong;

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={[
        styles.button,
        compact && styles.buttonCompact,
        fullWidth && styles.buttonFullWidth,
        { backgroundColor: bg, borderColor: border },
        isDisabled && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : Icon ? (
        <Icon size={compact ? 15 : 18} color={fg} strokeWidth={2.3} />
      ) : null}
      <Text style={[styles.buttonText, compact && styles.buttonTextCompact, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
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
  const palette = useThemeColors();
  const fg =
    tone === "warning"
      ? palette.warning
      : tone === "success"
        ? palette.success
        : tone === "danger"
          ? palette.danger
          : tone === "purple"
            ? palette.yellow
            : selected
              ? palette.yellowText
              : palette.textSecondary;
  const bg =
    tone === "warning"
      ? palette.warningSoft
      : tone === "success"
        ? palette.successSoft
        : tone === "danger"
          ? palette.dangerSoft
          : tone === "purple"
            ? palette.dark
            : selected
              ? palette.yellowSoft
              : palette.raised;
  const border =
    tone === "warning"
      ? `${palette.warning}44`
      : tone === "success"
        ? `${palette.success}44`
        : tone === "danger"
          ? `${palette.danger}44`
          : tone === "purple"
            ? palette.dark
            : selected
              ? palette.yellow
              : palette.border;

  const chipStyle = [
    styles.chip,
    { borderColor: border, backgroundColor: bg },
    small && styles.chipSmall,
  ];
  const content = <Text style={[styles.chipText, { color: fg }, small && styles.chipSmallText]}>{label}</Text>;
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={chipStyle}>
      {content}
    </Pressable>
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
  const isPasswordField = Boolean(secureTextEntry);
  const scrollExtra = keyboardScrollOffset ?? (multiline ? 64 : 48);

  return (
    <View ref={containerRef} style={styles.fieldWrap}>
      <View style={styles.fieldLabelRow}>
        <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{label.toUpperCase()}</Text>
        {rightHint ? <Text style={[styles.fieldHint, { color: palette.caption }]}>{rightHint}</Text> : null}
      </View>
      {isPasswordField ? (
        <View
          style={[
            styles.passwordRow,
            { backgroundColor: palette.bg, borderColor: palette.borderStrong },
          ]}
        >
          <TextInput
            ref={inputRef}
            accessibilityLabel={label}
            value={value}
            onChangeText={onChangeText}
            placeholder={placeholder}
            placeholderTextColor={palette.textMuted}
            keyboardType={keyboardType}
            secureTextEntry={!revealed}
            onFocus={(event) => {
              keyboardScroll?.onInputFocus(containerRef.current, scrollExtra);
              onFocus?.(event);
            }}
            onBlur={(event) => {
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
              <EyeOff size={19} color={palette.textSecondary} strokeWidth={2.2} />
            ) : (
              <Eye size={19} color={palette.textSecondary} strokeWidth={2.2} />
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
          placeholderTextColor={palette.textMuted}
          keyboardType={keyboardType}
          multiline={multiline}
          textAlignVertical={multiline ? "top" : "center"}
          onFocus={(event) => {
            keyboardScroll?.onInputFocus(containerRef.current, scrollExtra);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            keyboardScroll?.onInputBlur(containerRef.current);
            onBlur?.(event);
          }}
          onContentSizeChange={(event) => {
            if (multiline) keyboardScroll?.onInputGrow(containerRef.current, scrollExtra);
            onContentSizeChange?.(event);
          }}
          style={[
            styles.input,
            { color: palette.text, backgroundColor: palette.bg, borderColor: palette.borderStrong },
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
      ? palette.orangeText
      : tone === "success"
        ? palette.success
        : tone === "danger"
          ? palette.danger
          : palette.text;
  const inner = (
    <>
      <Text style={[styles.statLabel, { color: palette.caption }]}>{label.toUpperCase()}</Text>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      {note ? <Text style={[styles.statNote, { color: palette.textSecondary }]}>{note}</Text> : null}
    </>
  );
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={[
          styles.card,
          styles.statCard,
          { backgroundColor: palette.surface, borderColor: highContrast ? palette.borderStrong : palette.border },
          !highContrast && shadows.soft,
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
        { backgroundColor: tone === "dark" ? palette.darkLine : palette.border },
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
          ? palette.yellowText
          : palette.orangeText;
  const bg =
    tone === "success"
      ? palette.successSoft
      : tone === "danger"
        ? palette.dangerSoft
        : tone === "info"
          ? palette.yellowSoft
          : palette.orangeSoft;
  return (
    <View style={[styles.callout, { borderColor: `${accent}33`, backgroundColor: bg }]}>
      <Text style={[styles.calloutTitle, { color: accent }]}>{title}</Text>
      <Text style={[styles.calloutBody, { color: palette.textSecondary }]}>{message}</Text>
    </View>
  );
}

export function KeyValue({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  const palette = useThemeColors();
  return (
    <View style={styles.keyValue}>
      <Text style={[styles.keyLabel, { color: palette.textSecondary }]}>{label}</Text>
      <Text style={[styles.keyValueText, { color: palette.text }, mono && styles.tabular]}>{value}</Text>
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
        <ActivityIndicator size="small" color={palette.dark} />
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
      placeholderTextColor={palette.textMuted}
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
        { borderColor: palette.borderStrong, color: palette.text, backgroundColor: palette.bg },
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
              {children}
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
    backgroundColor: "rgba(33,33,33,0.58)",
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
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  countBadge: {
    minWidth: 22,
    height: 20,
    borderRadius: radius.chip,
    borderWidth: 1,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  linkHit: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  linkText: {
    fontSize: 12,
    fontWeight: "700",
  },
  body: {
    fontSize: type.body,
    lineHeight: 21,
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
  buttonCompact: {
    minHeight: 42,
    paddingHorizontal: 14,
  },
  buttonFullWidth: {
    width: "100%",
  },
  disabled: { opacity: 0.45 },
  buttonText: { fontSize: 14, fontWeight: "700" },
  buttonTextCompact: { fontSize: 13, fontWeight: "700" },
  chip: {
    minHeight: 34,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.chip,
    borderWidth: 1,
    alignSelf: "flex-start",
    justifyContent: "center",
  },
  chipSmall: { minHeight: 28, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { fontSize: 12, fontWeight: "700" },
  chipSmallText: { fontSize: 11, fontWeight: "700" },
  fieldWrap: { gap: 6, flex: 1, minWidth: 0 },
  fieldLabelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 6 },
  fieldLabel: { fontSize: 11, fontWeight: "700", letterSpacing: 0.4, flexShrink: 1 },
  fieldHint: { fontSize: 11, flexShrink: 0 },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderRadius: radius.field,
    fontSize: 16,
  },
  passwordRow: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.field,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 14,
    paddingRight: 4,
  },
  passwordInput: {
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
  inputMulti: { minHeight: 96, paddingTop: 12 },
  statCard: { flex: 1, minWidth: 140, padding: 14, gap: 6, borderRadius: radius.row },
  statLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 0.5 },
  statValue: { fontSize: 18, fontWeight: "700", fontVariant: ["tabular-nums"] },
  statNote: { fontSize: 12, lineHeight: 16 },
  divider: { height: 1, width: "100%" },
  callout: { borderWidth: 1, borderRadius: radius.tile, padding: 12, gap: 4 },
  calloutTitle: { fontSize: 13, fontWeight: "700" },
  calloutBody: { fontSize: 12, lineHeight: 18 },
  keyValue: { minHeight: 36, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  keyLabel: { fontSize: 13, flexShrink: 1 },
  keyValueText: { fontSize: 13, fontWeight: "700", textAlign: "right", flexShrink: 1 },
  tabular: { fontVariant: ["tabular-nums"] },
  smallInput: {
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
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
  },
  stateMessage: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
});

export const uiStyles = styles;

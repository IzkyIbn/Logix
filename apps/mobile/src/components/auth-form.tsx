import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Network from "expo-network";
import { useRouter } from "expo-router";
import { ChevronRight, RefreshCw } from "lucide-react-native";
import { ScalePressable, useReducedMotion } from "@/components/logix/design-widgets";
import { LogixLogo } from "@/components/logix/logo";
import { ThemeBackgroundWave } from "@/components/logix/theme-reveal-overlay";
import { Button, Callout, Card, Field } from "@/components/stoky/ui";
import { useAccessibility, useThemeColors } from "@/lib/accessibility-context";
import { authClient, getBootstrapStatus } from "@/lib/auth-client";
import { KeyboardAwareScrollView, type TextInputRef } from "@/lib/keyboard-scroll";
import { useKeyboardInset } from "@/lib/use-keyboard-inset";
import { fonts, radius, space } from "@/theme/tokens";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const palette = useThemeColors();
  const { backdropBg, themeWave, completeThemeWave } = useAccessibility();
  const topInset = Math.max(insets.top, Platform.OS === "android" ? RNStatusBar.currentHeight ?? 0 : 0);
  const keyboard = useKeyboardInset({ topOffset: topInset });
  const phoneRef = useRef<TextInputRef>(null);
  const usernameRef = useRef<TextInputRef>(null);
  const passwordRef = useRef<TextInputRef>(null);
  const [hasOwner, setHasOwner] = useState<boolean | null>(null);
  const [offlineBootstrap, setOfflineBootstrap] = useState(false);
  const [checkingServer, setCheckingServer] = useState(false);
  const mountedRef = useRef(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const applyBootstrapStatus = useCallback((status: { hasOwner: boolean; offline?: boolean }) => {
    if (!mountedRef.current) return;
    if (status.offline) {
      setHasOwner(null);
      setOfflineBootstrap(true);
    } else {
      setHasOwner(status.hasOwner);
      setOfflineBootstrap(false);
    }
  }, []);

  async function retryBootstrap() {
    if (checkingServer) return;
    setCheckingServer(true);
    try {
      applyBootstrapStatus(await getBootstrapStatus());
    } finally {
      if (mountedRef.current) setCheckingServer(false);
    }
  }

  useEffect(() => {
    mountedRef.current = true;
    void getBootstrapStatus().then(applyBootstrapStatus);
    const sub = Network.addNetworkStateListener((state) => {
      if (state.isConnected !== false) {
        void getBootstrapStatus().then(applyBootstrapStatus);
      }
    });
    return () => {
      mountedRef.current = false;
      sub.remove();
    };
  }, [applyBootstrapStatus]);

  const isSignUp = mode === "sign-up";
  const reducedMotion = useReducedMotion();
  const [switchWidth, setSwitchWidth] = useState(0);
  const switchThumbWidth = switchWidth > 8 ? (switchWidth - 8) / 2 : 0;
  const [switchThumbX] = useState(() => new Animated.Value(0));
  const switchInitRef = useRef(false);

  useEffect(() => {
    if (switchThumbWidth <= 0) return;
    const targetX = isSignUp ? switchThumbWidth : 0;
    if (!switchInitRef.current || reducedMotion) {
      switchInitRef.current = true;
      switchThumbX.setValue(targetX);
      return;
    }
    const anim = Animated.spring(switchThumbX, {
      toValue: targetX,
      damping: 24,
      stiffness: 300,
      mass: 0.8,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [isSignUp, reducedMotion, switchThumbWidth, switchThumbX]);

  async function submit() {
    if (pending) return;
    Keyboard.dismiss();
    const cleanUsername = username.trim();
    if (isSignUp && !/^[a-zA-Z0-9._-]{3,32}$/.test(cleanUsername)) {
      setError("Username minimal 3 karakter dan hanya boleh huruf, angka, titik, garis bawah, atau strip.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const credentials = { username: cleanUsername, password };
      const result = isSignUp
        ? await authClient.signUp.username({
            ...credentials,
            name: name.trim(),
            phone: phone.trim() || undefined,
          })
        : await authClient.signIn.username(credentials);
      if (result.error) {
        setError(
          result.error.message ||
            (isSignUp
              ? "Akun baru belum berhasil dibuat. Periksa data lalu coba lagi."
              : "Username atau kata sandi belum cocok."),
        );
      }
    } catch {
      setError("Server tidak dapat dijangkau. Periksa koneksi internet lalu coba lagi.");
    } finally {
      setPending(false);
    }
  }

  const incomplete =
    !username.trim() ||
    (isSignUp ? password.length < 8 : password.length < 1) ||
    (isSignUp && !name.trim());

  const cardLift = keyboard.progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -10],
  });

  return (
    <View style={[styles.safe, { backgroundColor: backdropBg, paddingTop: topInset }]}>
      <ThemeBackgroundWave wave={themeWave} onComplete={completeThemeWave} />
      <Animated.View
        onLayout={keyboard.onLayout}
        style={[styles.stage, { paddingBottom: keyboard.animatedInset }]}
      >
        <KeyboardAvoidingView
          style={styles.stage}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          keyboardVerticalOffset={Platform.OS === "ios" ? topInset : 0}
        >
          <KeyboardAwareScrollView
            keyboard={keyboard}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: keyboard.visible ? 72 : Math.max(32, insets.bottom + 20) },
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "none"}
          >
            <Animated.View style={[styles.heroWrap, { transform: [{ translateY: cardLift }] }]}>
              <View style={styles.brandCenter}>
                <LogixLogo size={64} />
                <Text style={[styles.brandName, { color: palette.text }]}>Logix</Text>
                <Text style={[styles.brandSub, { color: palette.textSecondary }]}>Stok & kasir servis HP</Text>
              </View>

              <Card style={styles.card}>
                <View
                  onLayout={(event) => {
                    const nextW = Math.round(event.nativeEvent.layout.width);
                    if (nextW > 0 && nextW !== switchWidth) setSwitchWidth(nextW);
                  }}
                  style={[styles.modeSwitch, { backgroundColor: palette.segmentTrack }]}
                >
                  {switchThumbWidth > 0 ? (
                    <Animated.View
                      pointerEvents="none"
                      style={[
                        styles.modeThumb,
                        {
                          width: switchThumbWidth,
                          backgroundColor: palette.primary,
                          transform: [{ translateX: switchThumbX }],
                        },
                      ]}
                    />
                  ) : null}
                  <TouchableOpacity
                    activeOpacity={0.85}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: !isSignUp }}
                    onPress={() => {
                      Keyboard.dismiss();
                      if (isSignUp) router.replace("/sign-in");
                    }}
                    style={[
                      styles.modeTab,
                      !isSignUp && switchThumbWidth === 0 && { backgroundColor: palette.primary },
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeTabText,
                        { color: !isSignUp ? palette.onPrimary : palette.textSecondary },
                      ]}
                    >
                      Masuk
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.85}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: isSignUp }}
                    onPress={() => {
                      Keyboard.dismiss();
                      if (!isSignUp) router.replace("/sign-up");
                    }}
                    style={[
                      styles.modeTab,
                      isSignUp && switchThumbWidth === 0 && { backgroundColor: palette.primary },
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeTabText,
                        { color: isSignUp ? palette.onPrimary : palette.textSecondary },
                      ]}
                    >
                      Daftar Baru
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
                  {isSignUp ? "Buat akun baru" : "Masuk ke akun toko"}
                </Text>

                {offlineBootstrap ? (
                  <View style={styles.offlineNotice}>
                    <Callout
                      title="Server belum merespons"
                      message="Periksa koneksi internet perangkat lalu coba lagi."
                      tone="warning"
                    />
                    <Button
                      label="Coba hubungi server lagi"
                      icon={RefreshCw}
                      variant="secondary"
                      compact
                      pill
                      loading={checkingServer}
                      onPress={() => void retryBootstrap()}
                    />
                  </View>
                ) : null}

                {!isSignUp && !offlineBootstrap && hasOwner === false ? (
                  <Callout
                    title="Belum ada akun terdaftar"
                    message="Pilih tab Daftar Baru untuk membuat akun pertama."
                    tone="info"
                  />
                ) : null}

                {isSignUp ? (
                  <>
                    <Field
                      label="Nama lengkap"
                      value={name}
                      onChangeText={setName}
                      testID="name"
                      autoComplete="name"
                      textContentType="name"
                      placeholder="Nama lengkap"
                      maxLength={80}
                      editable={!pending}
                      returnKeyType="next"
                      submitBehavior="submit"
                      onSubmitEditing={() => phoneRef.current?.focus()}
                    />
                    <Field
                      inputRef={phoneRef}
                      label="Nomor HP (opsional)"
                      value={phone}
                      onChangeText={setPhone}
                      keyboardType="phone-pad"
                      autoComplete="tel"
                      placeholder="08..."
                      maxLength={40}
                      editable={!pending}
                      returnKeyType="next"
                      submitBehavior="submit"
                      onSubmitEditing={() => usernameRef.current?.focus()}
                    />
                  </>
                ) : null}

                <Field
                  inputRef={usernameRef}
                  label="Username"
                  value={username}
                  onChangeText={setUsername}
                  testID="username"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="username"
                  textContentType="username"
                  placeholder="contoh: servis_jaya"
                  maxLength={32}
                  editable={!pending}
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                />

                <Field
                  inputRef={passwordRef}
                  label="Kata sandi"
                  value={password}
                  onChangeText={setPassword}
                  testID="password"
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  textContentType={isSignUp ? "newPassword" : "password"}
                  autoComplete={isSignUp ? "new-password" : "current-password"}
                  placeholder={isSignUp ? "Minimal 8 karakter" : "Masukkan kata sandi"}
                  maxLength={128}
                  editable={!pending}
                  returnKeyType="go"
                  keyboardScrollOffset={136}
                  onSubmitEditing={incomplete ? undefined : () => void submit()}
                />

                {isSignUp ? (
                  <Text style={[styles.hint, { color: palette.caption }]}>
                    Username 3-32 karakter tanpa spasi. Kata sandi minimal 8 karakter.
                  </Text>
                ) : null}

                {error ? (
                  <View
                    accessibilityRole="alert"
                    style={[
                      styles.error,
                      { borderColor: `${palette.danger}33`, backgroundColor: palette.dangerSoft },
                    ]}
                  >
                    <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
                  </View>
                ) : null}

                <ScalePressable
                  scaleTo={0.97}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: pending || incomplete, busy: pending }}
                  disabled={pending || incomplete}
                  onPress={() => void submit()}
                  style={[
                    styles.submit,
                    { backgroundColor: palette.primary },
                    (pending || incomplete) && styles.disabled,
                  ]}
                >
                  {pending ? (
                    <ActivityIndicator color={palette.onPrimary} />
                  ) : (
                    <>
                      <Text style={[styles.submitText, { color: palette.onPrimary }]}>
                        {isSignUp ? "Buat akun baru" : "Masuk ke toko"}
                      </Text>
                      <ChevronRight size={18} color={palette.onPrimary} strokeWidth={2.2} />
                    </>
                  )}
                </ScalePressable>
              </Card>
            </Animated.View>
          </KeyboardAwareScrollView>
        </KeyboardAvoidingView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, overflow: "hidden" },
  stage: { flex: 1, backgroundColor: "transparent", zIndex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingVertical: space[6],
  },
  heroWrap: {
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
    paddingHorizontal: space[5],
    gap: space[6],
  },
  brandCenter: {
    alignItems: "center",
    gap: 6,
  },
  brandName: {
    fontFamily: fonts.bold,
    fontSize: 26,
    fontWeight: "700",
    letterSpacing: -0.5,
    marginTop: 4,
  },
  brandSub: {
    fontFamily: fonts.medium,
    fontSize: 14,
    fontWeight: "500",
  },
  card: {
    padding: space[5],
    gap: space[4],
  },
  modeSwitch: {
    position: "relative",
    flexDirection: "row",
    padding: 4,
    borderRadius: radius.pill,
  },
  modeThumb: {
    position: "absolute",
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: radius.pill,
  },
  modeTab: {
    flex: 1,
    minHeight: 42,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  modeTabText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    fontWeight: "700",
    includeFontPadding: false,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  offlineNotice: {
    gap: 8,
  },
  hint: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    marginTop: -6,
  },
  error: {
    borderWidth: 1,
    borderRadius: radius.field,
    padding: 12,
  },
  errorText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
  },
  submit: {
    minHeight: 52,
    borderRadius: radius.field,
    paddingHorizontal: space[4],
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
  },
  submitText: {
    fontFamily: fonts.bold,
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
    includeFontPadding: false,
  },
  disabled: {
    opacity: 0.45,
  },
});

import { useEffect, useRef, useState } from "react";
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
import { useRouter } from "expo-router";
import { LogIn, UserPlus } from "lucide-react-native";
import { LogixLogo, StorefrontMark } from "@/components/logix/logo";
import { Callout, Card, Field } from "@/components/stoky/ui";
import { useAccessibility, useThemeColors } from "@/lib/accessibility-context";
import { authClient, getBootstrapStatus } from "@/lib/auth-client";
import { KeyboardAwareScrollView, type TextInputRef } from "@/lib/keyboard-scroll";
import { useKeyboardInset } from "@/lib/use-keyboard-inset";
import { radius, shadows, space } from "@/theme/tokens";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const palette = useThemeColors();
  const { highContrast } = useAccessibility();
  const topInset = Math.max(insets.top, Platform.OS === "android" ? RNStatusBar.currentHeight ?? 0 : 0);
  const keyboard = useKeyboardInset({ topOffset: topInset });
  const phoneRef = useRef<TextInputRef>(null);
  const usernameRef = useRef<TextInputRef>(null);
  const passwordRef = useRef<TextInputRef>(null);
  const [hasOwner, setHasOwner] = useState<boolean | null>(null);
  const [offlineBootstrap, setOfflineBootstrap] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void getBootstrapStatus().then((status) => {
      if (!active) return;
      setHasOwner(status.hasOwner);
      setOfflineBootstrap(Boolean(status.offline));
    });
    return () => {
      active = false;
    };
  }, []);

  const isSignUp = mode === "sign-up";

  async function submit() {
    if (pending) return;
    Keyboard.dismiss();
    const cleanUsername = username.trim();
    if (isSignUp && !/^[a-zA-Z0-9._-]{3,32}$/.test(cleanUsername)) {
      setError("Username minimal 3 karakter dan hanya boleh huruf, angka, titik, garis bawah, atau strip (tanpa spasi).");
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
              : "Username atau kata sandi belum cocok. Periksa kembali lalu coba masuk."),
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
    <View style={[styles.safe, { backgroundColor: palette.yellow, paddingTop: topInset }]}>
      <Animated.View
        onLayout={keyboard.onLayout}
        style={[styles.stage, { backgroundColor: palette.bg, paddingBottom: keyboard.animatedInset }]}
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
              { paddingBottom: keyboard.visible ? 72 : Math.max(28, insets.bottom + 16) },
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "none"}
          >
            <Animated.View style={[styles.heroWrap, { transform: [{ translateY: cardLift }] }]}>
            <View style={[styles.yellowCanopy, { backgroundColor: palette.yellow }]} />

            <View style={styles.brandRow}>
              <View style={styles.brandLeft}>
                <LogixLogo size={46} />
                <View>
                  <Text style={[styles.brandName, { color: palette.text }]}>Logix</Text>
                  <Text style={[styles.brandSub, { color: palette.textSecondary }]}>STOK & KASIR SERVIS HP</Text>
                </View>
              </View>
              <View
                style={[
                  styles.storeAvatar,
                  { backgroundColor: palette.surface },
                  !highContrast && shadows.soft,
                ]}
              >
                <StorefrontMark size={26} />
              </View>
            </View>

            <Card style={styles.card}>
              <View
                style={[
                  styles.modeSwitch,
                  { backgroundColor: palette.raised, borderColor: palette.border },
                ]}
              >
                <TouchableOpacity
                  activeOpacity={0.8}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: !isSignUp }}
                  onPress={() => {
                    Keyboard.dismiss();
                    if (isSignUp) router.replace("/sign-in");
                  }}
                  style={[
                    styles.modeTab,
                    !isSignUp && { backgroundColor: palette.yellow },
                  ]}
                >
                  <LogIn size={15} color={!isSignUp ? palette.text : palette.caption} strokeWidth={2.3} />
                  <Text
                    style={[
                      styles.modeTabText,
                      { color: !isSignUp ? palette.text : palette.caption },
                    ]}
                  >
                    Masuk
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isSignUp }}
                  onPress={() => {
                    Keyboard.dismiss();
                    if (!isSignUp) router.replace("/sign-up");
                  }}
                  style={[
                    styles.modeTab,
                    isSignUp && { backgroundColor: palette.dark },
                  ]}
                >
                  <UserPlus size={15} color={isSignUp ? palette.yellow : palette.caption} strokeWidth={2.3} />
                  <Text
                    style={[
                      styles.modeTabText,
                      { color: isSignUp ? palette.darkText : palette.caption },
                    ]}
                  >
                    Daftar Baru
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.titleBlock}>
                <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
                  {isSignUp ? "Buat akun baru" : "Masuk ke akun toko"}
                </Text>
                <Text style={[styles.description, { color: palette.textSecondary }]}>
                  {isSignUp
                    ? "Buat akun baru dengan username dan kata sandi untuk memakai stok, pindai HP, dan kasir."
                    : "Masukkan username dan kata sandi Anda untuk membuka toko."}
                </Text>
              </View>

              {offlineBootstrap ? (
                <Callout
                  title="Server belum merespons"
                  message="Pastikan server aktif atau periksa koneksi Wi-Fi perangkat."
                  tone="warning"
                />
              ) : null}

              {!isSignUp && hasOwner === false ? (
                <Callout
                  title="Belum ada akun terdaftar"
                  message="Ketuk tab Daftar Baru di atas untuk membuat akun pertama Anda."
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
                    placeholder="Nama lengkap Anda"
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
                placeholder="contoh: kyy_servis"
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
                keyboardScrollOffset={96}
                onSubmitEditing={incomplete ? undefined : () => void submit()}
              />

              {isSignUp ? (
                <Text style={[styles.hint, { color: palette.caption }]}>
                  Username 3-32 karakter (tanpa spasi). Kata sandi minimal 8 karakter. Ketuk ikon mata untuk melihat kata sandi.
                </Text>
              ) : null}

              {error ? (
                <View
                  accessibilityRole="alert"
                  style={[
                    styles.error,
                    { borderColor: `${palette.danger}44`, backgroundColor: palette.dangerSoft },
                  ]}
                >
                  <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityState={{ disabled: pending || incomplete, busy: pending }}
                disabled={pending || incomplete}
                onPress={() => void submit()}
                style={[
                  styles.submit,
                  {
                    backgroundColor: isSignUp ? palette.dark : palette.yellow,
                    borderColor: isSignUp ? palette.dark : palette.yellow,
                  },
                  (pending || incomplete) && styles.disabled,
                ]}
              >
                {pending ? (
                  <ActivityIndicator color={isSignUp ? palette.yellow : palette.text} />
                ) : isSignUp ? (
                  <UserPlus size={18} color={palette.yellow} strokeWidth={2.3} />
                ) : (
                  <LogIn size={18} color={palette.text} strokeWidth={2.3} />
                )}
                <Text
                  style={[
                    styles.submitText,
                    { color: isSignUp ? palette.darkText : palette.text },
                  ]}
                >
                  {pending ? "Memproses..." : isSignUp ? "Buat Akun Baru" : "Masuk ke Toko"}
                </Text>
              </TouchableOpacity>

              <Text style={[styles.techNote, { color: palette.caption }]}>
                {isSignUp
                  ? "Sudah punya akun? Ketuk tab Masuk di atas."
                  : "Belum punya akun? Ketuk tab Daftar Baru di atas untuk membuat akun baru."}
              </Text>
            </Card>
            </Animated.View>
          </KeyboardAwareScrollView>
        </KeyboardAvoidingView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  stage: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingBottom: 32 },
  heroWrap: {
    position: "relative",
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    paddingHorizontal: space[4],
    paddingTop: space[5],
    gap: space[5],
  },
  yellowCanopy: {
    position: "absolute",
    top: 0,
    left: -600,
    right: -600,
    height: 190,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
  },
  brandLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  brandName: {
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  brandSub: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.7,
    marginTop: 2,
  },
  storeAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    padding: space[5],
    gap: space[4],
  },
  modeSwitch: {
    flexDirection: "row",
    padding: 4,
    borderRadius: radius.tile,
    borderWidth: 1,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.chip,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  modeTabText: {
    fontSize: 13,
    fontWeight: "700",
  },
  titleBlock: {
    gap: 6,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  description: {
    fontSize: 13,
    lineHeight: 19,
  },
  hint: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: -6,
  },
  error: {
    borderWidth: 1,
    borderRadius: radius.tile,
    padding: 12,
  },
  errorText: {
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
  },
  submit: {
    minHeight: 52,
    borderRadius: radius.tile,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 2,
  },
  submitText: {
    fontSize: 15,
    fontWeight: "700",
  },
  disabled: {
    opacity: 0.45,
  },
  techNote: {
    fontSize: 12,
    textAlign: "center",
    lineHeight: 17,
  },
});

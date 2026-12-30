import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link } from "expo-router";
import { CheckCircle2 } from "lucide-react-native";
import { LogixLogo, StorefrontMark } from "@/components/logix/logo";
import { Callout, Card, Field } from "@/components/stoky/ui";
import { useAccessibility, useThemeColors } from "@/lib/accessibility-context";
import { authClient, getBootstrapStatus } from "@/lib/auth-client";
import { radius, shadows, space } from "@/theme/tokens";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const palette = useThemeColors();
  const { highContrast } = useAccessibility();
  const [hasOwner, setHasOwner] = useState<boolean | null>(null);
  const [offlineBootstrap, setOfflineBootstrap] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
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

  const signingUp = mode === "sign-up" || hasOwner === false;
  const blockedPublicSignUp = mode === "sign-up" && hasOwner === true;

  async function submit() {
    if (pending || blockedPublicSignUp) return;
    setPending(true);
    setError("");
    try {
      const credentials = { email: email.trim(), password };
      const result = signingUp
        ? await authClient.signUp.email({
            ...credentials,
            name: name.trim(),
            phone: phone.trim() || undefined,
          })
        : await authClient.signIn.email(credentials);
      if (result.error) {
        setError(
          result.error.message ||
            (signingUp
              ? "Akun pemilik belum berhasil dibuat. Periksa data lalu coba lagi."
              : "Email atau kata sandi belum cocok. Periksa kembali lalu coba masuk."),
        );
      }
    } catch {
      setError("Server tidak dapat dijangkau. Periksa koneksi internet lalu coba lagi.");
    } finally {
      setPending(false);
    }
  }

  const incomplete =
    !email.trim() ||
    (signingUp ? password.length < 8 : password.length < 1) ||
    (signingUp && !name.trim());

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: palette.yellow }]}>
      <KeyboardAvoidingView
        style={[styles.stage, { backgroundColor: palette.bg }]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.heroWrap}>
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
              <View style={[styles.badge, { backgroundColor: palette.yellowSoft }]}>
                <Text style={[styles.badgeText, { color: palette.yellowText }]}>
                  {signingUp ? "PENDAFTARAN PEMILIK PERTAMA" : "MASUK AKUN TOKO"}
                </Text>
              </View>
              <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
                {blockedPublicSignUp
                  ? "Akun pemilik sudah terdaftar"
                  : signingUp
                    ? "Buat akun pemilik Logix"
                    : "Masuk ke Logix"}
              </Text>
              <Text style={[styles.description, { color: palette.textSecondary }]}>
                {blockedPublicSignUp
                  ? "Pendaftaran publik ditutup karena pemilik toko sudah terdaftar. Masuk dengan akun yang ada, atau minta pemilik menambahkan akun teknisi di Pengaturan Toko."
                  : signingUp
                    ? "Akun pertama otomatis menjadi pemilik toko. Semua stok, transaksi, dan foto disimpan aman di Cloudflare."
                    : "Masuk untuk mengelola stok sparepart, kasir servis, dan pindai tipe HP."}
              </Text>

              {offlineBootstrap ? (
                <Callout
                  title="Server belum merespons"
                  message="Pastikan API Cloudflare Worker sedang berjalan atau periksa koneksi internet perangkat."
                  tone="warning"
                />
              ) : null}

              {!blockedPublicSignUp ? (
                <>
                  {signingUp ? (
                    <>
                      <Field
                        label="Nama pemilik"
                        value={name}
                        onChangeText={setName}
                        testID="name"
                        autoComplete="name"
                        textContentType="name"
                        placeholder="Nama lengkap Anda"
                        maxLength={80}
                        editable={!pending}
                      />
                      <Field
                        label="Nomor HP (opsional)"
                        value={phone}
                        onChangeText={setPhone}
                        keyboardType="phone-pad"
                        autoComplete="tel"
                        placeholder="08..."
                        maxLength={40}
                        editable={!pending}
                      />
                    </>
                  ) : null}
                  <Field
                    label="Email"
                    value={email}
                    onChangeText={setEmail}
                    testID="email"
                    autoCapitalize="none"
                    autoComplete="email"
                    keyboardType="email-address"
                    textContentType="emailAddress"
                    placeholder="email@toko.id"
                    maxLength={254}
                    editable={!pending}
                  />
                  <Field
                    label="Kata sandi"
                    value={password}
                    onChangeText={setPassword}
                    testID="password"
                    secureTextEntry
                    textContentType={signingUp ? "newPassword" : "password"}
                    autoComplete={signingUp ? "new-password" : "current-password"}
                    placeholder={signingUp ? "Minimal 8 karakter" : "Masukkan kata sandi"}
                    maxLength={128}
                    editable={!pending}
                    onSubmitEditing={incomplete ? undefined : () => void submit()}
                  />
                  {signingUp ? (
                    <Text style={[styles.hint, { color: palette.caption }]}>
                      Kata sandi minimal 8 karakter.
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
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: pending || incomplete, busy: pending }}
                    disabled={pending || incomplete}
                    onPress={() => void submit()}
                    style={({ pressed }) => [
                      styles.submit,
                      { backgroundColor: palette.yellow, borderColor: palette.yellow },
                      (pending || incomplete) && styles.disabled,
                      pressed && styles.pressed,
                    ]}
                  >
                    {pending ? (
                      <ActivityIndicator color={palette.text} />
                    ) : (
                      <CheckCircle2 size={18} color={palette.text} />
                    )}
                    <Text style={[styles.submitText, { color: palette.text }]}>
                      {pending ? "Memproses..." : signingUp ? "Buat akun pemilik" : "Masuk"}
                    </Text>
                  </Pressable>
                </>
              ) : null}

              {mode === "sign-up" ? (
                <View style={styles.switchRow}>
                  <Text style={[styles.switchHint, { color: palette.caption }]}>Sudah punya akun?</Text>
                  <Link href="/sign-in" replace>
                    <Text style={[styles.link, { color: palette.yellowText }]}>Masuk</Text>
                  </Link>
                </View>
              ) : hasOwner === false ? (
                <View style={styles.switchRow}>
                  <Text style={[styles.switchHint, { color: palette.caption }]}>Atau buka halaman pendaftaran:</Text>
                  <Link href="/sign-up" replace>
                    <Text style={[styles.link, { color: palette.yellowText }]}>Daftar pemilik</Text>
                  </Link>
                </View>
              ) : (
                <Text style={[styles.techNote, { color: palette.caption }]}>
                  Akun teknisi baru ditambahkan oleh pemilik melalui menu Pengaturan Toko.
                </Text>
              )}
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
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
  brandLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  brandName: { fontSize: 22, fontWeight: "800", letterSpacing: -0.3 },
  brandSub: { fontSize: 10, fontWeight: "700", letterSpacing: 0.9, marginTop: 1 },
  storeAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  card: { padding: space[5], gap: space[3], borderRadius: radius.card },
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.chip,
  },
  badgeText: { fontSize: 10, fontWeight: "700", letterSpacing: 0.5 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: "700", letterSpacing: -0.3 },
  description: { fontSize: 13, lineHeight: 20, marginBottom: 4 },
  hint: { fontSize: 12, marginTop: -4 },
  error: { padding: 12, borderWidth: 1, borderRadius: radius.field },
  errorText: { fontSize: 13, lineHeight: 18, fontWeight: "600" },
  submit: {
    minHeight: 50,
    borderRadius: radius.tile,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  submitText: { fontSize: 14, fontWeight: "700" },
  disabled: { opacity: 0.45 },
  pressed: { transform: [{ scale: 0.98 }], opacity: 0.9 },
  switchRow: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, marginTop: 4 },
  switchHint: { fontSize: 12 },
  link: { fontSize: 13, fontWeight: "700" },
  techNote: { fontSize: 12, lineHeight: 17, textAlign: "center", marginTop: 4 },
});

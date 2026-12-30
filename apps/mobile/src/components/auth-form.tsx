import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { LogIn, UserPlus } from "lucide-react-native";
import { LogixLogo, StorefrontMark } from "@/components/logix/logo";
import { Button, Callout, Card, Field } from "@/components/stoky/ui";
import { useAccessibility, useThemeColors } from "@/lib/accessibility-context";
import { authClient, getBootstrapStatus } from "@/lib/auth-client";
import { radius, shadows, space } from "@/theme/tokens";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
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

  const isSignUp = mode === "sign-up";
  const blockedPublicSignUp = isSignUp && hasOwner === true;

  async function submit() {
    if (pending || blockedPublicSignUp) return;
    setPending(true);
    setError("");
    try {
      const credentials = { email: email.trim(), password };
      const result = isSignUp
        ? await authClient.signUp.email({
            ...credentials,
            name: name.trim(),
            phone: phone.trim() || undefined,
          })
        : await authClient.signIn.email(credentials);
      if (result.error) {
        setError(
          result.error.message ||
            (isSignUp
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
    (isSignUp ? password.length < 8 : password.length < 1) ||
    (isSignUp && !name.trim());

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
                    Daftar Pemilik
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.titleBlock}>
                <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
                  {blockedPublicSignUp
                    ? "Pemilik toko sudah terdaftar"
                    : isSignUp
                      ? "Buat akun pemilik pertama"
                      : "Masuk ke akun toko"}
                </Text>
                <Text style={[styles.description, { color: palette.textSecondary }]}>
                  {blockedPublicSignUp
                    ? "Pendaftaran publik ditutup karena akun pemilik sudah ada. Masuk memakai akun Anda, atau minta pemilik menambahkan akun teknisi di Pengaturan Toko."
                    : isSignUp
                      ? "Isi data pemilik toko untuk mengaktifkan akses penuh stok, kasir, dan laporan."
                      : "Masukkan email dan kata sandi pemilik atau teknisi untuk membuka toko."}
                </Text>
              </View>

              {offlineBootstrap ? (
                <Callout
                  title="Server belum merespons"
                  message="Pastikan API Cloudflare Worker sedang berjalan atau periksa koneksi Wi-Fi perangkat."
                  tone="warning"
                />
              ) : null}

              {!isSignUp && hasOwner === false ? (
                <Callout
                  title="Belum ada akun pemilik di server"
                  message="Ketuk tab Daftar Pemilik di atas untuk membuat akun pemilik pertama."
                  tone="info"
                />
              ) : null}

              {blockedPublicSignUp ? (
                <Button
                  label="Pindah ke halaman Masuk"
                  icon={LogIn}
                  fullWidth
                  onPress={() => router.replace("/sign-in")}
                />
              ) : (
                <>
                  {isSignUp ? (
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
                    textContentType={isSignUp ? "newPassword" : "password"}
                    autoComplete={isSignUp ? "new-password" : "current-password"}
                    placeholder={isSignUp ? "Minimal 8 karakter" : "Masukkan kata sandi"}
                    maxLength={128}
                    editable={!pending}
                    onSubmitEditing={incomplete ? undefined : () => void submit()}
                  />

                  {isSignUp ? (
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
                      {pending ? "Memproses..." : isSignUp ? "Daftar Akun Pemilik" : "Masuk ke Toko"}
                    </Text>
                  </TouchableOpacity>
                </>
              )}

              {!isSignUp ? (
                <Text style={[styles.techNote, { color: palette.caption }]}>
                  Akun teknisi baru ditambahkan oleh pemilik melalui menu Pengaturan Toko.
                </Text>
              ) : null}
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
  card: { padding: space[5], gap: space[4], borderRadius: radius.card },
  modeSwitch: {
    flexDirection: "row",
    padding: 4,
    borderRadius: radius.tile,
    borderWidth: 1,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    minHeight: 42,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  modeTabText: { fontSize: 13, fontWeight: "700" },
  titleBlock: { gap: 4 },
  title: { fontSize: 21, lineHeight: 27, fontWeight: "700", letterSpacing: -0.3 },
  description: { fontSize: 13, lineHeight: 19 },
  hint: { fontSize: 12, marginTop: -8 },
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
  techNote: { fontSize: 12, lineHeight: 17, textAlign: "center" },
});

import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Link } from "expo-router";
import { CheckCircle2, ShieldCheck } from "lucide-react-native";
import { Button, Card, Field } from "@/components/stoky/ui";
import { colors, radius, space } from "@/theme/tokens";
import { authClient } from "@/lib/auth-client";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const signingUp = mode === "sign-up";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const credentials = { email: email.trim(), password };
      const result = signingUp
        ? await authClient.signUp.email({ ...credentials, name: name.trim() })
        : await authClient.signIn.email(credentials);
      if (result.error) setError(signingUp
        ? result.error.message || "Akun belum berhasil dibuat. Periksa data lalu coba lagi."
        : "Email atau kata sandi belum cocok. Periksa lagi lalu coba masuk.");
    } catch {
      setError("Server tidak dapat dijangkau. Periksa koneksi lalu coba lagi.");
    } finally {
      setPending(false);
    }
  }

  const incomplete = !email.trim() || password.length < 8 || (signingUp && !name.trim());
  return (
    <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.brand}><View style={styles.brandMark}><Text style={styles.brandLetter}>S</Text></View><View><Text style={styles.brandName}>Stoky</Text><Text style={styles.brandSub}>SERVICE DESK</Text></View></View>
        <Card style={styles.card}>
          <View style={styles.iconCircle}><ShieldCheck size={24} color={colors.primary} /></View>
          <Text style={styles.eyebrow}>{signingUp ? "PENDAFTARAN PEMILIK" : "AKSES TOKO"}</Text>
          <Text accessibilityRole="header" style={styles.title}>{signingUp ? "Buat akun Stoky" : "Selamat datang kembali"}</Text>
          <Text style={styles.description}>{signingUp ? "Buat akun pemilik untuk mengamankan stok dan transaksi tokomu." : "Masuk untuk melanjutkan pengelolaan servis dan stok."}</Text>
          {signingUp ? <Field label="Nama pemilik" value={name} onChangeText={setName} testID="name" autoComplete="name" textContentType="name" placeholder="Nama lengkap" maxLength={100} editable={!pending} /> : null}
          <Field label="Email" value={email} onChangeText={setEmail} testID="email" autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" placeholder="nama@email.com" maxLength={254} editable={!pending} />
          <Field label="Kata sandi" value={password} onChangeText={setPassword} testID="password" secureTextEntry textContentType={signingUp ? "newPassword" : "password"} autoComplete={signingUp ? "new-password" : "current-password"} maxLength={128} editable={!pending} onSubmitEditing={incomplete ? undefined : submit} />
          {signingUp ? <Text style={styles.hint}>Gunakan minimal 8 karakter.</Text> : null}
          {error ? <View accessibilityRole="alert" style={styles.error}><Text style={styles.errorText}>{error}</Text></View> : null}
          <Pressable accessibilityRole="button" disabled={pending || incomplete} onPress={() => void submit()} style={({ pressed }) => [styles.submit, (pending || incomplete) && styles.disabled, pressed && styles.pressed]}>
            {pending ? <ActivityIndicator color={colors.onPrimary} /> : <CheckCircle2 size={17} color={colors.onPrimary} />}
            <Text style={styles.submitText}>{pending ? "Memproses…" : signingUp ? "Buat akun" : "Masuk"}</Text>
          </Pressable>
          <View style={styles.switchRow}><Text style={styles.switchHint}>{signingUp ? "Sudah punya akun?" : "Baru memakai Stoky?"}</Text><Link href={signingUp ? "/sign-in" : "/sign-up"} replace><Text style={styles.link}>{signingUp ? "Masuk" : "Buat akun"}</Text></Link></View>
        </Card>
        <Text style={styles.footer}>STOKY HUD · DATA TOKO TERSIMPAN AMAN</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { flexGrow: 1, justifyContent: "center", width: "100%", maxWidth: 520, alignSelf: "center", padding: space[4], gap: space[4] },
  brand: { flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 4 },
  brandMark: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, borderColor: colors.primary, backgroundColor: `${colors.primary}12`, alignItems: "center", justifyContent: "center" },
  brandLetter: { color: colors.primary, fontSize: 22, fontWeight: "900" },
  brandName: { color: colors.text, fontSize: 19, fontWeight: "800" },
  brandSub: { color: colors.textMuted, fontFamily: "monospace", fontSize: 8, letterSpacing: 1.5 },
  card: { borderColor: colors.border, padding: space[6], gap: space[3] },
  iconCircle: { width: 44, height: 44, borderRadius: 14, backgroundColor: `${colors.primary}12`, borderColor: `${colors.primary}44`, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  eyebrow: { color: colors.primary, fontFamily: "monospace", fontSize: 9, fontWeight: "800", letterSpacing: 1.4, marginTop: 5 },
  title: { color: colors.text, fontSize: 25, lineHeight: 31, fontWeight: "800", letterSpacing: -0.4 },
  description: { color: colors.textSecondary, fontSize: 13, lineHeight: 19, marginBottom: 4 },
  hint: { color: colors.textMuted, fontSize: 10, marginTop: -8 },
  error: { padding: 11, borderWidth: 1, borderColor: `${colors.danger}66`, borderRadius: radius.field, backgroundColor: `${colors.danger}12` },
  errorText: { color: colors.danger, fontSize: 12, lineHeight: 17 },
  submit: { minHeight: 48, borderRadius: radius.pill, backgroundColor: colors.primary, borderColor: colors.primary, borderWidth: 1, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", marginTop: 2 },
  submitText: { color: colors.onPrimary, fontSize: 13, fontWeight: "800" },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.78 },
  switchRow: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, marginTop: 3 },
  switchHint: { color: colors.textMuted, fontSize: 11 },
  link: { color: colors.primary, fontSize: 11, fontWeight: "800" },
  footer: { color: colors.textMuted, fontFamily: "monospace", fontSize: 8, letterSpacing: 0.8, textAlign: "center", paddingBottom: 8 },
});

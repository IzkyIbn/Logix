import { useState } from "react";
import { ActivityIndicator, Alert, Keyboard, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight, LogOut, Trash2 } from "lucide-react-native";
import { Button, Field, ModalKeyboardFrame } from "@/components/stoky/ui";
import { useThemeColors } from "@/lib/accessibility-context";
import { authClient } from "@/lib/auth-client";
import { consumeCashierPrefill, setLastScanResult } from "@/features/logix/cashier-draft";
import { clearOfflineStoreForSignOut, useOfflineStatus } from "@/lib/offline-store";
import { fonts, radius, space } from "@/theme/tokens";

export function SignOutButton({ row = false }: { row?: boolean }) {
  const palette = useThemeColors();
  const queryClient = useQueryClient();
  const offline = useOfflineStatus();
  const [pending, setPending] = useState(false);

  async function runSignOut() {
    if (pending) return;
    setPending(true);
    try {
      await authClient.signOut();
      setLastScanResult(null);
      consumeCashierPrefill();
      await clearOfflineStoreForSignOut();
      queryClient.clear();
    } finally {
      setPending(false);
    }
  }

  function confirmSignOut() {
    if (pending) return;
    const message =
      offline.queue.length > 0
        ? `Masih ada ${offline.queue.length} transaksi offline yang belum dikirim. Jika keluar sekarang, antrean tersebut akan ikut terhapus.`
        : "Anda perlu masuk kembali memakai username dan kata sandi.";
    Alert.alert("Keluar dari akun?", message, [
      { text: "Batal", style: "cancel" },
      { text: "Keluar", style: "destructive", onPress: () => void runSignOut() },
    ]);
  }

  if (row) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy: pending }}
        disabled={pending}
        onPress={confirmSignOut}
        style={styles.listRow}
      >
        <Text style={[styles.listRowText, { color: palette.text }]}>
          {pending ? "Keluar..." : "Keluar dari akun"}
        </Text>
        {pending ? (
          <ActivityIndicator size="small" color={palette.primary} />
        ) : (
          <ChevronRight size={18} color={palette.caption} />
        )}
      </Pressable>
    );
  }

  return (
    <Button
      label={pending ? "Keluar..." : "Keluar dari akun"}
      icon={LogOut}
      variant="secondary"
      fullWidth
      loading={pending}
      onPress={confirmSignOut}
    />
  );
}

export function DeleteAccountButton({ row = false }: { row?: boolean }) {
  const palette = useThemeColors();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);

  function closeModal() {
    if (deleting) return;
    Keyboard.dismiss();
    setOpen(false);
    setPassword("");
    setError("");
  }

  async function handleDelete() {
    if (deleting || !password) return;
    Keyboard.dismiss();
    setDeleting(true);
    setError("");
    try {
      const res = await authClient.deleteAccount(password);
      if (res.error) {
        setError(res.error.message || "Kata sandi salah atau akun gagal dihapus.");
        return;
      }
      setOpen(false);
      setPassword("");
      setLastScanResult(null);
      consumeCashierPrefill();
      await clearOfflineStoreForSignOut();
      queryClient.clear();
      Alert.alert("Akun dihapus", "Akun Anda telah dihapus permanen. Anda bisa membuat akun baru kapan saja.");
    } catch {
      setError("Server tidak dapat dijangkau. Periksa koneksi lalu coba lagi.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      {row ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setOpen(true)}
          style={styles.listRow}
        >
          <Text style={[styles.listRowText, { color: palette.danger }]}>Hapus akun permanen</Text>
          <ChevronRight size={18} color={palette.caption} />
        </Pressable>
      ) : (
        <Button
          label="Hapus akun permanen"
          icon={Trash2}
          variant="danger"
          fullWidth
          onPress={() => setOpen(true)}
        />
      )}

      <Modal visible={open} transparent statusBarTranslucent animationType="fade" onRequestClose={closeModal}>
        <ModalKeyboardFrame>
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.borderStrong },
            ]}
          >
            <Text style={[styles.title, { color: palette.danger }]}>Hapus akun permanen?</Text>
            <Text style={[styles.body, { color: palette.textSecondary }]}>
              Akun dan sesi aktif Anda akan dihapus permanen. Data katalog dan foto referensi kamera di database bersama tetap tersimpan. Masukkan kata sandi untuk konfirmasi.
            </Text>

            <Field
              label="Kata sandi akun"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Masukkan kata sandi"
              editable={!deleting}
              returnKeyType="done"
              keyboardScrollOffset={84}
              onSubmitEditing={() => {
                if (password && !deleting) void handleDelete();
              }}
            />

            {error ? (
              <View
                accessibilityRole="alert"
                style={[
                  styles.errorBox,
                  { backgroundColor: palette.dangerSoft, borderColor: `${palette.danger}33` },
                ]}
              >
                <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
              </View>
            ) : null}

            <View style={styles.actions}>
              <View style={{ flex: 1 }}>
                <Button label="Batal" variant="ghost" fullWidth disabled={deleting} onPress={closeModal} />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label={deleting ? "Menghapus..." : "Hapus akun"}
                  icon={Trash2}
                  variant="dangerSolid"
                  fullWidth
                  loading={deleting}
                  disabled={!password}
                  onPress={() => void handleDelete()}
                />
              </View>
            </View>
          </View>
        </ModalKeyboardFrame>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  listRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  listRowText: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    fontWeight: "600",
  },
  card: {
    borderWidth: 1,
    borderRadius: radius.sheet,
    padding: space[5],
    gap: space[3],
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 18,
    fontWeight: "700",
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19,
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: radius.field,
    padding: 10,
  },
  errorText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 17,
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
});

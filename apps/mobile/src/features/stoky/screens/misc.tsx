import { useRef, useState } from "react";
import { Alert, Image, Keyboard, Modal, Pressable, Share, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import * as ImagePicker from "expo-image-picker";
import { Camera, Check, Download, ImagePlus, Plus } from "lucide-react-native";
import { LogixLogo } from "@/components/logix/logo";
import { DeleteAccountButton, SignOutButton } from "@/components/sign-out-button";
import { AppShell } from "@/components/stoky/app-shell";
import {
  BodyText,
  Button,
  Callout,
  Card,
  Chip,
  Divider,
  Field,
  KeyValue,
  ModalKeyboardFrame,
  SectionTitle,
  StatCard,
  StateView,
} from "@/components/stoky/ui";
import { logixApi } from "@/features/logix/api";
import {
  useDashboardSummary,
  useProfitReport,
  useShopSettings,
  useStockReport,
  useTechnicians,
} from "@/features/logix/hooks";
import { formatCompactRupiah, formatDateTime, formatRupiah, formatShortDay } from "@/features/logix/types";
import { useAccessibility, useThemeColors } from "@/lib/accessibility-context";
import { errorMessage, resolveMediaUrl } from "@/lib/api/client";
import { authClient, clearSession, displayUsername, updateSessionUser } from "@/lib/auth-client";
import type { TextInputRef } from "@/lib/keyboard-scroll";
import { useOfflineStatus } from "@/lib/offline-store";
import { radius, space } from "@/theme/tokens";

const route = (screen: string) => ({ pathname: "/[screen]" as const, params: { screen } });

export function ReportsScreen() {
  const palette = useThemeColors();
  const [period, setPeriod] = useState<"7d" | "30d" | "month">("30d");
  const [exporting, setExporting] = useState<string | null>(null);
  const dashQuery = useDashboardSummary(period);
  const profitQuery = useProfitReport(period);
  const stockQuery = useStockReport(period);

  const dash = dashQuery.data;
  const profit = profitQuery.data;
  const stock = stockQuery.data;
  const bars = (dash?.daily ?? []).slice(-10);
  const maxBar = Math.max(1, ...bars.map((item) => item.total));

  async function handleExport(type: "spareparts" | "transactions" | "movements" | "profit", title: string) {
    if (exporting) return;
    setExporting(type);
    try {
      const csv = await logixApi.exportCsv(type, period);
      try {
        await Share.share({ title, message: csv });
      } catch {
        await Clipboard.setStringAsync(csv);
        Alert.alert("CSV disalin", `Data ${title} telah disalin ke clipboard.`);
      }
    } catch (error) {
      Alert.alert("Ekspor gagal", errorMessage(error));
    } finally {
      setExporting(null);
    }
  }

  return (
    <AppShell
      screen="reports"
      eyebrow="Laporan toko"
      title="Laporan & ekspor"
      description="Pantau laba kotor, nilai persediaan, mutasi stok, barang lambat terjual, dan ekspor CSV."
      refreshing={dashQuery.isRefetching || profitQuery.isRefetching || stockQuery.isRefetching}
      onRefresh={() => {
        void dashQuery.refetch();
        void profitQuery.refetch();
        void stockQuery.refetch();
      }}
    >
      <View style={styles.wrapRow}>
        {(
          [
            ["7d", "7 hari"],
            ["30d", "30 hari"],
            ["month", "Bulan ini"],
          ] as const
        ).map(([key, label]) => (
          <Chip key={key} label={label} selected={period === key} onPress={() => setPeriod(key)} small />
        ))}
      </View>

      {profitQuery.isLoading || stockQuery.isLoading ? (
        <StateView kind="loading" title="Menghitung laporan toko" />
      ) : profitQuery.isError || stockQuery.isError ? (
        <StateView
          kind="error"
          title="Laporan belum bisa dimuat"
          message={errorMessage(profitQuery.error ?? stockQuery.error)}
          actionLabel="Muat ulang"
          onAction={() => {
            void profitQuery.refetch();
            void stockQuery.refetch();
          }}
        />
      ) : (
        <>
          <View style={styles.stats}>
            <StatCard
              label="Pendapatan bersih"
              value={formatCompactRupiah(profit?.net_revenue ?? 0)}
              note={`${profit?.transactionCount ?? 0} transaksi lunas`}
            />
            <StatCard
              label="Laba kotor"
              value={formatCompactRupiah(profit?.grossProfit ?? 0)}
              note={`Modal sparepart ${formatCompactRupiah(profit?.parts_cost ?? 0)}`}
              tone="success"
            />
            <StatCard
              label="Nilai persediaan"
              value={formatCompactRupiah(stock?.summary.inventory_value ?? 0)}
              note={`${stock?.summary.item_count ?? 0} SKU · ${stock?.summary.units ?? 0} unit`}
            />
          </View>

          <Card>
            <SectionTitle title="Laporan laba kotor" />
            <KeyValue label="Pendapatan jasa servis" value={formatRupiah(profit?.service_revenue ?? 0)} mono />
            <KeyValue label="Pendapatan sparepart" value={formatRupiah(profit?.part_revenue ?? 0)} mono />
            <KeyValue label="Total diskon" value={`-${formatRupiah(profit?.discount ?? 0)}`} mono />
            <KeyValue label="Harga modal sparepart" value={`-${formatRupiah(profit?.parts_cost ?? 0)}`} mono />
            <Divider />
            <KeyValue label="Laba kotor periode ini" value={formatRupiah(profit?.grossProfit ?? 0)} mono />
          </Card>

          {bars.length > 0 ? (
            <Card>
              <SectionTitle title="Tren penjualan harian" />
              <View style={styles.chart}>
                {bars.map((item) => (
                  <View key={item.day} style={styles.barColumn}>
                    <View style={[styles.barTrack, { borderBottomColor: palette.border }]}>
                      <View
                        style={[
                          styles.bar,
                          {
                            height: `${item.total > 0 ? Math.max(10, Math.round((item.total / maxBar) * 100)) : 4}%`,
                            backgroundColor: item.total > 0 ? palette.primary : palette.border,
                          },
                        ]}
                      />
                    </View>
                    <Text style={[styles.chartLabel, { color: palette.caption }]}>{formatShortDay(item.day).split(" ")[0]}</Text>
                  </View>
                ))}
              </View>
            </Card>
          ) : null}

          <Card>
            <SectionTitle title="Laporan mutasi stok" />
            <KeyValue label="Total pergerakan stok" value={`${stock?.movementsSummary.total_movements ?? 0} catatan`} mono />
            <KeyValue label="Barang masuk" value={`+${stock?.movementsSummary.in_units ?? 0} unit`} mono />
            <KeyValue label="Barang keluar" value={`-${stock?.movementsSummary.out_units ?? 0} unit`} mono />
            <KeyValue label="Retur / pengembalian" value={`+${stock?.movementsSummary.return_units ?? 0} unit`} mono />
            <KeyValue label="Stok habis / menipis" value={`${stock?.summary.out_of_stock ?? 0} habis · ${stock?.summary.low_stock ?? 0} menipis`} mono />
          </Card>

          <Card>
            <SectionTitle title="Barang lambat terjual" />
            {!stock?.slowMoving.length ? (
              <BodyText muted style={{ fontSize: 13 }}>
                Belum ada data sparepart untuk dianalisis.
              </BodyText>
            ) : (
              stock.slowMoving.slice(0, 8).map((item) => (
                <View key={item.id} style={[styles.keyRow, { borderBottomColor: palette.border }]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.rowTitle, { color: palette.text }]} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={[styles.sub, { color: palette.caption }]}>
                      {item.sku} · Stok {item.stock_qty} unit
                    </Text>
                  </View>
                  <Text style={[styles.sub, { color: palette.textSecondary, fontFamily: "monospace" }]}>
                    Terjual {item.moved_units}
                  </Text>
                </View>
              ))
            )}
          </Card>

          <Card>
            <SectionTitle title="Ekspor data CSV" />
            <BodyText muted style={{ fontSize: 13 }}>
              Unduh atau bagikan data toko dalam format CSV.
            </BodyText>
            <View style={styles.wrapRow}>
              <Button label="Ekspor stok" icon={Download} variant="secondary" compact loading={exporting === "spareparts"} onPress={() => void handleExport("spareparts", "Logix Stok Sparepart")} />
              <Button label="Ekspor transaksi" icon={Download} variant="secondary" compact loading={exporting === "transactions"} onPress={() => void handleExport("transactions", "Logix Transaksi")} />
              <Button label="Ekspor mutasi" icon={Download} variant="secondary" compact loading={exporting === "movements"} onPress={() => void handleExport("movements", "Logix Mutasi Stok")} />
              <Button label="Ekspor laba kotor" icon={Download} variant="secondary" compact loading={exporting === "profit"} onPress={() => void handleExport("profit", "Logix Laba Kotor")} />
            </View>
          </Card>
        </>
      )}
    </AppShell>
  );
}

export function ProfileScreen() {
  const router = useRouter();
  const palette = useThemeColors();
  const { data: session } = authClient.useSession();
  const user = session?.user;

  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [usernameDraft, setUsernameDraft] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const profileUsernameRef = useRef<TextInputRef>(null);
  const profilePhoneRef = useRef<TextInputRef>(null);
  const newPasswordRef = useRef<TextInputRef>(null);
  const repeatPasswordRef = useRef<TextInputRef>(null);

  const name = nameDraft ?? user?.name ?? "";
  const username = usernameDraft ?? displayUsername(user);
  const phone = phoneDraft ?? user?.phone ?? "";

  async function choosePhoto(source: "camera" | "gallery") {
    if (uploadingPhoto) return;
    if (source === "camera") {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("Izin kamera belum diberikan", "Aktifkan izin kamera untuk mengambil foto profil.");
        return;
      }
    }
    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.7, base64: true })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.7, base64: true });
    if (result.canceled || !result.assets[0]) return;
    setUploadingPhoto(true);
    try {
      const uploaded = await logixApi.uploadProfilePhoto({
        uri: result.assets[0].uri,
        mimeType: result.assets[0].mimeType,
        base64: result.assets[0].base64,
      });
      if (user) {
        await updateSessionUser({
          ...user,
          avatarKey: uploaded.avatarKey,
          avatarUrl: uploaded.avatarUrl,
        });
      }
      Alert.alert("Foto profil diperbarui", "Foto profil berhasil disimpan.");
    } catch (error) {
      Alert.alert("Unggah foto gagal", errorMessage(error));
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function saveProfile() {
    if (!name.trim() || !username.trim() || savingProfile) return;
    Keyboard.dismiss();
    setSavingProfile(true);
    try {
      const updated = await logixApi.updateProfile({
        name: name.trim(),
        username: username.trim(),
        phone: phone.trim() || null,
      });
      if (updated.reauthenticationRequired) {
        Alert.alert("Username diubah", "Sesi akan keluar. Masuk kembali menggunakan username baru Anda.", [
          { text: "OK", onPress: () => void clearSession() },
        ]);
      } else {
        await updateSessionUser({
          id: updated.id,
          name: updated.name,
          username: updated.username,
          email: updated.email,
          role: updated.role,
          phone: updated.phone,
          avatarKey: updated.avatarKey,
          avatarUrl: updated.avatarUrl,
          isActive: updated.isActive,
        });
        setNameDraft(null);
        setUsernameDraft(null);
        setPhoneDraft(null);
        Alert.alert("Profil tersimpan", "Perubahan profil sudah disimpan.");
      }
    } catch (error) {
      Alert.alert("Gagal menyimpan profil", errorMessage(error));
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePassword() {
    if (savingPassword) return;
    Keyboard.dismiss();
    if (!oldPassword || !newPassword || !repeatPassword) {
      Alert.alert("Data belum lengkap", "Isi kata sandi lama, kata sandi baru, dan konfirmasinya.");
      return;
    }
    if (newPassword.length < 8) {
      Alert.alert("Kata sandi terlalu pendek", "Gunakan minimal 8 karakter.");
      return;
    }
    if (newPassword !== repeatPassword) {
      Alert.alert("Kata sandi tidak cocok", "Pastikan ulangi kata sandi baru sama persis.");
      return;
    }
    setSavingPassword(true);
    try {
      await logixApi.changePassword({ currentPassword: oldPassword, newPassword });
      setOldPassword("");
      setNewPassword("");
      setRepeatPassword("");
      setPasswordOpen(false);
      Alert.alert("Kata sandi diperbarui", "Demi keamanan, silakan masuk kembali dengan kata sandi baru.", [
        { text: "Masuk ulang", onPress: () => void clearSession() },
      ]);
    } catch (error) {
      Alert.alert("Gagal mengganti kata sandi", errorMessage(error));
    } finally {
      setSavingPassword(false);
    }
  }

  const avatarUri = resolveMediaUrl(user?.avatarUrl);
  const initials =
    (user?.name ?? "LG")
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "LG";

  return (
    <AppShell screen="profile" eyebrow="Akun pengguna" title="Profil" description="Atur nama, username, nomor HP, foto profil, kata sandi, dan hapus akun.">
      <Card>
        <View style={styles.profileHead}>
          <View style={[styles.avatar, { borderColor: palette.primary, backgroundColor: palette.bg }]}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatarImage} resizeMode="cover" />
            ) : (
              <Text style={[styles.avatarText, { color: palette.primary }]}>{initials}</Text>
            )}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.profileName, { color: palette.text }]}>{user?.name ?? "Pengguna"}</Text>
            <Text style={[styles.sub, { color: palette.caption }]}>@{displayUsername(user)}</Text>
          </View>
          <Chip label={user?.role === "owner" ? "PEMILIK" : "TEKNISI"} tone="success" small />
        </View>
        <View style={styles.profileActions}>
          <Button label="Ambil foto" icon={Camera} variant="secondary" compact loading={uploadingPhoto} onPress={() => void choosePhoto("camera")} />
          <Button label="Pilih galeri" icon={ImagePlus} variant="secondary" compact loading={uploadingPhoto} onPress={() => void choosePhoto("gallery")} />
        </View>
        <Field
          label="Nama"
          value={name}
          onChangeText={setNameDraft}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => profileUsernameRef.current?.focus()}
        />
        <Field
          inputRef={profileUsernameRef}
          label="Username"
          value={username}
          onChangeText={setUsernameDraft}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="contoh: kyy_servis"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => profilePhoneRef.current?.focus()}
        />
        <Field
          inputRef={profilePhoneRef}
          label="Nomor HP"
          value={phone}
          onChangeText={setPhoneDraft}
          keyboardType="phone-pad"
          placeholder="08..."
          returnKeyType="done"
          keyboardScrollOffset={88}
        />
        <Button label="Simpan profil" icon={Check} loading={savingProfile} onPress={() => void saveProfile()} />
      </Card>

      <Card>
        <SectionTitle title="Keamanan & sesi" />
        <BodyText muted style={{ fontSize: 13 }}>
          Setelah username atau kata sandi diganti, semua sesi lama akan ditutup otomatis.
        </BodyText>
        {passwordOpen ? (
          <>
            <Field
              label="Kata sandi lama"
              value={oldPassword}
              onChangeText={setOldPassword}
              secureTextEntry
              autoCapitalize="none"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => newPasswordRef.current?.focus()}
            />
            <Field
              inputRef={newPasswordRef}
              label="Kata sandi baru (min 8 karakter)"
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              autoCapitalize="none"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => repeatPasswordRef.current?.focus()}
            />
            <Field
              inputRef={repeatPasswordRef}
              label="Ulangi kata sandi baru"
              value={repeatPassword}
              onChangeText={setRepeatPassword}
              secureTextEntry
              autoCapitalize="none"
              returnKeyType="done"
              keyboardScrollOffset={96}
              onSubmitEditing={() => void savePassword()}
            />
            <View style={styles.profileActions}>
              <Button
                label="Batal"
                variant="ghost"
                onPress={() => {
                  Keyboard.dismiss();
                  setPasswordOpen(false);
                }}
              />
              <Button label="Simpan kata sandi" loading={savingPassword} onPress={() => void savePassword()} />
            </View>
          </>
        ) : (
          <Button label="Ganti kata sandi" variant="secondary" onPress={() => setPasswordOpen(true)} />
        )}
        <SignOutButton />
        <DeleteAccountButton />
      </Card>

      <Card>
        <SectionTitle title="Tentang aplikasi" action="Pengaturan toko" onAction={() => router.push(route("shop-settings"))} />
        <View style={styles.aboutRow}>
          <LogixLogo size={48} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.profileName, { color: palette.text }]}>Logix</Text>
            <Text style={[styles.sub, { color: palette.caption }]}>Kasir dan stok servis HP</Text>
          </View>
        </View>
      </Card>
    </AppShell>
  );
}

export function ShopSettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const { highContrast, setHighContrast } = useAccessibility();
  const { data: session } = authClient.useSession();
  const isOwner = session?.user.role === "owner";
  const offline = useOfflineStatus();

  const settingsQuery = useShopSettings();
  const techniciansQuery = useTechnicians(isOwner);

  const [shopNameDraft, setShopNameDraft] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [addressDraft, setAddressDraft] = useState<string | null>(null);
  const [footerDraft, setFooterDraft] = useState<string | null>(null);
  const [lowStockDraft, setLowStockDraft] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshingCatalog, setRefreshingCatalog] = useState(false);

  async function refreshCatalog() {
    if (refreshingCatalog) return;
    setRefreshingCatalog(true);
    try {
      const res = await logixApi.refreshReferenceCatalog();
      await queryClient.invalidateQueries({ queryKey: ["phone-models"] });
      Alert.alert(
        "Katalog referensi diperbarui",
        `Total ${res.totalCatalog} model aktif (${res.addedModels} model baru, ${res.updatedModels} diperbarui, ${res.addedCodes} kode baru).`,
      );
    } catch (error) {
      Alert.alert("Gagal memperbarui katalog", errorMessage(error));
    } finally {
      setRefreshingCatalog(false);
    }
  }

  const [techModal, setTechModal] = useState(false);
  const [techName, setTechName] = useState("");
  const [techUsername, setTechUsername] = useState("");
  const [techPhone, setTechPhone] = useState("");
  const [techPassword, setTechPassword] = useState("");
  const [savingTech, setSavingTech] = useState(false);
  const techUsernameRef = useRef<TextInputRef>(null);
  const techPhoneRef = useRef<TextInputRef>(null);
  const techPasswordRef = useRef<TextInputRef>(null);

  const shopName = shopNameDraft ?? settingsQuery.data?.shop_name ?? "Kyy";
  const phone = phoneDraft ?? settingsQuery.data?.shop_phone ?? "";
  const address = addressDraft ?? settingsQuery.data?.shop_address ?? "";
  const footer = footerDraft ?? settingsQuery.data?.receipt_footer ?? "";
  const lowStockReminder = lowStockDraft ?? Boolean(settingsQuery.data?.low_stock_reminder ?? true);

  async function saveSettings() {
    if (!isOwner || saving) return;
    Keyboard.dismiss();
    if (!shopName.trim()) {
      Alert.alert("Nama toko wajib diisi", "Masukkan nama toko yang tampil di struk.");
      return;
    }
    setSaving(true);
    try {
      await logixApi.updateSettings({
        shopName: shopName.trim(),
        shopAddress: address.trim() || null,
        shopPhone: phone.trim() || null,
        receiptFooter: footer.trim() || null,
        lowStockReminder,
      });
      await queryClient.invalidateQueries({ queryKey: ["shop-settings"] });
      setShopNameDraft(null);
      setPhoneDraft(null);
      setAddressDraft(null);
      setFooterDraft(null);
      setLowStockDraft(null);
      Alert.alert("Pengaturan tersimpan", "Pengaturan toko sudah disimpan.");
    } catch (error) {
      Alert.alert("Gagal menyimpan pengaturan", errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function addTechnician() {
    if (savingTech) return;
    Keyboard.dismiss();
    if (!techName.trim() || !techUsername.trim() || techPassword.length < 8) {
      Alert.alert("Data belum lengkap", "Isi nama, username, dan kata sandi minimal 8 karakter.");
      return;
    }
    setSavingTech(true);
    try {
      await logixApi.createTechnician({
        name: techName.trim(),
        username: techUsername.trim(),
        password: techPassword,
        phone: techPhone.trim() || undefined,
      });
      setTechName("");
      setTechUsername("");
      setTechPhone("");
      setTechPassword("");
      setTechModal(false);
      await queryClient.invalidateQueries({ queryKey: ["technicians"] });
      Alert.alert("Teknisi ditambahkan", "Akun teknisi baru siap digunakan untuk masuk.");
    } catch (error) {
      Alert.alert("Gagal menambah teknisi", errorMessage(error));
    } finally {
      setSavingTech(false);
    }
  }

  async function toggleTechnician(id: string, currentlyActive: boolean) {
    try {
      await logixApi.toggleTechnician(id, !currentlyActive);
      await queryClient.invalidateQueries({ queryKey: ["technicians"] });
    } catch (error) {
      Alert.alert("Gagal mengubah status akun", errorMessage(error));
    }
  }

  const technicians = techniciansQuery.data ?? [];

  return (
    <AppShell
      screen="shop-settings"
      eyebrow="Lainnya & pengaturan"
      title="Pengaturan toko"
      description="Identitas toko untuk struk, aksesibilitas tampilan, akun teknisi, dan menu lain."
      refreshing={settingsQuery.isRefetching}
      onRefresh={() => {
        void settingsQuery.refetch();
        if (isOwner) void techniciansQuery.refetch();
      }}
    >
      <Card>
        <SectionTitle title="Pintasan cepat" />
        <View style={styles.wrapRow}>
          <Button label="Laporan & ekspor" variant="secondary" compact onPress={() => router.push(route("reports"))} />
          <Button label="Profil saya" variant="secondary" compact onPress={() => router.push(route("profile"))} />
          <Button label="Jasa servis" variant="secondary" compact onPress={() => router.push(route("services"))} />
          <Button label="Pelanggan" variant="secondary" compact onPress={() => router.push(route("customers"))} />
          <Button label="Riwayat pindai" variant="secondary" compact onPress={() => router.push(route("scan-history"))} />
          <Button label="Catatan koreksi" variant="secondary" compact onPress={() => router.push(route("learning-summary"))} />
        </View>
      </Card>

      <Card>
        <View style={styles.sectionHeading}>
          <SectionTitle title="Informasi toko" />
          <Chip label="LOGIX" selected small />
        </View>
        <View style={styles.fields}>
          <Field label="Nama toko" value={shopName} onChangeText={setShopNameDraft} editable={isOwner} />
          <Field label="Nomor HP toko" value={phone} onChangeText={setPhoneDraft} keyboardType="phone-pad" editable={isOwner} placeholder="08..." />
        </View>
        <Field label="Alamat toko" value={address} onChangeText={setAddressDraft} editable={isOwner} placeholder="Alamat toko yang dicetak di struk" />
        <Field
          label="Footer struk"
          value={footer}
          onChangeText={setFooterDraft}
          editable={isOwner}
          multiline
          placeholder="Catatan terima kasih atau garansi servis"
          keyboardScrollOffset={84}
        />

        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: lowStockReminder }}
          disabled={!isOwner}
          onPress={() => setLowStockDraft(!lowStockReminder)}
          style={[styles.toggleRow, { borderBottomColor: palette.border }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.toggleTitle, { color: palette.text }]}>Peringatan stok minim</Text>
            <Text style={[styles.sub, { color: palette.caption }]}>Tampilkan daftar stok habis dan menipis di beranda</Text>
          </View>
          <View style={[styles.toggle, { backgroundColor: lowStockReminder ? palette.yellow : palette.border }]}>
            <View style={[styles.toggleKnob, { backgroundColor: lowStockReminder ? palette.dark : palette.caption, alignSelf: lowStockReminder ? "flex-end" : "flex-start" }]} />
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: highContrast }}
          onPress={() => setHighContrast(!highContrast)}
          style={[styles.toggleRow, { borderBottomColor: palette.border }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.toggleTitle, { color: palette.text }]}>Mode kontras tinggi</Text>
            <Text style={[styles.sub, { color: palette.caption }]}>Teks lebih pekat, garis tepi tegas, dan bayangan dikurangi</Text>
          </View>
          <View style={[styles.toggle, { backgroundColor: highContrast ? palette.yellow : palette.border }]}>
            <View style={[styles.toggleKnob, { backgroundColor: highContrast ? palette.dark : palette.caption, alignSelf: highContrast ? "flex-end" : "flex-start" }]} />
          </View>
        </Pressable>

        {isOwner ? (
          <Button label="Simpan pengaturan toko" loading={saving} onPress={() => void saveSettings()} />
        ) : (
          <BodyText muted style={{ fontSize: 12 }}>
            Hanya pemilik toko yang dapat mengubah identitas toko.
          </BodyText>
        )}
      </Card>

      {isOwner ? (
        <Card>
          <SectionTitle title="Pengelolaan akun teknisi" action="Tambah teknisi" onAction={() => setTechModal(true)} />
          {techniciansQuery.isLoading ? (
            <StateView kind="loading" title="Memuat daftar akun" />
          ) : (
            technicians.map((item) => (
              <View key={item.id} style={[styles.technician, { borderBottomColor: palette.border }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.rowTitle, { color: palette.text }]}>{item.name}</Text>
                  <Text style={[styles.sub, { color: palette.caption }]}>@{item.username || item.email.split("@")[0]}</Text>
                </View>
                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  <Text style={[styles.sub, { color: palette.textSecondary }]}>{item.role === "owner" ? "Pemilik" : "Teknisi"}</Text>
                  {item.role === "technician" ? (
                    <Chip
                      label={item.isActive ? "Aktif" : "Nonaktif"}
                      tone={item.isActive ? "success" : "warning"}
                      small
                      onPress={() => void toggleTechnician(item.id, item.isActive)}
                    />
                  ) : (
                    <Chip label="Pemilik" tone="success" small />
                  )}
                </View>
              </View>
            ))
          )}
          <Button label="Tambah akun teknisi" icon={Plus} variant="secondary" onPress={() => setTechModal(true)} />
        </Card>
      ) : null}

      <Card>
        <SectionTitle title="Sinkronisasi & salinan lokal" />
        <Callout
          title={offline.isOnline ? "Koneksi aktif" : "Sedang offline"}
          message={
            offline.lastSyncedAt
              ? `Terakhir diperbarui: ${formatDateTime(offline.lastSyncedAt)}.`
              : "Salinan lokal akan terisi otomatis saat layar data dibuka."
          }
          tone={offline.isOnline ? "success" : "warning"}
        />
        <Pressable accessibilityRole="button" onPress={() => router.push(route("offline-queue"))} style={[styles.keyRow, { borderBottomColor: palette.border }]}>
          <Text style={[styles.rowTitle, { color: palette.text }]}>Antrean transaksi offline</Text>
          <Text style={[styles.linkText, { color: palette.primary }]}>{offline.queue.length} menunggu</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push(route("reports"))} style={[styles.keyRow, { borderBottomColor: palette.border }]}>
          <Text style={[styles.rowTitle, { color: palette.text }]}>Ekspor arsip CSV</Text>
          <Text style={[styles.linkText, { color: palette.primary }]}>Buka laporan</Text>
        </Pressable>
        <Button
          label="Perbarui katalog referensi HP"
          variant="secondary"
          loading={refreshingCatalog}
          onPress={() => void refreshCatalog()}
        />
      </Card>

      <Card>
        <SectionTitle title="Akun & sesi" action="Edit profil" onAction={() => router.push(route("profile"))} />
        <View style={styles.accountSummary}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={[styles.rowTitle, { color: palette.text }]} numberOfLines={1}>
              {session?.user.name ?? "Pengguna"}
            </Text>
            <Text style={[styles.sub, { color: palette.caption }]} numberOfLines={1}>
              @{displayUsername(session?.user)}
            </Text>
          </View>
          <Chip label={isOwner ? "PEMILIK" : "TEKNISI"} tone="success" small />
        </View>
        <SignOutButton />
        <DeleteAccountButton />
      </Card>

      <Modal
        visible={techModal}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => {
          Keyboard.dismiss();
          setTechModal(false);
        }}
      >
        <ModalKeyboardFrame>
          <View style={[styles.modalCard, { borderColor: palette.focus, backgroundColor: palette.raised }]}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>Tambah akun teknisi</Text>
            <Field
              label="Nama teknisi"
              value={techName}
              onChangeText={setTechName}
              placeholder="Nama lengkap"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => techUsernameRef.current?.focus()}
            />
            <Field
              inputRef={techUsernameRef}
              label="Username login"
              value={techUsername}
              onChangeText={setTechUsername}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="contoh: andi_teknisi"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => techPhoneRef.current?.focus()}
            />
            <Field
              inputRef={techPhoneRef}
              label="Nomor HP (opsional)"
              value={techPhone}
              onChangeText={setTechPhone}
              keyboardType="phone-pad"
              placeholder="08..."
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => techPasswordRef.current?.focus()}
            />
            <Field
              inputRef={techPasswordRef}
              label="Kata sandi awal (min 8 karakter)"
              value={techPassword}
              onChangeText={setTechPassword}
              secureTextEntry
              autoCapitalize="none"
              returnKeyType="done"
              keyboardScrollOffset={88}
              onSubmitEditing={() => void addTechnician()}
            />
            <View style={styles.profileActions}>
              <Button
                label="Batal"
                variant="ghost"
                onPress={() => {
                  Keyboard.dismiss();
                  setTechModal(false);
                }}
              />
              <Button label="Buat akun teknisi" loading={savingTech} onPress={() => void addTechnician()} />
            </View>
          </View>
        </ModalKeyboardFrame>
      </Modal>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chart: { height: 170, flexDirection: "row", gap: 8, alignItems: "flex-end", paddingTop: 10 },
  barColumn: { flex: 1, alignItems: "center", gap: 6, height: "100%", justifyContent: "flex-end" },
  barTrack: { flex: 1, width: "100%", maxWidth: 32, justifyContent: "flex-end", borderBottomWidth: 1 },
  bar: { minHeight: 4, width: "100%", borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  chartLabel: { fontFamily: "monospace", fontSize: 10 },
  sub: { fontSize: 12, lineHeight: 17 },
  keyRow: {
    minHeight: 48,
    paddingVertical: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowTitle: { fontSize: 13, fontWeight: "700" },
  profileHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 58, height: 58, borderRadius: 29, borderWidth: 1, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  avatarImage: { width: 58, height: 58 },
  avatarText: { fontWeight: "800", fontSize: 16 },
  profileActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 },
  profileName: { fontSize: 17, fontWeight: "800" },
  aboutRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  accountSummary: { flexDirection: "row", alignItems: "center", gap: 10 },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  fields: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  toggleRow: {
    minHeight: 58,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  toggleTitle: { fontSize: 14, fontWeight: "700" },
  toggle: { width: 44, height: 26, borderRadius: 13, padding: 3, justifyContent: "center" },
  toggleKnob: { width: 20, height: 20, borderRadius: 10 },
  technician: {
    minHeight: 62,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  linkText: { fontSize: 12, fontWeight: "700" },
  modalCard: { padding: space[4], gap: space[3], borderRadius: radius.sheet, borderWidth: 1 },
  modalTitle: { fontSize: 19, fontWeight: "800" },
});

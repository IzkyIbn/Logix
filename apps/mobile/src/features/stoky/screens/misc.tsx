import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Animated, Image, Keyboard, Modal, Pressable, Share, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import * as ImagePicker from "expo-image-picker";
import {
  Camera,
  ChevronRight,
  Download,
  ExternalLink,
  FileBarChart2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Store,
  UserCog,
  Users,
  Wrench,
} from "lucide-react-native";
import { DailyPulseChart, useReducedMotion } from "@/components/logix/design-widgets";
import { DeleteAccountButton, SignOutButton } from "@/components/sign-out-button";
import { AppShell } from "@/components/stoky/app-shell";
import {
  BodyText,
  Button,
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
import { buildDailyPulseSeries } from "@/features/logix/daily-pulse";
import { logixApi } from "@/features/logix/api";
import {
  useDashboardSummary,
  useProfitReport,
  useShopSettings,
  useStockReport,
  useTechnicians,
} from "@/features/logix/hooks";
import { formatRupiah } from "@/features/logix/types";
import { useAccessibility, useThemeColors, type ThemeMode } from "@/lib/accessibility-context";
import { errorMessage, resolveMediaUrl } from "@/lib/api/client";
import { formatDownloadBytes, formatFileSize } from "@/lib/app-update";
import { useAppUpdate } from "@/lib/app-update-context";
import { authClient, clearSession, displayUsername, updateSessionUser } from "@/lib/auth-client";
import { useKeyboardScroll, type TextInputRef } from "@/lib/keyboard-scroll";
import { useOfflineStatus } from "@/lib/offline-store";
import { fonts, radius, space } from "@/theme/tokens";

const route = (screen: string) => ({ pathname: "/[screen]" as const, params: { screen } });

function formatTimeOnly(iso: string | null | undefined) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export function ReportsScreen() {
  const palette = useThemeColors();
  const [period, setPeriod] = useState<"7d" | "30d" | "month">("30d");
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const dashQuery = useDashboardSummary(period);
  const profitQuery = useProfitReport(period);
  const stockQuery = useStockReport(period);

  const dash = dashQuery.data;
  const profit = profitQuery.data;
  const stock = stockQuery.data;
  const pulse = buildDailyPulseSeries({
    period,
    daily: dash?.daily ?? [],
  });
  const activeBarIndex =
    selectedDay !== null && selectedDay < pulse.points.length ? selectedDay : pulse.defaultIndex;
  const hasSales = (profit?.transactionCount ?? 0) > 0;

  async function handleExport(type: "spareparts" | "transactions" | "movements" | "profit", title: string) {
    if (exporting) return;
    setExporting(type);
    try {
      const csv = await logixApi.exportCsv(type, period);
      try {
        await Share.share({ title, message: csv });
      } catch {
        await Clipboard.setStringAsync(csv);
        Alert.alert("CSV disalin", `Data ${title} disalin ke clipboard.`);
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
      title="Laporan & ekspor"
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
          <Chip
            key={key}
            label={label}
            selected={period === key}
            onPress={() => {
              setPeriod(key);
              setSelectedDay(null);
            }}
          />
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
              value={formatRupiah(profit?.net_revenue ?? 0)}
              note={`${profit?.transactionCount ?? 0} transaksi lunas`}
            />
            <StatCard
              label="Laba kotor"
              value={formatRupiah(profit?.grossProfit ?? 0)}
              note={`Modal ${formatRupiah(profit?.parts_cost ?? 0)}`}
              tone="success"
            />
            <StatCard
              label="Nilai persediaan"
              value={formatRupiah(stock?.summary.inventory_value ?? 0)}
              note={`${stock?.summary.item_count ?? 0} SKU · ${stock?.summary.units ?? 0} unit`}
            />
          </View>

          <Card>
            <SectionTitle title="Rincian laba kotor" />
            <KeyValue label="Pendapatan jasa servis" value={formatRupiah(profit?.service_revenue ?? 0)} mono />
            <KeyValue label="Pendapatan sparepart" value={formatRupiah(profit?.part_revenue ?? 0)} mono />
            <KeyValue label="Total diskon" value={`-${formatRupiah(profit?.discount ?? 0)}`} mono />
            <KeyValue label="Harga modal sparepart" value={`-${formatRupiah(profit?.parts_cost ?? 0)}`} mono />
            <Divider />
            <KeyValue label="Laba kotor" value={formatRupiah(profit?.grossProfit ?? 0)} mono />
          </Card>

          {hasSales && pulse.points.length > 0 ? (
            <Card>
              <DailyPulseChart
                title="Penjualan harian"
                subtitle={pulse.subtitle}
                data={pulse.points}
                selectedIndex={activeBarIndex}
                onSelectIndex={setSelectedDay}
                animationKey={period}
              />
            </Card>
          ) : null}

          <Card>
            <SectionTitle title="Mutasi stok" />
            <KeyValue label="Total mutasi" value={`${stock?.movementsSummary.total_movements ?? 0} catatan`} mono />
            <KeyValue label="Barang masuk" value={`+${stock?.movementsSummary.in_units ?? 0} unit`} mono />
            <KeyValue label="Barang keluar" value={`-${stock?.movementsSummary.out_units ?? 0} unit`} mono />
            <KeyValue label="Retur" value={`+${stock?.movementsSummary.return_units ?? 0} unit`} mono />
            <KeyValue label="Stok kritis" value={`${stock?.summary.out_of_stock ?? 0} habis · ${stock?.summary.low_stock ?? 0} menipis`} mono />
          </Card>

          {stock?.slowMoving && stock.slowMoving.length > 0 ? (
            <Card>
              <SectionTitle title="Barang lambat terjual" />
              {stock.slowMoving.slice(0, 8).map((item, idx) => (
                <View
                  key={item.id}
                  style={[
                    styles.keyRow,
                    idx < Math.min(stock.slowMoving.length, 8) - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: palette.raised,
                    },
                  ]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.rowTitle, { color: palette.text }]} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={[styles.sub, { color: palette.caption }]}>
                      <Text style={styles.monoCode}>{item.sku}</Text> · Stok {item.stock_qty} unit
                    </Text>
                  </View>
                  <Text style={[styles.sub, { color: palette.textSecondary }]}>Terjual {item.moved_units}</Text>
                </View>
              ))}
            </Card>
          ) : null}

          <Card>
            <SectionTitle title="Ekspor CSV" />
            <View style={styles.wrapRow}>
              <Button label="Ekspor stok" icon={Download} variant="secondary" compact pill loading={exporting === "spareparts"} onPress={() => void handleExport("spareparts", "Logix Stok Sparepart")} />
              <Button label="Ekspor transaksi" icon={Download} variant="secondary" compact pill loading={exporting === "transactions"} onPress={() => void handleExport("transactions", "Logix Transaksi")} />
              <Button label="Ekspor mutasi" icon={Download} variant="secondary" compact pill loading={exporting === "movements"} onPress={() => void handleExport("movements", "Logix Mutasi Stok")} />
              <Button label="Ekspor laba kotor" icon={Download} variant="secondary" compact pill loading={exporting === "profit"} onPress={() => void handleExport("profit", "Logix Laba Kotor")} />
            </View>
          </Card>
        </>
      )}
    </AppShell>
  );
}

export function ProfileScreen() {
  const palette = useThemeColors();
  const keyboardScroll = useKeyboardScroll();
  const { data: session } = authClient.useSession();
  const user = session?.user;

  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [usernameDraft, setUsernameDraft] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [passwordModal, setPasswordModal] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const profileNameRef = useRef<TextInputRef>(null);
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

  function promptAvatarPicker() {
    if (uploadingPhoto) return;
    Alert.alert("Ubah foto profil", "Pilih sumber foto profil Anda.", [
      { text: "Batal", style: "cancel" },
      { text: "Pilih dari galeri", onPress: () => void choosePhoto("gallery") },
      { text: "Ambil foto", onPress: () => void choosePhoto("camera") },
    ]);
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
        Alert.alert("Username diubah", "Masuk kembali menggunakan username baru Anda.", [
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
      Alert.alert("Data belum lengkap", "Isi kata sandi lama, baru, dan konfirmasinya.");
      return;
    }
    if (newPassword.length < 8) {
      Alert.alert("Kata sandi terlalu pendek", "Gunakan minimal 8 karakter.");
      return;
    }
    if (newPassword !== repeatPassword) {
      Alert.alert("Kata sandi tidak cocok", "Ulangi kata sandi baru dengan tepat.");
      return;
    }
    setSavingPassword(true);
    try {
      await logixApi.changePassword({ currentPassword: oldPassword, newPassword });
      setOldPassword("");
      setNewPassword("");
      setRepeatPassword("");
      setPasswordModal(false);
      Alert.alert("Kata sandi diperbarui", "Silakan masuk kembali dengan kata sandi baru.", [
        { text: "Masuk ulang", onPress: () => void clearSession() },
      ]);
    } catch (error) {
      Alert.alert("Gagal mengganti kata sandi", errorMessage(error));
    } finally {
      setSavingPassword(false);
    }
  }

  const avatarUri = resolveMediaUrl(user?.avatarUrl);
  const initial = (user?.name ?? "K").trim().slice(0, 1).toUpperCase() || "K";

  return (
    <AppShell
      screen="profile"
      title="Profil"
      stickyFooter={
        <Button
          label="Simpan profil"
          pill
          fullWidth
          loading={savingProfile}
          onPress={() => void saveProfile()}
        />
      }
    >
      <View style={styles.profileCenter}>
        <TouchableOpacity
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Ubah foto profil"
          disabled={uploadingPhoto}
          onPress={promptAvatarPicker}
          style={styles.avatarAnchor}
        >
          <View style={[styles.profileAvatar, { backgroundColor: palette.isDark ? "#17383A" : palette.primary }]}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.profileAvatarImage} resizeMode="cover" />
            ) : (
              <Text style={styles.profileAvatarInitial}>{initial}</Text>
            )}
          </View>
          <View style={[styles.cameraBadge, { backgroundColor: palette.copper, borderColor: palette.bg }]}>
            {uploadingPhoto ? (
              <ActivityIndicator size="small" color={palette.onCopper} />
            ) : (
              <Camera size={14} color={palette.onCopper} strokeWidth={2.3} />
            )}
          </View>
        </TouchableOpacity>
        <Text style={[styles.profileDisplayName, { color: palette.text }]}>{user?.name ?? "Pengguna"}</Text>
        <Text style={[styles.profileHandle, { color: palette.textSecondary }]}>@{displayUsername(user)}</Text>
      </View>

      <Card style={styles.groupedFieldsCard}>
        <View style={[styles.inlineFieldGroup, { borderBottomColor: palette.raised }]}>
          <Text style={[styles.inlineLabel, { color: palette.caption }]}>Nama</Text>
          <TextInput
            ref={profileNameRef}
            accessibilityLabel="Nama"
            value={name}
            onChangeText={setNameDraft}
            returnKeyType="next"
            submitBehavior="submit"
            onFocus={() => keyboardScroll?.onInputFocus(profileNameRef.current, 64)}
            onBlur={() => keyboardScroll?.onInputBlur(profileNameRef.current)}
            onSubmitEditing={() => profileUsernameRef.current?.focus()}
            style={[styles.inlineValueInput, { color: palette.text }]}
          />
        </View>
        <View style={[styles.inlineFieldGroup, { borderBottomColor: palette.raised }]}>
          <Text style={[styles.inlineLabel, { color: palette.caption }]}>Username</Text>
          <TextInput
            ref={profileUsernameRef}
            accessibilityLabel="Username"
            value={username}
            onChangeText={setUsernameDraft}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            submitBehavior="submit"
            onFocus={() => keyboardScroll?.onInputFocus(profileUsernameRef.current, 64)}
            onBlur={() => keyboardScroll?.onInputBlur(profileUsernameRef.current)}
            onSubmitEditing={() => profilePhoneRef.current?.focus()}
            style={[styles.inlineValueInput, { color: palette.text }]}
          />
        </View>
        <View style={styles.inlineFieldGroupLast}>
          <Text style={[styles.inlineLabel, { color: palette.caption }]}>Nomor HP</Text>
          <TextInput
            ref={profilePhoneRef}
            accessibilityLabel="Nomor HP"
            value={phone}
            onChangeText={setPhoneDraft}
            keyboardType="phone-pad"
            placeholder="08..."
            placeholderTextColor={palette.placeholder}
            returnKeyType="done"
            onFocus={() => keyboardScroll?.onInputFocus(profilePhoneRef.current, 88)}
            onBlur={() => keyboardScroll?.onInputBlur(profilePhoneRef.current)}
            style={[styles.inlineValueInput, { color: palette.text }]}
          />
        </View>
      </Card>

      <Card style={styles.securityCard}>
        <Text style={[styles.groupCaption, { color: palette.textSecondary }]}>Keamanan & akun</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setPasswordModal(true)}
          style={({ pressed }) => [
            styles.secRow,
            { borderBottomColor: palette.raised },
            pressed && { opacity: 0.7 },
          ]}
        >
          <Text style={[styles.secRowText, { color: palette.text }]}>Ganti kata sandi</Text>
          <ChevronRight size={18} color={palette.caption} />
        </Pressable>
        <View style={{ borderBottomWidth: 1, borderBottomColor: palette.raised }}>
          <SignOutButton row />
        </View>
        <DeleteAccountButton row />
      </Card>

      <Modal
        visible={passwordModal}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => {
          Keyboard.dismiss();
          setPasswordModal(false);
        }}
      >
        <ModalKeyboardFrame>
          <View style={[styles.modalCard, { borderColor: palette.borderStrong, backgroundColor: palette.surface }]}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>Ganti kata sandi</Text>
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
              label="Kata sandi baru"
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              autoCapitalize="none"
              placeholder="Minimal 8 karakter"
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
                compact
                onPress={() => {
                  Keyboard.dismiss();
                  setPasswordModal(false);
                }}
              />
              <Button label="Simpan kata sandi" compact pill loading={savingPassword} onPress={() => void savePassword()} />
            </View>
          </View>
        </ModalKeyboardFrame>
      </Modal>
    </AppShell>
  );
}

export function ShopSettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const { highContrast, setHighContrast, themeMode, setThemeMode } = useAccessibility();
  const { data: session } = authClient.useSession();
  const isOwner = session?.user.role === "owner";
  const offline = useOfflineStatus();
  const appUpdate = useAppUpdate();
  const [refreshingCatalog, setRefreshingCatalog] = useState(false);

  async function refreshCatalog() {
    if (refreshingCatalog) return;
    setRefreshingCatalog(true);
    try {
      const res = await logixApi.refreshReferenceCatalog();
      await queryClient.invalidateQueries({ queryKey: ["phone-models"] });
      Alert.alert(
        "Katalog HP diperbarui",
        `Total ${res.totalCatalog} model aktif (${res.addedModels} baru, ${res.updatedModels} diperbarui, ${res.addedCodes} kode baru).`,
      );
    } catch (error) {
      Alert.alert("Gagal memperbarui katalog", errorMessage(error));
    } finally {
      setRefreshingCatalog(false);
    }
  }

  const user = session?.user;
  const avatarUri = resolveMediaUrl(user?.avatarUrl);
  const initial = (user?.name ?? "K").trim().slice(0, 1).toUpperCase() || "K";
  const roleLabel = isOwner ? "Pemilik" : "Teknisi";
  const syncTime = formatTimeOnly(offline.lastSyncedAt);
  const updatePct =
    appUpdate.downloadProgress && appUpdate.downloadProgress.progress >= 0
      ? Math.round(appUpdate.downloadProgress.progress * 100)
      : null;
  const updateTotalBytes = appUpdate.downloadProgress?.totalBytes || appUpdate.latest?.apkSizeBytes || 0;
  const updateSizeLabel = formatFileSize(appUpdate.latest?.apkSizeBytes ?? 0);

  const menuItems = [
    {
      label: "Informasi toko",
      icon: Store,
      bg: palette.isDark ? "rgba(52,211,153,0.12)" : "#E7F4F5",
      fg: palette.isDark ? "#34D399" : "#0E3A3B",
      target: "shop-info",
    },
    {
      label: "Laporan & ekspor",
      icon: FileBarChart2,
      bg: palette.isDark ? "rgba(236,160,75,0.14)" : "#FDF2E5",
      fg: palette.isDark ? "#ECA04B" : "#C7751F",
      target: "reports",
    },
    {
      label: "Jasa servis",
      icon: Wrench,
      bg: palette.isDark ? "rgba(45,212,191,0.12)" : "#E7F4F5",
      fg: palette.isDark ? "#5EEAD4" : "#0E3A3B",
      target: "services",
    },
    {
      label: "Data pelanggan",
      icon: Users,
      bg: palette.isDark ? "rgba(74,222,128,0.12)" : "#ECFDF3",
      fg: palette.isDark ? "#4ADE80" : "#15803D",
      target: "customers",
    },
    ...(isOwner
      ? [
          {
            label: "Akun teknisi",
            icon: UserCog,
            bg: palette.isDark ? "rgba(96,165,250,0.14)" : "#EFF6FF",
            fg: palette.isDark ? "#60A5FA" : "#1D4ED8",
            target: "technicians",
          },
        ]
      : []),
  ];

  const themeChoices: { key: ThemeMode; label: string }[] = [
    { key: "system", label: "Otomatis" },
    { key: "light", label: "Terang" },
    { key: "dark", label: "Gelap" },
  ];
  const reducedMotion = useReducedMotion();
  const [themeTrackWidth, setThemeTrackWidth] = useState(0);
  const activeThemeIndex = Math.max(
    0,
    themeChoices.findIndex((choice) => choice.key === themeMode),
  );
  const themeThumbWidth = themeTrackWidth > 8 ? (themeTrackWidth - 8) / themeChoices.length : 0;
  const [thumbX] = useState(() => new Animated.Value(0));
  const thumbInitializedRef = useRef(false);
  const [contrastAnim] = useState(() => new Animated.Value(highContrast ? 1 : 0));

  useEffect(() => {
    if (themeThumbWidth <= 0) return;
    const targetX = activeThemeIndex * themeThumbWidth;
    if (!thumbInitializedRef.current || reducedMotion) {
      thumbInitializedRef.current = true;
      thumbX.setValue(targetX);
      return;
    }
    const anim = Animated.spring(thumbX, {
      toValue: targetX,
      damping: 22,
      stiffness: 260,
      mass: 0.85,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [activeThemeIndex, reducedMotion, themeThumbWidth, thumbX]);

  useEffect(() => {
    const target = highContrast ? 1 : 0;
    if (reducedMotion) {
      contrastAnim.setValue(target);
      return;
    }
    const anim = Animated.spring(contrastAnim, {
      toValue: target,
      damping: 20,
      stiffness: 280,
      mass: 0.8,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [contrastAnim, highContrast, reducedMotion]);

  const contrastKnobX = contrastAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 18],
  });

  return (
    <AppShell screen="shop-settings" title="Toko">
      <Card style={styles.hubProfileCard}>
        <TouchableOpacity
          activeOpacity={0.8}
          accessibilityRole="button"
          onPress={() => router.push(route("profile"))}
          style={styles.hubProfileRow}
        >
          <View style={[styles.hubAvatar, { backgroundColor: palette.isDark ? "#17383A" : palette.primary }]}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.hubAvatarImg} resizeMode="cover" />
            ) : (
              <Text style={styles.hubAvatarInitial}>{initial}</Text>
            )}
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={[styles.hubName, { color: palette.text }]} numberOfLines={1}>
              {user?.name ?? "Pengguna"}
            </Text>
            <Text style={[styles.sub, { color: palette.textSecondary }]} numberOfLines={1}>
              @{displayUsername(user)}
            </Text>
          </View>
          <Chip label={roleLabel} tone={isOwner ? "success" : "default"} small />
          <ChevronRight size={18} color={palette.caption} />
        </TouchableOpacity>
      </Card>

      {appUpdate.updateAvailable && appUpdate.latest ? (
        <Card
          style={[
            styles.updateCard,
            {
              borderColor: palette.isDark ? "rgba(236,160,75,0.42)" : "rgba(224,137,43,0.42)",
            },
          ]}
        >
          <View style={styles.updateHeader}>
            <View style={[styles.hubIconTile, { backgroundColor: palette.copperSoft }]}>
              <Download size={19} color={palette.copperText} strokeWidth={2.2} />
            </View>
            <View style={styles.updateMeta}>
              <Text style={[styles.updateTitle, { color: palette.text }]}>
                Pembaruan v{appUpdate.latest.version} tersedia
              </Text>
              <Text style={[styles.sub, styles.monoCode, { color: palette.textSecondary }]}>
                Terpasang v{appUpdate.currentVersion}
                {updateSizeLabel ? ` · ${updateSizeLabel}` : ""}
              </Text>
            </View>
          </View>

          {appUpdate.latest.highlights[0] ? (
            <Text style={[styles.updateSummary, { color: palette.textSecondary }]} numberOfLines={2}>
              {appUpdate.latest.highlights[0]}
            </Text>
          ) : null}

          {appUpdate.downloadState === "downloading" ? (
            <View style={styles.updateProgressWrap}>
              <View style={styles.updateProgressHead}>
                <Text style={[styles.updateProgressLabel, { color: palette.text }]}>
                  {updatePct !== null ? `Mengunduh APK · ${updatePct}%` : "Mengunduh APK..."}
                </Text>
                {appUpdate.downloadProgress ? (
                  <Text style={[styles.sub, styles.monoCode, { color: palette.caption }]}>
                    {formatDownloadBytes(appUpdate.downloadProgress.bytesWritten, updateTotalBytes)}
                  </Text>
                ) : null}
              </View>
              <View style={[styles.updateProgressTrack, { backgroundColor: palette.segmentTrack }]}>
                <View
                  style={[
                    styles.updateProgressFill,
                    {
                      width: `${updatePct !== null ? Math.max(4, Math.min(100, updatePct)) : 35}%`,
                      backgroundColor: palette.copper,
                    },
                  ]}
                />
              </View>
            </View>
          ) : null}

          {appUpdate.downloadState === "needs_permission" ? (
            <Text style={[styles.updateHint, { color: palette.warning }]}>
              Aktifkan izin pasang aplikasi untuk Logix di pengaturan Android agar pembaruan bisa dipasang.
            </Text>
          ) : null}

          {appUpdate.downloadState === "ready" ? (
            <Text style={[styles.updateHint, { color: palette.success }]}>
              File APK sudah terunduh dan siap dipasang.
            </Text>
          ) : null}

          {appUpdate.downloadState === "error" && appUpdate.downloadError ? (
            <Text style={[styles.updateHint, { color: palette.danger }]}>{appUpdate.downloadError}</Text>
          ) : null}

          <View style={styles.updateActions}>
            {appUpdate.downloadState === "downloading" ? (
              <Button label="Batalkan unduhan" variant="ghost" compact onPress={appUpdate.cancelDownload} />
            ) : appUpdate.downloadState === "needs_permission" ? (
              <>
                <Button label="Detail" variant="ghost" compact onPress={appUpdate.openModal} />
                <Button
                  label="Buka pengaturan izin"
                  icon={ShieldAlert}
                  compact
                  pill
                  onPress={() => void appUpdate.openPermissionSettings()}
                />
              </>
            ) : (
              <>
                {appUpdate.downloadState === "error" ? (
                  <Button
                    label="Lewat browser"
                    icon={ExternalLink}
                    variant="ghost"
                    compact
                    onPress={() => void appUpdate.openInBrowser()}
                  />
                ) : (
                  <Button label="Detail" variant="ghost" compact onPress={appUpdate.openModal} />
                )}
                <Button
                  label={
                    appUpdate.downloadState === "ready"
                      ? "Pasang sekarang"
                      : appUpdate.downloadState === "error"
                        ? "Coba unduh lagi"
                        : "Unduh & pasang"
                  }
                  icon={Download}
                  compact
                  pill
                  onPress={() => void appUpdate.startDownloadAndInstall()}
                />
              </>
            )}
          </View>
        </Card>
      ) : null}

      <Card style={styles.menuGroupCard}>
        {menuItems.map((item, idx) => {
          const Icon = item.icon;
          return (
            <TouchableOpacity
              key={item.target}
              activeOpacity={0.78}
              accessibilityRole="button"
              onPress={() => router.push(route(item.target))}
              style={[
                styles.hubMenuRow,
                idx < menuItems.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
              ]}
            >
              <View style={[styles.hubIconTile, { backgroundColor: item.bg }]}>
                <Icon size={19} color={item.fg} strokeWidth={2} />
              </View>
              <Text style={[styles.hubMenuText, { color: palette.text }]}>{item.label}</Text>
              <ChevronRight size={18} color={palette.caption} />
            </TouchableOpacity>
          );
        })}
      </Card>

      <Card style={styles.syncCard}>
        <Text style={[styles.groupCaption, { color: palette.text }]}>Tampilan</Text>

        <View
          accessibilityRole="tablist"
          onLayout={(event) => {
            const nextW = Math.round(event.nativeEvent.layout.width);
            if (nextW > 0 && nextW !== themeTrackWidth) setThemeTrackWidth(nextW);
          }}
          style={[styles.themeTrack, { backgroundColor: palette.segmentTrack }]}
        >
          {themeThumbWidth > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.themeThumb,
                {
                  width: themeThumbWidth,
                  backgroundColor: palette.primary,
                  transform: [{ translateX: thumbX }],
                },
              ]}
            />
          ) : null}
          {themeChoices.map((choice) => {
            const active = themeMode === choice.key;
            return (
              <Pressable
                key={choice.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={(event) => {
                  const { pageX, pageY } = event.nativeEvent;
                  setThemeMode(
                    choice.key,
                    Number.isFinite(pageX) && Number.isFinite(pageY) ? { x: pageX, y: pageY } : undefined,
                  );
                }}
                style={[
                  styles.themeSeg,
                  active && themeThumbWidth === 0 && { backgroundColor: palette.primary },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.themeSegText,
                    {
                      color: active ? palette.onPrimary : palette.textSecondary,
                      fontFamily: active ? fonts.bold : fonts.semibold,
                      fontWeight: active ? "700" : "600",
                    },
                  ]}
                >
                  {choice.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: highContrast }}
          onPress={() => setHighContrast(!highContrast)}
          style={({ pressed }) => [styles.syncSwitchRow, pressed && { opacity: 0.75 }]}
        >
          <Text style={[styles.syncText, { color: palette.text }]}>Mode kontras tinggi</Text>
          <View style={[styles.toggle, { backgroundColor: highContrast ? palette.primary : palette.borderStrong }]}>
            <Animated.View
              style={[
                styles.toggleKnob,
                {
                  backgroundColor: "#FFFFFF",
                  transform: [{ translateX: contrastKnobX }],
                },
              ]}
            />
          </View>
        </Pressable>
      </Card>

      <Card style={styles.syncCard}>
        <Text style={[styles.groupCaption, { color: palette.textSecondary }]}>Sinkronisasi & data</Text>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(route("offline-queue"))}
          style={({ pressed }) => [
            styles.syncRow,
            { borderBottomColor: palette.raised },
            pressed && { opacity: 0.7 },
          ]}
        >
          <View style={styles.syncLeft}>
            <View
              style={[
                styles.syncDot,
                { backgroundColor: offline.isOnline ? palette.success : palette.warning },
              ]}
            />
            <Text style={[styles.syncText, { color: palette.text }]}>
              {offline.isOnline
                ? syncTime
                  ? `Koneksi aktif · ${syncTime}`
                  : "Koneksi aktif"
                : "Sedang offline"}
              {offline.queue.length > 0 ? ` (${offline.queue.length} antrean)` : ""}
            </Text>
          </View>
          <ChevronRight size={18} color={palette.caption} />
        </Pressable>

        <TouchableOpacity
          activeOpacity={0.78}
          accessibilityRole="button"
          disabled={refreshingCatalog}
          onPress={() => void refreshCatalog()}
          style={[styles.syncRow, { borderBottomColor: palette.raised }]}
        >
          <Text style={[styles.syncText, { color: palette.text }]}>Perbarui katalog HP</Text>
          {refreshingCatalog ? (
            <ActivityIndicator size="small" color={palette.primary} />
          ) : (
            <ChevronRight size={18} color={palette.caption} />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.78}
          accessibilityRole="button"
          disabled={appUpdate.checking}
          onPress={() => {
            if (appUpdate.updateAvailable && appUpdate.latest) {
              appUpdate.openModal();
              return;
            }
            void appUpdate.checkForUpdate({ silent: false });
          }}
          style={styles.syncSwitchRow}
        >
          <View style={styles.versionInfoCol}>
            <Text style={[styles.syncText, { color: palette.text }]}>Pembaruan aplikasi</Text>
            <Text
              style={[
                styles.sub,
                {
                  color: appUpdate.updateAvailable
                    ? palette.copperText
                    : appUpdate.checkError
                      ? palette.danger
                      : palette.caption,
                },
              ]}
            >
              {appUpdate.updateAvailable && appUpdate.latest
                ? `Tersedia v${appUpdate.latest.version} (saat ini v${appUpdate.currentVersion})`
                : appUpdate.checkError
                  ? appUpdate.checkError
                  : appUpdate.checkedAt
                    ? `Versi v${appUpdate.currentVersion} · Sudah terbaru`
                    : `Versi v${appUpdate.currentVersion} · Ketuk untuk cek`}
            </Text>
          </View>
          {appUpdate.checking ? (
            <ActivityIndicator size="small" color={palette.primary} />
          ) : (
            <RefreshCw size={17} color={appUpdate.updateAvailable ? palette.copperText : palette.caption} />
          )}
        </TouchableOpacity>
      </Card>
    </AppShell>
  );
}

export function ShopInfoScreen() {
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const { data: session } = authClient.useSession();
  const isOwner = session?.user.role === "owner";
  const settingsQuery = useShopSettings();

  const [shopNameDraft, setShopNameDraft] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [addressDraft, setAddressDraft] = useState<string | null>(null);
  const [footerDraft, setFooterDraft] = useState<string | null>(null);
  const [lowStockDraft, setLowStockDraft] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const reducedMotion = useReducedMotion();

  const shopName = shopNameDraft ?? settingsQuery.data?.shop_name ?? session?.user.name ?? "";
  const phone = phoneDraft ?? settingsQuery.data?.shop_phone ?? "";
  const address = addressDraft ?? settingsQuery.data?.shop_address ?? "";
  const footer = footerDraft ?? settingsQuery.data?.receipt_footer ?? "";
  const lowStockReminder = lowStockDraft ?? Boolean(settingsQuery.data?.low_stock_reminder ?? true);
  const [reminderAnim] = useState(() => new Animated.Value(lowStockReminder ? 1 : 0));

  useEffect(() => {
    const target = lowStockReminder ? 1 : 0;
    if (reducedMotion) {
      reminderAnim.setValue(target);
      return;
    }
    const anim = Animated.spring(reminderAnim, {
      toValue: target,
      damping: 20,
      stiffness: 280,
      mass: 0.8,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [lowStockReminder, reducedMotion, reminderAnim]);

  const reminderKnobX = reminderAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 18],
  });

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
      Alert.alert("Informasi toko tersimpan", "Identitas toko berhasil diperbarui.");
    } catch (error) {
      Alert.alert("Gagal menyimpan informasi toko", errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      screen="shop-info"
      title="Informasi toko"
      refreshing={settingsQuery.isRefetching}
      onRefresh={() => void settingsQuery.refetch()}
      stickyFooter={
        isOwner ? (
          <Button label="Simpan informasi toko" pill fullWidth loading={saving} onPress={() => void saveSettings()} />
        ) : undefined
      }
    >
      <Card>
        <Field label="Nama toko" value={shopName} onChangeText={setShopNameDraft} editable={isOwner} />
        <Field
          label="Nomor HP toko"
          value={phone}
          onChangeText={setPhoneDraft}
          keyboardType="phone-pad"
          editable={isOwner}
          placeholder="08..."
        />
        <Field
          label="Alamat toko"
          value={address}
          onChangeText={setAddressDraft}
          editable={isOwner}
          placeholder="Alamat toko pada struk"
        />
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
          style={styles.syncSwitchRow}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.toggleTitle, { color: palette.text }]}>Peringatan stok minim</Text>
            <Text style={[styles.sub, { color: palette.caption }]}>Tampilkan pengingat stok habis dan menipis</Text>
          </View>
          <View style={[styles.toggle, { backgroundColor: lowStockReminder ? palette.primary : palette.borderStrong }]}>
            <Animated.View
              style={[
                styles.toggleKnob,
                {
                  backgroundColor: "#FFFFFF",
                  transform: [{ translateX: reminderKnobX }],
                },
              ]}
            />
          </View>
        </Pressable>

        {!isOwner ? (
          <BodyText muted style={{ fontSize: 13 }}>
            Hanya pemilik toko yang dapat mengubah informasi toko.
          </BodyText>
        ) : null}
      </Card>
    </AppShell>
  );
}

export function TechniciansScreen() {
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const { data: session } = authClient.useSession();
  const isOwner = session?.user.role === "owner";
  const techniciansQuery = useTechnicians(isOwner);

  const [techModal, setTechModal] = useState(false);
  const [techName, setTechName] = useState("");
  const [techUsername, setTechUsername] = useState("");
  const [techPhone, setTechPhone] = useState("");
  const [techPassword, setTechPassword] = useState("");
  const [savingTech, setSavingTech] = useState(false);
  const techUsernameRef = useRef<TextInputRef>(null);
  const techPhoneRef = useRef<TextInputRef>(null);
  const techPasswordRef = useRef<TextInputRef>(null);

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
      Alert.alert("Teknisi ditambahkan", "Akun teknisi baru siap digunakan.");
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
      screen="technicians"
      title="Akun teknisi"
      headerRight={
        isOwner ? <Button label="Tambah" icon={Plus} compact pill onPress={() => setTechModal(true)} /> : undefined
      }
      refreshing={techniciansQuery.isRefetching}
      onRefresh={() => {
        if (isOwner) void techniciansQuery.refetch();
      }}
    >
      {!isOwner ? (
        <StateView kind="empty" title="Khusus pemilik toko" message="Pengelolaan akun teknisi hanya tersedia untuk pemilik." />
      ) : techniciansQuery.isLoading ? (
        <StateView kind="loading" title="Memuat daftar akun" />
      ) : techniciansQuery.isError ? (
        <StateView
          kind="error"
          title="Gagal memuat akun teknisi"
          message={errorMessage(techniciansQuery.error)}
          actionLabel="Coba lagi"
          onAction={() => void techniciansQuery.refetch()}
        />
      ) : (
        <Card>
          <SectionTitle title={`${technicians.length} akun terdaftar`} />
          {technicians.map((item, idx) => (
            <View
              key={item.id}
              style={[
                styles.technician,
                idx < technicians.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
              ]}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.rowTitle, { color: palette.text }]}>{item.name}</Text>
                <Text style={[styles.sub, { color: palette.caption }]}>
                  @{item.username || item.email.split("@")[0]}
                  {item.role === "owner" ? "" : " · Teknisi"}
                </Text>
              </View>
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
          ))}
        </Card>
      )}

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
          <View style={[styles.modalCard, { borderColor: palette.borderStrong, backgroundColor: palette.surface }]}>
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
              label="Username"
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
              label="Kata sandi awal"
              value={techPassword}
              onChangeText={setTechPassword}
              secureTextEntry
              autoCapitalize="none"
              placeholder="Minimal 8 karakter"
              returnKeyType="done"
              keyboardScrollOffset={88}
              onSubmitEditing={() => void addTechnician()}
            />
            <View style={styles.profileActions}>
              <Button
                label="Batal"
                variant="ghost"
                compact
                onPress={() => {
                  Keyboard.dismiss();
                  setTechModal(false);
                }}
              />
              <Button label="Buat akun" compact pill loading={savingTech} onPress={() => void addTechnician()} />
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
  sub: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, fontVariant: ["tabular-nums"] },
  keyRow: {
    minHeight: 50,
    paddingVertical: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  rowTitle: { fontFamily: fonts.bold, fontSize: 14, fontWeight: "700" },
  profileCenter: {
    alignItems: "center",
    gap: 4,
    paddingVertical: 8,
  },
  avatarAnchor: {
    position: "relative",
    marginBottom: 4,
  },
  profileAvatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  profileAvatarImage: { width: 84, height: 84 },
  profileAvatarInitial: { fontFamily: fonts.semibold, color: "#FFFFFF", fontSize: 32, fontWeight: "600" },
  cameraBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2.5,
    alignItems: "center",
    justifyContent: "center",
  },
  profileDisplayName: { fontFamily: fonts.bold, fontSize: 20, fontWeight: "700" },
  profileHandle: { fontFamily: fonts.medium, fontSize: 13, fontWeight: "500" },
  groupedFieldsCard: {
    paddingVertical: 6,
    gap: 0,
  },
  inlineFieldGroup: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 2,
  },
  inlineFieldGroupLast: {
    paddingVertical: 10,
    gap: 2,
  },
  inlineLabel: { fontFamily: fonts.medium, fontSize: 12, fontWeight: "500" },
  inlineValueInput: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    fontWeight: "600",
    paddingVertical: 4,
  },
  securityCard: {
    paddingVertical: 12,
    gap: 2,
  },
  groupCaption: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 4,
  },
  secRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
  },
  secRowText: { fontFamily: fonts.semibold, fontSize: 15, fontWeight: "600" },
  hubProfileCard: {
    paddingVertical: 12,
  },
  hubProfileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  hubAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  hubAvatarImg: { width: 46, height: 46 },
  hubAvatarInitial: { fontFamily: fonts.semibold, color: "#FFFFFF", fontSize: 18, fontWeight: "600" },
  hubName: { fontFamily: fonts.bold, fontSize: 16, fontWeight: "700" },
  menuGroupCard: {
    paddingVertical: 6,
    gap: 0,
  },
  hubMenuRow: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  hubIconTile: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  hubMenuText: { fontFamily: fonts.semibold, flex: 1, fontSize: 15, fontWeight: "600" },
  syncCard: {
    paddingVertical: 14,
    gap: 8,
  },
  themeTrack: {
    position: "relative",
    flexDirection: "row",
    padding: 4,
    borderRadius: radius.pill,
  },
  themeThumb: {
    position: "absolute",
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: radius.pill,
  },
  themeSeg: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  themeSegText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    includeFontPadding: false,
  },
  monoCode: {
    fontFamily: fonts.mono,
    fontWeight: "500",
  },
  syncRow: {
    minHeight: 48,
    borderBottomWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  syncSwitchRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  syncLeft: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
  syncDot: { width: 8, height: 8, borderRadius: 4 },
  syncText: { fontFamily: fonts.semibold, fontSize: 15, fontWeight: "600" },
  versionInfoCol: { flex: 1, minWidth: 0, gap: 2, paddingVertical: 6 },
  updateCard: { gap: space[3] },
  updateHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  updateMeta: { flex: 1, minWidth: 0, gap: 2 },
  updateTitle: { fontFamily: fonts.bold, fontSize: 15, fontWeight: "700" },
  updateSummary: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  updateProgressWrap: { gap: 6 },
  updateProgressHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  updateProgressLabel: { fontFamily: fonts.semibold, fontSize: 13, fontWeight: "600", fontVariant: ["tabular-nums"] },
  updateProgressTrack: { height: 7, borderRadius: 99, overflow: "hidden" },
  updateProgressFill: { height: "100%", borderRadius: 99 },
  updateHint: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 18 },
  updateActions: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", flexWrap: "wrap", gap: 8 },
  toggleTitle: { fontFamily: fonts.semibold, fontSize: 14, fontWeight: "600" },
  toggle: { width: 44, height: 26, borderRadius: 13, padding: 3, justifyContent: "center" },
  toggleKnob: { width: 20, height: 20, borderRadius: 10 },
  technician: {
    minHeight: 62,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  profileActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8, marginTop: 4 },
  modalCard: { padding: space[5], gap: space[3], borderRadius: radius.sheet, borderWidth: 1 },
  modalTitle: { fontFamily: fonts.bold, fontSize: 18, fontWeight: "700" },
});

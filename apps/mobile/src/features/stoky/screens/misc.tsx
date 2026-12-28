import { useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { Camera, Check, ImagePlus, Plus } from "lucide-react-native";
import { AppShell } from "@/components/stoky/app-shell";
import { BodyText, Button, Callout, Card, Chip, Divider, Field, SectionTitle, StatCard } from "@/components/stoky/ui";
import { EntryModal } from "@/features/stoky/shared";
import { rupiah, weekSales } from "@/features/stoky/mock-data";
import { colors } from "@/theme/tokens";

const route = (screen: string) => ({ pathname: "/[screen]" as const, params: { screen } });

export function ReportsScreen() {
  const [period, setPeriod] = useState("7 hari");
  const max = Math.max(...weekSales.map((item) => item.total));
  return <AppShell screen="reports" eyebrow="Laporan toko" title="Laporan" description="Ringkasan penjualan, margin, dan pemakaian sparepart.">
    <View style={styles.stats}><StatCard label="Penjualan" value="Rp 12,8 jt" note={period} /><StatCard label="Laba kotor" value="Rp 5,4 jt" note="Margin rata-rata 42%" tone="success" /></View>
    <Card><SectionTitle title="Periode laporan" />{["7 hari", "30 hari", "Bulan ini"].map((item) => <Chip key={item} label={item} selected={period === item} onPress={() => setPeriod(item)} small />)}<View style={styles.chart}>{weekSales.map((item) => <View key={item.day} style={styles.barColumn}><View style={styles.barTrack}><View style={[styles.bar, { height: `${Math.max(10, item.total / max * 100)}%` }]} /></View><Text style={styles.chartLabel}>{item.day}</Text></View>)}</View><Text style={styles.sub}>Penjualan di semua hari menggunakan data contoh.</Text></Card>
    <Card><SectionTitle title="Komposisi pendapatan" /><View style={styles.composition}><View style={[styles.compositionFill, { flex: 64, backgroundColor: colors.primary }]} /><View style={[styles.compositionFill, { flex: 28, backgroundColor: colors.purple }]} /><View style={[styles.compositionFill, { flex: 8, backgroundColor: colors.success }]} /></View><View style={styles.legend}><Text style={styles.legendText}>Jasa servis 64%</Text><Text style={styles.legendText}>Sparepart 28%</Text><Text style={styles.legendText}>Lainnya 8%</Text></View></Card>
    <Card><SectionTitle title="Sparepart terlaris" /><View style={styles.keyRow}><Text style={styles.rowTitle}>LCD Redmi Note 10</Text><Text style={styles.rowTitle}>12 unit</Text></View><View style={styles.keyRow}><Text style={styles.rowTitle}>Flex charger Samsung A12</Text><Text style={styles.rowTitle}>8 unit</Text></View><View style={styles.keyRow}><Text style={styles.rowTitle}>Baterai Samsung A12</Text><Text style={styles.rowTitle}>6 unit</Text></View></Card>
    <Button label="Ekspor laporan CSV" variant="secondary" onPress={() => Alert.alert("Laporan siap", "Ekspor file aktif setelah API terhubung.")} />
  </AppShell>;
}

export function ProfileScreen() {
  const router = useRouter();
  const [name, setName] = useState("Ayu Pratama");
  const [email, setEmail] = useState("ayu@servisprima.id");
  const [phone, setPhone] = useState("0812 7788 2201");
  const [photo, setPhoto] = useState("");
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  async function choosePhoto(source: "camera" | "gallery") {
    if (source === "camera") {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) { Alert.alert("Izin kamera belum diberikan", "Aktifkan izin kamera untuk mengambil foto profil."); return; }
    }
    const result = source === "camera"
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.85 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.85 });
    if (!result.canceled) setPhoto(result.assets[0]?.uri ?? "");
  }
  function savePassword() {
    if (!oldPassword || !newPassword || !repeatPassword) { Alert.alert("Data belum lengkap", "Isi kata sandi lama, kata sandi baru, dan ulangannya."); return; }
    if (newPassword.length < 8) { Alert.alert("Kata sandi terlalu pendek", "Gunakan sedikitnya 8 karakter."); return; }
    if (newPassword !== repeatPassword) { Alert.alert("Kata sandi tidak sama", "Periksa kembali kolom ulangi kata sandi."); return; }
    setOldPassword(""); setNewPassword(""); setRepeatPassword(""); setPasswordOpen(false);
    Alert.alert("Kata sandi diperbarui", "Perubahan tersimpan pada sesi prototipe ini.");
  }
  return <AppShell screen="profile" eyebrow="Akun toko" title="Profil pemilik" description="Perbarui nama dan kontak yang tampil pada akun.">
    <Card><View style={styles.profileHead}><View style={styles.avatar}>{photo ? <Image source={{ uri: photo }} style={styles.avatarImage} /> : <Text style={styles.avatarText}>{name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</Text>}</View><View style={{ flex: 1 }}><Text style={styles.profileName}>{name}</Text><Text style={styles.sub}>Pemilik · aktif</Text></View><Chip label="PEMILIK" tone="success" small /></View><Field label="Nama" value={name} onChangeText={setName} /><Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" /><Field label="Nomor HP" value={phone} onChangeText={setPhone} keyboardType="phone-pad" /><View style={styles.profileActions}><Button label="Ambil foto" icon={Camera} variant="secondary" onPress={() => void choosePhoto("camera")} /><Button label="Pilih dari galeri" icon={ImagePlus} variant="secondary" onPress={() => void choosePhoto("gallery")} /></View><Button label="Simpan profil" icon={Check} onPress={() => Alert.alert("Profil diperbarui", "Perubahan disimpan pada sesi prototipe ini.")} /></Card>
    <Card><SectionTitle title="Keamanan akun" /><BodyText muted>Perbarui kata sandi akun. Kata sandi baru minimal 8 karakter.</BodyText>{passwordOpen ? <><Field label="Kata sandi lama" value={oldPassword} onChangeText={setOldPassword} secureTextEntry autoCapitalize="none" /><Field label="Kata sandi baru" value={newPassword} onChangeText={setNewPassword} secureTextEntry autoCapitalize="none" /><Field label="Ulangi kata sandi baru" value={repeatPassword} onChangeText={setRepeatPassword} secureTextEntry autoCapitalize="none" /><View style={styles.profileActions}><Button label="Batal" variant="ghost" onPress={() => setPasswordOpen(false)} /><Button label="Simpan kata sandi" onPress={savePassword} /></View></> : <Button label="Ganti kata sandi" variant="secondary" onPress={() => setPasswordOpen(true)} />}<Button label="Kembali ke beranda" variant="ghost" onPress={() => router.push(route("dashboard"))} /></Card>
  </AppShell>;
}

export function ShopSettingsScreen() {
  const [storeName, setStoreName] = useState("Servis Prima");
  const [phone, setPhone] = useState("021 7788 2201");
  const [address, setAddress] = useState("Jl. Melati Raya No. 18, Jakarta Selatan");
  const [footer, setFooter] = useState("Terima kasih telah mempercayakan perangkat Anda kepada kami.");
  const [lowStock, setLowStock] = useState(true);
  const [highContrast, setHighContrast] = useState(false);
  const [technicians, setTechnicians] = useState([{ name: "Ayu Pratama", email: "ayu@servisprima.id", role: "Pemilik", active: true }, { name: "Bagas Prakoso", email: "bagas@servisprima.id", role: "Teknisi", active: true }]);
  const [showTech, setShowTech] = useState(false);
  return <AppShell screen="shop-settings" eyebrow="Pengaturan" title="Pengaturan toko" description="Informasi toko, preferensi tampilan, dan akun teknisi.">
    <Card><View style={styles.sectionHeading}><SectionTitle title="Informasi toko" /><Chip label="STOKY HUD" selected small /></View><View style={styles.fields}><Field label="Nama toko" value={storeName} onChangeText={setStoreName} /><Field label="Nomor HP toko" value={phone} onChangeText={setPhone} keyboardType="phone-pad" /></View><Field label="Alamat" value={address} onChangeText={setAddress} /><Field label="Footer struk" value={footer} onChangeText={setFooter} multiline />
      <Pressable onPress={() => setLowStock((value) => !value)} style={styles.toggleRow}><View style={{ flex: 1 }}><Text style={styles.toggleTitle}>Peringatan stok minim</Text><Text style={styles.sub}>Tampilkan barang di bawah batas pada beranda</Text></View><View style={[styles.toggle, lowStock && styles.toggleActive]}><View style={[styles.toggleKnob, lowStock && styles.knobActive]} /></View></Pressable>
      <Pressable onPress={() => setHighContrast((value) => !value)} style={styles.toggleRow}><View style={{ flex: 1 }}><Text style={styles.toggleTitle}>Kontras tinggi</Text><Text style={styles.sub}>Teks lebih terang, glow dikurangi</Text></View><View style={[styles.toggle, highContrast && styles.toggleActive]}><View style={[styles.toggleKnob, highContrast && styles.knobActive]} /></View></Pressable>
      <Button label="Simpan pengaturan" onPress={() => Alert.alert("Pengaturan tersimpan", "Preferensi toko diperbarui pada sesi ini.")} />
    </Card>
    <Card><SectionTitle title="Akun teknisi" action="Tambah teknisi" onAction={() => setShowTech(true)} /><BodyText muted>Tambahkan atau nonaktifkan akses staf toko.</BodyText>{technicians.map((item) => <View key={item.email} style={styles.technician}><View style={styles.techAvatar}><Text style={styles.techInitial}>{item.name.split(" ").map((part) => part[0]).join("")}</Text></View><View style={{ flex: 1 }}><Text style={styles.rowTitle}>{item.name}</Text><Text style={styles.sub}>{item.email}</Text></View><View style={{ alignItems: "flex-end", gap: 4 }}><Text style={styles.sub}>{item.role}</Text><Pressable onPress={() => setTechnicians((current) => current.map((tech) => tech.email === item.email ? { ...tech, active: !tech.active } : tech))}><Chip label={item.active ? "AKTIF" : "NONAKTIF"} tone={item.active ? "success" : "warning"} small /></Pressable></View></View>)}<Button label="+ Tambah teknisi" icon={Plus} variant="secondary" onPress={() => setShowTech(true)} /></Card>
    <Card><SectionTitle title="Sinkronisasi & data" /><Callout title="Data master tersinkron hari ini, 09:14 WIB" message="Salinan lokal tersedia untuk akses cepat. Data utama disimpan di Cloudflare." tone="success" /><View style={styles.keyRow}><Text style={styles.rowTitle}>Cache katalog HP</Text><Text style={styles.linkText}>Terbaru</Text></View><Divider /><View style={styles.keyRow}><Text style={styles.rowTitle}>Antrean transaksi</Text><Text style={styles.linkText}>1 menunggu →</Text></View><Divider /><View style={styles.keyRow}><Text style={styles.rowTitle}>Arsip data</Text><Text style={styles.linkText}>Ekspor CSV →</Text></View></Card>
    <EntryModal visible={showTech} title="Tambah teknisi" label="Nama teknisi" placeholder="Nama" onClose={() => setShowTech(false)} onSave={(name) => { setTechnicians((current) => [...current, { name, email: `${name.toLowerCase().replaceAll(" ", ".")}@servisprima.id`, role: "Teknisi", active: true }]); setShowTech(false); }} />
  </AppShell>;
}

const styles = StyleSheet.create({
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  chart: { height: 190, flexDirection: "row", gap: 10, alignItems: "flex-end", paddingTop: 10 },
  barColumn: { flex: 1, alignItems: "center", gap: 6, height: "100%", justifyContent: "flex-end" },
  barTrack: { flex: 1, width: "100%", maxWidth: 34, justifyContent: "flex-end", borderBottomWidth: 1, borderBottomColor: colors.border },
  bar: { minHeight: 12, width: "100%", borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: colors.primary },
  chartLabel: { color: colors.textMuted, fontFamily: "monospace", fontSize: 8 },
  sub: { color: colors.textMuted, fontSize: 10, lineHeight: 15 },
  composition: { height: 11, borderRadius: 8, overflow: "hidden", flexDirection: "row", gap: 2 },
  compositionFill: { height: "100%" },
  legend: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 7 },
  legendText: { color: colors.textSecondary, fontSize: 10 },
  keyRow: { minHeight: 42, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  rowTitle: { color: colors.text, fontSize: 12, fontWeight: "700" },
  profileHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 54, height: 54, borderRadius: 27, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" },
  avatarImage: { width: 52, height: 52, borderRadius: 26 },
  avatarText: { color: colors.primary, fontWeight: "800", fontSize: 15 },
  profileActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  profileName: { color: colors.text, fontSize: 16, fontWeight: "800" },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  fields: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  toggleRow: { minHeight: 55, flexDirection: "row", alignItems: "center", gap: 12, borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
  toggleTitle: { color: colors.text, fontSize: 12, fontWeight: "700" },
  toggle: { width: 38, height: 22, borderRadius: 11, padding: 3, backgroundColor: colors.border, justifyContent: "center" },
  toggleActive: { backgroundColor: `${colors.primary}55` },
  toggleKnob: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.textMuted },
  knobActive: { backgroundColor: colors.primary, alignSelf: "flex-end" },
  technician: { minHeight: 58, flexDirection: "row", alignItems: "center", gap: 9, borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
  techAvatar: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" },
  techInitial: { color: colors.primary, fontSize: 9, fontWeight: "800" },
  linkText: { color: colors.primary, fontSize: 10, fontWeight: "700" },
});

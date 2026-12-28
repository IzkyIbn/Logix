import { useMemo, useState } from "react";
import { Alert, Image, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { Camera, Check, Plus, Search, Smartphone } from "lucide-react-native";
import { AppShell } from "@/components/stoky/app-shell";
import { BodyText, Button, Callout, Card, Chip, Divider, Field, SectionTitle } from "@/components/stoky/ui";
import { Dropdown, ModelCard } from "@/features/stoky/shared";
import { phoneBrands, phoneModels, rupiah, serviceItems } from "@/features/stoky/mock-data";
import { colors, radius, space } from "@/theme/tokens";

const route = (screen: string) => ({ pathname: "/[screen]" as const, params: { screen } });

export function PhoneModelsScreen({ initialQuery = "" }: { initialQuery?: string }) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [brand, setBrand] = useState("Semua merek");
  const models = useMemo(() => phoneModels.filter((item) => (!query || `${item.brand} ${item.name} ${item.code}`.toLowerCase().includes(query.toLowerCase())) && (brand === "Semua merek" || item.brand === brand)), [brand, query]);
  return <AppShell screen="phone-models" eyebrow="Katalog perangkat" title="Tipe HP" description="Katalog merek, model, dan kode perangkat untuk proses servis dan pindai.">
    <View style={styles.summary}><Card style={{ flex: 1 }}><Text style={styles.miniLabel}>MODEL TERDAFTAR</Text><Text style={styles.summaryValue}>{phoneModels.length}</Text><Text style={styles.sub}>Katalog lokal contoh</Text></Card><Card style={{ flex: 1 }}><Text style={styles.miniLabel}>MEREK</Text><Text style={styles.summaryValue}>{new Set(phoneModels.map((item) => item.brand)).size}</Text><Text style={styles.sub}>HP populer Indonesia</Text></Card></View>
    <Card><View style={styles.search}><Search size={16} color={colors.textMuted} /><Field label="Cari model atau kode" value={query} onChangeText={setQuery} placeholder="Contoh: Y12, M2101K7AG" /></View><Dropdown label="Merek" value={brand} options={["Semua merek", ...phoneBrands]} onSelect={setBrand} /><Button label="Tambah tipe HP" icon={Plus} onPress={() => router.push(route("phone-model-form"))} /><Divider /><BodyText muted>{models.length} model ditampilkan</BodyText>{models.map((model) => <ModelCard key={model.id} model={model} onPress={() => router.push({ ...route("phone-model-form"), params: { screen: "phone-model-form", model: model.id } })} action={<Text style={styles.openArrow}>›</Text>} />)}</Card>
    <Card><SectionTitle title="Aksi cepat" /><Button label="Buka katalog referensi foto" variant="secondary" onPress={() => router.push(route("reference-catalog"))} /></Card>
  </AppShell>;
}

export function PhoneModelFormScreen({ modelId }: { modelId?: string }) {
  const router = useRouter();
  const existing = phoneModels.find((item) => item.id === modelId);
  const [brand, setBrand] = useState(existing?.brand ?? "Vivo");
  const [name, setName] = useState(existing?.name ?? "Y12");
  const [code, setCode] = useState(existing?.code ?? "1904");
  const [year, setYear] = useState(String(existing?.year ?? 2019));
  const [variants, setVariants] = useState(existing?.variants?.join(", ") ?? "");
  const [note, setNote] = useState(existing?.note ?? (existing ? `${existing.cameras}.` : "Model HP populer di Indonesia."));
  const [step, setStep] = useState(1);
  const [photo, setPhoto] = useState("");
  const [lenses, setLenses] = useState("3 lensa");
  const [moduleShape, setModuleShape] = useState("Persegi panjang");
  const [modulePosition, setModulePosition] = useState("Pojok kiri atas");
  const [flashPosition, setFlashPosition] = useState("Di samping modul");
  const [fingerprint, setFingerprint] = useState("Tidak ada di punggung");
  const candidates = useMemo(() => phoneModels.filter((item) => item.brand === brand && (!name.trim() || `${item.name} ${item.code}`.toLowerCase().includes(name.toLowerCase()))).slice(0, 6), [brand, name]);
  async function pickPhoto(source: "gallery" | "camera") {
    const result = source === "gallery"
      ? await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [4, 5], quality: 0.85 })
      : await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [4, 5], quality: 0.85 });
    if (!result.canceled) setPhoto(result.assets[0]?.uri ?? "Foto dipilih");
  }
  const save = () => {
    if (!brand || !name.trim() || !code.trim()) { Alert.alert("Data belum lengkap", "Pilih merek, isi nama model, dan kode model."); return; }
    const duplicate = phoneModels.find((item) => item.code.toLowerCase() === code.trim().toLowerCase() && item.id !== existing?.id);
    if (duplicate) { Alert.alert("Kode model sudah terdaftar", `Kode ini terhubung dengan ${duplicate.brand} ${duplicate.name}.`); return; }
    const modelData = { id: existing?.id ?? `local-${Date.now()}`, brand, name: name.trim(), year: Number(year) || new Date().getFullYear(), code: code.trim(), variants: variants.split(",").map((value) => value.trim()).filter(Boolean), note: note.trim(), photoUri: photo || existing?.photoUri, cameras: `${lenses} · modul ${moduleShape.toLowerCase()} · ${modulePosition.toLowerCase()} · flash ${flashPosition.toLowerCase()} · sidik jari ${fingerprint.toLowerCase()}` };
    if (existing) Object.assign(existing, modelData); else phoneModels.unshift(modelData);
    Alert.alert("Tipe HP tersimpan", `${brand} ${name} ditambahkan ke katalog.`, [{ text: "Lihat katalog", onPress: () => router.push(route("phone-models")) }]);
  };
  return <AppShell screen="phone-model-form" eyebrow="Master tipe HP" title={existing ? "Edit tipe HP" : "Tambah tipe HP"} description="Tambahkan model dan kode varian agar pencarian sparepart lebih akurat.">
    <Card><View style={styles.cardHead}><SectionTitle title="Informasi model" /><Chip label={`LANGKAH ${step} / 2`} selected small /></View>
      {step === 1 ? <>
        <Dropdown label="Merek" value={brand} options={phoneBrands} onSelect={(value) => { setBrand(value); setName(""); setCode(""); }} />
        <Field label="Nama model" value={name} onChangeText={setName} placeholder={`Contoh ${brand} Y12`} />
        {candidates.length ? <View style={styles.modelSuggestions}><Text style={styles.miniLabel}>MODEL {brand.toUpperCase()} DI KATALOG</Text>{candidates.map((item) => <Pressable key={item.id} onPress={() => { setName(item.name); setCode(item.code); setYear(String(item.year)); }} style={styles.modelSuggestion}><Text style={styles.suggestionName}>{item.name}</Text><Text style={styles.sub}>{item.code}</Text><Check size={15} color={colors.primary} /></Pressable>)}</View> : null}
        <View style={styles.twoFields}><Field label="Tahun rilis" value={year} onChangeText={setYear} keyboardType="numeric" /><Field label="Kode model" value={code} onChangeText={setCode} placeholder="Kode di punggung HP" /></View>
        <Field label="Kode varian lain" value={variants} onChangeText={setVariants} placeholder="Pisahkan kode dengan koma" />
        <Field label="Catatan" value={note} onChangeText={setNote} multiline />
        <SectionTitle title="Ciri fisik punggung" />
        <View style={styles.twoFields}><Dropdown label="Jumlah lensa" value={lenses} options={["1 lensa", "2 lensa", "3 lensa", "4 lensa", "5 lensa"]} onSelect={setLenses} /><Dropdown label="Bentuk modul kamera" value={moduleShape} options={["Kotak", "Persegi panjang", "Bulat", "Pil"]} onSelect={setModuleShape} /></View>
        <View style={styles.twoFields}><Dropdown label="Posisi modul" value={modulePosition} options={["Pojok kiri atas", "Tengah atas", "Pojok kanan atas"]} onSelect={setModulePosition} /><Dropdown label="Posisi flash" value={flashPosition} options={["Di dalam modul", "Di samping modul", "Di bawah modul"]} onSelect={setFlashPosition} /></View>
        <Dropdown label="Sensor sidik jari" value={fingerprint} options={["Tidak ada di punggung", "Tengah bodi", "Di sisi perangkat", "Dalam modul kamera"]} onSelect={setFingerprint} />
        <View style={styles.actions}><Button label="Batal" variant="ghost" onPress={() => router.back()} /><Button label="Lanjut tambah foto →" onPress={() => setStep(2)} /></View>
      </> : <>
        <Callout title={`${brand} ${name}`} message={`Kode model ${code} · foto bagian belakang menjadi referensi visual untuk katalog.`} tone="info" />
        <View style={styles.photoArea}>{photo ? <Image source={{ uri: photo }} style={styles.referencePhoto} resizeMode="cover" /> : <Smartphone size={42} color={colors.primary} />}<Text style={styles.photoTitle}>{photo ? "Foto referensi dipilih" : "Foto belakang perangkat"}</Text><Text style={styles.sub}>{photo ? "Siap disimpan bersama model ini." : "Ambil foto modul kamera, flash, dan kode model."}</Text></View>
        <View style={styles.actions}><Button label="Ambil foto" icon={Camera} variant="secondary" onPress={() => void pickPhoto("camera")} /><Button label="Pilih dari galeri" icon={Plus} variant="secondary" onPress={() => void pickPhoto("gallery")} /></View>
        <View style={styles.actions}><Button label="← Kembali" variant="ghost" onPress={() => setStep(1)} /><Button label="Simpan tipe HP" onPress={save} /></View>
      </>}
    </Card>
  </AppShell>;
}

export function ServicesScreen() {
  const router = useRouter();
  const [services, setServices] = useState(serviceItems);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [serviceName, setServiceName] = useState("");
  const [serviceDetail, setServiceDetail] = useState("Tarif standar");
  const [servicePrice, setServicePrice] = useState("");
  function openService(service?: (typeof serviceItems)[number]) {
    setEditing(service?.id ?? null);
    setServiceName(service?.name ?? "");
    setServiceDetail(service?.detail ?? "Tarif standar");
    setServicePrice(service ? String(service.price) : "");
    setModal(true);
  }
  function saveService() {
    if (!serviceName.trim()) { Alert.alert("Nama jasa diperlukan", "Isi nama jasa servis terlebih dulu."); return; }
    const next = { id: editing ?? `service-${Date.now()}`, name: serviceName.trim(), detail: serviceDetail.trim() || "Tarif standar", price: Number(servicePrice.replace(/\D/g, "")) || 0 };
    setServices((current) => editing ? current.map((item) => item.id === editing ? next : item) : [...current, next]);
    setModal(false);
  }
  return <AppShell screen="services" eyebrow="Katalog layanan" title="Jasa servis" description="Kelola tarif standar untuk transaksi kasir.">
    <Card><SectionTitle title="Daftar jasa" action="Tambah jasa" onAction={() => openService()} />{services.map((service) => <View key={service.id} style={styles.serviceRow}><View style={{ flex: 1 }}><Text style={styles.serviceName}>{service.name}</Text><Text style={styles.sub}>{service.detail}</Text></View><Text style={styles.servicePrice}>{rupiah(service.price)}</Text><Pressable accessibilityRole="button" accessibilityLabel={`Edit ${service.name}`} onPress={() => openService(service)}><Text style={styles.openArrow}>⋯</Text></Pressable></View>)}<Button label="Tambah jasa servis" icon={Plus} variant="secondary" onPress={() => openService()} /></Card>
    <Card><SectionTitle title="Catatan tarif" /><BodyText muted>Tarif standar bisa dikoreksi saat membuat transaksi. Perubahan katalog akan berlaku untuk transaksi berikutnya.</BodyText><Button label="Buka kasir servis" onPress={() => router.push({ pathname: "/[screen]", params: { screen: "cashier" } })} /></Card>
    <Modal visible={modal} transparent animationType="fade" onRequestClose={() => setModal(false)}><View style={styles.modalScrim}><View style={styles.modalCard}><Text style={styles.modalTitle}>{editing ? "Ubah jasa servis" : "Tambah jasa servis"}</Text><Field label="Nama jasa" value={serviceName} onChangeText={setServiceName} placeholder="Contoh: Ganti LCD" /><Field label="Catatan tarif" value={serviceDetail} onChangeText={setServiceDetail} placeholder="Tarif standar" /><Field label="Tarif" value={servicePrice} onChangeText={setServicePrice} keyboardType="numeric" placeholder="150000" /><View style={styles.actions}><Button label="Batal" variant="ghost" onPress={() => setModal(false)} /><Button label="Simpan jasa" onPress={saveService} /></View></View></View></Modal>
  </AppShell>;
}

const styles = StyleSheet.create({
  summary: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  summaryValue: { color: colors.text, fontSize: 22, fontWeight: "800", fontFamily: "monospace" },
  miniLabel: { color: colors.textSecondary, fontSize: 9, fontFamily: "monospace", letterSpacing: 0.8, fontWeight: "700" },
  sub: { color: colors.textMuted, fontSize: 10, lineHeight: 15 },
  search: { flexDirection: "row", alignItems: "center", gap: 8 },
  openArrow: { color: colors.primary, fontSize: 22, paddingHorizontal: 5 },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  twoFields: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  modelSuggestions: { borderColor: colors.border, borderWidth: 1, borderRadius: radius.field, backgroundColor: colors.bg, padding: 9, gap: 4 },
  modelSuggestion: { minHeight: 42, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  suggestionName: { flex: 1, color: colors.text, fontSize: 12, fontWeight: "700" },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 },
  photoArea: { minHeight: 180, padding: space[4], borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center", gap: 9 },
  referencePhoto: { width: "100%", height: 190, borderRadius: radius.field, borderWidth: 1, borderColor: colors.border },
  modalScrim: { flex: 1, padding: space[4], backgroundColor: "#000000B8", justifyContent: "center" },
  modalCard: { padding: space[4], gap: space[3], borderRadius: radius.sheet, borderColor: colors.focus, borderWidth: 1, backgroundColor: colors.raised },
  modalTitle: { color: colors.text, fontSize: 19, fontWeight: "800" },
  photoTitle: { color: colors.text, fontSize: 14, fontWeight: "800" },
  serviceRow: { minHeight: 62, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  serviceName: { color: colors.text, fontSize: 12, fontWeight: "700" },
  servicePrice: { color: colors.text, fontSize: 11, fontFamily: "monospace", fontWeight: "700" },
});

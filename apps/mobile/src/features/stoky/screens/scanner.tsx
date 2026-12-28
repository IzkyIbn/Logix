import { useMemo, useRef, useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { ArrowLeft, Camera, Check, CircleHelp, ImagePlus, ScanLine, Search, Sparkles } from "lucide-react-native";
import { AppShell } from "@/components/stoky/app-shell";
import { BodyText, Button, Callout, Card, Chip, Field, SectionTitle } from "@/components/stoky/ui";
import { Dropdown, ModelCard, PartCard } from "@/features/stoky/shared";
import { phoneModels, spareparts, type PhoneModel } from "@/features/stoky/mock-data";
import { colors, radius, space } from "@/theme/tokens";

const route = (screen: string, params?: Record<string, string>) => ({ pathname: "/[screen]" as const, params: { screen, ...params } });
const questions = [
  { prompt: "Ada sensor sidik jari di punggung?", answers: ["Tidak ada di punggung", "Ada di tengah bodi", "Ada di sisi perangkat"] },
  { prompt: "Bentuk modul kameranya?", answers: ["Kotak", "Persegi panjang", "Bulat atau pil"] },
  { prompt: "Flash berada di mana?", answers: ["Di dalam modul", "Di samping modul", "Di bawah modul"] },
];
const candidates = [phoneModels[0], phoneModels[1], phoneModels[3]];

export function ScanCameraScreen() {
  const router = useRouter();
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const [manualShown, setManualShown] = useState(false);
  const matches = useMemo(() => phoneModels.filter((item) => `${item.brand} ${item.name} ${item.code}`.toLowerCase().includes(manual.toLowerCase())), [manual]);
  async function openCamera() {
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) { Alert.alert("Izin kamera belum diberikan", "Aktifkan izin kamera untuk mengambil foto perangkat."); return; }
    }
    setPhoto(null);
    setCameraOpen(true);
  }
  async function capture() {
    if (!cameraRef.current || busy) return;
    setBusy(true);
    try {
      const result = await cameraRef.current.takePictureAsync({ quality: 0.85, base64: false });
      if (result?.uri) { setPhoto(result.uri); setCameraOpen(false); }
    } catch { Alert.alert("Foto gagal diambil", "Coba ulangi atau pilih gambar dari galeri."); }
    finally { setBusy(false); }
  }
  async function gallery() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [4, 5], quality: 0.85 });
    if (!result.canceled) { const uri = result.assets[0]?.uri; setPhoto(uri ?? null); setCameraOpen(false); if (uri) router.push(route("scan-result", { brand: "Xiaomi / Redmi", model: "Redmi Note 10", source: "Galeri" })); }
  }
  function showResult(source = "Kamera") { router.push(route("scan-result", { brand: "Xiaomi / Redmi", model: "Redmi Note 10", source })); }
  return <AppShell screen="scan-camera" eyebrow="Pindai tipe HP" title="Kenali perangkat" description="Foto bagian belakang HP untuk melihat tipe dan sparepart yang cocok.">
    <Card><SectionTitle title={cameraOpen ? "Kamera aktif" : "Panduan bingkai pindai"} />
      {cameraOpen ? <View style={styles.cameraWrap}><CameraView ref={cameraRef} style={styles.camera} facing="back"><View style={styles.scanFrame}><View style={styles.scanLine} /></View><Text style={styles.cameraTip}>Masukkan modul kamera, flash, sidik jari, dan kode model</Text></CameraView></View> : photo ? <View style={styles.previewWrap}><Image source={{ uri: photo }} style={styles.previewImage} resizeMode="cover" /><Text style={styles.cameraTip}>Foto sudah dipilih. Lanjut untuk melihat hasil simulasi.</Text></View> : <View style={styles.previewWrap}><View style={styles.previewFrame}><View style={styles.scanCorners}><View style={styles.scanLine} /></View></View><Text style={styles.cameraTip}>Bingkai modul kamera, flash, dan kode model</Text></View>}
      {cameraOpen ? <View style={styles.actions}><Button label="Tutup kamera" variant="ghost" onPress={() => setCameraOpen(false)} /><Button label={busy ? "Mengambil foto…" : "Ambil foto sekarang"} icon={Camera} disabled={busy} onPress={() => void capture()} /></View> : <View style={styles.actions}><Button label="Ambil foto" icon={Camera} variant="secondary" onPress={() => void openCamera()} /><Button label="Pilih dari galeri" icon={ImagePlus} variant="secondary" onPress={() => void gallery()} />{photo ? <Button label="Lanjutkan hasil pindai" icon={ScanLine} onPress={() => showResult("Galeri / Kamera")} /> : null}</View>}
    </Card>
    <Card><SectionTitle title="Tips hasil lebih jelas" />{["Lepas casing bila aman · kode model terlihat", "Gunakan cahaya rata · hindari pantulan langsung", "Ambil seluruh punggung HP · kamera, flash, dan sensor masuk"].map((item) => <View key={item} style={styles.tipRow}><View style={styles.tipDot} /><BodyText>{item}</BodyText></View>)}</Card>
    <Card><SectionTitle title="Pencarian manual" /><BodyText muted>Bila kamera tidak tersedia, cari merek, nama model, atau kode model.</BodyText><Field label="Cari model atau kode" value={manual} onChangeText={(value) => { setManual(value); setManualShown(true); }} placeholder="Contoh: SM-A125F atau Y12" />
      {manualShown && manual.length > 0 ? matches.length ? matches.slice(0, 5).map((item) => <Pressable key={item.id} onPress={() => router.push(route("scan-result", { brand: item.brand, model: item.name, source: "Manual" }))} style={styles.manualResult}><Search size={14} color={colors.primary} /><View style={{ flex: 1 }}><Text style={styles.manualName}>{item.brand} {item.name}</Text><Text style={styles.sub}>{item.code}</Text></View><Text style={styles.chevron}>›</Text></Pressable>) : <Callout title="Model belum ditemukan" message="Coba kode model lain atau tambahkan model baru ke katalog." tone="warning" /> : null}
      <Button label="Pilih tipe HP dari katalog" variant="secondary" onPress={() => router.push(route("phone-models"))} />
    </Card>
  </AppShell>;
}

export function ScanResultScreen({ brand: initialBrand, model: initialModel }: { brand?: string; model?: string }) {
  const router = useRouter();
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [manual, setManual] = useState("");
  const [showCorrection, setShowCorrection] = useState(false);
  const [correctedModel, setCorrectedModel] = useState<PhoneModel | undefined>();
  const selected = correctedModel ?? candidates[candidateIndex] ?? candidates[0];
  const shownBrand = correctedModel?.brand ?? initialBrand ?? selected.brand;
  const shownModel = correctedModel?.name ?? initialModel ?? selected.name;
  const matchedParts = spareparts.filter((part) => part.phoneBrands.includes(selected.brand) || part.name.toLowerCase().includes(selected.name.toLowerCase()));
  const chooseAnswer = (answer: string) => { setAnswers((current) => { const next = [...current]; next[questionIndex] = answer; return next; }); if (questionIndex < questions.length - 1) setQuestionIndex((current) => current + 1); };
  return <AppShell screen="scan-result" eyebrow="Hasil pindai" title="Tipe HP ditemukan" description="Periksa hasil sebelum menambahkan sparepart ke transaksi.">
    <Card><View style={styles.resultHead}><View style={styles.resultGlyph}><SmartphoneIcon /></View><View style={{ flex: 1 }}><Text style={styles.resultTitle}>{shownBrand} {shownModel}</Text><Text style={styles.sub}>Kode model {selected.code} · kandidat {candidateIndex + 1} dari 3</Text></View><Chip label="SIMULASI" tone="success" small /></View><Callout title="Kecocokan tinggi" message="Kode model dan susunan modul kamera sesuai dengan katalog referensi." tone="success" /><View style={styles.actions}><Button label="Bukan ini" variant="ghost" onPress={() => { if (candidateIndex < 2) { setCorrectedModel(undefined); setCandidateIndex((current) => current + 1); setQuestionIndex(0); setAnswers([]); } else setShowCorrection(true); }} /><Button label="Pilih tipe HP manual" variant="secondary" onPress={() => setShowCorrection(true)} /><Button label="Lihat sparepart cocok" icon={ArrowLeft} onPress={() => router.push(route("cashier"))} /></View>
      {showCorrection ? <View style={styles.correctBox}><Text style={styles.questionTitle}>Pilih tipe HP yang benar</Text><Field label="Merek, model, atau kode" value={manual} onChangeText={setManual} placeholder="Misalnya OPPO Y12" />{phoneModels.filter((item) => `${item.brand} ${item.name} ${item.code}`.toLowerCase().includes(manual.toLowerCase())).slice(0, 4).map((item) => <Pressable key={item.id} onPress={() => { setCorrectedModel(item); setShowCorrection(false); Alert.alert("Koreksi tersimpan", `Model benar: ${item.brand} ${item.name}. Foto ini akan menjadi referensi berlabel.`); }} style={styles.manualResult}><Text style={styles.manualName}>{item.brand} {item.name}</Text><Text style={styles.sub}>{item.code}</Text><Check size={14} color={colors.primary} /></Pressable>)}</View> : null}
    </Card>
    <Card><View style={styles.sectionHead}><SectionTitle title="Pertanyaan penentu" /><Chip label={`${Math.min(questionIndex + 1, 3)} / 3`} small /></View><Text style={styles.questionTitle}>{questions[questionIndex].prompt}</Text>{questions[questionIndex].answers.map((answer) => <Pressable key={answer} onPress={() => chooseAnswer(answer)} style={[styles.answer, answers[questionIndex] === answer && styles.answerSelected]}><Text style={[styles.answerText, answers[questionIndex] === answer && styles.answerTextSelected]}>{answer}</Text>{answers[questionIndex] === answer ? <Check size={15} color={colors.primary} /> : null}</Pressable>)}<Button label="Lewati dan pilih manual" variant="ghost" compact onPress={() => setShowCorrection(true)} /></Card>
    <Card><SectionTitle title={`Sparepart untuk ${selected.brand} ${selected.name}`} /><BodyText muted>{matchedParts.length} barang cocok · ditandai untuk diperiksa sebelum transaksi.</BodyText>{matchedParts.slice(0, 4).map((part) => <PartCard key={part.id} part={part} query={selected.name} actionLabel="Tambah ke kasir" onAction={() => router.push(route("cashier"))} />)}</Card>
    <Button label="Lihat riwayat pindai" variant="secondary" onPress={() => router.push(route("scan-history"))} />
  </AppShell>;
}

function SmartphoneIcon() { return <ScanLine size={24} color={colors.primary} />; }

export function ScanHistoryScreen() {
  const router = useRouter();
  const [filter, setFilter] = useState("Semua");
  const items = [{ model: "Redmi Note 10", code: "M2101K7AG", date: "Hari ini · 09:14", result: "Cocok", brand: "Xiaomi / Redmi" }, { model: "Galaxy A12", code: "SM-A125F", date: "Hari ini · 08:52", result: "Dikonfirmasi", brand: "Samsung" }, { model: "OPPO A3s", code: "CPH1853", date: "Kemarin · 15:22", result: "Dikoreksi", brand: "OPPO" }].filter((item) => filter === "Semua" || item.result === filter);
  return <AppShell screen="scan-history" eyebrow="Pindai tipe HP" title="Riwayat pindai" description="Hasil, koreksi, dan model yang pernah dikenali.">
    <View style={styles.wrapRow}>{["Semua", "Cocok", "Dikonfirmasi", "Dikoreksi"].map((item) => <Chip key={item} label={item} selected={filter === item} onPress={() => setFilter(item)} small />)}</View>
    <Card><SectionTitle title={`${items.length} hasil terakhir`} action="Pindai lagi" onAction={() => router.push(route("scan-camera"))} />{items.map((item) => <Pressable key={item.code} onPress={() => router.push(route("scan-result", { brand: item.brand, model: item.model }))} style={styles.historyRow}><View style={styles.resultGlyph}><SmartphoneIcon /></View><View style={{ flex: 1 }}><Text style={styles.manualName}>{item.brand} {item.model}</Text><Text style={styles.sub}>{item.code} · {item.date}</Text></View><Chip label={item.result} tone={item.result === "Dikoreksi" ? "warning" : "success"} small /></Pressable>)}</Card>
    <Button label="Ringkasan pembelajaran" icon={Sparkles} variant="secondary" onPress={() => router.push(route("learning-summary"))} />
  </AppShell>;
}

export function ReferenceCatalogScreen() {
  const router = useRouter();
  const [brand, setBrand] = useState("Semua merek");
  const [query, setQuery] = useState("");
  const list = phoneModels.filter((item) => (brand === "Semua merek" || item.brand === brand) && `${item.brand} ${item.name} ${item.code}`.toLowerCase().includes(query.toLowerCase()));
  return <AppShell screen="reference-catalog" eyebrow="Katalog referensi" title="Model HP populer" description="Pilih model dari katalog lokal atau tambahkan model toko.">
    <Card><Field label="Cari merek, model, atau kode" value={query} onChangeText={setQuery} placeholder="Contoh: Vivo Y12" /><Dropdown label="Merek" value={brand} options={["Semua merek", ...phoneModels.map((item) => item.brand).filter((item, index, values) => values.indexOf(item) === index)]} onSelect={setBrand} /><SectionTitle title={`${list.length} model`} />{list.map((item) => <ModelCard key={item.id} model={item} onPress={() => router.push(route("scan-result", { brand: item.brand, model: item.name }))} action={<Text style={styles.chevron}>›</Text>} />)}<Button label="Tambah model sendiri" onPress={() => router.push(route("phone-model-form"))} /></Card>
  </AppShell>;
}

export function LearningSummaryScreen() {
  const router = useRouter();
  return <AppShell screen="learning-summary" eyebrow="Pindai tipe HP" title="Ringkasan pembelajaran" description="Koreksi membantu hasil pindai berikutnya lebih sesuai.">
    <View style={styles.metrics}><Card style={{ flex: 1 }}><Text style={styles.metricLabel}>KOREKSI DISIMPAN</Text><Text style={styles.metricValue}>08</Text></Card><Card style={{ flex: 1 }}><Text style={styles.metricLabel}>MODEL DITAMBAH</Text><Text style={styles.metricValue}>12</Text></Card></View>
    <Callout title="Koreksi diterapkan" message="Pasangan tebakan salah → tipe benar dan foto referensi dipakai untuk membantu pencarian berikutnya." tone="success" />
    <Card><SectionTitle title="Model yang sering tertukar" />{[{ a: "OPPO A3s", b: "Realme C1", count: 3 }, { a: "Redmi Note 10", b: "Redmi Note 11", count: 2 }, { a: "Galaxy A12", b: "Galaxy A02", count: 1 }].map((item) => <View key={item.a} style={styles.historyRow}><View style={{ flex: 1 }}><Text style={styles.rowTitle}>{item.a} ↔ {item.b}</Text><Text style={styles.sub}>Dikoreksi {item.count} kali</Text></View><Chip label="Dipantau" tone="warning" small /></View>)}</Card>
    <Button label="Buka riwayat pindai" onPress={() => router.push(route("scan-history"))} />
  </AppShell>;
}

const styles = StyleSheet.create({
  cameraWrap: { height: 270, overflow: "hidden", borderRadius: radius.card, borderColor: colors.border, borderWidth: 1 },
  camera: { flex: 1, justifyContent: "center", alignItems: "center", padding: 15, backgroundColor: colors.bg },
  scanFrame: { width: "76%", height: "66%", borderWidth: 1, borderColor: colors.primary, borderRadius: radius.card, justifyContent: "center", paddingHorizontal: 14, shadowColor: colors.primary, shadowOpacity: 0.5, shadowRadius: 16 },
  scanLine: { height: 2, backgroundColor: colors.primary, shadowColor: colors.primary, shadowOpacity: 1, shadowRadius: 8 },
  previewWrap: { minHeight: 235, overflow: "hidden", borderRadius: radius.card, borderColor: colors.border, borderWidth: 1, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center", gap: 13, padding: 14 },
  previewFrame: { width: "76%", height: 162, borderWidth: 1, borderColor: colors.primary, borderRadius: radius.card, justifyContent: "center", paddingHorizontal: 14 },
  scanCorners: { height: 90, borderColor: colors.primary, borderWidth: 1, borderRadius: 16, justifyContent: "center", paddingHorizontal: 10 },
  previewImage: { width: "75%", height: 165, borderRadius: radius.field },
  cameraTip: { color: colors.textSecondary, fontSize: 10, textAlign: "center", lineHeight: 16 },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 },
  tipRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  tipDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary },
  manualResult: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 8, borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
  manualName: { color: colors.text, fontSize: 12, fontWeight: "700", flex: 1 },
  sub: { color: colors.textMuted, fontSize: 10, lineHeight: 15 },
  chevron: { color: colors.primary, fontSize: 23 },
  resultHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  resultGlyph: { width: 44, height: 44, borderRadius: 13, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" },
  resultTitle: { color: colors.text, fontSize: 16, fontWeight: "800" },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  questionTitle: { color: colors.text, fontSize: 13, fontWeight: "700", lineHeight: 19 },
  answer: { minHeight: 43, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border, borderRadius: radius.field, backgroundColor: colors.bg, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  answerSelected: { borderColor: `${colors.primary}99`, backgroundColor: `${colors.primary}12` },
  answerText: { color: colors.textSecondary, fontSize: 12, flex: 1 },
  answerTextSelected: { color: colors.primary, fontWeight: "700" },
  correctBox: { padding: 10, gap: 8, borderColor: colors.border, borderWidth: 1, borderRadius: radius.field, backgroundColor: colors.bg },
  historyRow: { minHeight: 63, flexDirection: "row", alignItems: "center", gap: 10, borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  metrics: { flexDirection: "row", gap: 10 },
  metricLabel: { color: colors.textSecondary, fontSize: 9, fontFamily: "monospace", letterSpacing: 0.7 },
  metricValue: { color: colors.primary, fontSize: 25, fontFamily: "monospace", fontWeight: "800" },
  rowTitle: { color: colors.text, fontSize: 12, fontWeight: "700" },
});

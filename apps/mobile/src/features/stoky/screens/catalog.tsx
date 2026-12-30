import { useMemo, useState } from "react";
import { Alert, Image, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { Camera, ChevronRight, ImagePlus, Plus, Trash2 } from "lucide-react-native";
import { AppShell } from "@/components/stoky/app-shell";
import {
  BodyText,
  Button,
  Callout,
  Card,
  Chip,
  Divider,
  Field,
  SectionTitle,
  StatCard,
  StateView,
} from "@/components/stoky/ui";
import { logixApi } from "@/features/logix/api";
import { usePhoneModel, usePhoneModels, useServices } from "@/features/logix/hooks";
import {
  PHONE_BRANDS,
  formatRupiah,
  type PhoneModelDetailDto,
  type ServiceCatalogDto,
} from "@/features/logix/types";
import { Dropdown, ModelCard, PartCard } from "@/features/stoky/shared";
import { useThemeColors } from "@/lib/accessibility-context";
import { errorMessage, resolveMediaUrl } from "@/lib/api/client";
import { authClient } from "@/lib/auth-client";
import { radius, space } from "@/theme/tokens";

const route = (screen: string, extra?: Record<string, string>) => ({
  pathname: "/[screen]" as const,
  params: { screen, ...extra },
});

const CAMERA_SHAPES = ["kotak", "persegi_panjang", "bulat", "pil"];
const CAMERA_POSITIONS = ["kiri_atas", "tengah_atas", "kanan_atas", "tengah"];
const FLASH_POSITIONS = ["dalam_modul", "samping_kanan", "samping_kiri", "atas_modul", "bawah_modul"];
const FINGERPRINT_POSITIONS = ["tidak_ada", "tengah_atas", "tengah_punggung", "dalam_modul_kamera", "samping_modul"];
const CAMERA_LAYOUTS = [
  "1-tunggal",
  "2-vertikal",
  "2-horizontal",
  "2-diagonal",
  "2-sejajar",
  "2-segitiga",
  "3-vertikal",
  "3-segitiga",
  "3-kotak",
  "4-kotak",
  "4-vertikal",
  "4-l",
];

function prettyEnum(value: string) {
  return value.replaceAll("_", " ").replaceAll("-", " ");
}

export function PhoneModelsScreen({ initialQuery = "" }: { initialQuery?: string }) {
  const router = useRouter();
  const palette = useThemeColors();
  const [query, setQuery] = useState(initialQuery);
  const [brand, setBrand] = useState("Semua merek");
  const modelsQuery = usePhoneModels();
  const allModels = useMemo(() => modelsQuery.data?.data ?? [], [modelsQuery.data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allModels.filter(
      (item) =>
        (brand === "Semua merek" || item.brand === brand) &&
        (!q || `${item.brand} ${item.model_name} ${item.model_codes ?? ""}`.toLowerCase().includes(q)),
    );
  }, [allModels, brand, query]);

  const brandCount = useMemo(() => new Set(allModels.map((item) => item.brand)).size, [allModels]);

  return (
    <AppShell
      screen="phone-models"
      eyebrow="Katalog perangkat"
      title="Master tipe HP"
      description="Daftar tipe HP, kode model, ciri fisik punggung, foto referensi, dan sparepart cocok."
      refreshing={modelsQuery.isRefetching}
      onRefresh={() => void modelsQuery.refetch()}
    >
      {modelsQuery.isLoading ? (
        <StateView kind="loading" title="Memuat katalog tipe HP" message="Mengambil daftar model populer Indonesia dari Cloudflare D1." />
      ) : modelsQuery.isError ? (
        <StateView
          kind="error"
          title="Katalog tipe HP gagal dimuat"
          message={errorMessage(modelsQuery.error)}
          actionLabel="Muat ulang"
          onAction={() => void modelsQuery.refetch()}
        />
      ) : (
        <>
          <View style={styles.summary}>
            <StatCard label="Total model" value={String(allModels.length)} note="Tersimpan di Cloudflare D1" />
            <StatCard label="Merek terdaftar" value={String(brandCount)} note="HP populer Indonesia" />
          </View>

          <Card>
            <Field label="Cari model atau kode" value={query} onChangeText={setQuery} placeholder="Contoh: Redmi Note 10, SM-A125F, CPH1853" />
            <Dropdown label="Merek" value={brand} options={["Semua merek", ...PHONE_BRANDS]} onSelect={setBrand} />
            <View style={styles.actions}>
              <Button label="Katalog referensi" variant="secondary" compact onPress={() => router.push(route("reference-catalog"))} />
              <Button label="Tambah tipe HP" icon={Plus} compact onPress={() => router.push(route("phone-model-form"))} />
            </View>
            <Divider />
            <BodyText muted style={{ fontSize: 13 }}>
              Menampilkan {filtered.length} dari {allModels.length} model.
            </BodyText>
            {filtered.length === 0 ? (
              <StateView
                kind="empty"
                title="Model HP tidak ditemukan"
                message="Tambahkan tipe HP baru ini ke katalog agar kamera bisa mengenalinya."
                actionLabel="Tambah tipe HP baru"
                onAction={() => router.push(route("phone-model-form"))}
              />
            ) : (
              filtered.slice(0, 80).map((model) => (
                <ModelCard
                  key={model.id}
                  model={model}
                  onPress={() => router.push(route("phone-model-form", { model: model.id }))}
                  action={<ChevronRight size={18} color={palette.primary} />}
                />
              ))
            )}
          </Card>
        </>
      )}
    </AppShell>
  );
}

export function PhoneModelFormScreen({ modelId, prefillCode }: { modelId?: string; prefillCode?: string }) {
  const editing = Boolean(modelId);
  const detailQuery = usePhoneModel(modelId);
  const existing = detailQuery.data;

  return (
    <AppShell
      screen="phone-model-form"
      eyebrow="Master tipe HP"
      title={editing ? `${existing?.brand ?? ""} ${existing?.model_name ?? "Edit tipe HP"}`.trim() : "Tambah tipe HP"}
      description="Lengkapi kode model, ciri fisik punggung, dan foto referensi untuk meningkatkan ketepatan pindai."
    >
      {editing && detailQuery.isLoading ? (
        <StateView kind="loading" title="Memuat detail model HP" />
      ) : (
        <PhoneModelFormBody
          key={existing?.id ?? "new"}
          modelId={modelId}
          prefillCode={prefillCode}
          existing={existing}
        />
      )}
    </AppShell>
  );
}

function PhoneModelFormBody({
  modelId,
  prefillCode,
  existing,
}: {
  modelId?: string;
  prefillCode?: string;
  existing?: PhoneModelDetailDto;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const editing = Boolean(modelId);

  const [brand, setBrand] = useState(existing?.brand ?? "Samsung");
  const [modelName, setModelName] = useState(existing?.model_name ?? "");
  const [year, setYear] = useState(
    existing ? (existing.release_year ? String(existing.release_year) : "") : String(new Date().getFullYear()),
  );
  const [codesText, setCodesText] = useState(
    existing ? existing.codes.map((item) => item.code).join(", ") : prefillCode ?? "",
  );
  const [cameraCount, setCameraCount] = useState(String(existing?.camera_count ?? 3));
  const [cameraLayout, setCameraLayout] = useState(existing?.camera_layout ?? "3-vertikal");
  const [cameraShape, setCameraShape] = useState(existing?.camera_shape ?? "persegi_panjang");
  const [cameraPosition, setCameraPosition] = useState(existing?.camera_position ?? "kiri_atas");
  const [widthRatio, setWidthRatio] = useState(
    existing?.camera_module_width_ratio ? String(existing.camera_module_width_ratio) : "0.28",
  );
  const [flashPosition, setFlashPosition] = useState(existing?.flash_position ?? "dalam_modul");
  const [fingerprintPosition, setFingerprintPosition] = useState(
    existing?.fingerprint_position ?? (existing?.has_back_fingerprint_sensor ? "tengah_atas" : "tidak_ada"),
  );
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [pendingPhoto, setPendingPhoto] = useState<{ uri: string; mimeType?: string | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  async function pickPhoto(source: "camera" | "gallery") {
    if (source === "camera") {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert("Izin kamera ditolak", "Aktifkan izin kamera untuk mengambil foto punggung HP.");
        return;
      }
    }
    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.7 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7 });
    if (result.canceled || !result.assets[0]) return;
    const asset = { uri: result.assets[0].uri, mimeType: result.assets[0].mimeType };

    if (editing && modelId) {
      setUploadingPhoto(true);
      try {
        await logixApi.uploadPhoneModelPhoto(modelId, asset, `${brand} ${modelName}`);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["phone-model", modelId] }),
          queryClient.invalidateQueries({ queryKey: ["phone-models"] }),
        ]);
        Alert.alert("Foto referensi tersimpan", "Foto punggung berhasil diunggah ke Cloudflare R2.");
      } catch (error) {
        Alert.alert("Unggah foto gagal", errorMessage(error));
      } finally {
        setUploadingPhoto(false);
      }
    } else {
      setPendingPhoto(asset);
    }
  }

  async function removePhoto(photoId: string) {
    if (!modelId) return;
    try {
      await logixApi.deletePhoneModelPhoto(modelId, photoId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["phone-model", modelId] }),
        queryClient.invalidateQueries({ queryKey: ["phone-models"] }),
      ]);
    } catch (error) {
      Alert.alert("Gagal menghapus foto", errorMessage(error));
    }
  }

  async function save() {
    if (saving) return;
    const codes = codesText
      .split(/[,;\n]/)
      .map((item) => item.trim().toUpperCase().replace(/\s+/g, ""))
      .filter((item) => item.length >= 2);
    if (!brand.trim() || !modelName.trim() || codes.length === 0) {
      Alert.alert("Data belum lengkap", "Isi merek, nama model, dan minimal satu kode model (contoh: SM-A125F).");
      return;
    }
    const parsedRatio = Number(widthRatio.replace(",", "."));
    const body = {
      brand: brand.trim(),
      modelName: modelName.trim(),
      releaseYear: Number(year) >= 1990 ? Number(year) : null,
      codes: codes.map((code) => ({ code })),
      cameraCount: Math.min(10, Math.max(0, Number(cameraCount) || 0)),
      cameraLayout,
      cameraShape,
      cameraPosition,
      cameraModuleWidthRatio: Number.isFinite(parsedRatio) && parsedRatio > 0 && parsedRatio <= 1 ? parsedRatio : 0.28,
      flashPosition,
      hasBackFingerprintSensor: fingerprintPosition !== "tidak_ada",
      fingerprintPosition,
      notes: notes.trim() || null,
    };

    setSaving(true);
    try {
      let targetId = modelId;
      if (editing && modelId) {
        await logixApi.updatePhoneModel(modelId, body);
      } else {
        const created = await logixApi.createPhoneModel(body);
        targetId = created.id;
        if (pendingPhoto && targetId) {
          await logixApi.uploadPhoneModelPhoto(targetId, pendingPhoto, `${brand} ${modelName}`, true);
        }
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["phone-models"] }),
        ...(targetId ? [queryClient.invalidateQueries({ queryKey: ["phone-model", targetId] })] : []),
      ]);
      Alert.alert(editing ? "Tipe HP diperbarui" : "Tipe HP ditambahkan", `${brand} ${modelName} tersimpan di katalog Cloudflare.`, [
        { text: "Lihat katalog", onPress: () => router.replace(route("phone-models")) },
      ]);
    } catch (error) {
      Alert.alert("Gagal menyimpan", errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Card>
            <SectionTitle title="Identitas & kode model" />
            <Dropdown label="Merek" value={brand} options={[...PHONE_BRANDS]} onSelect={setBrand} />
            <View style={styles.twoFields}>
              <Field label="Nama model" value={modelName} onChangeText={setModelName} placeholder="Contoh: Galaxy A12" />
              <Field label="Tahun rilis" value={year} onChangeText={setYear} keyboardType="numeric" placeholder="2023" />
            </View>
            <Field
              label="Kode model (pisah koma jika lebih dari satu)"
              value={codesText}
              onChangeText={setCodesText}
              placeholder="Contoh: SM-A125F, SM-A127F"
              autoCapitalize="characters"
            />
            <Field label="Catatan" value={notes} onChangeText={setNotes} placeholder="Ciri khas bodi atau varian 4G/5G" multiline />

            <Divider />
            <SectionTitle title="Ciri fisik punggung (untuk pindai kamera)" />
            <View style={styles.twoFields}>
              <Field label="Jumlah lensa" value={cameraCount} onChangeText={setCameraCount} keyboardType="numeric" />
              <Field label="Rasio lebar modul (0.1 - 0.9)" value={widthRatio} onChangeText={setWidthRatio} keyboardType="decimal-pad" />
            </View>
            <View style={styles.twoFields}>
              <Dropdown label="Bentuk modul" value={prettyEnum(cameraShape)} options={CAMERA_SHAPES.map(prettyEnum)} onSelect={(val) => setCameraShape(CAMERA_SHAPES.find((k) => prettyEnum(k) === val) ?? "kotak")} />
              <Dropdown label="Posisi modul" value={prettyEnum(cameraPosition)} options={CAMERA_POSITIONS.map(prettyEnum)} onSelect={(val) => setCameraPosition(CAMERA_POSITIONS.find((k) => prettyEnum(k) === val) ?? "kiri_atas")} />
            </View>
            <View style={styles.twoFields}>
              <Dropdown label="Susunan lensa" value={prettyEnum(cameraLayout)} options={CAMERA_LAYOUTS.map(prettyEnum)} onSelect={(val) => setCameraLayout(CAMERA_LAYOUTS.find((k) => prettyEnum(k) === val) ?? "3-vertikal")} />
              <Dropdown label="Posisi flash" value={prettyEnum(flashPosition)} options={FLASH_POSITIONS.map(prettyEnum)} onSelect={(val) => setFlashPosition(FLASH_POSITIONS.find((k) => prettyEnum(k) === val) ?? "dalam_modul")} />
            </View>
            <Dropdown
              label="Posisi sensor sidik jari punggung"
              value={prettyEnum(fingerprintPosition)}
              options={FINGERPRINT_POSITIONS.map(prettyEnum)}
              onSelect={(val) => setFingerprintPosition(FINGERPRINT_POSITIONS.find((k) => prettyEnum(k) === val) ?? "tidak_ada")}
            />

            <View style={styles.actions}>
              <Button label="Batal" variant="ghost" onPress={() => router.back()} />
              <Button label={editing ? "Simpan perubahan" : "Simpan tipe HP"} loading={saving} onPress={() => void save()} />
            </View>
          </Card>

          <Card>
            <SectionTitle title="Foto referensi bagian belakang (R2)" />
            <BodyText muted style={{ fontSize: 13 }}>
              Foto bagian belakang membantu kamera membandingkan kandidat model yang ciri modulnya mirip.
            </BodyText>
            <View style={styles.actions}>
              <Button label="Ambil foto" icon={Camera} variant="secondary" compact loading={uploadingPhoto} onPress={() => void pickPhoto("camera")} />
              <Button label="Pilih galeri" icon={ImagePlus} variant="secondary" compact loading={uploadingPhoto} onPress={() => void pickPhoto("gallery")} />
            </View>
            {pendingPhoto ? (
              <Image source={{ uri: pendingPhoto.uri }} style={[styles.referencePhoto, { borderColor: palette.border }]} resizeMode="cover" />
            ) : null}
            {existing?.photos && existing.photos.length > 0 ? (
              <View style={styles.photoGrid}>
                {existing.photos.map((photo) => {
                  const uri = resolveMediaUrl(photo.imageUrl);
                  return (
                    <View key={photo.id} style={[styles.photoCard, { borderColor: palette.border, backgroundColor: palette.bg }]}>
                      {uri ? <Image source={{ uri }} style={styles.photoThumb} resizeMode="cover" /> : null}
                      <View style={styles.photoFoot}>
                        <Chip label={photo.source} small />
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Hapus foto referensi"
                          onPress={() => void removePhoto(photo.id)}
                          style={styles.deleteBtn}
                        >
                          <Trash2 size={15} color={palette.danger} />
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : !pendingPhoto ? (
              <Callout title="Belum ada foto referensi" message="Ambil foto punggung HP ini saat ada perangkat di meja servis." tone="info" />
            ) : null}
          </Card>

          {existing ? (
            <Card>
              <SectionTitle title={`Sparepart kompatibel (${existing.compatibleSpareparts.length})`} />
              {existing.compatibleSpareparts.length === 0 ? (
                <BodyText muted style={{ fontSize: 13 }}>
                  Belum ada sparepart terhubung ke model ini.
                </BodyText>
              ) : (
                existing.compatibleSpareparts.map((part) => (
                  <PartCard
                    key={part.id}
                    part={part}
                    onPress={() => router.push(route("stock-card", { id: part.id }))}
                  />
                ))
              )}
            </Card>
          ) : null}
    </>
  );
}

export function ServicesScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const { data: session } = authClient.useSession();
  const isOwner = session?.user.role === "owner";
  const servicesQuery = useServices();
  const services = servicesQuery.data ?? [];

  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<ServiceCatalogDto | null>(null);
  const [serviceName, setServiceName] = useState("");
  const [servicePrice, setServicePrice] = useState("");
  const [minutes, setMinutes] = useState("");
  const [saving, setSaving] = useState(false);

  function openService(service?: ServiceCatalogDto) {
    setEditing(service ?? null);
    setServiceName(service?.name ?? "");
    setServicePrice(service ? String(service.default_price) : "");
    setMinutes(service?.estimated_minutes ? String(service.estimated_minutes) : "");
    setModal(true);
  }

  async function saveService() {
    if (!serviceName.trim() || saving) return;
    setSaving(true);
    try {
      const payload = {
        name: serviceName.trim(),
        defaultPrice: Number(servicePrice.replace(/[^\d]/g, "")) || 0,
        estimatedMinutes: minutes.trim() ? Number(minutes.replace(/[^\d]/g, "")) || null : null,
      };
      if (editing) await logixApi.updateService(editing.id, payload);
      else await logixApi.createService(payload);
      await queryClient.invalidateQueries({ queryKey: ["services"] });
      setModal(false);
    } catch (error) {
      Alert.alert("Gagal menyimpan jasa", errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function removeService(service: ServiceCatalogDto) {
    Alert.alert("Nonaktifkan jasa?", `${service.name} tidak akan muncul di kasir.`, [
      { text: "Batal", style: "cancel" },
      {
        text: "Nonaktifkan",
        style: "destructive",
        onPress: async () => {
          try {
            await logixApi.deleteService(service.id);
            await queryClient.invalidateQueries({ queryKey: ["services"] });
          } catch (error) {
            Alert.alert("Gagal menghapus jasa", errorMessage(error));
          }
        },
      },
    ]);
  }

  return (
    <AppShell
      screen="services"
      eyebrow="Katalog layanan"
      title="Jasa servis"
      description="Tarif standar layanan servis untuk mempercepat input di kasir."
      refreshing={servicesQuery.isRefetching}
      onRefresh={() => void servicesQuery.refetch()}
    >
      {servicesQuery.isLoading ? (
        <StateView kind="loading" title="Memuat katalog jasa servis" />
      ) : servicesQuery.isError ? (
        <StateView kind="error" title="Gagal memuat jasa servis" message={errorMessage(servicesQuery.error)} actionLabel="Coba lagi" onAction={() => void servicesQuery.refetch()} />
      ) : (
        <Card>
          <SectionTitle title={`${services.length} layanan aktif`} action={isOwner ? "Tambah jasa" : undefined} onAction={isOwner ? () => openService() : undefined} />
          {services.length === 0 ? (
            <BodyText muted>Belum ada jasa servis di katalog.</BodyText>
          ) : (
            services.map((service) => (
              <View key={service.id} style={[styles.serviceRow, { borderBottomColor: palette.border }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.serviceName, { color: palette.text }]}>{service.name}</Text>
                  <Text style={[styles.sub, { color: palette.caption }]}>
                    {service.estimated_minutes ? `Estimasi ${service.estimated_minutes} menit` : "Tarif standar"}
                  </Text>
                </View>
                <Text style={[styles.servicePrice, { color: palette.primary }]}>{formatRupiah(service.default_price)}</Text>
                {isOwner ? (
                  <View style={styles.rowBtns}>
                    <Button label="Edit" variant="ghost" compact onPress={() => openService(service)} />
                    <Pressable accessibilityRole="button" accessibilityLabel={`Hapus ${service.name}`} onPress={() => void removeService(service)} style={styles.deleteBtn}>
                      <Trash2 size={16} color={palette.danger} />
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))
          )}
          <View style={styles.actions}>
            {isOwner ? <Button label="Tambah jasa servis" icon={Plus} variant="secondary" onPress={() => openService()} /> : null}
            <Button label="Buka kasir servis" onPress={() => router.push(route("cashier"))} />
          </View>
        </Card>
      )}

      <Modal visible={modal} transparent animationType="fade" onRequestClose={() => setModal(false)}>
        <View style={styles.modalScrim}>
          <View style={[styles.modalCard, { borderColor: palette.focus, backgroundColor: palette.raised }]}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>{editing ? "Ubah jasa servis" : "Tambah jasa servis"}</Text>
            <Field label="Nama jasa" value={serviceName} onChangeText={setServiceName} placeholder="Contoh: Ganti LCD" />
            <Field label="Tarif standar (Rp)" value={servicePrice} onChangeText={setServicePrice} keyboardType="numeric" placeholder="150000" />
            <Field label="Estimasi menit (opsional)" value={minutes} onChangeText={setMinutes} keyboardType="numeric" placeholder="60" />
            <View style={styles.actions}>
              <Button label="Batal" variant="ghost" onPress={() => setModal(false)} />
              <Button label="Simpan jasa" loading={saving} onPress={() => void saveService()} />
            </View>
          </View>
        </View>
      </Modal>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  sub: { fontSize: 12, lineHeight: 17 },
  twoFields: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8, marginTop: 4 },
  referencePhoto: { width: "100%", height: 200, borderRadius: radius.field, borderWidth: 1 },
  photoGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  photoCard: { width: "47%", flexGrow: 1, borderWidth: 1, borderRadius: radius.field, overflow: "hidden" },
  photoThumb: { width: "100%", height: 130 },
  photoFoot: { padding: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  deleteBtn: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  modalScrim: { flex: 1, padding: space[4], backgroundColor: "rgba(33,33,33,0.58)", justifyContent: "center" },
  modalCard: { padding: space[4], gap: space[3], borderRadius: radius.sheet, borderWidth: 1 },
  modalTitle: { fontSize: 19, fontWeight: "800" },
  serviceRow: {
    minHeight: 64,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  serviceName: { fontSize: 14, fontWeight: "700" },
  servicePrice: { fontSize: 13, fontFamily: "monospace", fontWeight: "700" },
  rowBtns: { flexDirection: "row", alignItems: "center", gap: 2 },
});

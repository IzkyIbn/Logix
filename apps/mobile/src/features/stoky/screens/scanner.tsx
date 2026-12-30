import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Image, Keyboard, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View, type GestureResponderEvent } from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { CameraView, useCameraPermissions, type FocusMode } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import {
  Camera,
  Check,
  ChevronRight,
  Flashlight,
  Focus,
  History,
  ImagePlus,
  ScanLine,
  Search,
  ShoppingBag,
  TrendingUp,
  X,
} from "lucide-react-native";
import { AppShell } from "@/components/stoky/app-shell";
import {
  BodyText,
  Button,
  Callout,
  Card,
  Chip,
  Field,
  ModalKeyboardFrame,
  SectionTitle,
  StatCard,
  StateView,
} from "@/components/stoky/ui";
import { logixApi } from "@/features/logix/api";
import {
  getLastScanResult,
  makeSyntheticScanResult,
  setCashierPrefill,
  setLastScanResult,
} from "@/features/logix/cashier-draft";
import {
  useLearningSummary,
  usePhoneModel,
  usePhoneModels,
  useScanHistory,
} from "@/features/logix/hooks";
import { formatDateTime, type ScanResultDto, type SparepartDto } from "@/features/logix/types";
import { PartCard } from "@/features/stoky/shared";
import { useThemeColors } from "@/lib/accessibility-context";
import { errorMessage, resolveMediaUrl } from "@/lib/api/client";
import { radius } from "@/theme/tokens";

const POPULAR_BRAND_CHOICES = [
  "OPPO",
  "Vivo",
  "Xiaomi / Redmi",
  "Samsung",
  "Realme",
  "iPhone",
  "Infinix",
  "POCO",
  "Tecno",
  "itel",
  "iQOO",
  "ASUS",
  "Huawei",
  "Honor",
  "Nokia",
  "Motorola",
  "Advan",
  "Polytron",
  "ZTE",
] as const;

const route = (screen: string, params?: Record<string, string>) => ({
  pathname: "/[screen]" as const,
  params: { screen, ...params },
});

function prettyFeature(value: string) {
  const labels: Record<string, string> = {
    dalam_layar: "Di layar (in-display)",
    samping_tombol_power: "Di tombol power samping",
    tengah_atas: "Di tengah punggung",
    tengah_punggung: "Di tengah punggung",
    dalam_modul_kamera: "Di dalam modul kamera",
    samping_modul: "Di samping modul kamera",
    tidak_ada: "Tidak ada",
    usb_c: "USB-C",
    micro_usb: "Micro-USB",
    lightning: "Lightning",
    bawah: "Di bawah",
    atas: "Di atas",
  };
  return labels[value] ?? value.replaceAll("_", " ").replaceAll("-", " ");
}

export function ScanCameraScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [focusMode, setFocusMode] = useState<FocusMode>("off");
  const [focusing, setFocusing] = useState(false);
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const focusPulseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusRingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    return () => {
      if (focusPulseTimer.current) clearTimeout(focusPulseTimer.current);
      if (focusRingTimer.current) clearTimeout(focusRingTimer.current);
    };
  }, []);

  function triggerRefocus(point?: { x: number; y: number }) {
    if (focusPulseTimer.current) clearTimeout(focusPulseTimer.current);
    if (focusRingTimer.current) clearTimeout(focusRingTimer.current);
    if (point) setFocusPoint(point);
    setFocusing(true);
    // Briefly pulse focus lock then return to continuous autofocus ("off" in expo-camera) to force a fresh AF sweep.
    setFocusMode("on");
    focusPulseTimer.current = setTimeout(() => {
      setFocusMode("off");
      setFocusing(false);
    }, 200);
    focusRingTimer.current = setTimeout(() => {
      setFocusPoint(null);
    }, 950);
  }

  function handleCameraTap(event: GestureResponderEvent) {
    const { locationX, locationY } = event.nativeEvent;
    triggerRefocus({ x: locationX, y: locationY });
  }

  function closeCamera() {
    setTorchOn(false);
    setFocusPoint(null);
    setFocusing(false);
    setFocusMode("off");
    setCameraOpen(false);
  }
  const [uploading, setUploading] = useState(false);
  const [photo, setPhoto] = useState<{ uri: string; mimeType?: string | null; base64?: string | null } | null>(null);
  const [cameraCloseup, setCameraCloseup] = useState<{ uri: string; mimeType?: string | null; base64?: string | null } | null>(null);
  const [framePortsPhoto, setFramePortsPhoto] = useState<{ uri: string; mimeType?: string | null; base64?: string | null } | null>(null);
  const [selectedBrand, setSelectedBrand] = useState<string | null>(null);
  const [modelHintInput, setModelHintInput] = useState("");

  const [codeInput, setCodeInput] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [addModelOpen, setAddModelOpen] = useState(false);
  const [newBrand, setNewBrand] = useState("OPPO");
  const [newModelName, setNewModelName] = useState("");
  const [savingNewModel, setSavingNewModel] = useState(false);
  const [codeLookup, setCodeLookup] = useState<{
    code: string;
    codeMatch: string;
    unregisteredCode: boolean;
    candidates: { id: string; brand: string; modelName: string; code: string; score: number }[];
    compatibleSpareparts: SparepartDto[];
  } | null>(null);

  async function registerNewCodeModel() {
    if (!codeLookup?.code || !newBrand.trim() || !newModelName.trim() || savingNewModel) return;
    Keyboard.dismiss();
    setSavingNewModel(true);
    try {
      const created = await logixApi.createPhoneModel({
        brand: newBrand.trim(),
        modelName: newModelName.trim(),
        codes: [{ code: codeLookup.code }],
        cameraCount: 2,
        cameraLayout: "2-vertikal",
        cameraShape: "persegi_panjang",
        cameraPosition: "kiri_atas",
        cameraModuleWidthRatio: 0.25,
        flashPosition: "dalam_modul",
        hasBackFingerprintSensor: false,
        fingerprintPosition: "tidak_ada",
      });
      await queryClient.invalidateQueries({ queryKey: ["phone-models"] });
      setAddModelOpen(false);
      setNewModelName("");
      setLastScanResult(
        makeSyntheticScanResult({
          id: created.id,
          brand: newBrand.trim(),
          modelName: newModelName.trim(),
          code: codeLookup.code,
          compatibleSpareparts: [],
        }),
      );
      setCodeLookup(null);
      router.push(route("scan-result"));
    } catch (error) {
      Alert.alert("Gagal menambah tipe HP", errorMessage(error));
    } finally {
      setSavingNewModel(false);
    }
  }

  async function takeNativePhoto() {
    if (capturing || uploading) return;
    Keyboard.dismiss();
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Izin kamera belum diberikan", "Aktifkan izin kamera untuk memotret bagian belakang HP.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.88,
      base64: true,
    });
    if (!result.canceled && result.assets[0]) {
      setPhoto({
        uri: result.assets[0].uri,
        mimeType: result.assets[0].mimeType ?? "image/jpeg",
        base64: result.assets[0].base64,
      });
      setCameraCloseup(null);
      setFramePortsPhoto(null);
      setSelectedBrand(null);
      setModelHintInput("");
      setCameraOpen(false);
    }
  }

  async function takeExtraPhoto(role: "camera_closeup" | "frame_ports", source: "camera" | "gallery") {
    if (capturing || uploading) return;
    if (source === "camera") {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert("Izin kamera belum diberikan", "Aktifkan izin kamera untuk mengambil foto tambahan.");
        return;
      }
    }
    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.88, base64: true })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.88, base64: true });
    if (!result.canceled && result.assets[0]) {
      const picked = {
        uri: result.assets[0].uri,
        mimeType: result.assets[0].mimeType ?? "image/jpeg",
        base64: result.assets[0].base64,
      };
      if (role === "camera_closeup") setCameraCloseup(picked);
      else setFramePortsPhoto(picked);
    }
  }

  function promptExtraPhoto(role: "camera_closeup" | "frame_ports") {
    const title = role === "camera_closeup" ? "Foto dekat modul kamera" : "Foto bingkai & port bawah";
    const msg =
      role === "camera_closeup"
        ? "Arahkan dekat ke modul kamera agar ukuran lensa, flash, dan tulisan MP terlihat tajam."
        : "Foto bagian bawah/samping HP untuk melihat lubang cas (USB-C / Micro-USB), jack 3.5mm, dan tombol power.";
    Alert.alert(title, msg, [
      { text: "Batal", style: "cancel" },
      { text: "Dari galeri", onPress: () => void takeExtraPhoto(role, "gallery") },
      { text: "Ambil foto", onPress: () => void takeExtraPhoto(role, "camera") },
    ]);
  }

  async function openCamera() {
    Keyboard.dismiss();
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        Alert.alert("Izin kamera belum diberikan", "Aktifkan izin kamera untuk memotret bagian belakang HP.");
        return;
      }
    }
    setPhoto(null);
    setSelectedBrand(null);
    setModelHintInput("");
    setTorchOn(false);
    setFocusMode("off");
    setCameraOpen(true);
  }

  async function capture() {
    if (!cameraRef.current || capturing) return;
    setCapturing(true);
    try {
      const result = await cameraRef.current.takePictureAsync({ quality: 0.92, base64: true });
      if (result?.uri) {
        setPhoto({ uri: result.uri, mimeType: "image/jpeg", base64: result.base64 });
        setCameraCloseup(null);
        setFramePortsPhoto(null);
        setSelectedBrand(null);
        setModelHintInput("");
        closeCamera();
      }
    } catch {
      Alert.alert("Foto gagal diambil", "Coba ulangi atau pilih foto dari galeri.");
    } finally {
      setCapturing(false);
    }
  }

  async function gallery() {
    Keyboard.dismiss();
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.88,
      base64: true,
    });
    if (!result.canceled && result.assets[0]) {
      setPhoto({
        uri: result.assets[0].uri,
        mimeType: result.assets[0].mimeType ?? "image/jpeg",
        base64: result.assets[0].base64,
      });
      setCameraCloseup(null);
      setFramePortsPhoto(null);
      setSelectedBrand(null);
      setModelHintInput("");
      setCameraOpen(false);
    }
  }

  async function submitScan(
    file: { uri: string; mimeType?: string | null; base64?: string | null },
    brandChoice: string | null,
  ) {
    if (uploading) return;
    Keyboard.dismiss();
    setUploading(true);
    try {
      const brandHint = brandChoice && brandChoice !== "Tidak tahu" ? brandChoice : null;
      const extraImages: { role: "camera_closeup" | "frame_ports"; imageBase64: string; mimeType?: string }[] = [];
      if (cameraCloseup?.base64) {
        extraImages.push({
          role: "camera_closeup",
          imageBase64: cameraCloseup.base64,
          mimeType: cameraCloseup.mimeType ?? "image/jpeg",
        });
      }
      if (framePortsPhoto?.base64) {
        extraImages.push({
          role: "frame_ports",
          imageBase64: framePortsPhoto.base64,
          mimeType: framePortsPhoto.mimeType ?? "image/jpeg",
        });
      }
      const scanResult = await logixApi.scanPhoto(file, {
        brandHint,
        modelHint: modelHintInput.trim() || null,
        ...(extraImages.length ? { extraImages } : {}),
      });
      setLastScanResult({ ...scanResult, localPhotoUri: file.uri });
      await queryClient.invalidateQueries({ queryKey: ["scan-history"] });
      router.push(route("scan-result"));
    } catch (error) {
      Alert.alert("Pindai gagal diproses", errorMessage(error));
    } finally {
      setUploading(false);
    }
  }

  async function lookupCode() {
    const cleaned = codeInput.trim();
    if (cleaned.length < 2 || lookingUp) return;
    Keyboard.dismiss();
    setLookingUp(true);
    try {
      const data = await logixApi.lookupScanCode(cleaned);
      setCodeLookup(data);
    } catch (error) {
      Alert.alert("Pencarian kode gagal", errorMessage(error));
    } finally {
      setLookingUp(false);
    }
  }

  return (
    <AppShell
      screen="scan-camera"
      eyebrow="Pindai tipe HP"
      title="Kenali perangkat"
      description="Potret punggung HP (modul kamera, flash, sidik jari, dan kode model) atau ketik kode modelnya."
    >
      <Card>
        <SectionTitle title={cameraOpen ? "Kamera langsung aktif" : "Pindai punggung HP"} />
        {cameraOpen ? (
          <View style={[styles.cameraWrap, { borderColor: palette.borderStrong, backgroundColor: palette.dark }]}>
            <CameraView
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              facing="back"
              active={cameraOpen}
              autofocus={focusMode}
              enableTorch={torchOn}
              onCameraReady={() => triggerRefocus()}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ketuk layar untuk fokus ulang kamera"
              onPress={handleCameraTap}
              style={StyleSheet.absoluteFill}
            />
            {focusPoint ? (
              <View
                pointerEvents="none"
                style={[
                  styles.focusReticle,
                  {
                    borderColor: palette.yellow,
                    left: Math.max(12, focusPoint.x - 28),
                    top: Math.max(12, focusPoint.y - 28),
                  },
                ]}
              />
            ) : null}
            <View style={styles.cameraOverlay} pointerEvents="box-none">
              <View style={styles.cameraTopBar}>
                <View style={styles.cameraHintPill}>
                  <Text style={[styles.cameraHintText, { color: palette.darkText }]}>
                    {focusing ? "Memfokuskan..." : "Auto fokus aktif · Ketuk layar untuk fokus"}
                  </Text>
                </View>
                <View style={styles.cameraControls}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel={torchOn ? "Matikan senter" : "Nyalakan senter"}
                    onPress={() => setTorchOn((v) => !v)}
                    style={[
                      styles.cameraControlBtn,
                      torchOn ? { backgroundColor: palette.yellow } : null,
                    ]}
                  >
                    <Flashlight size={18} color={torchOn ? palette.dark : palette.darkText} strokeWidth={2.3} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel="Fokus ulang kamera"
                    onPress={() => triggerRefocus()}
                    style={styles.cameraControlBtn}
                  >
                    <Focus size={18} color={palette.darkText} strokeWidth={2.3} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel="Tutup kamera"
                    onPress={closeCamera}
                    style={styles.cameraControlBtn}
                  >
                    <X size={20} color={palette.darkText} strokeWidth={2.5} />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={[styles.scanFrame, { borderColor: palette.yellow }]} pointerEvents="none">
                <View style={[styles.scanLine, { backgroundColor: palette.yellow }]} />
              </View>

              <View style={styles.shutterBar}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel="Ambil foto sekarang"
                  disabled={capturing || uploading}
                  onPress={() => void capture()}
                  style={[styles.shutterRing, { borderColor: palette.surface }]}
                >
                  <View style={[styles.shutterCore, { backgroundColor: palette.yellow }]}>
                    <Camera size={24} color={palette.dark} strokeWidth={2.4} />
                  </View>
                </TouchableOpacity>
                <Text style={[styles.shutterLabel, { color: palette.darkText }]}>
                  {capturing ? "Mengambil foto..." : "Ketuk tombol kuning untuk memotret"}
                </Text>
              </View>
            </View>
          </View>
        ) : photo ? (
          <View style={[styles.previewWrap, { borderColor: palette.border, backgroundColor: palette.dark }]}>
            <Image source={{ uri: photo.uri }} style={styles.previewImage} resizeMode="contain" />
            <Text style={[styles.cameraTip, { color: palette.darkText }]}>
              {uploading
                ? "Memeriksa foto dan mencocokkan tipe HP..."
                : "Foto siap. Pilih merek HP di bawah."}
            </Text>
          </View>
        ) : (
          <TouchableOpacity
            activeOpacity={0.86}
            accessibilityRole="button"
            accessibilityLabel="Ambil foto punggung HP"
            disabled={uploading}
            onPress={() => void takeNativePhoto()}
            style={[styles.previewWrap, { borderColor: palette.border, backgroundColor: palette.dark }]}
          >
            <View style={[styles.previewFrame, { borderColor: palette.yellow }]}>
              <View style={[styles.previewCameraCircle, { backgroundColor: palette.yellow }]}>
                <Camera size={28} color={palette.dark} strokeWidth={2.3} />
              </View>
              <Text style={[styles.previewTapTitle, { color: palette.darkText }]}>
                Ketuk untuk Ambil Foto
              </Text>
            </View>
            <Text style={[styles.cameraTip, { color: palette.darkCaption }]}>
              Tips foto tajam: lepas casing, hindari pantulan, dan masukkan punggung penuh dari modul kamera sampai tulisan kecil di bawah.
            </Text>
          </TouchableOpacity>
        )}

        {cameraOpen ? (
          <View style={styles.actionStack}>
            <Button
              label={capturing ? "Mengambil foto..." : "Ambil foto sekarang"}
              icon={Camera}
              fullWidth
              loading={capturing || uploading}
              onPress={() => void capture()}
            />
            <Button label="Tutup kamera" variant="ghost" fullWidth onPress={closeCamera} />
          </View>
        ) : photo ? (
          <View style={styles.brandStepBox}>
            <SectionTitle title="Langkah 2: Ini merek HP apa?" />
            <BodyText muted style={{ fontSize: 13 }}>
              Pilih merek HP yang difoto agar pencocokan lebih tepat.
            </BodyText>
            <View style={styles.wrapRow}>
              {POPULAR_BRAND_CHOICES.map((brand) => (
                <Chip
                  key={brand}
                  label={brand}
                  selected={selectedBrand === brand}
                  onPress={() => setSelectedBrand(brand)}
                />
              ))}
              <Chip
                label="Tidak tahu mereknya"
                selected={selectedBrand === "Tidak tahu"}
                tone={selectedBrand === "Tidak tahu" ? "purple" : "default"}
                onPress={() => setSelectedBrand("Tidak tahu")}
              />
            </View>
            <View style={[styles.extraBox, { borderColor: palette.border, backgroundColor: palette.bg }]}>
              <Text style={[styles.extraTitle, { color: palette.text }]}>
                Foto tambahan (opsional, membantu tipe mirip)
              </Text>
              <View style={styles.actionPair}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  disabled={uploading}
                  onPress={() => promptExtraPhoto("camera_closeup")}
                  style={[
                    styles.extraSlot,
                    {
                      borderColor: cameraCloseup ? palette.yellow : palette.borderStrong,
                      backgroundColor: palette.surface,
                    },
                  ]}
                >
                  {cameraCloseup ? (
                    <Image source={{ uri: cameraCloseup.uri }} style={styles.extraThumb} resizeMode="cover" />
                  ) : (
                    <Camera size={18} color={palette.textSecondary} />
                  )}
                  <Text style={[styles.extraSlotLabel, { color: palette.text }]} numberOfLines={1}>
                    {cameraCloseup ? "Dekat kamera (siap)" : "+ Dekat kamera"}
                  </Text>
                  {cameraCloseup ? (
                    <TouchableOpacity
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityLabel="Hapus foto dekat kamera"
                      onPress={() => setCameraCloseup(null)}
                      style={styles.extraClear}
                    >
                      <X size={14} color={palette.caption} />
                    </TouchableOpacity>
                  ) : null}
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  disabled={uploading}
                  onPress={() => promptExtraPhoto("frame_ports")}
                  style={[
                    styles.extraSlot,
                    {
                      borderColor: framePortsPhoto ? palette.yellow : palette.borderStrong,
                      backgroundColor: palette.surface,
                    },
                  ]}
                >
                  {framePortsPhoto ? (
                    <Image source={{ uri: framePortsPhoto.uri }} style={styles.extraThumb} resizeMode="cover" />
                  ) : (
                    <Camera size={18} color={palette.textSecondary} />
                  )}
                  <Text style={[styles.extraSlotLabel, { color: palette.text }]} numberOfLines={1}>
                    {framePortsPhoto ? "Bingkai & port (siap)" : "+ Bingkai & port"}
                  </Text>
                  {framePortsPhoto ? (
                    <TouchableOpacity
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityLabel="Hapus foto bingkai dan port"
                      onPress={() => setFramePortsPhoto(null)}
                      style={styles.extraClear}
                    >
                      <X size={14} color={palette.caption} />
                    </TouchableOpacity>
                  ) : null}
                </TouchableOpacity>
              </View>
            </View>

            <Field
              label="Seri atau kode di stiker belakang (opsional)"
              value={modelHintInput}
              onChangeText={setModelHintInput}
              placeholder="Contoh: A57 2022, Redmi Note 11, CPH2387"
              returnKeyType="done"
              keyboardScrollOffset={96}
            />
            <Button
              label={
                selectedBrand && selectedBrand !== "Tidak tahu"
                  ? `Deteksi HP ${selectedBrand} (${1 + (cameraCloseup ? 1 : 0) + (framePortsPhoto ? 1 : 0)} foto)`
                  : `Deteksi Tipe HP (${1 + (cameraCloseup ? 1 : 0) + (framePortsPhoto ? 1 : 0)} foto)`
              }
              icon={ScanLine}
              fullWidth
              loading={uploading}
              disabled={!selectedBrand}
              onPress={() => void submitScan(photo, selectedBrand)}
            />
            <View style={styles.actionPair}>
              <View style={{ flex: 1 }}>
                <Button
                  label="Foto ulang"
                  icon={Camera}
                  variant="secondary"
                  compact
                  fullWidth
                  disabled={uploading}
                  onPress={() => void takeNativePhoto()}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label="Pilih galeri"
                  icon={ImagePlus}
                  variant="ghost"
                  compact
                  fullWidth
                  disabled={uploading}
                  onPress={() => void gallery()}
                />
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.actionStack}>
            <Button
              label="Ambil Foto HP"
              icon={Camera}
              fullWidth
              loading={uploading}
              onPress={() => void takeNativePhoto()}
            />
            <View style={styles.actionPair}>
              <View style={{ flex: 1 }}>
                <Button
                  label="Kamera langsung"
                  icon={ScanLine}
                  variant="secondary"
                  compact
                  fullWidth
                  loading={uploading}
                  onPress={() => void openCamera()}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label="Pilih galeri"
                  icon={ImagePlus}
                  variant="secondary"
                  compact
                  fullWidth
                  loading={uploading}
                  onPress={() => void gallery()}
                />
              </View>
            </View>
          </View>
        )}
      </Card>

      <Card>
        <SectionTitle title="Ketik kode model manual" />
        <BodyText muted style={{ fontSize: 13 }}>
          Jika tulisan di punggung HP terbaca jelas (misalnya SM-A125F, M2101K7AG, CPH1853), ketik langsung di sini.
        </BodyText>
        <Field
          label="Kode model HP"
          value={codeInput}
          onChangeText={setCodeInput}
          placeholder="Contoh: SM-A125F"
          autoCapitalize="characters"
          returnKeyType="search"
          keyboardScrollOffset={96}
          onSubmitEditing={() => void lookupCode()}
        />
        <Button
          label="Cari kode model"
          icon={Search}
          variant="secondary"
          fullWidth
          loading={lookingUp}
          disabled={codeInput.trim().length < 2}
          onPress={() => void lookupCode()}
        />

        {codeLookup ? (
          codeLookup.unregisteredCode ? (
            <View style={{ gap: 8 }}>
              <Callout
                title={`Kode ${codeLookup.code} belum ada di katalog`}
                message="Anda bisa langsung mendaftarkan kode model baru ini ke katalog Cloudflare agar pindaian berikutnya langsung mengenalinya."
                tone="warning"
              />
              <Button
                label={`Daftarkan kode ${codeLookup.code}`}
                variant="secondary"
                compact
                fullWidth
                onPress={() => {
                  setNewModelName("");
                  setAddModelOpen(true);
                }}
              />
            </View>
          ) : (
            <View style={{ gap: 6 }}>
              {codeLookup.candidates.map((item) => (
                <Pressable
                  key={`${item.id}-${item.code}`}
                  accessibilityRole="button"
                  onPress={async () => {
                    const parts = await logixApi.getPhoneModelSpareparts(item.id).catch(() => codeLookup.compatibleSpareparts);
                    setLastScanResult(makeSyntheticScanResult({ ...item, compatibleSpareparts: parts }));
                    router.push(route("scan-result"));
                  }}
                  style={[styles.manualResult, { borderBottomColor: palette.border }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.manualName, { color: palette.text }]}>
                      {item.brand} {item.modelName}
                    </Text>
                    <Text style={[styles.sub, { color: palette.caption }]}>{item.code}</Text>
                  </View>
                  <ChevronRight size={18} color={palette.primary} />
                </Pressable>
              ))}
            </View>
          )
        ) : null}
      </Card>

      <Card>
        <SectionTitle title="Riwayat & catatan koreksi" />
        <View style={styles.actionPair}>
          <View style={{ flex: 1 }}>
            <Button label="Riwayat pindai" icon={History} variant="secondary" compact fullWidth onPress={() => router.push(route("scan-history"))} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="Catatan koreksi" icon={TrendingUp} variant="secondary" compact fullWidth onPress={() => router.push(route("learning-summary"))} />
          </View>
        </View>
      </Card>

      <Modal
        visible={addModelOpen}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => {
          Keyboard.dismiss();
          setAddModelOpen(false);
        }}
      >
        <ModalKeyboardFrame>
          <View style={[styles.addModalCard, { borderColor: palette.borderStrong, backgroundColor: palette.surface }]}>
            <Text style={[styles.resultTitle, { color: palette.text }]}>Tambah tipe HP baru</Text>
            <BodyText muted style={{ fontSize: 12 }}>
              Kode model {codeLookup?.code ?? ""} akan disimpan ke katalog Cloudflare D1.
            </BodyText>
            <View style={styles.wrapRow}>
              {POPULAR_BRAND_CHOICES.slice(0, 10).map((b) => (
                <Chip key={b} label={b} selected={newBrand === b} onPress={() => setNewBrand(b)} small />
              ))}
            </View>
            <Field
              label="Merek HP"
              value={newBrand}
              onChangeText={setNewBrand}
              placeholder="Contoh: Samsung, OPPO, Vivo"
              returnKeyType="next"
            />
            <Field
              label="Nama model"
              value={newModelName}
              onChangeText={setNewModelName}
              placeholder="Contoh: Galaxy A16 5G"
              returnKeyType="done"
              keyboardScrollOffset={88}
              onSubmitEditing={() => void registerNewCodeModel()}
            />
            <View style={styles.actions}>
              <Button
                label="Batal"
                variant="ghost"
                onPress={() => {
                  Keyboard.dismiss();
                  setAddModelOpen(false);
                }}
              />
              <Button
                label="Simpan model"
                loading={savingNewModel}
                disabled={!newBrand.trim() || !newModelName.trim()}
                onPress={() => void registerNewCodeModel()}
              />
            </View>
          </View>
        </ModalKeyboardFrame>
      </Modal>
    </AppShell>
  );
}

export function ScanResultScreen({ modelId }: { modelId?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const [resultOverride, setResultOverride] = useState<(ScanResultDto & { localPhotoUri?: string }) | null>(() => getLastScanResult());
  const modelQuery = usePhoneModel(!resultOverride && modelId ? modelId : undefined);
  const allModelsQuery = usePhoneModels();

  const [showCorrection, setShowCorrection] = useState(false);
  const [correctionSearch, setCorrectionSearch] = useState("");
  const [correctCodeInput, setCorrectCodeInput] = useState("");
  const [busyAction, setBusyAction] = useState(false);
  const [confirmedLabel, setConfirmedLabel] = useState<string | null>(null);

  const result = useMemo<(ScanResultDto & { localPhotoUri?: string }) | null>(() => {
    if (resultOverride) return resultOverride;
    if (!modelQuery.data) return null;
    const m = modelQuery.data;
    return makeSyntheticScanResult({
      id: m.id,
      brand: m.brand,
      modelName: m.model_name,
      code: m.codes[0]?.code ?? "",
      compatibleSpareparts: m.compatibleSpareparts,
    });
  }, [resultOverride, modelQuery.data]);

  const topCandidate = result?.candidates[0];
  const topModelDetailQuery = usePhoneModel(topCandidate?.id);
  const sharedPhotoCount = topModelDetailQuery.data?.photoCount ?? topModelDetailQuery.data?.photos?.length ?? 0;
  const maxPhotosPerModel = topModelDetailQuery.data?.maxPhotosPerModel ?? 10;
  const photoQuotaFull = sharedPhotoCount >= maxPhotosPerModel;
  const [addingRefPhoto, setAddingRefPhoto] = useState(false);

  const allModels = useMemo(() => allModelsQuery.data?.data ?? [], [allModelsQuery.data]);
  const filteredModels = useMemo(() => {
    const q = correctionSearch.trim().toLowerCase();
    const brandHint = result?.brandHint?.toLowerCase() ?? "";
    if (!q) {
      if (brandHint) {
        const byBrand = allModels.filter((item) => item.brand.toLowerCase().includes(brandHint) || brandHint.includes(item.brand.toLowerCase()));
        if (byBrand.length > 0) return byBrand.slice(0, 10);
      }
      return allModels.slice(0, 10);
    }
    return allModels
      .filter((item) => `${item.brand} ${item.model_name} ${item.model_codes ?? ""}`.toLowerCase().includes(q))
      .slice(0, 10);
  }, [allModels, correctionSearch, result?.brandHint]);

  async function answerQuestion(clarificationId: string, answer: string | null) {
    if (!result?.scanLogId || busyAction) return;
    setBusyAction(true);
    try {
      const res = await logixApi.answerClarification(result.scanLogId, clarificationId, answer);
      setResultOverride({
        ...result,
        candidates: res.candidates.length ? res.candidates : result.candidates,
        questions: result.questions.filter((q) => q.id !== clarificationId),
        compatibleSpareparts: res.compatibleSpareparts,
        manualRequired: res.candidates.length === 0,
      });
      if (res.decidedModelId) {
        setConfirmedLabel("Tipe HP dipastikan dari jawaban ciri punggung.");
      }
    } catch (error) {
      Alert.alert("Gagal mengirim jawaban", errorMessage(error));
    } finally {
      setBusyAction(false);
    }
  }

  async function confirmTop() {
    if (!result || !topCandidate || busyAction) return;
    if (!result.scanLogId) {
      setConfirmedLabel(`Dipilih: ${topCandidate.brand} ${topCandidate.modelName}`);
      return;
    }
    setBusyAction(true);
    try {
      const res = await logixApi.confirmScan(result.scanLogId, topCandidate.id);
      setResultOverride({ ...result, compatibleSpareparts: res.compatibleSpareparts });
      const quotaNote =
        res.photoLimitReached && res.maxPhotosPerModel
          ? ` (kuota ${res.photoCount}/${res.maxPhotosPerModel} foto penuh)`
          : res.photoCount !== undefined && res.maxPhotosPerModel
            ? ` (${res.photoCount}/${res.maxPhotosPerModel} foto bersama)`
            : "";
      setConfirmedLabel(`Terkonfirmasi: ${res.brand} ${res.modelName}${quotaNote}`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["scan-history"] }),
        queryClient.invalidateQueries({ queryKey: ["phone-model", topCandidate.id] }),
        queryClient.invalidateQueries({ queryKey: ["learning-summary"] }),
      ]);
    } catch (error) {
      Alert.alert("Konfirmasi gagal", errorMessage(error));
    } finally {
      setBusyAction(false);
    }
  }

  async function uploadRefPhoto(source: "camera" | "gallery") {
    if (!topCandidate || addingRefPhoto || photoQuotaFull) return;
    if (source === "camera") {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert("Izin kamera belum diberikan", "Aktifkan izin kamera untuk mengambil foto referensi punggung.");
        return;
      }
    }
    const picked =
      source === "camera"
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.85, base64: true })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85, base64: true });
    if (picked.canceled || !picked.assets[0]) return;
    setAddingRefPhoto(true);
    try {
      const asset = picked.assets[0];
      const res = await logixApi.uploadPhoneModelPhoto(
        topCandidate.id,
        { uri: asset.uri, mimeType: asset.mimeType ?? "image/jpeg", base64: asset.base64 },
        "Foto punggung referensi",
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["phone-model", topCandidate.id] }),
        queryClient.invalidateQueries({ queryKey: ["phone-models"] }),
        queryClient.invalidateQueries({ queryKey: ["learning-summary"] }),
      ]);
      Alert.alert(
        res.deduplicated ? "Foto sudah tersimpan" : "Foto tersimpan ke database bersama",
        res.deduplicated
          ? `Foto yang sama sudah ada untuk ${topCandidate.brand} ${topCandidate.modelName} (${res.photoCount}/${res.maxPhotosPerModel} foto).`
          : `Foto punggung ${topCandidate.brand} ${topCandidate.modelName} sekarang bisa dipakai semua akun (${res.photoCount}/${res.maxPhotosPerModel} foto).`,
      );
    } catch (error) {
      Alert.alert("Gagal menambah foto referensi", errorMessage(error));
    } finally {
      setAddingRefPhoto(false);
    }
  }

  function promptAddRefPhoto() {
    if (!topCandidate || addingRefPhoto) return;
    if (photoQuotaFull) {
      Alert.alert(
        "Kuota foto penuh",
        `Model ${topCandidate.brand} ${topCandidate.modelName} sudah memiliki ${sharedPhotoCount}/${maxPhotosPerModel} foto di database bersama.`,
      );
      return;
    }
    Alert.alert(
      "Tambah foto belakang ke database bersama",
      `Foto akan bergabung ke database Cloudflare untuk semua akun (${sharedPhotoCount}/${maxPhotosPerModel} foto terisi).`,
      [
        { text: "Batal", style: "cancel" },
        { text: "Dari galeri", onPress: () => void uploadRefPhoto("gallery") },
        { text: "Ambil foto", onPress: () => void uploadRefPhoto("camera") },
      ],
    );
  }

  async function applyCorrection(targetId: string, targetBrand: string, targetName: string, targetCode: string) {
    if (!result || busyAction) return;
    setBusyAction(true);
    try {
      if (result.scanLogId) {
        const res = await logixApi.correctScan(result.scanLogId, targetId, correctCodeInput.trim() || undefined);
        setResultOverride({
          ...result,
          candidates: [{ id: targetId, brand: targetBrand, modelName: targetName, code: correctCodeInput.trim() || targetCode, score: 1 }],
          questions: [],
          compatibleSpareparts: res.compatibleSpareparts,
          manualRequired: false,
          reason: res.message,
        });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["scan-history"] }),
          queryClient.invalidateQueries({ queryKey: ["learning-summary"] }),
          queryClient.invalidateQueries({ queryKey: ["phone-models"] }),
          queryClient.invalidateQueries({ queryKey: ["phone-model", targetId] }),
        ]);
        Alert.alert("Koreksi tersimpan", res.message);
      } else {
        const parts = await logixApi.getPhoneModelSpareparts(targetId);
        setResultOverride(makeSyntheticScanResult({ id: targetId, brand: targetBrand, modelName: targetName, code: targetCode, compatibleSpareparts: parts }));
      }
      setShowCorrection(false);
      setConfirmedLabel(`Dikoreksi ke ${targetBrand} ${targetName}`);
    } catch (error) {
      Alert.alert("Koreksi gagal disimpan", errorMessage(error));
    } finally {
      setBusyAction(false);
    }
  }

  function addToCashier(part?: SparepartDto) {
    if (!topCandidate) return;
    setCashierPrefill({
      phoneModelId: topCandidate.id,
      phoneBrand: topCandidate.brand,
      phoneModelName: topCandidate.modelName,
      scanLogId: result?.scanLogId || undefined,
      ...(part ? { spareparts: [{ id: part.id, qty: 1 }] } : {}),
    });
    router.push(route("cashier"));
  }

  const photoUri = resolveMediaUrl(result?.imageUrl) ?? result?.localPhotoUri ?? null;
  const isSavedCorrection = Boolean(result?.reused && topCandidate && topCandidate.score >= 0.99);
  const isUncertain = Boolean(
    !isSavedCorrection &&
      (result?.certainty === "uncertain" ||
        result?.manualRequired ||
        (topCandidate && topCandidate.score < 0.72)),
  );
  const hasModificationWarning = Boolean(
    result?.modifications &&
      (result.modifications.hasCase ||
        result.modifications.hasSkinOrSticker ||
        result.modifications.possibleAftermarketBack),
  );

  return (
    <AppShell screen="scan-result" eyebrow="Hasil pindai" title={topCandidate ? `${topCandidate.brand} ${topCandidate.modelName}` : "Pilih tipe HP"} description="Periksa hasil pengenalan lalu masukkan sparepart cocok ke kasir.">
      {!result && modelQuery.isLoading ? (
        <StateView kind="loading" title="Memuat hasil pindai" />
      ) : !result ? (
        <StateView
          kind="empty"
          title="Belum ada hasil pindai aktif"
          message="Ambil foto bagian belakang HP atau cari kode model terlebih dulu."
          actionLabel="Buka kamera pindai"
          onAction={() => router.push(route("scan-camera"))}
        />
      ) : (
        <>
          <Card>
            {photoUri ? (
              <Image
                source={{ uri: photoUri }}
                style={[styles.resultPhoto, { borderColor: palette.border, backgroundColor: palette.dark }]}
                resizeMode="contain"
              />
            ) : null}
            <View style={styles.resultHead}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.resultTitle, { color: palette.text }]}>
                  {topCandidate ? `${topCandidate.brand} ${topCandidate.modelName}` : "Belum dikenali"}
                </Text>
                <Text style={[styles.sub, { color: palette.caption }]}>
                  {result.detectedCode ? `Kode terbaca: ${result.detectedCode}` : topCandidate?.code ? `Kode katalog: ${topCandidate.code}` : "Tanpa kode terbaca"}
                  {topCandidate ? ` · Yakin ${Math.round(topCandidate.score * 100)}%` : ""}
                  {result.photoCount && result.photoCount > 1 ? ` · ${result.photoCount} foto` : ""}
                </Text>
              </View>
            </View>
            <View style={styles.wrapRow}>
              <Chip
                label={
                  isSavedCorrection
                    ? "KOREKSI TERSIMPAN"
                    : result.matchMethod === "code"
                      ? "KODE MODEL"
                      : result.matchMethod === "camera"
                        ? "DETEKSI FOTO"
                        : "MANUAL"
                }
                tone={isUncertain ? "warning" : "success"}
                small
              />
              {isUncertain ? <Chip label="Belum pasti" tone="warning" small /> : null}
              {result.brandHint ? <Chip label={`Merek: ${result.brandHint}`} selected small /> : null}
            </View>

            {hasModificationWarning ? (
              <Callout
                title="Terdeteksi casing, skin, atau tutup belakang pengganti"
                message={
                  result.modifications?.note ||
                  "Hasil belum pasti karena bodi tertutup casing, skin, atau tutup belakang pengganti. Lepaskan casing atau cek kode model tercetak."
                }
                tone="warning"
              />
            ) : null}

            {result.twinModels && result.twinModels.length >= 2 ? (
              <Callout
                title="Tipe kembar fisik"
                message={`${result.twinModels.join(" / ")} memiliki bentuk kamera dan bodi hampir sama. Pastikan lewat kode model di punggung bawah atau menu Tentang Ponsel.`}
                tone="warning"
              />
            ) : null}

            {result.reason ? (
              <Callout
                title={confirmedLabel ?? (isUncertain ? "Belum pasti, perlu konfirmasi" : "Hasil pemeriksaan foto")}
                message={
                  result.ocrText
                    ? `${result.reason}\nTeks terbaca di punggung: "${result.ocrText}"`
                    : result.reason
                }
                tone={isUncertain ? "warning" : "success"}
              />
            ) : null}

            {result.features &&
            (result.features.cameraCount !== null ||
              result.features.cameraShape ||
              result.features.portType ||
              result.features.frameEdge ||
              result.features.fingerprintPosition) ? (
              <View style={styles.wrapRow}>
                {result.features.cameraCount !== null ? (
                  <Chip label={`${result.features.cameraCount} lensa`} small />
                ) : null}
                {result.features.cameraShape ? (
                  <Chip label={`Modul ${prettyFeature(result.features.cameraShape)}`} small />
                ) : null}
                {result.features.cameraLayout ? (
                  <Chip label={prettyFeature(result.features.cameraLayout)} small />
                ) : null}
                {result.features.portType ? (
                  <Chip label={`Port ${result.features.portType === "usb_c" ? "USB-C" : result.features.portType === "micro_usb" ? "Micro-USB" : "Lightning"}`} small />
                ) : null}
                {result.features.audioJack ? (
                  <Chip label={`Jack: ${prettyFeature(result.features.audioJack)}`} small />
                ) : null}
                {result.features.fingerprintPosition ? (
                  <Chip
                    label={
                      result.features.fingerprintPosition === "tidak_ada"
                        ? "Tanpa sidik jari belakang"
                        : result.features.fingerprintPosition === "dalam_layar"
                          ? "Sidik jari di layar"
                          : result.features.fingerprintPosition === "samping_tombol_power"
                            ? "Sidik jari samping"
                            : `Sidik jari: ${prettyFeature(result.features.fingerprintPosition)}`
                    }
                    small
                  />
                ) : null}
                {result.features.sideFingerprint === true && result.features.fingerprintPosition !== "samping_tombol_power" ? (
                  <Chip label="Sidik jari samping" small />
                ) : null}
                {result.features.frameEdge ? (
                  <Chip label={result.features.frameEdge === "flat" ? "Tepi datar" : "Tepi melengkung"} small />
                ) : null}
              </View>
            ) : null}

            {result.candidates.length > 1 ? (
              <View style={[styles.correctBox, { borderColor: palette.border, backgroundColor: palette.bg }]}>
                <SectionTitle title="Kandidat terdekat lainnya" />
                {result.candidates.slice(1).map((cand) => {
                  const refThumb = resolveMediaUrl(cand.referencePhotoUrl);
                  return (
                    <Pressable
                      key={cand.id}
                      accessibilityRole="button"
                      disabled={busyAction}
                      onPress={() => void applyCorrection(cand.id, cand.brand, cand.modelName, cand.code)}
                      style={[styles.manualResult, { borderBottomColor: palette.border }]}
                    >
                      {refThumb ? (
                        <Image
                          source={{ uri: refThumb }}
                          style={[styles.candThumb, { borderColor: palette.border, backgroundColor: palette.surface }]}
                          resizeMode="cover"
                        />
                      ) : null}
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.manualName, { color: palette.text }]}>
                          {cand.brand} {cand.modelName} ({Math.round(cand.score * 100)}%)
                        </Text>
                        <Text style={[styles.sub, { color: palette.caption }]} numberOfLines={2}>
                          {cand.reason ?? (cand.code ? `Kode ${cand.code}` : "Ketuk jika ini tipe yang benar")}
                        </Text>
                      </View>
                      <ChevronRight size={16} color={palette.primary} />
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <View style={styles.actions}>
              {topCandidate ? (
                <Button label="Konfirmasi benar" icon={Check} compact loading={busyAction} onPress={() => void confirmTop()} />
              ) : null}
              <Button label="Bukan ini" variant="secondary" compact onPress={() => setShowCorrection((v) => !v)} />
              {topCandidate ? (
                <Button
                  label={
                    photoQuotaFull
                      ? `Foto penuh (${sharedPhotoCount}/${maxPhotosPerModel})`
                      : `Tambah foto (${sharedPhotoCount}/${maxPhotosPerModel})`
                  }
                  icon={ImagePlus}
                  variant="secondary"
                  compact
                  loading={addingRefPhoto}
                  disabled={photoQuotaFull}
                  onPress={promptAddRefPhoto}
                />
              ) : null}
              {topCandidate ? (
                <Button label="Buka di kasir" icon={ShoppingBag} variant="ghost" compact onPress={() => addToCashier()} />
              ) : null}
            </View>

            {showCorrection ? (
              <View style={[styles.correctBox, { borderColor: palette.border, backgroundColor: palette.bg }]}>
                <Text style={[styles.questionTitle, { color: palette.text }]}>Pilih tipe HP yang benar</Text>
                <Field
                  label="Cari merek, model, atau kode"
                  value={correctionSearch}
                  onChangeText={setCorrectionSearch}
                  placeholder="Contoh: OPPO A57, Redmi Note 11, SM-A125F"
                  returnKeyType="search"
                  keyboardScrollOffset={170}
                />
                <Field
                  label="Kode model tercetak (opsional)"
                  value={correctCodeInput}
                  onChangeText={setCorrectCodeInput}
                  placeholder="Contoh: CPH2387"
                  autoCapitalize="characters"
                  returnKeyType="done"
                  keyboardScrollOffset={140}
                />
                {filteredModels.map((model) => (
                  <Pressable
                    key={model.id}
                    accessibilityRole="button"
                    onPress={() => {
                      Keyboard.dismiss();
                      void applyCorrection(model.id, model.brand, model.model_name, model.model_codes?.split(",")[0] ?? "");
                    }}
                    style={[styles.manualResult, { borderBottomColor: palette.border }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.manualName, { color: palette.text }]}>
                        {model.brand} {model.model_name}
                      </Text>
                      <Text style={[styles.sub, { color: palette.caption }]}>{model.model_codes ?? "Tanpa kode"}</Text>
                    </View>
                    <Check size={16} color={palette.primary} />
                  </Pressable>
                ))}
              </View>
            ) : null}
          </Card>

          {result.questions.length > 0 ? (
            <Card>
              <View style={styles.sectionHead}>
                <SectionTitle title="Pertanyaan penentu" />
                <Chip label={`${result.questions.length} tersisa`} tone="warning" small />
              </View>
              <Text style={[styles.questionTitle, { color: palette.text }]}>{result.questions[0].text}</Text>
              {result.questions[0].options.map((option) => (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  disabled={busyAction}
                  onPress={() => void answerQuestion(result.questions[0].id, option)}
                  style={[styles.answer, { borderColor: palette.border, backgroundColor: palette.bg }]}
                >
                  <Text style={[styles.answerText, { color: palette.text }]}>{prettyFeature(option)}</Text>
                  <ChevronRight size={16} color={palette.primary} />
                </Pressable>
              ))}
              <Button
                label="Lewati pertanyaan ini"
                variant="ghost"
                compact
                onPress={() => void answerQuestion(result.questions[0].id, null)}
              />
            </Card>
          ) : null}

          <Card>
            <SectionTitle title={`Sparepart cocok (${result.compatibleSpareparts.length})`} />
            {result.compatibleSpareparts.length === 0 ? (
              <BodyText muted style={{ fontSize: 13 }}>
                Belum ada sparepart yang terhubung untuk tipe HP ini. Jalankan pencocokan otomatis atau atur di Stok.
              </BodyText>
            ) : (
              result.compatibleSpareparts.map((part) => (
                <PartCard
                  key={part.id}
                  part={part}
                  actionLabel={part.stockQty > 0 && !part.sellPriceMissing ? "Tambah ke kasir" : "Buka kartu stok"}
                  onAction={() => {
                    if (part.stockQty > 0 && !part.sellPriceMissing) addToCashier(part);
                    else router.push(route("stock-card", { id: part.id }));
                  }}
                />
              ))
            )}
          </Card>

          <View style={styles.actions}>
            <Button label="Pindai lagi" icon={Camera} variant="secondary" onPress={() => router.push(route("scan-camera"))} />
            <Button label="Riwayat pindai" icon={History} variant="ghost" onPress={() => router.push(route("scan-history"))} />
          </View>
        </>
      )}
    </AppShell>
  );
}

export function ScanHistoryScreen() {
  const router = useRouter();
  const palette = useThemeColors();
  const [filter, setFilter] = useState<"all" | "confirmed" | "corrected" | "pending">("all");
  const historyQuery = useScanHistory();
  const allItems = historyQuery.data ?? [];

  const shown = allItems.filter((item) => {
    if (filter === "corrected") return Boolean(item.is_corrected);
    if (filter === "confirmed") return Boolean(item.confirmed_model_id) && !item.is_corrected;
    if (filter === "pending") return !item.confirmed_model_id;
    return true;
  });

  return (
    <AppShell
      screen="scan-history"
      eyebrow="Pindai tipe HP"
      title="Riwayat pindai"
      description="Catatan foto pindai, kode model, pertanyaan, dan koreksi."
      refreshing={historyQuery.isRefetching}
      onRefresh={() => void historyQuery.refetch()}
    >
      <View style={styles.wrapRow}>
        {(
          [
            ["all", "Semua"],
            ["confirmed", "Terkonfirmasi"],
            ["corrected", "Dikoreksi"],
            ["pending", "Menunggu"],
          ] as const
        ).map(([key, label]) => (
          <Chip key={key} label={label} selected={filter === key} onPress={() => setFilter(key)} small />
        ))}
      </View>

      {historyQuery.isLoading ? (
        <StateView kind="loading" title="Memuat riwayat pindai" />
      ) : historyQuery.isError ? (
        <StateView kind="error" title="Gagal memuat riwayat pindai" message={errorMessage(historyQuery.error)} actionLabel="Coba lagi" onAction={() => void historyQuery.refetch()} />
      ) : shown.length === 0 ? (
        <StateView
          kind="empty"
          title="Belum ada riwayat pindai"
          message="Mulai memindai bagian belakang HP pelanggan untuk mencatat riwayat di sini."
          actionLabel="Mulai pindai"
          onAction={() => router.push(route("scan-camera"))}
        />
      ) : (
        <Card>
          <SectionTitle title={`${shown.length} catatan pindai`} action="Catatan koreksi" onAction={() => router.push(route("learning-summary"))} />
          {shown.map((item) => {
            const thumb = resolveMediaUrl(item.imageUrl);
            const targetModelId = item.confirmed_model_id ?? item.predicted_model_id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={() => {
                  if (targetModelId) {
                    setLastScanResult(null);
                    router.push(route("scan-result", { model: targetModelId }));
                  }
                }}
                style={[styles.historyRow, { borderBottomColor: palette.border }]}
              >
                <View style={[styles.resultGlyph, { borderColor: palette.border, backgroundColor: palette.bg }]}>
                  {thumb ? <Image source={{ uri: thumb }} style={styles.historyThumb} resizeMode="cover" /> : <ScanLine size={20} color={palette.primary} />}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.manualName, { color: palette.text }]}>
                    {item.brand ? `${item.brand} ${item.model_name}` : "Belum dikenali"}
                  </Text>
                  <Text style={[styles.sub, { color: palette.caption }]}>
                    {item.detected_code ? `Kode ${item.detected_code} · ` : ""}
                    {item.match_method.toUpperCase()}
                    {item.confidence ? ` · ${Math.round(item.confidence * 100)}%` : ""}
                  </Text>
                  <Text style={[styles.sub, { color: palette.caption }]}>
                    {formatDateTime(item.created_at)}
                    {item.clarifications.length ? ` · ${item.clarifications.length} pertanyaan` : ""}
                  </Text>
                </View>
                <Chip
                  label={item.is_corrected ? "Dikoreksi" : item.confirmed_model_id ? "Terkonfirmasi" : "Menunggu"}
                  tone={item.is_corrected ? "warning" : item.confirmed_model_id ? "success" : "default"}
                  small
                />
              </Pressable>
            );
          })}
        </Card>
      )}
    </AppShell>
  );
}

export function LearningSummaryScreen() {
  const router = useRouter();
  const palette = useThemeColors();
  const summaryQuery = useLearningSummary();
  const data = summaryQuery.data;

  const maxPhotos = data?.maxPhotosPerModel ?? 10;

  return (
    <AppShell
      screen="learning-summary"
      eyebrow="Catatan koreksi"
      title="Catatan koreksi"
      description={`Database bersama Cloudflare untuk semua akun (maks. ${maxPhotos} foto punggung per model HP).`}
      refreshing={summaryQuery.isRefetching}
      onRefresh={() => void summaryQuery.refetch()}
    >
      {summaryQuery.isLoading ? (
        <StateView kind="loading" title="Memuat catatan koreksi" />
      ) : summaryQuery.isError ? (
        <StateView kind="error" title="Gagal memuat catatan koreksi" message={errorMessage(summaryQuery.error)} actionLabel="Coba lagi" onAction={() => void summaryQuery.refetch()} />
      ) : data ? (
        <>
          <View style={styles.metrics}>
            <StatCard
              label="Cocok tanpa koreksi"
              value={data.accuracyRate !== null && data.accuracyRate !== undefined ? `${data.accuracyRate}%` : "-"}
              note={`${data.confirmedCount ?? 0} dari ${data.totalScans ?? 0} pindai`}
              tone="success"
            />
            <StatCard
              label="Foto & koreksi bersama"
              value={String(data.totalReferencePhotos ?? 0)}
              note={`${data.correctionCount} koreksi · maks ${maxPhotos} foto/model`}
            />
          </View>

          <Card>
            <SectionTitle title="Model paling sering dikoreksi" />
            {data.correctionsByModel.length === 0 ? (
              <BodyText muted style={{ fontSize: 13 }}>
                Belum ada koreksi tercatat. Tekan Bukan ini pada hasil pindai jika tebakan perlu diperbaiki.
              </BodyText>
            ) : (
              data.correctionsByModel.map((item) => (
                <View key={item.id} style={[styles.historyRow, { borderBottomColor: palette.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: palette.text }]}>
                      {item.brand} {item.model_name}
                    </Text>
                    <Text style={[styles.sub, { color: palette.caption }]}>
                      {item.correction_count} koreksi · {item.photo_count}/{maxPhotos} foto bersama
                    </Text>
                  </View>
                  <Chip label={`${item.correction_count}x`} tone="warning" small />
                </View>
              ))
            )}
          </Card>

          <Card>
            <SectionTitle title="Pasangan model yang sering tertukar" />
            {data.frequentConfusions.length === 0 ? (
              <BodyText muted style={{ fontSize: 13 }}>
                Belum ada pasangan model yang tertukar.
              </BodyText>
            ) : (
              data.frequentConfusions.map((pair) => (
                <View key={`${pair.wrong_model_id}-${pair.correct_model_id}`} style={[styles.historyRow, { borderBottomColor: palette.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: palette.text }]}>
                      {pair.wrong_brand} {pair.wrong_model} tertukar dengan {pair.correct_brand} {pair.correct_model}
                    </Text>
                    <Text style={[styles.sub, { color: palette.caption }]}>
                      Tertukar {pair.wrong_count} kali · {formatDateTime(pair.updated_at)}
                    </Text>
                    {pair.distinguishers && pair.distinguishers.length > 0 ? (
                      <Text style={[styles.sub, { color: palette.textSecondary, marginTop: 3 }]}>
                        Pembeda katalog: {pair.distinguishers.slice(0, 2).join(" · ")}
                      </Text>
                    ) : null}
                  </View>
                  <Chip label={`${pair.wrong_count}x`} tone="warning" small />
                </View>
              ))
            )}
          </Card>

          <Card>
            <SectionTitle title="Koreksi terakhir" action="Riwayat pindai" onAction={() => router.push(route("scan-history"))} />
            {data.recentCorrections.length === 0 ? (
              <BodyText muted style={{ fontSize: 13 }}>
                Belum ada riwayat koreksi.
              </BodyText>
            ) : (
              data.recentCorrections.slice(0, 10).map((item) => (
                <View key={item.id} style={[styles.historyRow, { borderBottomColor: palette.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: palette.text }]}>
                      {item.correct_brand} {item.correct_model}
                    </Text>
                    <Text style={[styles.sub, { color: palette.caption }]}>
                      {item.wrong_model ? `Sebelumnya: ${item.wrong_brand ?? ""} ${item.wrong_model} · ` : ""}
                      {item.correct_code ? `Kode ${item.correct_code} · ` : ""}
                      {formatDateTime(item.created_at)}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </Card>
        </>
      ) : null}
    </AppShell>
  );
}

const styles = StyleSheet.create({
  cameraWrap: { height: 360, overflow: "hidden", borderRadius: radius.card, borderWidth: 1, position: "relative" },
  cameraOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: "space-between",
    alignItems: "center",
    padding: 14,
  },
  cameraTopBar: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cameraHintPill: {
    flexShrink: 1,
    backgroundColor: "rgba(33,33,33,0.72)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  cameraHintText: { fontSize: 11, fontWeight: "700" },
  cameraControls: { flexDirection: "row", alignItems: "center", gap: 6 },
  cameraControlBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(33,33,33,0.75)",
    alignItems: "center",
    justifyContent: "center",
  },
  focusReticle: {
    position: "absolute",
    width: 56,
    height: 56,
    borderRadius: 12,
    borderWidth: 2,
  },
  scanFrame: {
    width: "82%",
    height: 155,
    borderWidth: 2,
    borderRadius: radius.row,
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  scanLine: { height: 2 },
  shutterBar: { alignItems: "center", gap: 6 },
  shutterRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(33,33,33,0.5)",
  },
  shutterCore: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  shutterLabel: {
    fontSize: 11,
    fontWeight: "700",
    backgroundColor: "rgba(33,33,33,0.72)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  previewWrap: { minHeight: 230, overflow: "hidden", borderRadius: radius.card, borderWidth: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 16 },
  previewFrame: { width: "86%", minHeight: 148, borderWidth: 1.5, borderRadius: radius.row, alignItems: "center", justifyContent: "center", gap: 10, padding: 14 },
  previewCameraCircle: { width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center" },
  previewTapTitle: { fontSize: 14, fontWeight: "700" },
  previewImage: { width: "82%", height: 180, borderRadius: radius.field },
  resultPhoto: { width: "100%", height: 180, borderRadius: radius.field, borderWidth: 1 },
  candThumb: { width: 42, height: 42, borderRadius: 10, borderWidth: 1, marginRight: 10 },
  cameraTip: { fontSize: 12, textAlign: "center", lineHeight: 18 },
  brandStepBox: { gap: 10 },
  actionStack: { gap: 10 },
  actionPair: { flexDirection: "row", gap: 10 },
  extraBox: {
    borderWidth: 1,
    borderRadius: radius.row,
    padding: 12,
    gap: 8,
  },
  extraTitle: { fontSize: 12, fontWeight: "700" },
  extraSlot: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderRadius: radius.tile,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  extraThumb: { width: 28, height: 28, borderRadius: 6 },
  extraSlotLabel: { flex: 1, fontSize: 12, fontWeight: "700" },
  extraClear: { width: 26, height: 26, alignItems: "center", justifyContent: "center" },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 },
  manualResult: { minHeight: 52, paddingVertical: 8, flexDirection: "row", alignItems: "center", gap: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  manualName: { fontSize: 13, fontWeight: "700" },
  sub: { fontSize: 12, lineHeight: 17 },
  resultHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  resultGlyph: { width: 46, height: 46, borderRadius: 11, borderWidth: 1, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  historyThumb: { width: 46, height: 46 },
  resultTitle: { fontSize: 18, fontWeight: "800" },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  questionTitle: { fontSize: 14, fontWeight: "700", lineHeight: 20 },
  answer: { minHeight: 48, paddingHorizontal: 13, borderWidth: 1, borderRadius: radius.field, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  answerText: { fontSize: 14, fontWeight: "600", flex: 1 },
  correctBox: { padding: 12, gap: 10, borderWidth: 1, borderRadius: radius.field },
  historyRow: { minHeight: 68, paddingVertical: 8, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  rowTitle: { fontSize: 13, fontWeight: "700" },
  addModalCard: { borderWidth: 1, borderRadius: radius.sheet, padding: 20, gap: 12 },
});

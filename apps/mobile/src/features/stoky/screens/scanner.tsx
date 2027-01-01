import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Image,
  Keyboard,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type GestureResponderEvent,
} from "react-native";
import { usePathname, useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { CameraView, useCameraPermissions, type FocusMode } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import {
  Camera,
  Check,
  ChevronRight,
  FileEdit,
  History,
  ImagePlus,
  RotateCcw,
  ScanLine,
  Search,
  ShoppingBag,
  X,
  Zap,
  ZoomIn,
} from "lucide-react-native";
import {
  AnimatedReveal,
  PRECISION_EASE,
  ScalePressable,
  useReducedMotion,
} from "@/components/logix/design-widgets";
import { buildAppRoute, useRootTabs } from "@/components/logix/root-tabs-context";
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
  buildScanResultFromHistory,
  getLastScanResult,
  makeSyntheticScanResult,
  setCashierPrefill,
  setLastScanResult,
} from "@/features/logix/cashier-draft";
import {
  useLearningSummary,
  usePhoneModel,
  usePhoneModelSpareparts,
  usePhoneModels,
  useScanHistory,
} from "@/features/logix/hooks";
import {
  formatDateTime,
  formatRupiah,
  statusLabel,
  type ScanResultDto,
  type SparepartDto,
} from "@/features/logix/types";
import { useAccessibility, useThemeColors } from "@/lib/accessibility-context";
import { errorMessage, resolveMediaUrl } from "@/lib/api/client";
import { useKeyboardScroll, type TextInputRef } from "@/lib/keyboard-scroll";
import { fonts, radius, shadows } from "@/theme/tokens";

const PRIMARY_BRAND_COUNT = 10;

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

const route = (screen: string, params?: Record<string, string>) => buildAppRoute(screen, params);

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

function methodLabel(method: string) {
  if (method === "code") return "Kode model";
  if (method === "camera") return "Deteksi foto";
  return "Manual";
}

export function ScanCameraScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const { highContrast } = useAccessibility();
  const rootTabs = useRootTabs();
  const keyboardScroll = useKeyboardScroll();
  const cameraRef = useRef<CameraView>(null);
  const manualCodeInputRef = useRef<TextInputRef>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [focusMode, setFocusMode] = useState<FocusMode>("off");
  const [focusing, setFocusing] = useState(false);
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const reducedMotion = useReducedMotion();
  const [focusScale] = useState(() => new Animated.Value(1));
  const [focusOpacity] = useState(() => new Animated.Value(0));
  const focusPulseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusRingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [capturing, setCapturing] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [photo, setPhoto] = useState<{ uri: string; mimeType?: string | null; base64?: string | null } | null>(null);
  const [cameraCloseup, setCameraCloseup] = useState<{ uri: string; mimeType?: string | null; base64?: string | null } | null>(null);
  const [framePortsPhoto, setFramePortsPhoto] = useState<{ uri: string; mimeType?: string | null; base64?: string | null } | null>(null);
  const [selectedBrand, setSelectedBrand] = useState<string | null>(null);
  const [showMoreBrands, setShowMoreBrands] = useState(false);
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

  const isScanRoute = rootTabs.inHost
    ? rootTabs.isHostFocused && rootTabs.activeTab === "scan-camera"
    : pathname.includes("scan-camera");
  const liveCameraActive = Boolean(isScanRoute && permission?.granted && !photo);

  useEffect(() => {
    if (!isScanRoute) return;
    if (permission && !permission.granted && permission.canAskAgain) {
      void requestPermission();
    }
  }, [isScanRoute, permission, requestPermission]);

  useEffect(() => {
    if (!rootTabs.inHost) return;
    rootTabs.setSwipeLocked("scan-add-modal", addModelOpen);
    return () => rootTabs.setSwipeLocked("scan-add-modal", false);
  }, [addModelOpen, rootTabs]);

  useEffect(() => {
    return () => {
      if (focusPulseTimer.current) clearTimeout(focusPulseTimer.current);
      if (focusRingTimer.current) clearTimeout(focusRingTimer.current);
    };
  }, []);

  function triggerRefocus(point?: { x: number; y: number }) {
    if (focusPulseTimer.current) clearTimeout(focusPulseTimer.current);
    if (focusRingTimer.current) clearTimeout(focusRingTimer.current);
    if (point) {
      setFocusPoint(point);
      if (reducedMotion) {
        focusScale.setValue(1);
        focusOpacity.setValue(1);
      } else {
        focusScale.setValue(1.28);
        focusOpacity.setValue(0.95);
        Animated.sequence([
          Animated.timing(focusScale, {
            toValue: 1,
            duration: 190,
            easing: PRECISION_EASE,
            useNativeDriver: true,
          }),
          Animated.delay(480),
          Animated.timing(focusOpacity, {
            toValue: 0,
            duration: 240,
            useNativeDriver: true,
          }),
        ]).start();
      }
    }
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

  function resetCapturedPhoto() {
    setPhoto(null);
    setCameraCloseup(null);
    setFramePortsPhoto(null);
    setSelectedBrand(null);
    setShowMoreBrands(false);
    setModelHintInput("");
    setTorchOn(false);
    setFocusMode("off");
  }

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

  async function capture() {
    if (capturing || uploading) return;
    Keyboard.dismiss();
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        Alert.alert("Izin kamera belum diberikan", "Aktifkan izin kamera untuk memotret punggung HP.");
        return;
      }
      return;
    }
    if (!cameraRef.current) return;
    setCapturing(true);
    try {
      const result = await cameraRef.current.takePictureAsync({ quality: 0.9, base64: true });
      if (result?.uri) {
        setTorchOn(false);
        setPhoto({ uri: result.uri, mimeType: "image/jpeg", base64: result.base64 });
        setCameraCloseup(null);
        setFramePortsPhoto(null);
        setSelectedBrand(null);
        setModelHintInput("");
      }
    } catch {
      Alert.alert("Foto gagal diambil", "Coba ulangi atau pilih foto dari galeri.");
    } finally {
      setCapturing(false);
    }
  }

  async function gallery() {
    if (uploading) return;
    Keyboard.dismiss();
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.88,
      base64: true,
    });
    if (!result.canceled && result.assets[0]) {
      setTorchOn(false);
      setPhoto({
        uri: result.assets[0].uri,
        mimeType: result.assets[0].mimeType ?? "image/jpeg",
        base64: result.assets[0].base64,
      });
      setCameraCloseup(null);
      setFramePortsPhoto(null);
      setSelectedBrand(null);
      setModelHintInput("");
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
        ? "Dekatkan ke modul kamera agar bentuk lensa dan flash terlihat jelas."
        : "Foto sisi bawah/samping HP untuk melihat port cas, jack audio, dan tombol power.";
    Alert.alert(title, msg, [
      { text: "Batal", style: "cancel" },
      { text: "Dari galeri", onPress: () => void takeExtraPhoto(role, "gallery") },
      { text: "Ambil foto", onPress: () => void takeExtraPhoto(role, "camera") },
    ]);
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
      resetCapturedPhoto();
      router.push(route("scan-result", { scanId: scanResult.scanLogId }));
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

  const totalPhotos = 1 + (cameraCloseup ? 1 : 0) + (framePortsPhoto ? 1 : 0);

  return (
    <AppShell screen="scan-camera" title="Kenali perangkat">
      <View
        style={[
          styles.viewfinderCard,
          {
            backgroundColor: "#141D20",
            borderColor: highContrast ? palette.borderStrong : palette.isDark ? palette.border : "#1E2A2E",
          },
          !highContrast && !palette.isDark && shadows.card,
        ]}
      >
        {photo ? (
          <View style={styles.capturedWrap}>
            <Image source={{ uri: photo.uri }} style={styles.capturedImage} resizeMode="contain" />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ambil foto ulang"
              hitSlop={4}
              disabled={uploading}
              onPress={resetCapturedPhoto}
              style={({ pressed }) => [styles.retakePill, pressed && { opacity: 0.78 }]}
            >
              <RotateCcw size={15} color="#FFFFFF" strokeWidth={2.2} />
              <Text style={styles.retakeText}>Ulangi</Text>
            </Pressable>
          </View>
        ) : permission?.granted ? (
          <View style={styles.liveWrap}>
            <CameraView
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              facing="back"
              active={liveCameraActive}
              autofocus={focusMode}
              enableTorch={torchOn}
              onCameraReady={() => triggerRefocus()}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ketuk untuk memfokuskan kamera"
              onPress={handleCameraTap}
              style={StyleSheet.absoluteFill}
            />

            {focusPoint ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.focusReticle,
                  {
                    borderColor: palette.copper,
                    left: Math.max(16, focusPoint.x - 28),
                    top: Math.max(16, focusPoint.y - 28),
                    opacity: focusOpacity,
                    transform: [{ scale: focusScale }],
                  },
                ]}
              />
            ) : null}

            <View style={styles.vfTopRow} pointerEvents="box-none">
              <View style={styles.vfTopSpacer} />
              <View style={styles.vfPromptPill}>
                <Text style={styles.vfPromptText} numberOfLines={1}>
                  {focusing ? "Memfokuskan..." : "Arahkan ke punggung HP"}
                </Text>
              </View>
              <TouchableOpacity
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={torchOn ? "Matikan lampu kilat" : "Nyalakan lampu kilat"}
                onPress={() => setTorchOn((v) => !v)}
                style={[
                  styles.vfIconCircle,
                  torchOn && { backgroundColor: palette.copper },
                ]}
              >
                <Zap size={18} color="#FFFFFF" strokeWidth={2.2} />
              </TouchableOpacity>
            </View>

            <View style={styles.bracketsStage} pointerEvents="none">
              <View style={styles.bracketsBox}>
                <View style={[styles.cornerTL, { borderColor: palette.copper }]} />
                <View style={[styles.cornerTR, { borderColor: palette.copper }]} />
                <View style={[styles.cornerBL, { borderColor: palette.copper }]} />
                <View style={[styles.cornerBR, { borderColor: palette.copper }]} />
              </View>
            </View>

            <View style={styles.vfBottomBar} pointerEvents="box-none">
              <TouchableOpacity
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Pilih foto dari galeri"
                disabled={capturing || uploading}
                onPress={() => void gallery()}
                style={styles.galleryPill}
              >
                <ImagePlus size={16} color="#FFFFFF" strokeWidth={2.1} />
                <Text style={styles.galleryPillText}>Galeri</Text>
              </TouchableOpacity>

              <ScalePressable
                scaleTo={0.9}
                accessibilityRole="button"
                accessibilityLabel="Ambil foto punggung HP"
                disabled={capturing || uploading}
                onPress={() => void capture()}
                style={styles.shutterOuter}
              >
                <View style={[styles.shutterInner, { backgroundColor: palette.copper }]}>
                  {capturing ? <ActivityIndicator size="small" color={palette.onCopper} /> : null}
                </View>
              </ScalePressable>

              <View style={styles.vfBottomSpacer} />
            </View>
          </View>
        ) : (
          <View style={styles.permFallback}>
            <View style={styles.bracketsBox}>
              <View style={[styles.cornerTL, { borderColor: palette.copper }]} />
              <View style={[styles.cornerTR, { borderColor: palette.copper }]} />
              <View style={[styles.cornerBL, { borderColor: palette.copper }]} />
              <View style={[styles.cornerBR, { borderColor: palette.copper }]} />
              <Camera size={32} color="#FFFFFF" strokeWidth={1.9} />
            </View>
            <Text style={styles.permTitle}>Kamera perlu izin akses</Text>
            <View style={styles.permActions}>
              <Button label="Aktifkan kamera" compact pill onPress={() => void requestPermission()} />
              <TouchableOpacity
                activeOpacity={0.8}
                accessibilityRole="button"
                onPress={() => void gallery()}
                style={styles.galleryPill}
              >
                <ImagePlus size={16} color="#FFFFFF" strokeWidth={2.1} />
                <Text style={styles.galleryPillText}>Galeri</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      {photo ? (
        <AnimatedReveal distance={10} duration={200}>
          <Card>
            <SectionTitle title="Pilih merek HP" />
            <View style={styles.wrapRow}>
              {(showMoreBrands
                ? POPULAR_BRAND_CHOICES
                : POPULAR_BRAND_CHOICES.slice(0, PRIMARY_BRAND_COUNT)
              ).map((brand) => (
                <Chip
                  key={brand}
                  label={brand}
                  selected={selectedBrand === brand}
                  onPress={() => setSelectedBrand(brand)}
                  small
                />
              ))}
              <Chip
                label="Tidak tahu"
                selected={selectedBrand === "Tidak tahu"}
                onPress={() => setSelectedBrand("Tidak tahu")}
                small
              />
              {!showMoreBrands ? (
                <Chip
                  label={`Lainnya (+${POPULAR_BRAND_CHOICES.length - PRIMARY_BRAND_COUNT})`}
                  onPress={() => setShowMoreBrands(true)}
                  small
                />
              ) : null}
            </View>

          <View style={styles.actionPair}>
            <View
              style={[
                styles.extraSlot,
                {
                  borderColor: cameraCloseup ? palette.primary : palette.borderStrong,
                  backgroundColor: cameraCloseup ? palette.tealSoft : palette.raised,
                },
              ]}
            >
              <TouchableOpacity
                activeOpacity={0.8}
                accessibilityRole="button"
                disabled={uploading}
                onPress={() => promptExtraPhoto("camera_closeup")}
                style={styles.extraSlotTrigger}
              >
                {cameraCloseup ? (
                  <Image source={{ uri: cameraCloseup.uri }} style={styles.extraThumb} resizeMode="cover" />
                ) : (
                  <Camera size={16} color={palette.textSecondary} />
                )}
                <Text style={[styles.extraSlotLabel, { color: palette.text }]} numberOfLines={1}>
                  {cameraCloseup ? "Dekat kamera" : "+ Dekat kamera"}
                </Text>
              </TouchableOpacity>
              {cameraCloseup ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Hapus foto dekat kamera"
                  hitSlop={10}
                  onPress={() => setCameraCloseup(null)}
                  style={({ pressed }) => [styles.extraClear, pressed && { opacity: 0.65 }]}
                >
                  <X size={14} color={palette.caption} />
                </Pressable>
              ) : null}
            </View>

            <View
              style={[
                styles.extraSlot,
                {
                  borderColor: framePortsPhoto ? palette.primary : palette.borderStrong,
                  backgroundColor: framePortsPhoto ? palette.tealSoft : palette.raised,
                },
              ]}
            >
              <TouchableOpacity
                activeOpacity={0.8}
                accessibilityRole="button"
                disabled={uploading}
                onPress={() => promptExtraPhoto("frame_ports")}
                style={styles.extraSlotTrigger}
              >
                {framePortsPhoto ? (
                  <Image source={{ uri: framePortsPhoto.uri }} style={styles.extraThumb} resizeMode="cover" />
                ) : (
                  <Camera size={16} color={palette.textSecondary} />
                )}
                <Text style={[styles.extraSlotLabel, { color: palette.text }]} numberOfLines={1}>
                  {framePortsPhoto ? "Bingkai & port" : "+ Bingkai & port"}
                </Text>
              </TouchableOpacity>
              {framePortsPhoto ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Hapus foto bingkai dan port"
                  hitSlop={10}
                  onPress={() => setFramePortsPhoto(null)}
                  style={({ pressed }) => [styles.extraClear, pressed && { opacity: 0.65 }]}
                >
                  <X size={14} color={palette.caption} />
                </Pressable>
              ) : null}
            </View>
          </View>

          <Field
            label="Kode atau seri di punggung (opsional)"
            value={modelHintInput}
            onChangeText={setModelHintInput}
            placeholder="Contoh: A57 2022, Redmi Note 11, CPH2387"
            returnKeyType="done"
            keyboardScrollOffset={96}
          />

            <Button
              label={
                !selectedBrand
                  ? "Pilih merek HP dulu"
                  : selectedBrand !== "Tidak tahu"
                    ? `Deteksi HP ${selectedBrand} (${totalPhotos} foto)`
                    : `Deteksi tipe HP (${totalPhotos} foto)`
              }
              icon={ScanLine}
              pill
              fullWidth
              loading={uploading}
              disabled={!selectedBrand}
              onPress={() => void submitScan(photo, selectedBrand)}
            />
          </Card>
        </AnimatedReveal>
      ) : null}

      <Card style={styles.manualCard}>
        <Text style={[styles.manualHeading, { color: palette.text }]}>Cari kode model manual</Text>
        <View style={styles.manualInputRow}>
          <TextInput
            ref={manualCodeInputRef}
            accessibilityLabel="Kode model HP"
            value={codeInput}
            onChangeText={setCodeInput}
            placeholder="Contoh: SM-A125F"
            placeholderTextColor={palette.placeholder}
            autoCapitalize="characters"
            returnKeyType="search"
            onFocus={() => keyboardScroll?.onInputFocus(manualCodeInputRef.current, 64)}
            onBlur={() => keyboardScroll?.onInputBlur(manualCodeInputRef.current)}
            onSubmitEditing={() => void lookupCode()}
            style={[
              styles.manualInlineInput,
              {
                color: palette.text,
                backgroundColor: palette.elevated,
                borderColor: palette.borderStrong,
              },
            ]}
          />
          <TouchableOpacity
            activeOpacity={0.84}
            accessibilityRole="button"
            accessibilityLabel="Cari kode model"
            disabled={codeInput.trim().length < 2 || lookingUp}
            onPress={() => void lookupCode()}
            style={[
              styles.copperSearchBtn,
              codeInput.trim().length < 2 || lookingUp
                ? {
                    backgroundColor: palette.isDark ? "#182427" : "#E8EBE8",
                    borderWidth: 1,
                    borderColor: palette.border,
                  }
                : { backgroundColor: palette.copper },
            ]}
          >
            {lookingUp ? (
              <ActivityIndicator
                size="small"
                color={palette.isDark ? "#647478" : "#646E7D"}
              />
            ) : (
              <Search
                size={20}
                color={
                  codeInput.trim().length < 2
                    ? palette.isDark
                      ? "#647478"
                      : "#7A8491"
                    : palette.onCopper
                }
                strokeWidth={2.3}
              />
            )}
          </TouchableOpacity>
        </View>

        {codeLookup ? (
          codeLookup.unregisteredCode ? (
            <View style={{ gap: 8 }}>
              <Callout
                title={`Kode ${codeLookup.code} belum terdaftar`}
                message="Simpan kode model baru ini ke katalog agar pindaian berikutnya langsung mengenalinya."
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
            <View style={{ gap: 4 }}>
              {codeLookup.candidates.map((item) => (
                <Pressable
                  key={`${item.id}-${item.code}`}
                  accessibilityRole="button"
                  onPress={async () => {
                    const parts = await logixApi.getPhoneModelSpareparts(item.id).catch(() => codeLookup.compatibleSpareparts);
                    setLastScanResult(makeSyntheticScanResult({ ...item, compatibleSpareparts: parts }));
                    router.push(route("scan-result"));
                  }}
                  style={[styles.manualResult, { borderBottomColor: palette.raised }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.manualName, { color: palette.text }]}>
                      {item.brand} {item.modelName}
                    </Text>
                    <Text style={[styles.sub, styles.monoCode, { color: palette.caption }]}>{item.code}</Text>
                  </View>
                  <ChevronRight size={18} color={palette.primary} />
                </Pressable>
              ))}
            </View>
          )
        ) : null}
      </Card>

      <View style={styles.pillLinkRow}>
        <TouchableOpacity
          activeOpacity={0.82}
          accessibilityRole="button"
          onPress={() => router.push(route("scan-history"))}
          style={[
            styles.quickPillCard,
            { backgroundColor: palette.surface, borderColor: highContrast ? palette.borderStrong : palette.border },
            !highContrast && !palette.isDark && shadows.soft,
          ]}
        >
          <History size={17} color={palette.textSecondary} strokeWidth={2} />
          <Text style={[styles.quickPillText, { color: palette.text }]} numberOfLines={1}>
            Riwayat pindai
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.82}
          accessibilityRole="button"
          onPress={() => router.push(route("learning-summary"))}
          style={[
            styles.quickPillCard,
            { backgroundColor: palette.surface, borderColor: highContrast ? palette.borderStrong : palette.border },
            !highContrast && !palette.isDark && shadows.soft,
          ]}
        >
          <FileEdit size={17} color={palette.textSecondary} strokeWidth={2} />
          <Text style={[styles.quickPillText, { color: palette.text }]} numberOfLines={1}>
            Catatan koreksi
          </Text>
        </TouchableOpacity>
      </View>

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
            <BodyText muted style={{ fontSize: 13 }}>
              Kode model {codeLookup?.code ?? ""} akan disimpan ke katalog bersama.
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
                compact
                onPress={() => {
                  Keyboard.dismiss();
                  setAddModelOpen(false);
                }}
              />
              <Button
                label="Simpan model"
                compact
                pill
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

export function ScanResultScreen({ scanId, modelId }: { scanId?: string; modelId?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const [resultOverride, setResultOverride] = useState<(ScanResultDto & { localPhotoUri?: string }) | null>(() => {
    const cached = getLastScanResult();
    if (!cached) return null;
    if (scanId && cached.scanLogId !== scanId) return null;
    return cached;
  });
  const historyQuery = useScanHistory();
  const historyMatch = useMemo(() => {
    if (!scanId || resultOverride) return null;
    const item = (historyQuery.data ?? []).find((entry) => entry.id === scanId);
    return item ? buildScanResultFromHistory(item) : null;
  }, [historyQuery.data, resultOverride, scanId]);
  const modelQuery = usePhoneModel(!resultOverride && !historyMatch && modelId ? modelId : undefined);
  const allModelsQuery = usePhoneModels();

  const baseResult = useMemo<(ScanResultDto & { localPhotoUri?: string }) | null>(() => {
    if (resultOverride) return resultOverride;
    if (historyMatch) return historyMatch;
    if (!modelQuery.data) return null;
    const m = modelQuery.data;
    return makeSyntheticScanResult({
      id: m.id,
      brand: m.brand,
      modelName: m.model_name,
      code: m.codes[0]?.code ?? "",
      compatibleSpareparts: m.compatibleSpareparts,
    });
  }, [resultOverride, historyMatch, modelQuery.data]);

  const topCandidate = baseResult?.candidates[0];
  const needPartsFetch = Boolean(
    topCandidate?.id && (!baseResult?.compatibleSpareparts || baseResult.compatibleSpareparts.length === 0),
  );
  const compatPartsQuery = usePhoneModelSpareparts(needPartsFetch ? topCandidate?.id : undefined);

  const result = useMemo<(ScanResultDto & { localPhotoUri?: string }) | null>(() => {
    if (!baseResult) return null;
    if (baseResult.compatibleSpareparts.length > 0 || !compatPartsQuery.data) return baseResult;
    return { ...baseResult, compatibleSpareparts: compatPartsQuery.data };
  }, [baseResult, compatPartsQuery.data]);

  const [showCorrection, setShowCorrection] = useState(() =>
    Boolean(resultOverride && resultOverride.candidates.length === 0),
  );
  const [photoZoomOpen, setPhotoZoomOpen] = useState(false);
  const [correctionSearch, setCorrectionSearch] = useState("");
  const [correctCodeInput, setCorrectCodeInput] = useState("");
  const [busyAction, setBusyAction] = useState(false);
  const [confirmed, setConfirmed] = useState(() => Boolean(resultOverride?.alreadyConfirmed));
  const [confirmedNotice, setConfirmedNotice] = useState<{ title: string; message: string } | null>(null);
  const isConfirmed = confirmed || Boolean(result?.alreadyConfirmed);

  const allModels = useMemo(() => allModelsQuery.data?.data ?? [], [allModelsQuery.data]);
  const filteredModels = useMemo(() => {
    const q = correctionSearch.trim().toLowerCase();
    const brandHint = result?.brandHint?.toLowerCase() ?? "";
    if (!q) {
      if (brandHint) {
        const byBrand = allModels.filter(
          (item) => item.brand.toLowerCase().includes(brandHint) || brandHint.includes(item.brand.toLowerCase()),
        );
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
      const nextResult: ScanResultDto & { localPhotoUri?: string } = {
        ...result,
        candidates: res.candidates.length ? res.candidates : result.candidates,
        questions: result.questions.filter((q) => q.id !== clarificationId),
        compatibleSpareparts: res.compatibleSpareparts,
        manualRequired: res.candidates.length === 0,
        ...(res.decidedModelId ? { alreadyConfirmed: true, certainty: "confident" as const } : {}),
      };
      setResultOverride(nextResult);
      setLastScanResult(nextResult);
      if (res.decidedModelId) {
        setConfirmed(true);
        setConfirmedNotice({
          title: "Tipe HP dipastikan",
          message: "Foto otomatis disimpan ke database AI bersama untuk meningkatkan akurasi.",
        });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["scan-history"] }),
          queryClient.invalidateQueries({ queryKey: ["learning-summary"] }),
          queryClient.invalidateQueries({ queryKey: ["phone-models"] }),
        ]);
      }
    } catch (error) {
      Alert.alert("Gagal mengirim jawaban", errorMessage(error));
    } finally {
      setBusyAction(false);
    }
  }

  async function confirmTop() {
    if (!result || !topCandidate || busyAction || isConfirmed) return;
    if (!result.scanLogId) {
      setConfirmed(true);
      setConfirmedNotice({
        title: `Dipilih: ${topCandidate.brand} ${topCandidate.modelName}`,
        message: "Tipe HP siap dipakai langsung di kasir.",
      });
      return;
    }
    setBusyAction(true);
    try {
      const res = await logixApi.confirmScan(result.scanLogId, topCandidate.id);
      const nextCandidates = result.candidates.map((cand, idx) =>
        idx === 0 ? { ...cand, score: 1 } : cand,
      );
      const nextResult: ScanResultDto & { localPhotoUri?: string } = {
        ...result,
        candidates: nextCandidates,
        questions: [],
        certainty: "confident",
        manualRequired: false,
        alreadyConfirmed: true,
        compatibleSpareparts: res.compatibleSpareparts,
      };
      setResultOverride(nextResult);
      setLastScanResult(nextResult);
      setConfirmed(true);
      const fallbackMessage =
        res.photoLimitReached && res.maxPhotosPerModel
          ? `Kuota foto belakang untuk model ini sudah penuh (${res.photoCount}/${res.maxPhotosPerModel} foto).`
          : res.photoDeduplicated && res.maxPhotosPerModel
            ? `Foto yang sama sudah tersimpan di database AI bersama (${res.photoCount}/${res.maxPhotosPerModel} foto).`
            : res.photoCount !== undefined && res.maxPhotosPerModel
              ? `Foto otomatis disimpan ke database AI bersama (${res.photoCount}/${res.maxPhotosPerModel} foto).`
              : "Foto otomatis disimpan ke database AI bersama.";
      setConfirmedNotice({
        title: `Terkonfirmasi benar: ${res.brand} ${res.modelName}`,
        message: res.message || fallbackMessage,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["scan-history"] }),
        queryClient.invalidateQueries({ queryKey: ["phone-model", topCandidate.id] }),
        queryClient.invalidateQueries({ queryKey: ["phone-models"] }),
        queryClient.invalidateQueries({ queryKey: ["learning-summary"] }),
      ]);
    } catch (error) {
      Alert.alert("Konfirmasi gagal", errorMessage(error));
    } finally {
      setBusyAction(false);
    }
  }

  async function applyCorrection(targetId: string, targetBrand: string, targetName: string, targetCode: string) {
    if (!result || busyAction) return;
    setBusyAction(true);
    try {
      let noticeMessage = "Tipe HP diperbarui.";
      if (result.scanLogId) {
        const res = await logixApi.correctScan(result.scanLogId, targetId, correctCodeInput.trim() || undefined);
        noticeMessage = res.message;
        const nextResult: ScanResultDto & { localPhotoUri?: string } = {
          ...result,
          candidates: [{ id: targetId, brand: targetBrand, modelName: targetName, code: correctCodeInput.trim() || targetCode, score: 1 }],
          questions: [],
          certainty: "confident",
          compatibleSpareparts: res.compatibleSpareparts,
          manualRequired: false,
          alreadyConfirmed: true,
          isCorrected: true,
          reason: res.message,
        };
        setResultOverride(nextResult);
        setLastScanResult(nextResult);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["scan-history"] }),
          queryClient.invalidateQueries({ queryKey: ["learning-summary"] }),
          queryClient.invalidateQueries({ queryKey: ["phone-models"] }),
          queryClient.invalidateQueries({ queryKey: ["phone-model", targetId] }),
        ]);
      } else {
        const parts = await logixApi.getPhoneModelSpareparts(targetId);
        const nextResult = makeSyntheticScanResult({ id: targetId, brand: targetBrand, modelName: targetName, code: targetCode, compatibleSpareparts: parts });
        setResultOverride(nextResult);
        setLastScanResult(nextResult);
      }
      setShowCorrection(false);
      setConfirmed(true);
      setConfirmedNotice({
        title: `Dikoreksi ke ${targetBrand} ${targetName}`,
        message: noticeMessage,
      });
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
  const scorePct = topCandidate ? Math.round(topCandidate.score * 100) : 0;
  const meterColor =
    isConfirmed || (!isUncertain && scorePct >= 78)
      ? palette.success
      : scorePct >= 60
        ? palette.copper
        : palette.warning;

  const specItems: { label: string; value: string }[] = [];
  if (result?.features) {
    const camBits = [
      result.features.cameraCount !== null ? `${result.features.cameraCount} lensa` : null,
      result.features.cameraShape ? prettyFeature(result.features.cameraShape) : null,
      result.features.cameraLayout ? prettyFeature(result.features.cameraLayout) : null,
    ].filter(Boolean);
    if (camBits.length) specItems.push({ label: "Kamera", value: camBits.join(" · ") });

    if (result.features.fingerprintPosition) {
      const fpText =
        result.features.fingerprintPosition === "tidak_ada"
          ? "Tanpa di belakang"
          : result.features.fingerprintPosition === "dalam_layar"
            ? "Di layar"
            : result.features.fingerprintPosition === "samping_tombol_power"
              ? "Tombol power samping"
              : prettyFeature(result.features.fingerprintPosition);
      specItems.push({ label: "Sidik jari", value: fpText });
    }

    const bodyBits = [
      result.features.frameEdge ? (result.features.frameEdge === "flat" ? "Tepi datar" : "Tepi melengkung") : null,
      result.features.backColor ? result.features.backColor : null,
    ].filter(Boolean);
    if (bodyBits.length) specItems.push({ label: "Bodi & warna", value: bodyBits.join(" · ") });

    const portBits = [
      result.features.portType
        ? result.features.portType === "usb_c"
          ? "USB-C"
          : result.features.portType === "micro_usb"
            ? "Micro-USB"
            : "Lightning"
        : null,
      result.features.audioJack ? `Jack ${prettyFeature(result.features.audioJack).toLowerCase()}` : null,
    ].filter(Boolean);
    if (portBits.length) specItems.push({ label: "Port", value: portBits.join(" · ") });
  }

  // Merge twin warning and visual reasoning into one concise callout instead of stacking duplicate yellow boxes.
  const twinListText = result?.twinModels && result.twinModels.length >= 2 ? result.twinModels.join(" / ") : "";
  const reasonAlreadyCoversTwin = Boolean(
    twinListText && result?.reason && result.reason.toLowerCase().includes("kembar"),
  );
  const unifiedCalloutMessage = [
    result?.reason?.trim() || "",
    twinListText && !reasonAlreadyCoversTwin
      ? `Tipe kembar fisik (${twinListText}): pastikan lewat kode model di punggung bawah atau Tentang Ponsel.`
      : "",
    hasModificationWarning && result?.modifications?.note
      ? `Catatan fisik: ${result.modifications.note}`
      : hasModificationWarning
        ? "Terdeteksi casing atau skin: lepaskan casing atau cek kode model tercetak."
        : "",
    result?.ocrText ? `Teks terbaca: ${result.ocrText}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const stickyActions =
    result && topCandidate ? (
      <View style={styles.resultFooterRow}>
        {isConfirmed ? (
          <>
            <Button
              label="Pindai lagi"
              icon={Camera}
              variant="secondary"
              pill
              onPress={() => router.replace(route("scan-camera"))}
            />
            <View style={styles.resultFooterPrimary}>
              <Button
                label="Buka di kasir"
                icon={ShoppingBag}
                pill
                fullWidth
                onPress={() => addToCashier()}
              />
            </View>
          </>
        ) : (
          <>
            <Button
              label={showCorrection ? "Tutup koreksi" : "Bukan ini"}
              variant="secondary"
              pill
              onPress={() => setShowCorrection((v) => !v)}
            />
            <View style={styles.resultFooterPrimary}>
              <Button
                label="Konfirmasi benar"
                icon={Check}
                pill
                fullWidth
                loading={busyAction}
                onPress={() => void confirmTop()}
              />
            </View>
          </>
        )}
      </View>
    ) : undefined;

  return (
    <AppShell
      screen="scan-result"
      title={topCandidate ? `${topCandidate.brand} ${topCandidate.modelName}` : "Hasil pindai"}
      stickyFooter={stickyActions}
    >
      {!result && (modelQuery.isLoading || (Boolean(scanId) && historyQuery.isLoading)) ? (
        <StateView kind="loading" title="Memuat hasil pindai" />
      ) : !result ? (
        <StateView
          kind="empty"
          title="Belum ada hasil pindai aktif"
          message="Ambil foto bagian belakang HP atau cari kode model terlebih dulu."
          actionLabel="Pindai perangkat"
          onAction={() => router.push(route("scan-camera"))}
        />
      ) : (
        <>
          <Card style={styles.heroResultCard}>
            {photoUri ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Perbesar foto hasil pindai"
                onPress={() => setPhotoZoomOpen(true)}
                style={({ pressed }) => [
                  styles.resultPhotoStage,
                  { borderColor: palette.border, backgroundColor: "#141D20" },
                  pressed && { opacity: 0.9 },
                ]}
              >
                <Image source={{ uri: photoUri }} style={styles.resultPhoto} resizeMode="contain" />
                <View style={styles.photoOverlayBadge}>
                  <Text style={styles.photoOverlayText}>
                    {isSavedCorrection ? "Koreksi tersimpan" : methodLabel(result.matchMethod)}
                    {result.photoCount && result.photoCount > 1 ? ` · ${result.photoCount} foto` : ""}
                  </Text>
                </View>
                <View style={styles.photoZoomHint}>
                  <ZoomIn size={14} color="#FFFFFF" strokeWidth={2.2} />
                  <Text style={styles.photoOverlayText}>Perbesar</Text>
                </View>
              </Pressable>
            ) : null}

            <View style={styles.resultTitleBlock}>
              <View style={styles.resultTitleRow}>
                <Text style={[styles.resultTitleLarge, { color: palette.text }]} numberOfLines={2}>
                  {topCandidate ? `${topCandidate.brand} ${topCandidate.modelName}` : "Belum dikenali"}
                </Text>
                <Chip
                  label={isConfirmed ? "Terkonfirmasi" : isUncertain ? "Belum pasti" : "Cocok"}
                  tone={isConfirmed || !isUncertain ? "success" : "warning"}
                  small
                />
              </View>
              <Text style={[styles.sub, { color: palette.textSecondary }]}>
                {result.detectedCode ? (
                  <>
                    Kode terbaca: <Text style={styles.monoCode}>{result.detectedCode}</Text>
                  </>
                ) : topCandidate?.code ? (
                  <>
                    Kode katalog: <Text style={styles.monoCode}>{topCandidate.code}</Text>
                  </>
                ) : (
                  "Tanpa kode terbaca"
                )}
                {result.brandHint ? ` · Merek ${result.brandHint}` : ""}
              </Text>
            </View>

            {topCandidate ? (
              <View style={styles.confidenceWrap}>
                <View style={styles.confidenceHead}>
                  <Text style={[styles.confidenceLabel, { color: palette.textSecondary }]}>Tingkat kecocokan</Text>
                  <Text style={[styles.confidencePct, { color: meterColor }]}>{scorePct}%</Text>
                </View>
                <View style={[styles.confidenceTrack, { backgroundColor: palette.segmentTrack }]}>
                  <View
                    style={[
                      styles.confidenceFill,
                      { width: `${Math.max(8, Math.min(100, scorePct))}%`, backgroundColor: meterColor },
                    ]}
                  />
                </View>
              </View>
            ) : null}

            {confirmedNotice ? (
              <Callout
                title={confirmedNotice.title}
                message={confirmedNotice.message}
                tone="success"
              />
            ) : unifiedCalloutMessage ? (
              <Callout
                title={
                  isUncertain
                    ? twinListText
                      ? "Tipe kembar fisik, perlu konfirmasi"
                      : "Belum pasti, perlu konfirmasi"
                    : "Hasil pemeriksaan foto"
                }
                message={unifiedCalloutMessage}
                tone={isUncertain || hasModificationWarning ? "warning" : "success"}
              />
            ) : null}

            {specItems.length > 0 ? (
              <View style={[styles.specGrid, { borderTopColor: palette.raised }]}>
                {specItems.map((spec) => (
                  <View key={spec.label} style={styles.specCell}>
                    <Text style={[styles.specLabel, { color: palette.caption }]}>{spec.label}</Text>
                    <Text style={[styles.specValue, { color: palette.text }]} numberOfLines={2}>
                      {spec.value}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            {!isConfirmed && topCandidate ? (
              <View style={styles.secondaryUtilityRow}>
                <Button
                  label="Langsung buka di kasir"
                  icon={ShoppingBag}
                  variant="ghost"
                  compact
                  pill
                  onPress={() => addToCashier()}
                />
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
                <ScalePressable
                  key={option}
                  scaleTo={0.98}
                  accessibilityRole="button"
                  disabled={busyAction}
                  onPress={() => void answerQuestion(result.questions[0].id, option)}
                  style={({ pressed }) => [
                    styles.answer,
                    { borderColor: palette.borderStrong, backgroundColor: palette.elevated },
                    pressed && { backgroundColor: palette.raised },
                  ]}
                >
                  <Text style={[styles.answerText, { color: palette.text }]}>{prettyFeature(option)}</Text>
                  <ChevronRight size={16} color={palette.primary} />
                </ScalePressable>
              ))}
              <Button
                label="Lewati pertanyaan ini"
                variant="ghost"
                compact
                onPress={() => void answerQuestion(result.questions[0].id, null)}
              />
            </Card>
          ) : null}

          {showCorrection ? (
            <Card>
              <SectionTitle
                title="Pilih tipe HP yang benar"
                action="Tutup"
                onAction={() => setShowCorrection(false)}
              />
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
              <View>
                {filteredModels.map((model, idx) => (
                  <Pressable
                    key={model.id}
                    accessibilityRole="button"
                    onPress={() => {
                      Keyboard.dismiss();
                      void applyCorrection(model.id, model.brand, model.model_name, model.model_codes?.split(",")[0] ?? "");
                    }}
                    style={({ pressed }) => [
                      styles.manualResult,
                      idx < filteredModels.length - 1
                        ? { borderBottomColor: palette.raised }
                        : styles.noBottomBorder,
                      pressed && { opacity: 0.72 },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.manualName, { color: palette.text }]}>
                        {model.brand} {model.model_name}
                      </Text>
                      <Text style={[styles.sub, styles.monoCode, { color: palette.caption }]}>
                        {model.model_codes ?? "Tanpa kode"}
                      </Text>
                    </View>
                    <Check size={16} color={palette.primary} />
                  </Pressable>
                ))}
              </View>
            </Card>
          ) : null}

          {result.candidates.length > 1 ? (
            <Card>
              <SectionTitle title="Kandidat terdekat lainnya" />
              <View>
                {result.candidates.slice(1).map((cand, idx, list) => {
                  const refThumb = resolveMediaUrl(cand.referencePhotoUrl);
                  return (
                    <Pressable
                      key={cand.id}
                      accessibilityRole="button"
                      disabled={busyAction}
                      onPress={() => void applyCorrection(cand.id, cand.brand, cand.modelName, cand.code)}
                      style={({ pressed }) => [
                        styles.manualResult,
                        idx < list.length - 1
                          ? { borderBottomColor: palette.raised }
                          : styles.noBottomBorder,
                        pressed && { opacity: 0.72 },
                      ]}
                    >
                      {refThumb ? (
                        <Image
                          source={{ uri: refThumb }}
                          style={[styles.candThumb, { borderColor: palette.border, backgroundColor: palette.surface }]}
                          resizeMode="cover"
                        />
                      ) : null}
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <Text style={[styles.manualName, { color: palette.text }]} numberOfLines={1}>
                          {cand.brand} {cand.modelName}
                        </Text>
                        <Text style={[styles.sub, { color: palette.caption }]} numberOfLines={2}>
                          {cand.reason ?? (cand.code ? `Kode ${cand.code}` : "Ketuk jika ini tipe yang benar")}
                        </Text>
                      </View>
                      <View style={[styles.candScorePill, { backgroundColor: palette.raised }]}>
                        <Text style={[styles.candScoreText, { color: palette.textSecondary }]}>
                          {Math.round(cand.score * 100)}%
                        </Text>
                      </View>
                      <ChevronRight size={16} color={palette.caption} />
                    </Pressable>
                  );
                })}
              </View>
            </Card>
          ) : null}

          <Card>
            <SectionTitle title="Sparepart cocok" count={result.compatibleSpareparts.length} />
            {result.compatibleSpareparts.length === 0 ? (
              <BodyText muted style={{ fontSize: 13 }}>
                Belum ada sparepart yang terhubung untuk tipe HP ini.
              </BodyText>
            ) : (
              <View>
                {result.compatibleSpareparts.map((part, idx, list) => {
                  const statusTone =
                    part.stockStatus === "habis" ? "danger" : part.stockStatus === "menipis" ? "warning" : "success";
                  const canAdd = part.stockQty > 0 && !part.sellPriceMissing;
                  return (
                    <Pressable
                      key={part.id}
                      accessibilityRole="button"
                      onPress={() => {
                        if (canAdd) addToCashier(part);
                        else router.push(route("stock-card", { id: part.id }));
                      }}
                      style={({ pressed }) => [
                        styles.compatRow,
                        idx < list.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
                        pressed && { opacity: 0.72 },
                      ]}
                    >
                      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                        <Text style={[styles.manualName, { color: palette.text }]} numberOfLines={2}>
                          {part.name}
                        </Text>
                        <View style={styles.compatMetaRow}>
                          <Text style={[styles.sub, styles.monoCode, { color: palette.caption }]}>{part.sku}</Text>
                          <Chip label={`${statusLabel(part.stockStatus)} · ${part.stockQty}`} tone={statusTone} small />
                        </View>
                      </View>
                      <View style={styles.compatRight}>
                        <Text style={[styles.compatPrice, { color: part.sellPriceMissing ? palette.caption : palette.text }]}>
                          {part.sellPriceMissing ? "Belum diisi" : formatRupiah(part.sellPrice)}
                        </Text>
                        <Text style={[styles.compatAction, { color: palette.primary }]}>
                          {canAdd ? "+ Kasir" : "Kartu stok"}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </Card>

          <View style={styles.actions}>
            {!isConfirmed ? (
              <Button label="Pindai lagi" icon={Camera} variant="ghost" compact pill onPress={() => router.replace(route("scan-camera"))} />
            ) : null}
            <Button label="Riwayat pindai" icon={History} variant="ghost" compact pill onPress={() => router.push(route("scan-history"))} />
          </View>

          <Modal
            visible={photoZoomOpen && Boolean(photoUri)}
            transparent
            statusBarTranslucent
            animationType="fade"
            onRequestClose={() => setPhotoZoomOpen(false)}
          >
            <View style={styles.zoomBackdrop}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tutup pratinjau foto"
                onPress={() => setPhotoZoomOpen(false)}
                style={styles.zoomCloseBtn}
              >
                <X size={22} color="#FFFFFF" strokeWidth={2.3} />
              </Pressable>
              {photoUri ? (
                <Image source={{ uri: photoUri }} style={styles.zoomFullImage} resizeMode="contain" />
              ) : null}
            </View>
          </Modal>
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
      title="Riwayat pindai"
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
        <StateView
          kind="error"
          title="Gagal memuat riwayat pindai"
          message={errorMessage(historyQuery.error)}
          actionLabel="Coba lagi"
          onAction={() => void historyQuery.refetch()}
        />
      ) : shown.length === 0 ? (
        <StateView
          kind="empty"
          title="Belum ada riwayat pindai"
          message="Ambil foto punggung HP untuk melihat catatan pindaian di sini."
          actionLabel="Mulai pindai"
          onAction={() => router.push(route("scan-camera"))}
        />
      ) : (
        <Card>
          <SectionTitle title={`${shown.length} catatan pindai`} action="Catatan koreksi" onAction={() => router.push(route("learning-summary"))} />
          {shown.map((item, idx) => {
            const thumb = resolveMediaUrl(item.imageUrl);
            const targetModelId = item.confirmed_model_id ?? item.predicted_model_id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={() => {
                  setLastScanResult(buildScanResultFromHistory(item));
                  router.push(
                    route("scan-result", {
                      scanId: item.id,
                      ...(targetModelId ? { model: targetModelId } : {}),
                    }),
                  );
                }}
                style={[
                  styles.historyRow,
                  idx < shown.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
                ]}
              >
                <View style={[styles.resultGlyph, { borderColor: palette.border, backgroundColor: palette.raised }]}>
                  {thumb ? <Image source={{ uri: thumb }} style={styles.historyThumb} resizeMode="cover" /> : <ScanLine size={20} color={palette.primary} />}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.manualName, { color: palette.text }]}>
                    {item.brand ? `${item.brand} ${item.model_name}` : "Belum dikenali"}
                  </Text>
                  <Text style={[styles.sub, { color: palette.textSecondary }]}>
                    {item.detected_code ? (
                      <>
                        Kode <Text style={styles.monoCode}>{item.detected_code}</Text> ·{" "}
                      </>
                    ) : null}
                    {methodLabel(item.match_method)}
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
      title="Catatan koreksi"
      refreshing={summaryQuery.isRefetching}
      onRefresh={() => void summaryQuery.refetch()}
    >
      {summaryQuery.isLoading ? (
        <StateView kind="loading" title="Memuat catatan koreksi" />
      ) : summaryQuery.isError ? (
        <StateView
          kind="error"
          title="Gagal memuat catatan koreksi"
          message={errorMessage(summaryQuery.error)}
          actionLabel="Coba lagi"
          onAction={() => void summaryQuery.refetch()}
        />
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
              label="Foto referensi bersama"
              value={String(data.totalReferencePhotos ?? 0)}
              note={`${data.correctionCount} koreksi · maks ${maxPhotos} foto/model`}
            />
          </View>

          <Card>
            <SectionTitle title="Model paling sering dikoreksi" />
            {data.correctionsByModel.length === 0 ? (
              <BodyText muted style={{ fontSize: 13 }}>
                Belum ada koreksi tercatat.
              </BodyText>
            ) : (
              data.correctionsByModel.map((item, idx) => (
                <View
                  key={item.id}
                  style={[
                    styles.historyRow,
                    idx < data.correctionsByModel.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
                  ]}
                >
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
            <SectionTitle title="Pasangan model sering tertukar" />
            {data.frequentConfusions.length === 0 ? (
              <BodyText muted style={{ fontSize: 13 }}>
                Belum ada pasangan model yang tertukar.
              </BodyText>
            ) : (
              data.frequentConfusions.map((pair, idx) => (
                <View
                  key={`${pair.wrong_model_id}-${pair.correct_model_id}`}
                  style={[
                    styles.historyRow,
                    idx < data.frequentConfusions.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.raised },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: palette.text }]}>
                      {pair.wrong_brand} {pair.wrong_model} tertukar dengan {pair.correct_brand} {pair.correct_model}
                    </Text>
                    <Text style={[styles.sub, { color: palette.caption }]}>
                      Tertukar {pair.wrong_count} kali · {formatDateTime(pair.updated_at)}
                    </Text>
                    {pair.distinguishers && pair.distinguishers.length > 0 ? (
                      <Text style={[styles.sub, { color: palette.textSecondary, marginTop: 3 }]}>
                        Pembeda: {pair.distinguishers.slice(0, 2).join(" · ")}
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
              data.recentCorrections.slice(0, 10).map((item, idx) => (
                <View
                  key={item.id}
                  style={[
                    styles.historyRow,
                    idx < Math.min(data.recentCorrections.length, 10) - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: palette.raised,
                    },
                  ]}
                >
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

const BRACKET_SIZE = 28;
const BRACKET_WIDTH = 3;

const styles = StyleSheet.create({
  viewfinderCard: {
    height: 368,
    borderRadius: radius.card,
    borderWidth: 1,
    overflow: "hidden",
    position: "relative",
  },
  liveWrap: {
    flex: 1,
    justifyContent: "space-between",
    padding: 16,
  },
  capturedWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
  },
  capturedImage: {
    width: "100%",
    height: "100%",
    borderRadius: radius.field,
  },
  retakePill: {
    position: "absolute",
    top: 14,
    right: 14,
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: "rgba(20,24,31,0.74)",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  retakeText: {
    fontFamily: fonts.semibold,
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
    includeFontPadding: false,
  },
  vfTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  vfTopSpacer: {
    width: 44,
  },
  vfPromptPill: {
    flexShrink: 1,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: "rgba(20,24,31,0.62)",
  },
  vfPromptText: {
    fontFamily: fonts.semibold,
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
  vfIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(20,24,31,0.62)",
    alignItems: "center",
    justifyContent: "center",
  },
  bracketsStage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  bracketsBox: {
    width: 210,
    height: 190,
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  cornerTL: {
    position: "absolute",
    top: 0,
    left: 0,
    width: BRACKET_SIZE,
    height: BRACKET_SIZE,
    borderTopWidth: BRACKET_WIDTH,
    borderLeftWidth: BRACKET_WIDTH,
    borderTopLeftRadius: 12,
  },
  cornerTR: {
    position: "absolute",
    top: 0,
    right: 0,
    width: BRACKET_SIZE,
    height: BRACKET_SIZE,
    borderTopWidth: BRACKET_WIDTH,
    borderRightWidth: BRACKET_WIDTH,
    borderTopRightRadius: 12,
  },
  cornerBL: {
    position: "absolute",
    bottom: 0,
    left: 0,
    width: BRACKET_SIZE,
    height: BRACKET_SIZE,
    borderBottomWidth: BRACKET_WIDTH,
    borderLeftWidth: BRACKET_WIDTH,
    borderBottomLeftRadius: 12,
  },
  cornerBR: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: BRACKET_SIZE,
    height: BRACKET_SIZE,
    borderBottomWidth: BRACKET_WIDTH,
    borderRightWidth: BRACKET_WIDTH,
    borderBottomRightRadius: 12,
  },
  focusReticle: {
    position: "absolute",
    width: 56,
    height: 56,
    borderRadius: 14,
    borderWidth: 2,
  },
  vfBottomBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  galleryPill: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: "rgba(20,24,31,0.68)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  galleryPillText: {
    fontFamily: fonts.semibold,
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
    includeFontPadding: false,
  },
  shutterOuter: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2.5,
    borderColor: "#FFFFFF",
    padding: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  shutterInner: {
    width: "100%",
    height: "100%",
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  vfBottomSpacer: {
    width: 88,
  },
  permFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    padding: 20,
  },
  permTitle: {
    fontFamily: fonts.bold,
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  permActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  manualCard: {
    gap: 10,
  },
  manualHeading: {
    fontFamily: fonts.bold,
    fontSize: 15,
    fontWeight: "700",
  },
  manualInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  manualInlineInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.field,
    paddingHorizontal: 14,
    fontSize: 16,
    fontFamily: fonts.mono,
    fontWeight: "500",
  },
  copperSearchBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.field,
    alignItems: "center",
    justifyContent: "center",
  },
  pillLinkRow: {
    flexDirection: "row",
    gap: 10,
  },
  quickPillCard: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.field,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  quickPillText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    fontWeight: "600",
  },
  actionPair: { flexDirection: "row", gap: 10 },
  extraSlot: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderRadius: radius.field,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  extraSlotTrigger: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  extraThumb: { width: 28, height: 28, borderRadius: 6 },
  extraSlotLabel: { fontFamily: fonts.semibold, flex: 1, fontSize: 12, fontWeight: "600" },
  extraClear: { width: 26, height: 26, alignItems: "center", justifyContent: "center" },
  resultPhotoStage: {
    width: "100%",
    height: 204,
    borderRadius: radius.row,
    borderWidth: 1,
    overflow: "hidden",
    position: "relative",
  },
  resultPhoto: { width: "100%", height: "100%" },
  photoOverlayBadge: {
    position: "absolute",
    top: 10,
    left: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: "rgba(11,17,18,0.74)",
  },
  photoZoomHint: {
    position: "absolute",
    right: 10,
    bottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: "rgba(11,17,18,0.74)",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  photoOverlayText: {
    fontFamily: fonts.semibold,
    fontSize: 11.5,
    fontWeight: "600",
    color: "#FFFFFF",
    includeFontPadding: false,
  },
  heroResultCard: {
    gap: 14,
  },
  resultTitleBlock: {
    gap: 4,
  },
  resultTitleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  resultTitleLarge: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.bold,
    fontSize: 21,
    fontWeight: "700",
    letterSpacing: -0.4,
    lineHeight: 26,
  },
  confidenceWrap: {
    gap: 6,
  },
  confidenceHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  confidenceLabel: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    fontWeight: "500",
  },
  confidencePct: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  confidenceTrack: {
    height: 6,
    borderRadius: 99,
    overflow: "hidden",
  },
  confidenceFill: {
    height: "100%",
    borderRadius: 99,
  },
  specGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderTopWidth: 1,
    paddingTop: 12,
    rowGap: 10,
    columnGap: 12,
  },
  specCell: {
    width: "47%",
    gap: 2,
  },
  specLabel: {
    fontFamily: fonts.medium,
    fontSize: 11.5,
    fontWeight: "500",
  },
  specValue: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
  },
  secondaryUtilityRow: {
    flexDirection: "row",
    justifyContent: "flex-start",
  },
  resultFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  resultFooterPrimary: {
    flex: 1,
    minWidth: 0,
  },
  noBottomBorder: {
    borderBottomWidth: 0,
  },
  candScorePill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  candScoreText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    includeFontPadding: false,
  },
  compatRow: {
    minHeight: 62,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  compatMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  compatRight: {
    alignItems: "flex-end",
    gap: 3,
    flexShrink: 0,
  },
  compatPrice: {
    fontFamily: fonts.bold,
    fontSize: 14,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  compatAction: {
    fontFamily: fonts.bold,
    fontSize: 12,
    fontWeight: "700",
  },
  zoomBackdrop: {
    flex: 1,
    backgroundColor: "rgba(5,9,10,0.94)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  zoomCloseBtn: {
    position: "absolute",
    top: 48,
    right: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  zoomFullImage: {
    width: "100%",
    height: "80%",
  },
  candThumb: { width: 42, height: 42, borderRadius: 10, borderWidth: 1, marginRight: 6 },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 },
  manualResult: {
    minHeight: 52,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    borderBottomWidth: 1,
  },
  manualName: { fontFamily: fonts.bold, fontSize: 14, fontWeight: "700" },
  sub: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, fontVariant: ["tabular-nums"] },
  resultHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  resultGlyph: {
    width: 46,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  historyThumb: { width: 46, height: 46 },
  resultTitle: { fontFamily: fonts.bold, fontSize: 18, fontWeight: "700" },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  questionTitle: { fontFamily: fonts.bold, fontSize: 14, fontWeight: "700", lineHeight: 20 },
  answer: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: radius.field,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  answerText: { fontFamily: fonts.semibold, fontSize: 14, fontWeight: "600", flex: 1 },
  correctBox: { padding: 12, gap: 10, borderWidth: 1, borderRadius: radius.field },
  historyRow: {
    minHeight: 68,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  rowTitle: { fontFamily: fonts.bold, fontSize: 14, fontWeight: "700" },
  addModalCard: { borderWidth: 1, borderRadius: radius.sheet, padding: 20, gap: 12 },
  monoCode: { fontFamily: fonts.mono, fontWeight: "500" },
});

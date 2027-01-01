import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState, Linking } from "react-native";
import Constants from "expo-constants";
import {
  canInstallApkPackages,
  cancelNativeApkDownload,
  checkLatestAppUpdate,
  downloadApkNative,
  getCachedApkPath,
  getInstalledAppVersion,
  hasNativeApkUpdater,
  installDownloadedApk,
  normalizeVersion,
  openAndroidInstallPermissionSettings,
  type AppReleaseInfo,
  type DownloadProgress,
} from "@/lib/app-update";

export type UpdateDownloadState =
  | "idle"
  | "downloading"
  | "ready"
  | "needs_permission"
  | "error";

export type AppUpdateContextValue = {
  currentVersion: string;
  latest: AppReleaseInfo | null;
  updateAvailable: boolean;
  checking: boolean;
  checkedAt: string | null;
  checkError: string | null;
  downloadState: UpdateDownloadState;
  downloadProgress: DownloadProgress | null;
  downloadedPath: string | null;
  downloadError: string | null;
  modalVisible: boolean;
  checkForUpdate: (options?: { silent?: boolean }) => Promise<void>;
  startDownloadAndInstall: () => Promise<void>;
  cancelDownload: () => void;
  openPermissionSettings: () => Promise<void>;
  openInBrowser: () => Promise<void>;
  openModal: () => void;
  dismissModal: () => void;
};

const defaultVersion = normalizeVersion(Constants.expoConfig?.version) || "1.2.6";

const AppUpdateContext = createContext<AppUpdateContextValue>({
  currentVersion: defaultVersion,
  latest: null,
  updateAvailable: false,
  checking: false,
  checkedAt: null,
  checkError: null,
  downloadState: "idle",
  downloadProgress: null,
  downloadedPath: null,
  downloadError: null,
  modalVisible: false,
  checkForUpdate: async () => undefined,
  startDownloadAndInstall: async () => undefined,
  cancelDownload: () => undefined,
  openPermissionSettings: async () => undefined,
  openInBrowser: async () => undefined,
  openModal: () => undefined,
  dismissModal: () => undefined,
});

function readableUpdateError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code;
  const msg = err instanceof Error ? err.message : String(err ?? "");
  if (code === "CANCELLED" || msg.includes("CANCELLED")) {
    return "Unduhan dibatalkan.";
  }
  if (code === "CHECKSUM_MISMATCH") {
    return "Verifikasi keamanan file APK gagal. Coba unduh ulang.";
  }
  if (msg.includes("HTTP_403") || msg.includes("HTTP_429")) {
    return "Batas pengecekan GitHub sementara penuh. Coba lagi beberapa menit lagi.";
  }
  if (msg.includes("AbortError") || msg.toLowerCase().includes("abort")) {
    return "Waktu tunggu habis. Periksa koneksi internet lalu coba lagi.";
  }
  if (msg && msg !== "NETWORK_ERROR" && !msg.startsWith("HTTP_")) {
    return msg;
  }
  return "Gagal menghubungi server pembaruan. Periksa koneksi internet lalu coba lagi.";
}

export function AppUpdateProvider({ children }: { children: ReactNode }) {
  const [currentVersion, setCurrentVersion] = useState(defaultVersion);
  const [latest, setLatest] = useState<AppReleaseInfo | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);

  const [downloadState, setDownloadState] = useState<UpdateDownloadState>("idle");
  const [downloadProgress, setDownloadProgress] = useState<DownloadProgress | null>(null);
  const [downloadedPath, setDownloadedPath] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [modalVisible, setModalVisible] = useState(false);

  const autoAlertShownRef = useRef(false);
  const checkingRef = useRef(false);

  const checkForUpdate = useCallback(async (options?: { silent?: boolean }) => {
    const silent = Boolean(options?.silent);
    if (checkingRef.current) return;
    checkingRef.current = true;
    setChecking(true);
    if (!silent) setCheckError(null);

    try {
      const result = await checkLatestAppUpdate();
      setCurrentVersion(result.currentVersion);
      setLatest(result.latest);
      setUpdateAvailable(result.updateAvailable);
      setCheckedAt(result.checkedAt);
      setCheckError(null);

      if (result.updateAvailable && result.latest) {
        const cachedPath = await getCachedApkPath(result.latest.apkName, result.latest.apkSha256);
        if (cachedPath) {
          setDownloadedPath(cachedPath);
          setDownloadState((prev) => (prev === "downloading" ? prev : "ready"));
        } else {
          setDownloadedPath(null);
          setDownloadState((prev) => (prev === "downloading" ? prev : "idle"));
        }

        if (!autoAlertShownRef.current) {
          autoAlertShownRef.current = true;
          setModalVisible(true);
        }
      } else {
        setDownloadedPath(null);
        setDownloadState((prev) => (prev === "downloading" ? prev : "idle"));
      }
    } catch (err) {
      if (!silent) {
        setCheckError(readableUpdateError(err));
      }
    } finally {
      checkingRef.current = false;
      setChecking(false);
    }
  }, []);

  // Load installed version and run a non-blocking update check on app launch.
  useEffect(() => {
    let active = true;
    void getInstalledAppVersion().then((v) => {
      if (active) setCurrentVersion(v);
    });
    const timer = setTimeout(() => {
      if (active) void checkForUpdate({ silent: true });
    }, 900);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [checkForUpdate]);

  // Resume installation automatically when user returns after granting Android unknown-apps permission.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") return;
      if (downloadState !== "needs_permission" || !downloadedPath) return;
      void (async () => {
        const allowed = await canInstallApkPackages();
        if (!allowed) return;
        setDownloadState("ready");
        setDownloadError(null);
        try {
          await installDownloadedApk(downloadedPath);
        } catch (err) {
          setDownloadState("error");
          setDownloadError(readableUpdateError(err));
        }
      })();
    });
    return () => sub.remove();
  }, [downloadState, downloadedPath]);

  const startDownloadAndInstall = useCallback(async () => {
    if (!latest) return;

    if (!hasNativeApkUpdater()) {
      await Linking.openURL(latest.apkUrl);
      return;
    }

    if (downloadState === "downloading") return;

    setDownloadError(null);

    try {
      let targetPath = downloadedPath;
      if (!targetPath) {
        targetPath = await getCachedApkPath(latest.apkName, latest.apkSha256);
      }

      if (!targetPath) {
        setDownloadState("downloading");
        setDownloadProgress({ bytesWritten: 0, totalBytes: latest.apkSizeBytes, progress: 0 });
        const downloaded = await downloadApkNative(
          latest.apkUrl,
          latest.apkName,
          latest.apkSha256,
          (progress) => {
            setDownloadProgress(progress);
          },
        );
        targetPath = downloaded.filePath;
        setDownloadedPath(targetPath);
      }

      const installStatus = await installDownloadedApk(targetPath);
      if (installStatus === "needs_permission") {
        setDownloadState("needs_permission");
        return;
      }
      setDownloadState("ready");
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      if (code === "CANCELLED") {
        setDownloadState("idle");
        setDownloadProgress(null);
        setDownloadError(null);
        return;
      }
      setDownloadState("error");
      setDownloadError(readableUpdateError(err));
    }
  }, [downloadState, downloadedPath, latest]);

  const cancelDownload = useCallback(() => {
    cancelNativeApkDownload();
    setDownloadState("idle");
    setDownloadProgress(null);
    setDownloadError(null);
  }, []);

  const openPermissionSettings = useCallback(async () => {
    try {
      await openAndroidInstallPermissionSettings();
    } catch (err) {
      setDownloadError(readableUpdateError(err));
    }
  }, []);

  const openInBrowser = useCallback(async () => {
    const url = latest?.apkUrl ?? latest?.htmlUrl;
    if (!url) return;
    await Linking.openURL(url);
  }, [latest]);

  const openModal = useCallback(() => setModalVisible(true), []);
  const dismissModal = useCallback(() => setModalVisible(false), []);

  const value = useMemo<AppUpdateContextValue>(
    () => ({
      currentVersion,
      latest,
      updateAvailable,
      checking,
      checkedAt,
      checkError,
      downloadState,
      downloadProgress,
      downloadedPath,
      downloadError,
      modalVisible,
      checkForUpdate,
      startDownloadAndInstall,
      cancelDownload,
      openPermissionSettings,
      openInBrowser,
      openModal,
      dismissModal,
    }),
    [
      cancelDownload,
      checkError,
      checkForUpdate,
      checkedAt,
      currentVersion,
      dismissModal,
      downloadError,
      downloadProgress,
      downloadState,
      downloadedPath,
      latest,
      modalVisible,
      openInBrowser,
      openModal,
      openPermissionSettings,
      startDownloadAndInstall,
      updateAvailable,
      checking,
    ],
  );

  return <AppUpdateContext.Provider value={value}>{children}</AppUpdateContext.Provider>;
}

export function useAppUpdate() {
  return useContext(AppUpdateContext);
}

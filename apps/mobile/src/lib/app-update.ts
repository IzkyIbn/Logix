import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { NativeEventEmitter, NativeModules, Platform } from "react-native";

export const GITHUB_OWNER = "IzkyIbn";
export const GITHUB_REPO = "Logix";
export const LATEST_RELEASE_API_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
export const ALLOWED_APK_URL_PREFIX = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/download/`;

const UPDATE_CACHE_KEY = "logix:app-update-cache-v1";
const PROGRESS_EVENT_NAME = "LogixApkUpdateProgress";

export type AppReleaseInfo = {
  version: string;
  tagName: string;
  name: string;
  publishedAt: string | null;
  htmlUrl: string;
  apkName: string;
  apkUrl: string;
  apkSizeBytes: number;
  apkSha256: string | null;
  highlights: string[];
};

export type UpdateCheckResult = {
  currentVersion: string;
  latest: AppReleaseInfo | null;
  updateAvailable: boolean;
  checkedAt: string;
  fromCache?: boolean;
};

export type DownloadProgress = {
  bytesWritten: number;
  totalBytes: number;
  progress: number;
};

type CachedReleasePayload = {
  etag: string | null;
  release: AppReleaseInfo | null;
  checkedAt: string;
};

type NativeApkUpdaterBridge = {
  getInstalledVersion?: () => Promise<{ versionName?: string; versionCode?: number }>;
  getCachedApkPath?: (fileName: string, expectedSha256: string | null) => Promise<string | null>;
  downloadApk?: (
    url: string,
    fileName: string,
    expectedSha256: string | null,
  ) => Promise<{ filePath: string; sha256: string; bytes: number }>;
  cancelDownload?: () => void;
  canInstallPackages?: () => Promise<boolean>;
  openInstallPermissionSettings?: () => Promise<boolean>;
  installApk?: (filePath: string) => Promise<{ status: "launched" | "needs_permission" }>;
  addListener?: (eventName: string) => void;
  removeListeners?: (count: number) => void;
};

function getNativeBridge(): NativeApkUpdaterBridge | null {
  if (Platform.OS !== "android") return null;
  const mod = NativeModules?.LogixApkUpdater as NativeApkUpdaterBridge | undefined;
  return mod && typeof mod.downloadApk === "function" ? mod : null;
}

export function hasNativeApkUpdater(): boolean {
  return Boolean(getNativeBridge());
}

export function normalizeVersion(raw: string | null | undefined): string {
  return String(raw ?? "")
    .trim()
    .replace(/^[vV]/, "")
    .split(/[+-]/)[0]
    .trim();
}

export function parseSemverTuple(raw: string | null | undefined): [number, number, number] | null {
  const cleaned = normalizeVersion(raw);
  if (!cleaned) return null;
  const parts = cleaned.split(".");
  if (parts.length < 2 || parts.length > 4) return null;
  const nums = parts.slice(0, 3).map((part) => Number(part));
  if (nums.some((n) => !Number.isInteger(n) || n < 0)) return null;
  return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0];
}

export function compareSemver(a: string, b: string): number {
  const left = parseSemverTuple(a);
  const right = parseSemverTuple(b);
  if (!left || !right) return 0;
  for (let i = 0; i < 3; i += 1) {
    if (left[i] !== right[i]) return left[i] > right[i] ? 1 : -1;
  }
  return 0;
}

export function isNewerVersion(currentVersion: string, latestVersion: string): boolean {
  return compareSemver(latestVersion, currentVersion) > 0;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${Math.round(bytes)} B`;
}

export function formatDownloadBytes(bytesWritten: number, totalBytes: number): string {
  const writtenLabel = bytesWritten > 0 ? formatFileSize(bytesWritten) : "0 MB";
  const totalLabel = totalBytes > 0 ? formatFileSize(totalBytes) : "";
  return totalLabel ? `${writtenLabel} / ${totalLabel}` : writtenLabel;
}

function cleanMarkdownLine(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseReleaseHighlights(body: string | null | undefined, maxItems = 4): string[] {
  if (!body) return [];
  const lines = body.split(/\r?\n/);
  const items: string[] = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed.startsWith("- ") && !trimmed.startsWith("* ")) continue;
    const cleaned = cleanMarkdownLine(trimmed.slice(2));
    if (!cleaned || cleaned.length < 6) continue;
    if (/^unduh\s+logix-v/i.test(cleaned)) continue;
    let compact = cleaned;
    if (cleaned.length > 135) {
      const sliced = cleaned.slice(0, 132);
      const lastSpace = sliced.lastIndexOf(" ");
      compact = `${(lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced).trimEnd()}...`;
    }
    items.push(compact);
    if (items.length >= maxItems) break;
  }
  return items;
}

export function parseGitHubRelease(payload: unknown): AppReleaseInfo | null {
  if (!payload || typeof payload !== "object") return null;
  const obj = payload as Record<string, unknown>;
  if (obj.draft === true || obj.prerelease === true) return null;

  const tagName = typeof obj.tag_name === "string" ? obj.tag_name.trim() : "";
  const version = normalizeVersion(tagName);
  if (!parseSemverTuple(version)) return null;

  const assets = Array.isArray(obj.assets) ? (obj.assets as Record<string, unknown>[]) : [];
  const apkAsset = assets.find((asset) => {
    const name = typeof asset?.name === "string" ? asset.name : "";
    const url = typeof asset?.browser_download_url === "string" ? asset.browser_download_url : "";
    return name.toLowerCase().endsWith(".apk") && url.startsWith(ALLOWED_APK_URL_PREFIX);
  });
  if (!apkAsset) return null;

  const apkName = String(apkAsset.name);
  const apkUrl = String(apkAsset.browser_download_url);
  const apkSizeBytes = Number(apkAsset.size ?? 0) || 0;
  const rawDigest = typeof apkAsset.digest === "string" ? apkAsset.digest.trim() : "";
  const shaMatch = rawDigest.match(/^(?:sha256:)?([a-fA-F0-9]{64})$/i);
  const apkSha256 = shaMatch ? shaMatch[1].toLowerCase() : null;

  const htmlUrl =
    typeof obj.html_url === "string" && obj.html_url.startsWith("https://github.com/")
      ? obj.html_url
      : `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/tag/${encodeURIComponent(tagName)}`;

  return {
    version,
    tagName,
    name: typeof obj.name === "string" && obj.name.trim() ? obj.name.trim() : `Logix v${version}`,
    publishedAt: typeof obj.published_at === "string" ? obj.published_at : null,
    htmlUrl,
    apkName,
    apkUrl,
    apkSizeBytes,
    apkSha256,
    highlights: parseReleaseHighlights(typeof obj.body === "string" ? obj.body : null),
  };
}

export async function getInstalledAppVersion(): Promise<string> {
  const bridge = getNativeBridge();
  if (bridge?.getInstalledVersion) {
    try {
      const info = await bridge.getInstalledVersion();
      const nativeVersion = normalizeVersion(info?.versionName);
      if (parseSemverTuple(nativeVersion)) return nativeVersion;
    } catch {
      // Fall back to Expo config version when native lookup fails.
    }
  }
  return normalizeVersion(Constants.expoConfig?.version) || "1.2.10";
}

async function readUpdateCache(): Promise<CachedReleasePayload | null> {
  try {
    const raw = await AsyncStorage.getItem(UPDATE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedReleasePayload;
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

async function writeUpdateCache(payload: CachedReleasePayload): Promise<void> {
  try {
    await AsyncStorage.setItem(UPDATE_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Cache persistence is best-effort only.
  }
}

export async function checkLatestAppUpdate(options?: {
  fetchImpl?: typeof fetch;
  currentVersionOverride?: string;
}): Promise<UpdateCheckResult> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const currentVersion = normalizeVersion(options?.currentVersionOverride) || (await getInstalledAppVersion());
  const cached = await readUpdateCache();
  const nowIso = new Date().toISOString();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "User-Agent": "Logix-Android",
    };
    if (cached?.etag) {
      headers["If-None-Match"] = cached.etag;
    }

    const response = await fetchImpl(LATEST_RELEASE_API_URL, {
      method: "GET",
      headers,
      signal: controller.signal,
    });

    if (response.status === 304 && cached) {
      await writeUpdateCache({ ...cached, checkedAt: nowIso });
      const latest = cached.release;
      return {
        currentVersion,
        latest,
        updateAvailable: Boolean(latest && isNewerVersion(currentVersion, latest.version)),
        checkedAt: nowIso,
        fromCache: true,
      };
    }

    if (!response.ok) {
      throw new Error(`HTTP_${response.status}`);
    }

    const body = await response.json();
    const latest = parseGitHubRelease(body);
    const etag = response.headers?.get?.("etag") ?? null;
    await writeUpdateCache({ etag, release: latest, checkedAt: nowIso });

    return {
      currentVersion,
      latest,
      updateAvailable: Boolean(latest && isNewerVersion(currentVersion, latest.version)),
      checkedAt: nowIso,
      fromCache: false,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function getCachedApkPath(fileName: string, expectedSha256: string | null): Promise<string | null> {
  const bridge = getNativeBridge();
  if (!bridge?.getCachedApkPath) return null;
  try {
    return await bridge.getCachedApkPath(fileName, expectedSha256);
  } catch {
    return null;
  }
}

export async function canInstallApkPackages(): Promise<boolean> {
  const bridge = getNativeBridge();
  if (!bridge?.canInstallPackages) return true;
  try {
    return await bridge.canInstallPackages();
  } catch {
    return false;
  }
}

export async function openAndroidInstallPermissionSettings(): Promise<void> {
  const bridge = getNativeBridge();
  if (!bridge?.openInstallPermissionSettings) return;
  await bridge.openInstallPermissionSettings();
}

export async function downloadApkNative(
  url: string,
  fileName: string,
  expectedSha256: string | null,
  onProgress: (progress: DownloadProgress) => void,
): Promise<{ filePath: string; sha256: string; bytes: number }> {
  const bridge = getNativeBridge();
  if (!bridge?.downloadApk) {
    throw new Error("NATIVE_UPDATER_UNAVAILABLE");
  }

  const emitter = new NativeEventEmitter(NativeModules.LogixApkUpdater);
  const subscription = emitter.addListener(PROGRESS_EVENT_NAME, (event: Partial<DownloadProgress>) => {
    onProgress({
      bytesWritten: Number(event?.bytesWritten ?? 0) || 0,
      totalBytes: Number(event?.totalBytes ?? 0) || 0,
      progress: Number(event?.progress ?? -1),
    });
  });

  try {
    return await bridge.downloadApk(url, fileName, expectedSha256);
  } finally {
    subscription.remove();
  }
}

export function cancelNativeApkDownload(): void {
  getNativeBridge()?.cancelDownload?.();
}

export async function installDownloadedApk(filePath: string): Promise<"launched" | "needs_permission"> {
  const bridge = getNativeBridge();
  if (!bridge?.installApk) {
    throw new Error("NATIVE_UPDATER_UNAVAILABLE");
  }
  const result = await bridge.installApk(filePath);
  return result?.status === "needs_permission" ? "needs_permission" : "launched";
}

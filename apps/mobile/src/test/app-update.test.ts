import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockStorage = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStorage.set(key, value);
    }),
    clear: jest.fn(async () => {
      mockStorage.clear();
    }),
  },
}));

import {
  checkLatestAppUpdate,
  compareSemver,
  formatDownloadBytes,
  formatFileSize,
  isNewerVersion,
  parseGitHubRelease,
  parseReleaseHighlights,
} from "@/lib/app-update";

beforeEach(() => {
  mockStorage.clear();
});

describe("app-update utilities", () => {
  it("compares semantic versions numerically rather than lexicographically", () => {
    expect(compareSemver("1.2.7", "1.2.6")).toBe(1);
    expect(compareSemver("v1.2.6", "1.2.6")).toBe(0);
    expect(compareSemver("1.2.9", "1.10.0")).toBe(-1);
    expect(isNewerVersion("1.2.6", "1.2.7")).toBe(true);
    expect(isNewerVersion("1.2.6", "1.2.6")).toBe(false);
    expect(isNewerVersion("1.10.0", "1.2.9")).toBe(false);
    expect(isNewerVersion("1.2.6", "2.0.0")).toBe(true);
  });

  it("formats file sizes cleanly in Indonesian units", () => {
    expect(formatFileSize(29_527_715)).toBe("28,2 MB");
    expect(formatFileSize(512 * 1024)).toBe("512 KB");
    expect(formatFileSize(0)).toBe("");
    expect(formatDownloadBytes(0, 29_527_715)).toBe("0 MB / 28,2 MB");
    expect(formatDownloadBytes(5_452_595, 29_527_715)).toBe("5,2 MB / 28,2 MB");
  });

  it("extracts concise release highlights without markdown noise, mid-word cuts, or install boilerplate", () => {
    const body = [
      "## Perubahan di v1.2.7",
      "- **Notifikasi pembaruan**: muncul otomatis saat membuka aplikasi dan di tab `Toko`.",
      "- Unduh langsung APK di dalam aplikasi dengan progres unduhan.",
      "- Kalimat panjang sekali untuk memastikan pemotongan ringkasan selalu berhenti di batas kata secara rapi tanpa memotong setengah kata pada akhir baris pertama.",
      "- Unduh `Logix-v1.2.7.apk` (`versionCode 11`).",
    ].join("\n");

    const highlights = parseReleaseHighlights(body);
    expect(highlights.slice(0, 2)).toEqual([
      "Notifikasi pembaruan: muncul otomatis saat membuka aplikasi dan di tab Toko.",
      "Unduh langsung APK di dalam aplikasi dengan progres unduhan.",
    ]);
    expect(highlights).toHaveLength(3);
    expect(highlights[2].endsWith("...")).toBe(true);
    expect(highlights[2]).not.toMatch(/\s\S\.\.\.$/);
  });

  it("parses valid GitHub releases and rejects drafts, prereleases, or untrusted APK hosts", () => {
    const valid = parseGitHubRelease({
      tag_name: "v1.2.7",
      name: "Logix v1.2.7",
      draft: false,
      prerelease: false,
      published_at: "2027-01-01T00:00:00Z",
      html_url: "https://github.com/IzkyIbn/Logix/releases/tag/v1.2.7",
      body: "- Pembaruan otomatis di aplikasi.",
      assets: [
        {
          name: "Logix-v1.2.7.apk",
          size: 29_500_000,
          browser_download_url: "https://github.com/IzkyIbn/Logix/releases/download/v1.2.7/Logix-v1.2.7.apk",
          digest: "sha256:de1f1862c2d60466d745b02d02fcc73ff590eac995f1790c0823af7abb126c07",
        },
      ],
    });
    expect(valid).toMatchObject({
      version: "1.2.7",
      apkName: "Logix-v1.2.7.apk",
      apkSha256: "de1f1862c2d60466d745b02d02fcc73ff590eac995f1790c0823af7abb126c07",
      highlights: ["Pembaruan otomatis di aplikasi."],
    });

    expect(
      parseGitHubRelease({
        tag_name: "v1.2.8",
        draft: true,
        assets: [
          {
            name: "Logix-v1.2.8.apk",
            browser_download_url: "https://github.com/IzkyIbn/Logix/releases/download/v1.2.8/Logix-v1.2.8.apk",
          },
        ],
      }),
    ).toBeNull();

    expect(
      parseGitHubRelease({
        tag_name: "v1.2.8",
        draft: false,
        prerelease: false,
        assets: [
          {
            name: "Logix-v1.2.8.apk",
            browser_download_url: "https://evil.example.com/Logix-v1.2.8.apk",
          },
        ],
      }),
    ).toBeNull();
  });

  it("caches ETag and reuses cached release on HTTP 304 without failing", async () => {
    const fetchMock = jest.fn<(url: string, init?: RequestInit) => Promise<Response>>();
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: (k: string) => (k.toLowerCase() === "etag" ? '"etag-v127"' : null) },
      json: async () => ({
        tag_name: "v1.2.7",
        name: "Logix v1.2.7",
        draft: false,
        prerelease: false,
        html_url: "https://github.com/IzkyIbn/Logix/releases/tag/v1.2.7",
        body: "- Notifikasi update langsung di APK.",
        assets: [
          {
            name: "Logix-v1.2.7.apk",
            size: 29_000_000,
            browser_download_url: "https://github.com/IzkyIbn/Logix/releases/download/v1.2.7/Logix-v1.2.7.apk",
            digest: "sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
          },
        ],
      }),
    } as unknown as Response);

    const first = await checkLatestAppUpdate({
      fetchImpl: fetchMock as unknown as typeof fetch,
      currentVersionOverride: "1.2.6",
    });
    expect(first.updateAvailable).toBe(true);
    expect(first.latest?.version).toBe("1.2.7");
    expect(first.fromCache).toBe(false);

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 304,
      headers: { get: () => null },
    } as unknown as Response);

    const second = await checkLatestAppUpdate({
      fetchImpl: fetchMock as unknown as typeof fetch,
      currentVersionOverride: "1.2.6",
    });
    expect(second.updateAvailable).toBe(true);
    expect(second.latest?.version).toBe("1.2.7");
    expect(second.fromCache).toBe(true);
    const [, secondInit] = fetchMock.mock.calls[1];
    expect((secondInit?.headers as Record<string, string>)?.["If-None-Match"]).toBe('"etag-v127"');
  });
});

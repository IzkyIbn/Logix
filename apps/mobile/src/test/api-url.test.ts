import { afterEach, describe, expect, it, jest } from "@jest/globals";

const originalEnv = process.env.EXPO_PUBLIC_API_URL;
const originalDev = (globalThis as { __DEV__?: boolean }).__DEV__;

afterEach(() => {
  if (originalEnv === undefined) {
    delete process.env.EXPO_PUBLIC_API_URL;
  } else {
    process.env.EXPO_PUBLIC_API_URL = originalEnv;
  }
  (globalThis as { __DEV__?: boolean }).__DEV__ = originalDev;
  jest.resetModules();
  jest.dontMock("expo-constants");
});

function loadApiUrlWith(options: {
  dev: boolean;
  envUrl?: string;
  extraApiUrl?: string;
}) {
  jest.resetModules();
  (globalThis as { __DEV__?: boolean }).__DEV__ = options.dev;
  if (options.envUrl === undefined) {
    delete process.env.EXPO_PUBLIC_API_URL;
  } else {
    process.env.EXPO_PUBLIC_API_URL = options.envUrl;
  }
  jest.doMock("expo-constants", () => ({
    __esModule: true,
    default: {
      expoConfig: {
        extra: {
          devApiPort: "8787",
          ...(options.extraApiUrl !== undefined ? { apiUrl: options.extraApiUrl } : {}),
        },
      },
    },
  }));
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("@/lib/api-url") as { API_URL: string };
}

describe("resolveApiUrl", () => {
  it("falls back to expoConfig.extra.apiUrl in release builds when EXPO_PUBLIC_API_URL is absent", () => {
    const mod = loadApiUrlWith({
      dev: false,
      envUrl: undefined,
      extraApiUrl: "https://logix-prod.example.workers.dev/path",
    });
    expect(mod.API_URL).toBe("https://logix-prod.example.workers.dev");
  });

  it("prefers EXPO_PUBLIC_API_URL over expoConfig.extra.apiUrl", () => {
    const mod = loadApiUrlWith({
      dev: false,
      envUrl: "https://env-override.example.workers.dev",
      extraApiUrl: "https://extra-fallback.example.workers.dev",
    });
    expect(mod.API_URL).toBe("https://env-override.example.workers.dev");
  });

  it("rejects non-HTTPS API URLs in release builds", () => {
    expect(() =>
      loadApiUrlWith({
        dev: false,
        envUrl: undefined,
        extraApiUrl: "http://insecure.example.com",
      }),
    ).toThrow(/https:\/\//);
  });

  it("throws in release builds when neither env nor extra.apiUrl is set", () => {
    expect(() =>
      loadApiUrlWith({
        dev: false,
        envUrl: undefined,
        extraApiUrl: undefined,
      }),
    ).toThrow(/EXPO_PUBLIC_API_URL/);
  });
});

/// <reference types="node" />
// Expo evaluates this file in Node when it starts or builds the app.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";
import type { ExpoConfig } from "expo/config";

const appId = "com.logix.kyy";

function devApiPort() {
  let value = process.env.EXPO_PUBLIC_API_URL || process.env.WORKER_API_URL;
  for (const name of [".env.local", ".env"]) {
    if (value) break;
    try {
      const parsed = parseEnv(readFileSync(resolve(__dirname, "../..", name), "utf8"));
      value = parsed.EXPO_PUBLIC_API_URL || parsed.WORKER_API_URL;
    } catch {
      // Optional local env file.
    }
  }
  if (!value) return "8787";
  try {
    return new URL(value).port || "8787";
  } catch {
    return "8787";
  }
}

export default (): ExpoConfig => ({
  name: "Logix",
  slug: "logix",
  version: "1.2.7",
  platforms: ["ios", "android"],
  scheme: "logix",
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  userInterfaceStyle: "automatic",
  ios: {
    bundleIdentifier: appId,
  },
  android: {
    package: appId,
    permissions: ["android.permission.REQUEST_INSTALL_PACKAGES"],
    softwareKeyboardLayoutMode: "resize",
    adaptiveIcon: {
      backgroundColor: "#123A3A",
      foregroundImage: "./assets/images/android-icon-foreground.png",
      backgroundImage: "./assets/images/android-icon-background.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    "expo-router",
    "./plugins/with-apk-updater",
    ["expo-camera", { cameraPermission: "Logix menggunakan kamera untuk memindai bagian belakang HP dan mengambil foto referensi." }],
    ["expo-image-picker", { photosPermission: "Logix mengakses galeri untuk memilih foto referensi, pindai, dan foto profil." }],
    [
      "expo-splash-screen",
      {
        backgroundColor: "#123A3A",
        image: "./assets/images/splash-icon.png",
        imageWidth: 180,
        dark: { backgroundColor: "#123A3A" },
      },
    ],
  ],
  experiments: { reactCompiler: true },
  extra: { devApiPort: devApiPort() },
});

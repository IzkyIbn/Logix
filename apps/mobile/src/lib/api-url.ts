import Constants from "expo-constants";

// Resolves the Logix Cloudflare Worker API origin.
// Release builds supply EXPO_PUBLIC_API_URL (or app.config.ts extra.apiUrl); local dev derives the LAN host from Metro.
function resolveApiUrl() {
  const extraApiUrl =
    typeof Constants.expoConfig?.extra?.apiUrl === "string" ? Constants.expoConfig.extra.apiUrl.trim() : "";
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim() || extraApiUrl;
  if (configured) {
    const parsed = new URL(configured);
    if (!__DEV__ && parsed.protocol !== "https:") {
      throw new Error("EXPO_PUBLIC_API_URL must use https:// in release builds.");
    }
    return parsed.origin;
  }
  const host = Constants.expoConfig?.hostUri?.split(":")[0];
  const port = Constants.expoConfig?.extra?.devApiPort || "8787";
  if (__DEV__ && host) return `http://${host}:${port}`;
  if (__DEV__) return `http://localhost:${port}`;
  throw new Error("Set EXPO_PUBLIC_API_URL to your Cloudflare Worker origin, e.g. https://logix-api.workers.dev.");
}

export const API_URL = resolveApiUrl();

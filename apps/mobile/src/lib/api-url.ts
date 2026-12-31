import Constants from "expo-constants";

// Resolves the Logix Cloudflare Worker API origin.
// Release builds supply EXPO_PUBLIC_API_URL; local dev derives the LAN host from Metro with Wrangler port 8787.
function resolveApiUrl() {
  const configured = process.env.EXPO_PUBLIC_API_URL;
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

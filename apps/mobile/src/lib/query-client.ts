import {
  focusManager,
  MutationCache,
  QueryCache,
  QueryClient,
} from "@tanstack/react-query";
import { AppState } from "react-native";
import { ApiError } from "@/lib/api/client";
import { refreshSession } from "@/lib/auth-client";

// React Native has no window focus event; refetch stale queries when foregrounded.
focusManager.setEventListener((setFocused) => {
  const subscription = AppState.addEventListener("change", (state) =>
    setFocused(state === "active"),
  );
  return () => subscription.remove();
});

// A 401 means the session ended (signed out elsewhere or revoked): re-read it
// so the root layout sends the user back to sign-in.
function onError(error: unknown) {
  if (error instanceof ApiError && error.status === 401) refreshSession();
}

export function createQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Keep queryFn running offline so withCache can serve AsyncStorage data instead of pausing.
        networkMode: "always",
        // Skip retries on offline network errors and 4xx client errors.
        retry: (failureCount, error) => {
          if (error instanceof ApiError) {
            if (error.status === 0) return false;
            if (error.status >= 400 && error.status < 500) return false;
          }
          return failureCount < 2;
        },
      },
    },
  });
}

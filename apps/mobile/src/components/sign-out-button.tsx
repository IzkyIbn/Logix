import { useState } from "react";
import { Alert } from "react-native";
import { LogOut } from "lucide-react-native";
import { Button } from "@/components/stoky/ui";
import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  const [pending, setPending] = useState(false);

  async function runSignOut() {
    if (pending) return;
    setPending(true);
    try {
      await authClient.signOut();
    } finally {
      setPending(false);
    }
  }

  function confirmSignOut() {
    if (pending) return;
    Alert.alert("Keluar dari akun?", "Anda perlu masuk kembali memakai email dan kata sandi.", [
      { text: "Batal", style: "cancel" },
      { text: "Keluar", style: "destructive", onPress: () => void runSignOut() },
    ]);
  }

  return (
    <Button
      label={pending ? "Keluar..." : "Keluar dari akun"}
      icon={LogOut}
      variant="danger"
      fullWidth
      loading={pending}
      onPress={confirmSignOut}
    />
  );
}

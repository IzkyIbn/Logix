import { useState } from "react";
import { LogOut } from "lucide-react-native";
import { Button } from "@/components/stoky/ui";
import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  const [pending, setPending] = useState(false);

  async function onSignOut() {
    if (pending) return;
    setPending(true);
    try {
      await authClient.signOut();
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      label={pending ? "Keluar..." : "Keluar dari akun"}
      icon={LogOut}
      variant="danger"
      loading={pending}
      onPress={() => void onSignOut()}
    />
  );
}

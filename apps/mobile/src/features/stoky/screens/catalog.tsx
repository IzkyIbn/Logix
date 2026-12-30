import { useRef, useState } from "react";
import { Alert, Keyboard, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react-native";
import { AppShell } from "@/components/stoky/app-shell";
import {
  BodyText,
  Button,
  Card,
  Field,
  ModalKeyboardFrame,
  SectionTitle,
  StateView,
} from "@/components/stoky/ui";
import { logixApi } from "@/features/logix/api";
import { useServices } from "@/features/logix/hooks";
import { formatRupiah, type ServiceCatalogDto } from "@/features/logix/types";
import { useThemeColors } from "@/lib/accessibility-context";
import { errorMessage } from "@/lib/api/client";
import { authClient } from "@/lib/auth-client";
import type { TextInputRef } from "@/lib/keyboard-scroll";
import { radius, space } from "@/theme/tokens";

const route = (screen: string, extra?: Record<string, string>) => ({
  pathname: "/[screen]" as const,
  params: { screen, ...extra },
});

function cleanDigits(value: string) {
  return value.replace(/[^\d]/g, "").replace(/^0+(?=\d)/, "");
}

export function ServicesScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const palette = useThemeColors();
  const { data: session } = authClient.useSession();
  const isOwner = session?.user.role === "owner";
  const servicesQuery = useServices();
  const services = servicesQuery.data ?? [];

  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<ServiceCatalogDto | null>(null);
  const [serviceName, setServiceName] = useState("");
  const [servicePrice, setServicePrice] = useState("");
  const [minutes, setMinutes] = useState("");
  const [saving, setSaving] = useState(false);
  const priceRef = useRef<TextInputRef>(null);
  const minutesRef = useRef<TextInputRef>(null);

  function openService(service?: ServiceCatalogDto) {
    setEditing(service ?? null);
    setServiceName(service?.name ?? "");
    setServicePrice(service ? String(service.default_price) : "");
    setMinutes(service?.estimated_minutes ? String(service.estimated_minutes) : "");
    setModal(true);
  }

  async function saveService() {
    if (!serviceName.trim() || saving) return;
    Keyboard.dismiss();
    setSaving(true);
    try {
      const payload = {
        name: serviceName.trim(),
        defaultPrice: Number(servicePrice.replace(/[^\d]/g, "")) || 0,
        estimatedMinutes: minutes.trim() ? Number(minutes.replace(/[^\d]/g, "")) || null : null,
      };
      if (editing) await logixApi.updateService(editing.id, payload);
      else await logixApi.createService(payload);
      await queryClient.invalidateQueries({ queryKey: ["services"] });
      setModal(false);
    } catch (error) {
      Alert.alert("Gagal menyimpan jasa", errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function removeService(service: ServiceCatalogDto) {
    Alert.alert("Nonaktifkan jasa?", `${service.name} tidak akan muncul di kasir.`, [
      { text: "Batal", style: "cancel" },
      {
        text: "Nonaktifkan",
        style: "destructive",
        onPress: async () => {
          try {
            await logixApi.deleteService(service.id);
            await queryClient.invalidateQueries({ queryKey: ["services"] });
          } catch (error) {
            Alert.alert("Gagal menghapus jasa", errorMessage(error));
          }
        },
      },
    ]);
  }

  return (
    <AppShell
      screen="services"
      eyebrow="Katalog layanan"
      title="Jasa servis"
      description="Tarif standar layanan servis untuk mempercepat input di kasir."
      refreshing={servicesQuery.isRefetching}
      onRefresh={() => void servicesQuery.refetch()}
    >
      {servicesQuery.isLoading ? (
        <StateView kind="loading" title="Memuat katalog jasa servis" />
      ) : servicesQuery.isError ? (
        <StateView
          kind="error"
          title="Gagal memuat jasa servis"
          message={errorMessage(servicesQuery.error)}
          actionLabel="Coba lagi"
          onAction={() => void servicesQuery.refetch()}
        />
      ) : (
        <Card>
          <SectionTitle
            title={`${services.length} layanan aktif`}
            action={isOwner ? "Tambah jasa" : undefined}
            onAction={isOwner ? () => openService() : undefined}
          />
          {services.length === 0 ? (
            <BodyText muted>Belum ada jasa servis di katalog.</BodyText>
          ) : (
            services.map((service) => (
              <View key={service.id} style={[styles.serviceRow, { borderBottomColor: palette.border }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.serviceName, { color: palette.text }]}>{service.name}</Text>
                  <Text style={[styles.sub, { color: palette.caption }]}>
                    {service.estimated_minutes ? `Estimasi ${service.estimated_minutes} menit` : "Tarif standar"}
                  </Text>
                </View>
                <Text style={[styles.servicePrice, { color: palette.primary }]}>
                  {formatRupiah(service.default_price)}
                </Text>
                {isOwner ? (
                  <View style={styles.rowBtns}>
                    <Button label="Edit" variant="ghost" compact onPress={() => openService(service)} />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Hapus ${service.name}`}
                      onPress={() => void removeService(service)}
                      style={styles.deleteBtn}
                    >
                      <Trash2 size={16} color={palette.danger} />
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))
          )}
          <View style={styles.actions}>
            {isOwner ? (
              <Button label="Tambah jasa servis" icon={Plus} variant="secondary" onPress={() => openService()} />
            ) : null}
            <Button label="Buka kasir servis" onPress={() => router.push(route("cashier"))} />
          </View>
        </Card>
      )}

      <Modal
        visible={modal}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => {
          Keyboard.dismiss();
          setModal(false);
        }}
      >
        <ModalKeyboardFrame>
          <View style={[styles.modalCard, { borderColor: palette.borderStrong, backgroundColor: palette.surface }]}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>
              {editing ? "Ubah jasa servis" : "Tambah jasa servis"}
            </Text>
            <Field
              label="Nama jasa"
              value={serviceName}
              onChangeText={setServiceName}
              placeholder="Contoh: Ganti LCD"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => priceRef.current?.focus()}
            />
            <Field
              inputRef={priceRef}
              label="Tarif standar (Rp)"
              value={servicePrice}
              onChangeText={(v) => setServicePrice(cleanDigits(v))}
              keyboardType="numeric"
              placeholder="150000"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => minutesRef.current?.focus()}
            />
            <Field
              inputRef={minutesRef}
              label="Estimasi menit (opsional)"
              value={minutes}
              onChangeText={(v) => setMinutes(cleanDigits(v))}
              keyboardType="numeric"
              placeholder="60"
              returnKeyType="done"
              keyboardScrollOffset={84}
              onSubmitEditing={() => void saveService()}
            />
            <View style={styles.actions}>
              <Button
                label="Batal"
                variant="ghost"
                onPress={() => {
                  Keyboard.dismiss();
                  setModal(false);
                }}
              />
              <Button label="Simpan jasa" loading={saving} onPress={() => void saveService()} />
            </View>
          </View>
        </ModalKeyboardFrame>
      </Modal>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  sub: { fontSize: 12, lineHeight: 17 },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8, marginTop: 4 },
  deleteBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  modalCard: { borderWidth: 1, borderRadius: radius.sheet, padding: space[5], gap: space[3] },
  modalTitle: { fontSize: 19, fontWeight: "700" },
  serviceRow: {
    minHeight: 62,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: 1,
  },
  serviceName: { fontSize: 14, fontWeight: "700" },
  servicePrice: { fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  rowBtns: { flexDirection: "row", alignItems: "center", gap: 4 },
});

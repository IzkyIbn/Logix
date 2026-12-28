import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ReactNode } from "react-native";
import { Check, ChevronDown, ChevronUp, Minus, Plus } from "lucide-react-native";
import { Button, Card, Chip, Divider } from "@/components/stoky/ui";
import { colors, radius, space } from "@/theme/tokens";
import { rupiah, stockStatus, type Sparepart } from "@/features/stoky/mock-data";

export function Dropdown({
  label,
  value,
  options,
  onSelect,
  placeholder = "Pilih",
}: {
  label: string;
  value: string;
  options: string[];
  onSelect: (value: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.dropdownWrap}>
      <Text style={styles.hudLabel}>{label.toUpperCase()}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || placeholder}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((current) => !current)}
        style={styles.dropdownTrigger}
      >
        <Text style={[styles.dropdownValue, !value && styles.placeholder]} numberOfLines={1}>{value || placeholder}</Text>
        {open ? <ChevronUp size={17} color={colors.primary} /> : <ChevronDown size={17} color={colors.primary} />}
      </Pressable>
      {open ? (
        <View style={styles.dropdownList}>
          <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 220 }}>
            {options.map((option) => (
              <Pressable
                key={option}
                accessibilityRole="button"
                accessibilityState={{ selected: value === option }}
                onPress={() => { onSelect(option); setOpen(false); }}
                style={[styles.dropdownOption, value === option && styles.dropdownOptionSelected]}
              >
                <Text style={[styles.optionText, value === option && styles.optionTextSelected]}>{option}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

export function PartCard({
  part,
  query = "",
  selected = false,
  onPress,
  actionLabel,
  onAction,
}: {
  part: Sparepart;
  query?: string;
  selected?: boolean;
  onPress?: () => void;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const status = stockStatus(part);
  const tone = status === "Habis" ? "danger" : status === "Menipis" ? "warning" : "success";
  const compatible = Boolean(query && `${part.name} ${part.phoneBrands.join(" ")} ${part.partBrand} ${part.supplierCode}`.toLowerCase().includes(query.trim().toLowerCase()));
  const content = (
    <>
      <View style={styles.partHead}>
        <View style={styles.partCopy}>
          <Text style={styles.partName}>{part.name}</Text>
          <Text style={styles.sku}>{part.sku} · KODE {part.supplierCode}</Text>
        </View>
        <Chip label={status} tone={tone} small />
      </View>
      <View style={styles.chipRow}>
        <Chip label={part.category} small />
        {part.phoneBrands.map((brand) => <Chip key={brand} label={`HP · ${brand}`} small />)}
        {part.partBrand ? <Chip label={`PART · ${part.partBrand}`} tone="purple" small /> : null}
      </View>
      {compatible ? <View style={styles.compatBadge}><Check size={13} color={colors.warning} strokeWidth={2.6} /><Text style={styles.compatText}>Cocok dengan “{query.trim()}”</Text></View> : null}
      <Divider />
      <View style={styles.partFoot}>
        <View>
          <Text style={styles.stockLabel}>STOK</Text>
          <Text style={[styles.stockValue, status === "Habis" && { color: colors.danger }, status === "Menipis" && { color: colors.warning }]}>{part.stock} <Text style={styles.stockMin}>/ min {part.lowAt} · aman {part.safeAt}</Text></Text>
        </View>
        <View style={styles.priceBox}>
          <Text style={styles.stockLabel}>JUAL</Text>
          <Text style={styles.priceText}>{part.sell > 0 ? rupiah(part.sell) : "Belum diatur"}</Text>
        </View>
      </View>
      {actionLabel ? <Button label={actionLabel} compact variant="secondary" onPress={onAction} /> : null}
    </>
  );
  return (
    <Card style={[styles.partCard, compatible && styles.compatPart, selected && styles.partSelected]}>
      {onPress ? <Pressable accessibilityRole="button" onPress={onPress} style={styles.cardPress}>{content}</Pressable> : content}
    </Card>
  );
}

export function ModelCard({ model, onPress, action }: { model: { brand: string; name: string; code: string; year?: number; cameras?: string }; onPress?: () => void; action?: ReactNode }) {
  return (
    <Pressable accessibilityRole={onPress ? "button" : undefined} onPress={onPress} style={styles.modelCard}>
      <View style={styles.modelGlyph}><Text style={styles.modelGlyphText}>{model.brand.slice(0, 1).toUpperCase()}</Text></View>
      <View style={styles.modelCopy}>
        <Text style={styles.modelName}>{model.brand} {model.name}</Text>
        <Text style={styles.sku}>{model.code}{model.year ? ` · ${model.year}` : ""}</Text>
        {model.cameras ? <Text style={styles.modelCamera}>{model.cameras}</Text> : null}
      </View>
      {action}
    </Pressable>
  );
}

export function EntryModal({
  visible,
  title,
  label,
  placeholder,
  onClose,
  onSave,
}: {
  visible: boolean;
  title: string;
  label: string;
  placeholder?: string;
  onClose: () => void;
  onSave: (value: string) => void;
}) {
  const [value, setValue] = useState("");
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalScrim}>
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>{title}</Text>
          <Text style={styles.hudLabel}>{label.toUpperCase()}</Text>
          <TextInput accessibilityLabel={label} value={value} onChangeText={setValue} placeholder={placeholder ?? label} placeholderTextColor={colors.textMuted} style={styles.modalInput} autoFocus />
          <View style={styles.modalActions}>
            <Button label="Batal" variant="ghost" compact onPress={() => { setValue(""); onClose(); }} />
            <Button label="Simpan" compact disabled={!value.trim()} onPress={() => { if (!value.trim()) return; onSave(value.trim()); setValue(""); }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function QuantityControl({ value, max, onChange, onLimit }: { value: number; max?: number; onChange: (value: number) => void; onLimit?: () => void }) {
  return (
    <View style={styles.quantityControl}>
      <Pressable accessibilityRole="button" accessibilityLabel="Kurangi jumlah" onPress={() => onChange(Math.max(0, value - 1))} style={styles.quantityButton}>
        <Minus size={15} color={colors.primary} />
      </Pressable>
      <Text style={styles.quantityValue}>{value}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Tambah jumlah" onPress={() => { if (max !== undefined && value >= max) { onLimit?.(); return; } onChange(value + 1); }} style={styles.quantityButton}>
        <Plus size={15} color={colors.primary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  hudLabel: { color: colors.textSecondary, fontSize: 10, fontWeight: "700", letterSpacing: 1.05 },
  dropdownWrap: { gap: 7, minWidth: 0 },
  dropdownTrigger: { minHeight: 46, borderWidth: 1, borderColor: colors.border, borderRadius: radius.field, backgroundColor: colors.bg, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  dropdownValue: { flex: 1, minWidth: 0, color: colors.text, fontSize: 13, fontWeight: "600" },
  placeholder: { color: colors.textMuted, fontWeight: "400" },
  dropdownList: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.field, backgroundColor: colors.raised, overflow: "hidden" },
  dropdownOption: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  dropdownOptionSelected: { backgroundColor: `${colors.primary}14` },
  optionText: { color: colors.textSecondary, fontSize: 13 },
  optionTextSelected: { color: colors.primary, fontWeight: "700" },
  partCard: { padding: 12, gap: 10, borderLeftWidth: 2, borderLeftColor: colors.primary },
  partSelected: { borderColor: colors.primary, backgroundColor: colors.raised },
  compatPart: { borderLeftColor: colors.warning, borderLeftWidth: 3, backgroundColor: "#FFC24B10" },
  compatBadge: { minHeight: 28, alignSelf: "flex-start", maxWidth: "100%", borderRadius: 9, borderWidth: 1, borderColor: "#FFC24B66", backgroundColor: "#FFC24B14", paddingHorizontal: 9, paddingVertical: 5, flexDirection: "row", alignItems: "center", gap: 6 },
  compatText: { color: colors.warning, fontSize: 10, fontWeight: "700", flexShrink: 1 },
  cardPress: { gap: 10 },
  partHead: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  partCopy: { flex: 1, minWidth: 0, gap: 5 },
  partName: { color: colors.text, fontSize: 12, lineHeight: 17, fontWeight: "700" },
  sku: { color: colors.textMuted, fontFamily: "monospace", fontSize: 9, letterSpacing: 0.2 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  partFoot: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 },
  stockLabel: { color: colors.textMuted, fontFamily: "monospace", fontSize: 8, letterSpacing: 0.8, marginBottom: 4 },
  stockValue: { color: colors.text, fontFamily: "monospace", fontSize: 14, fontWeight: "700" },
  stockMin: { color: colors.textMuted, fontSize: 9, fontWeight: "400" },
  priceBox: { alignItems: "flex-end" },
  priceText: { color: colors.text, fontFamily: "monospace", fontSize: 12, fontWeight: "700" },
  modelCard: { minHeight: 74, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 11, borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
  modelGlyph: { width: 38, height: 38, borderRadius: 11, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.raised, alignItems: "center", justifyContent: "center" },
  modelGlyphText: { color: colors.primary, fontWeight: "800", fontSize: 14 },
  modelCopy: { flex: 1, gap: 4, minWidth: 0 },
  modelName: { color: colors.text, fontSize: 13, fontWeight: "700" },
  modelCamera: { color: colors.textMuted, fontSize: 10 },
  modalScrim: { flex: 1, padding: space[4], backgroundColor: "#000000B8", justifyContent: "center" },
  modalCard: { backgroundColor: colors.raised, borderColor: colors.focus, borderWidth: 1, borderRadius: radius.sheet, padding: space[4], gap: space[3] },
  modalTitle: { color: colors.text, fontSize: 20, fontWeight: "800" },
  modalInput: { minHeight: 48, color: colors.text, backgroundColor: colors.bg, borderColor: colors.border, borderWidth: 1, borderRadius: radius.field, paddingHorizontal: 12, fontSize: 14 },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 4 },
  quantityControl: { flexDirection: "row", alignItems: "center", gap: 8 },
  quantityButton: { width: 32, height: 32, borderRadius: 9, borderWidth: 1, borderColor: `${colors.primary}88`, backgroundColor: `${colors.primary}12`, alignItems: "center", justifyContent: "center" },
  quantityValue: { minWidth: 20, textAlign: "center", color: colors.text, fontFamily: "monospace", fontSize: 14, fontWeight: "700" },
});

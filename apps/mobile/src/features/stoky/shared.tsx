import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { Image, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Check, ChevronDown, ChevronUp, Minus, Plus, Smartphone } from "lucide-react-native";
import { Button, Card, Chip, Divider, ModalKeyboardFrame } from "@/components/stoky/ui";
import { formatRupiah, statusLabel, type PhoneModelListItem, type SparepartDto } from "@/features/logix/types";
import { useAccessibility, useThemeColors } from "@/lib/accessibility-context";
import { resolveMediaUrl } from "@/lib/api/client";
import { useKeyboardScroll, type TextInputRef, type ViewRef } from "@/lib/keyboard-scroll";
import { radius, shadows, space } from "@/theme/tokens";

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
  const palette = useThemeColors();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.dropdownWrap}>
      <Text style={[styles.hudLabel, { color: palette.textSecondary }]}>{label.toUpperCase()}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || placeholder}`}
        accessibilityState={{ expanded: open }}
        onPress={() =>
          setOpen((current) => {
            if (!current) Keyboard.dismiss();
            return !current;
          })
        }
        style={[styles.dropdownTrigger, { borderColor: palette.borderStrong, backgroundColor: palette.bg }]}
      >
        <Text
          style={[styles.dropdownValue, { color: value ? palette.text : palette.textMuted }]}
          numberOfLines={1}
        >
          {value || placeholder}
        </Text>
        {open ? <ChevronUp size={17} color={palette.text} /> : <ChevronDown size={17} color={palette.text} />}
      </Pressable>
      {open ? (
        <View style={[styles.dropdownList, { borderColor: palette.borderStrong, backgroundColor: palette.surface }]}>
          <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 240 }}>
            {options.map((option) => (
              <Pressable
                key={option}
                accessibilityRole="button"
                accessibilityState={{ selected: value === option }}
                onPress={() => {
                  onSelect(option);
                  setOpen(false);
                }}
                style={[
                  styles.dropdownOption,
                  { borderBottomColor: palette.border },
                  value === option && { backgroundColor: palette.yellowSoft },
                ]}
              >
                <Text
                  style={[
                    styles.optionText,
                    { color: value === option ? palette.yellowText : palette.textSecondary },
                    value === option && styles.optionTextSelected,
                  ]}
                >
                  {option}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

export const PartCard = memo(function PartCard({
  part,
  query = "",
  selected = false,
  flat = false,
  onPress,
  actionLabel,
  onAction,
}: {
  part: SparepartDto;
  query?: string;
  selected?: boolean;
  flat?: boolean;
  onPress?: () => void;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const palette = useThemeColors();
  const status = statusLabel(part.stockStatus);
  const tone = part.stockStatus === "habis" ? "danger" : part.stockStatus === "menipis" ? "warning" : "success";
  const brands = part.phoneBrands
    ? part.phoneBrands
        .split(/[/|,]/)
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
  const trimmedQuery = query.trim();
  const matched = Boolean(
    trimmedQuery &&
      `${part.name} ${part.sku} ${part.phoneBrands} ${part.partBrand} ${part.supplierCode}`
        .toLowerCase()
        .includes(trimmedQuery.toLowerCase()),
  );

  const content = (
    <>
      <View style={styles.partHead}>
        <View style={styles.partCopy}>
          <Text style={[styles.partName, { color: palette.text }]} numberOfLines={2}>
            {part.name}
          </Text>
          <Text style={[styles.sku, { color: palette.caption }]} numberOfLines={1}>
            {part.sku}
            {part.supplierCode ? ` · KODE ${part.supplierCode}` : ""}
            {part.shelfLocation ? ` · RAK ${part.shelfLocation}` : ""}
          </Text>
        </View>
        <Chip label={status} tone={tone} small />
      </View>

      <View style={styles.chipRow}>
        <Chip label={part.category} small />
        {brands.slice(0, 2).map((brand) => (
          <Chip key={brand} label={brand} small />
        ))}
        {part.partBrand ? <Chip label={part.partBrand} tone="purple" small /> : null}
        {part.sellPriceMissing ? <Chip label="Harga jual belum diisi" tone="warning" small /> : null}
      </View>

      {matched ? (
        <View
          style={[
            styles.compatBadge,
            { borderColor: `${palette.warning}44`, backgroundColor: palette.yellowSoft },
          ]}
        >
          <Check size={13} color={palette.yellowText} strokeWidth={2.6} />
          <Text style={[styles.compatText, { color: palette.yellowText }]}>
            Cocok dengan pencarian: {trimmedQuery}
          </Text>
        </View>
      ) : null}

      <Divider />
      <View style={styles.partFoot}>
        <View>
          <Text style={[styles.stockLabel, { color: palette.caption }]}>STOK</Text>
          <Text
            style={[
              styles.stockValue,
              {
                color:
                  part.stockStatus === "habis"
                    ? palette.danger
                    : part.stockStatus === "menipis"
                      ? palette.orangeText
                      : palette.text,
              },
            ]}
          >
            {part.stockQty}{" "}
            <Text style={[styles.stockMin, { color: palette.caption }]}>
              / min {part.lowStockThreshold} · aman {part.safeStockThreshold}
            </Text>
          </Text>
        </View>
        <View style={styles.priceBox}>
          <Text style={[styles.stockLabel, { color: palette.caption }]}>JUAL</Text>
          <Text style={[styles.priceText, { color: part.sellPriceMissing ? palette.orangeText : palette.text }]}>
            {part.sellPriceMissing ? "Belum diisi" : formatRupiah(part.sellPrice)}
          </Text>
        </View>
      </View>

      {actionLabel && onAction ? (
        <Button label={actionLabel} compact variant="secondary" onPress={onAction} />
      ) : null}
    </>
  );

  return (
    <Card
      flat={flat}
      style={[
        styles.partCard,
        selected && { borderColor: palette.dark, backgroundColor: palette.yellowSoft },
      ]}
    >
      {onPress ? (
        <TouchableOpacity activeOpacity={0.82} accessibilityRole="button" onPress={onPress} style={styles.cardPress}>
          {content}
        </TouchableOpacity>
      ) : (
        content
      )}
    </Card>
  );
});

export function ModelCard({
  model,
  onPress,
  action,
}: {
  model: PhoneModelListItem;
  onPress?: () => void;
  action?: ReactNode;
}) {
  const palette = useThemeColors();
  const photoUri = resolveMediaUrl(model.primary_photo_url);
  const codes = model.model_codes ? model.model_codes.split(",").join(" · ") : "Belum ada kode";
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      onPress={onPress}
      style={[styles.modelCard, { borderBottomColor: palette.border }]}
    >
      <View style={[styles.modelGlyph, { backgroundColor: palette.yellowSoft }]}>
        {photoUri ? (
          <Image source={{ uri: photoUri }} style={styles.modelThumb} resizeMode="cover" />
        ) : (
          <Smartphone size={18} color={palette.dark} />
        )}
      </View>
      <View style={styles.modelCopy}>
        <Text style={[styles.modelName, { color: palette.text }]}>
          {model.brand} {model.model_name}
        </Text>
        <Text style={[styles.sku, { color: palette.caption }]} numberOfLines={1}>
          {codes}
          {model.release_year ? ` · ${model.release_year}` : ""}
        </Text>
        <Text style={[styles.modelCamera, { color: palette.textSecondary }]} numberOfLines={1}>
          {model.camera_count} lensa
          {model.camera_shape ? ` · ${model.camera_shape.replace("_", " ")}` : ""}
          {model.sparepart_count ? ` · ${model.sparepart_count} sparepart cocok` : ""}
        </Text>
      </View>
      {action}
    </Pressable>
  );
}

function EntryModalBody({
  visible,
  title,
  label,
  placeholder,
  value,
  onChangeText,
  onCancel,
  onSubmit,
}: {
  visible: boolean;
  title: string;
  label: string;
  placeholder?: string;
  value: string;
  onChangeText: (value: string) => void;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  const palette = useThemeColors();
  const { highContrast } = useAccessibility();
  const keyboardScroll = useKeyboardScroll();
  const inputRef = useRef<TextInputRef>(null);
  const cardRef = useRef<ViewRef>(null);

  useEffect(() => {
    if (!visible) return;
    // Wait for modal layout before focusing so Android measures the full modal height first.
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 130);
    return () => clearTimeout(timer);
  }, [visible]);

  return (
    <View
      ref={cardRef}
      style={[
        styles.modalCard,
        { backgroundColor: palette.surface, borderColor: palette.borderStrong },
        !highContrast && shadows.card,
      ]}
    >
      <Text style={[styles.modalTitle, { color: palette.text }]}>{title}</Text>
      <Text style={[styles.hudLabel, { color: palette.textSecondary }]}>{label.toUpperCase()}</Text>
      <TextInput
        ref={inputRef}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? label}
        placeholderTextColor={palette.textMuted}
        returnKeyType="done"
        onFocus={() => keyboardScroll?.onInputFocus(cardRef.current, 24)}
        onBlur={() => keyboardScroll?.onInputBlur(cardRef.current)}
        onSubmitEditing={onSubmit}
        style={[
          styles.modalInput,
          { color: palette.text, backgroundColor: palette.bg, borderColor: palette.borderStrong },
        ]}
      />
      <View style={styles.modalActions}>
        <Button label="Batal" variant="ghost" compact onPress={onCancel} />
        <Button label="Simpan" compact disabled={!value.trim()} onPress={onSubmit} />
      </View>
    </View>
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

  function handleCancel() {
    Keyboard.dismiss();
    setValue("");
    onClose();
  }

  function handleSubmit() {
    const trimmed = value.trim();
    if (!trimmed) return;
    Keyboard.dismiss();
    onSave(trimmed);
    setValue("");
  }

  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="fade" onRequestClose={handleCancel}>
      <ModalKeyboardFrame>
        <EntryModalBody
          visible={visible}
          title={title}
          label={label}
          placeholder={placeholder}
          value={value}
          onChangeText={setValue}
          onCancel={handleCancel}
          onSubmit={handleSubmit}
        />
      </ModalKeyboardFrame>
    </Modal>
  );
}

export function QuantityControl({
  value,
  max,
  onChange,
  onLimit,
}: {
  value: number;
  max?: number;
  onChange: (value: number) => void;
  onLimit?: () => void;
}) {
  const palette = useThemeColors();
  return (
    <View style={styles.quantityControl}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Kurangi jumlah"
        onPress={() => onChange(Math.max(0, value - 1))}
        style={[
          styles.quantityButton,
          { borderColor: palette.borderStrong, backgroundColor: palette.yellowSoft },
        ]}
      >
        <Minus size={16} color={palette.dark} />
      </Pressable>
      <Text style={[styles.quantityValue, { color: palette.text }]}>{value}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Tambah jumlah"
        onPress={() => {
          if (max !== undefined && value >= max) {
            onLimit?.();
            return;
          }
          onChange(value + 1);
        }}
        style={[
          styles.quantityButton,
          { borderColor: palette.yellow, backgroundColor: palette.yellow },
        ]}
      >
        <Plus size={16} color={palette.dark} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  hudLabel: { fontSize: 11, fontWeight: "700", letterSpacing: 0.4 },
  dropdownWrap: { gap: 6, minWidth: 0, flex: 1 },
  dropdownTrigger: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.field,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  dropdownValue: { flex: 1, minWidth: 0, fontSize: 15, fontWeight: "600" },
  dropdownList: { borderWidth: 1, borderRadius: radius.field, overflow: "hidden" },
  dropdownOption: {
    minHeight: 46,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderBottomWidth: 1,
  },
  optionText: { fontSize: 14 },
  optionTextSelected: { fontWeight: "700" },
  partCard: { padding: 14, gap: 10, borderRadius: radius.row },
  compatBadge: {
    minHeight: 30,
    alignSelf: "flex-start",
    maxWidth: "100%",
    borderRadius: radius.chip,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  compatText: { fontSize: 11, fontWeight: "700", flexShrink: 1 },
  cardPress: { gap: 10 },
  partHead: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  partCopy: { flex: 1, minWidth: 0, gap: 3 },
  partName: { fontSize: 14, lineHeight: 19, fontWeight: "700" },
  sku: { fontSize: 11, fontVariant: ["tabular-nums"] },
  chipRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  partFoot: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 },
  stockLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 0.4, marginBottom: 2 },
  stockValue: { fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"] },
  stockMin: { fontSize: 11, fontWeight: "500" },
  priceBox: { alignItems: "flex-end" },
  priceText: { fontSize: 14, fontWeight: "700", fontVariant: ["tabular-nums"] },
  modelCard: {
    minHeight: 72,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: 1,
  },
  modelGlyph: {
    width: 44,
    height: 44,
    borderRadius: 13,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  modelThumb: { width: 44, height: 44 },
  modelCopy: { flex: 1, gap: 2, minWidth: 0 },
  modelName: { fontSize: 14, fontWeight: "700" },
  modelCamera: { fontSize: 12 },
  modalCard: { borderWidth: 1, borderRadius: radius.sheet, padding: space[5], gap: space[3] },
  modalTitle: { fontSize: 19, fontWeight: "700" },
  modalInput: { minHeight: 48, borderWidth: 1, borderRadius: radius.field, paddingHorizontal: 14, fontSize: 16 },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 4 },
  quantityControl: { flexDirection: "row", alignItems: "center", gap: 8 },
  quantityButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  quantityValue: { minWidth: 24, textAlign: "center", fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
});

import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { Image, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Check, ChevronDown, ChevronUp, Minus, Plus, Smartphone } from "lucide-react-native";
import { SheetEnterView } from "@/components/logix/design-widgets";
import { Button, Card, Chip, Divider, ModalKeyboardFrame } from "@/components/stoky/ui";
import { formatRupiah, statusLabel, type PhoneModelListItem, type SparepartDto } from "@/features/logix/types";
import { useAccessibility, useThemeColors } from "@/lib/accessibility-context";
import { resolveMediaUrl } from "@/lib/api/client";
import { useKeyboardScroll, type TextInputRef, type ViewRef } from "@/lib/keyboard-scroll";
import { fonts, radius, shadows, space } from "@/theme/tokens";

export function Dropdown({
  label,
  value,
  options,
  onSelect,
  placeholder = "Pilih",
  compact = false,
  active = false,
}: {
  label?: string;
  value: string;
  options: string[];
  onSelect: (value: string) => void;
  placeholder?: string;
  compact?: boolean;
  active?: boolean;
}) {
  const palette = useThemeColors();
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.dropdownWrap}>
      {!compact && label ? (
        <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{label}</Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label ?? placeholder}: ${value || placeholder}`}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
        style={({ pressed }) => [
          styles.dropdownTrigger,
          compact && styles.dropdownCompact,
          {
            borderColor: active ? (palette.isDark ? "rgba(52,211,153,0.38)" : `${palette.primary}44`) : palette.borderStrong,
            backgroundColor: active ? palette.tealSoft : palette.elevated,
          },
          pressed && { opacity: 0.78 },
        ]}
      >
        <Text
          style={[
            styles.dropdownValue,
            compact && styles.dropdownValueCompact,
            {
              color: active
                ? palette.isDark
                  ? palette.mint
                  : palette.primary
                : value
                  ? palette.text
                  : palette.placeholder,
            },
          ]}
          numberOfLines={1}
        >
          {value || placeholder}
        </Text>
        {open ? (
          <ChevronUp size={16} color={active ? (palette.isDark ? palette.mint : palette.primary) : palette.textSecondary} />
        ) : (
          <ChevronDown size={16} color={active ? (palette.isDark ? palette.mint : palette.primary) : palette.textSecondary} />
        )}
      </Pressable>

      <Modal
        visible={open}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable
          accessible={false}
          onPress={() => setOpen(false)}
          style={styles.selectBackdrop}
        >
          <SheetEnterView distance={14}>
            <Pressable
              accessible={false}
              onPress={() => undefined}
              style={[
                styles.selectSheet,
                { backgroundColor: palette.surface, borderColor: palette.borderStrong },
              ]}
            >
              <View style={[styles.selectHead, { borderBottomColor: palette.border }]}>
                <Text style={[styles.selectTitle, { color: palette.text }]}>{label ?? placeholder}</Text>
                <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={styles.selectClose}>
                  <Text style={[styles.selectCloseText, { color: palette.primary }]}>Tutup</Text>
                </Pressable>
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 340 }}>
                {options.map((option) => {
                  const selected = value === option;
                  return (
                    <Pressable
                      key={option}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => {
                        onSelect(option);
                        setOpen(false);
                      }}
                      style={({ pressed }) => [
                        styles.dropdownOption,
                        { borderBottomColor: palette.raised },
                        selected && { backgroundColor: palette.tealSoft },
                        pressed && !selected && { backgroundColor: palette.raised },
                      ]}
                    >
                      <Text
                        style={[
                          styles.optionText,
                          { color: selected ? palette.primary : palette.text },
                          selected && styles.optionTextSelected,
                        ]}
                      >
                        {option}
                      </Text>
                      {selected ? <Check size={16} color={palette.primary} strokeWidth={2.5} /> : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </Pressable>
          </SheetEnterView>
        </Pressable>
      </Modal>
    </View>
  );
}

export const PartCard = memo(function PartCard({
  part,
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
  const dotColor =
    part.stockStatus === "habis"
      ? palette.danger
      : part.stockStatus === "menipis"
        ? palette.warning
        : palette.success;
  const metaParts = [part.sku, part.phoneBrands ? part.phoneBrands.replaceAll(" / ", ", ") : ""].filter(Boolean);

  const content = (
    <>
      <View style={styles.partHead}>
        <View style={styles.partCopy}>
          <Text style={[styles.partName, { color: palette.text }]} numberOfLines={2}>
            {part.name}
          </Text>
          <Text style={[styles.sku, { color: palette.textSecondary }]} numberOfLines={1}>
            {metaParts.join(" · ")}
          </Text>
        </View>
      </View>

      <View style={styles.partFoot}>
        <View style={styles.chipRow}>
          <Chip label={status} tone={tone} dotColor={dotColor} small />
          <View style={[styles.stockPill, { backgroundColor: palette.raised }]}>
            <Text style={[styles.stockPillText, { color: palette.textSecondary }]}>Stok {part.stockQty}</Text>
          </View>
        </View>
        <Text
          style={[
            styles.priceText,
            { color: part.sellPriceMissing ? palette.caption : palette.text },
          ]}
        >
          {part.sellPriceMissing ? "Harga belum diisi" : formatRupiah(part.sellPrice)}
        </Text>
      </View>

      {actionLabel && onAction ? (
        <>
          <Divider />
          <Button label={actionLabel} compact variant="secondary" onPress={onAction} />
        </>
      ) : null}
    </>
  );

  return (
    <Card
      flat={flat}
      style={[
        styles.partCard,
        selected && { borderColor: palette.primary, backgroundColor: palette.tealSoft },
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
      style={[styles.modelCard, { borderBottomColor: palette.raised }]}
    >
      <View style={[styles.modelGlyph, { backgroundColor: palette.tealSoft }]}>
        {photoUri ? (
          <Image source={{ uri: photoUri }} style={styles.modelThumb} resizeMode="cover" />
        ) : (
          <Smartphone size={18} color={palette.primary} />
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
          {model.camera_shape ? ` · ${model.camera_shape.replaceAll("_", " ")}` : ""}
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
        !highContrast && !palette.isDark && shadows.card,
      ]}
    >
      <Text style={[styles.modalTitle, { color: palette.text }]}>{title}</Text>
      <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{label}</Text>
      <TextInput
        ref={inputRef}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? label}
        placeholderTextColor={palette.placeholder}
        returnKeyType="done"
        onFocus={() => keyboardScroll?.onInputFocus(cardRef.current, 24)}
        onBlur={() => keyboardScroll?.onInputBlur(cardRef.current)}
        onSubmitEditing={onSubmit}
        style={[
          styles.modalInput,
          { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.borderStrong },
        ]}
      />
      <View style={styles.modalActions}>
        <Button label="Batal" variant="ghost" compact onPress={onCancel} />
        <Button label="Simpan" compact pill disabled={!value.trim()} onPress={onSubmit} />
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
        hitSlop={4}
        onPress={() => onChange(Math.max(0, value - 1))}
        style={({ pressed }) => [
          styles.quantityButton,
          { borderColor: palette.borderStrong, backgroundColor: palette.surface },
          pressed && { opacity: 0.7 },
        ]}
      >
        <Minus size={15} color={palette.textSecondary} strokeWidth={2.2} />
      </Pressable>
      <Text style={[styles.quantityValue, { color: palette.text }]}>{value}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Tambah jumlah"
        hitSlop={4}
        onPress={() => {
          if (max !== undefined && value >= max) {
            onLimit?.();
            return;
          }
          onChange(value + 1);
        }}
        style={({ pressed }) => [
          styles.quantityButton,
          {
            borderColor: value > 0 ? palette.primary : palette.borderStrong,
            backgroundColor: value > 0 ? palette.primary : palette.elevated,
          },
          pressed && { opacity: 0.8 },
        ]}
      >
        <Plus size={15} color={value > 0 ? palette.onPrimary : palette.textSecondary} strokeWidth={2.3} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fieldLabel: { fontFamily: fonts.semibold, fontSize: 13, fontWeight: "600" },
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
  dropdownCompact: {
    minHeight: 44,
    borderRadius: radius.field,
    paddingHorizontal: 12,
  },
  dropdownValue: { flex: 1, minWidth: 0, fontFamily: fonts.semibold, fontSize: 15, fontWeight: "600" },
  dropdownValueCompact: { fontFamily: fonts.semibold, fontSize: 13, fontWeight: "600" },
  selectBackdrop: {
    flex: 1,
    backgroundColor: "rgba(20,24,31,0.48)",
    justifyContent: "center",
    paddingHorizontal: space[4],
  },
  selectSheet: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    borderRadius: radius.card,
    borderWidth: 1,
    overflow: "hidden",
  },
  selectHead: {
    minHeight: 52,
    paddingHorizontal: space[4],
    borderBottomWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  selectTitle: { fontFamily: fonts.bold, fontSize: 16, fontWeight: "700" },
  selectClose: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8 },
  selectCloseText: { fontFamily: fonts.bold, fontSize: 14, fontWeight: "700" },
  dropdownOption: {
    minHeight: 48,
    paddingHorizontal: space[4],
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
  },
  optionText: { fontFamily: fonts.regular, fontSize: 14 },
  optionTextSelected: { fontFamily: fonts.bold, fontWeight: "700" },
  partCard: { padding: 14, gap: 10, borderRadius: radius.row },
  cardPress: { gap: 10 },
  partHead: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  partCopy: { flex: 1, minWidth: 0, gap: 3 },
  partName: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 19, fontWeight: "700" },
  sku: { fontSize: 12, fontFamily: fonts.mono, fontVariant: ["tabular-nums"] },
  chipRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  stockPill: {
    minHeight: 28,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    flexShrink: 0,
    justifyContent: "center",
  },
  stockPillText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    fontWeight: "600",
    includeFontPadding: false,
    fontVariant: ["tabular-nums"],
  },
  partFoot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  priceText: { fontFamily: fonts.bold, fontSize: 14, fontWeight: "700", fontVariant: ["tabular-nums"] },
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
  modelName: { fontFamily: fonts.bold, fontSize: 14, fontWeight: "700" },
  modelCamera: { fontFamily: fonts.regular, fontSize: 12 },
  modalCard: { borderWidth: 1, borderRadius: radius.sheet, padding: space[5], gap: space[3] },
  modalTitle: { fontFamily: fonts.bold, fontSize: 18, fontWeight: "700" },
  modalInput: {
    fontFamily: fonts.regular,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.field,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 4 },
  quantityControl: { flexDirection: "row", alignItems: "center", gap: 10 },
  quantityButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  quantityValue: {
    minWidth: 20,
    textAlign: "center",
    fontFamily: fonts.bold,
    fontSize: 15,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
});

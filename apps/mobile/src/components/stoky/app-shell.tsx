import { useMemo, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { usePathname, useRouter } from "expo-router";
import { ArrowRight, CircleUserRound, House, Package, ScanLine, Search, ShoppingBag, X } from "lucide-react-native";
import { colors, radius, space, type } from "@/theme/tokens";
import { findParts, phoneModels, transactions } from "@/features/stoky/mock-data";

const tabs = [
  { label: "Beranda", route: "/", icon: House, active: ["/", "dashboard"] },
  { label: "Stok", route: "/spareparts", icon: Package, active: ["spareparts", "phone-models", "phone-model-form", "part-form", "stock-in", "stock-out", "stock-card", "services", "spareparts-import", "compatibility-extract"] },
  { label: "Kasir", route: "/cashier", icon: ShoppingBag, active: ["cashier", "transactions", "transaction-detail", "customers", "offline-queue", "receipt"] },
  { label: "Pindai", route: "/scan-camera", icon: ScanLine, active: ["scan-camera", "scan-result", "scan-history", "reference-catalog", "learning-summary"] },
  { label: "Lainnya", route: "/shop-settings", icon: CircleUserRound, active: ["shop-settings", "profile", "reports"] },
];

export function AppShell({
  screen,
  eyebrow,
  title,
  description,
  children,
}: {
  screen: string;
  eyebrow: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLowerCase();
  const suggestions = useMemo(() => {
    if (normalized.length < 2) return [];
    const partHits = findParts(query).slice(0, 3).map((part) => ({
      title: part.name,
      note: `${part.sku} · ${part.category}`,
      route: "spareparts",
    }));
    const modelHits = phoneModels
      .filter((model) => `${model.brand} ${model.name} ${model.code}`.toLowerCase().includes(normalized))
      .slice(0, 2)
      .map((model) => ({ title: `${model.brand} ${model.name}`, note: model.code, route: "phone-models" }));
    const transactionHits = transactions
      .filter((item) => `${item.invoice} ${item.customer} ${item.model}`.toLowerCase().includes(normalized))
      .slice(0, 2)
      .map((item) => ({ title: item.invoice, note: `${item.customer} · ${item.status}`, route: "transactions" }));
    return [...partHits, ...modelHits, ...transactionHits];
  }, [normalized, query]);

  function submitSearch(value = query, target = "spareparts") {
    const text = value.trim();
    if (!text) return;
    setQuery("");
    router.push({ pathname: "/[screen]", params: { screen: target, q: text } });
  }

  const pathKey = pathname === "/" ? "/" : pathname.split("/").filter(Boolean).at(-1) ?? "/";
  const activeTab = tabs.find((tab) => tab.active.includes(pathKey))?.label ?? "Lainnya";

  return (
    <SafeAreaView edges={["top"]} style={styles.safe}>
      <View style={styles.topbar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Buka beranda" onPress={() => router.push("/")} style={styles.brand}>
          <View style={styles.brandMark}><Text style={styles.brandS}>S</Text></View>
          <View>
            <Text style={styles.brandName}>Stoky</Text>
            <Text style={styles.brandSub}>SERVICE DESK</Text>
          </View>
        </Pressable>
        <View style={styles.topActions}>
          <View style={styles.demo}><View style={styles.dot} /><Text style={styles.demoText}>DEMO</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Buka profil" onPress={() => router.push({ pathname: "/[screen]", params: { screen: "profile" } })} style={styles.avatar}>
            <Text style={styles.avatarText}>AP</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.searchWrap}>
        <View style={styles.searchBox}>
          <Search size={17} color={colors.textMuted} strokeWidth={2.1} />
          <TextInput
            accessibilityLabel="Cari sparepart, SKU, invoice, atau tipe HP"
            placeholder="Cari stok, invoice, model HP…"
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => submitSearch()}
            returnKeyType="search"
            style={styles.searchInput}
          />
          {query ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Hapus pencarian" onPress={() => setQuery("")} style={styles.clearSearch}>
              <X size={15} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>
        {suggestions.length > 0 ? (
          <View style={styles.suggestions}>
            {suggestions.map((item) => (
              <Pressable key={`${item.route}-${item.title}`} onPress={() => submitSearch(item.title, item.route)} style={styles.suggestion}>
                <View style={styles.suggestionCopy}><Text style={styles.suggestionTitle} numberOfLines={1}>{item.title}</Text><Text style={styles.suggestionNote}>{item.note}</Text></View>
                <ArrowRight size={15} color={colors.primary} />
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <View style={styles.pageIntro}>
          <Text style={styles.eyebrow}>{eyebrow.toUpperCase()}</Text>
          <Text accessibilityRole="header" style={styles.pageTitle}>{title}</Text>
          {description ? <Text style={styles.description}>{description}</Text> : null}
        </View>
        {children}
        <Text style={styles.footer}>STOKY HUD · DATA CONTOH</Text>
      </ScrollView>
      <View style={[styles.bottomNav, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {tabs.map((tab) => {
          const active = activeTab === tab.label;
          const Icon = tab.icon;
          return (
            <Pressable
              key={tab.label}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={tab.label}
              onPress={() => router.push(tab.route)}
              style={styles.tab}
            >
              <Icon size={19} color={active ? colors.primary : colors.textMuted} strokeWidth={active ? 2.4 : 1.8} />
              <Text style={[styles.tabText, active && styles.tabActive]}>{tab.label}</Text>
              {active ? <View style={styles.tabGlow} /> : null}
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  topbar: { minHeight: 58, paddingHorizontal: space[4], flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: colors.border },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandMark: { width: 34, height: 34, borderRadius: 11, borderWidth: 1, borderColor: colors.primary, backgroundColor: `${colors.primary}12`, alignItems: "center", justifyContent: "center" },
  brandS: { color: colors.primary, fontWeight: "800", fontSize: 17 },
  brandName: { color: colors.text, fontSize: 16, fontWeight: "800", letterSpacing: -0.3 },
  brandSub: { color: colors.textMuted, fontSize: 8, fontWeight: "700", letterSpacing: 1.5, marginTop: 1 },
  topActions: { flexDirection: "row", alignItems: "center", gap: 12 },
  demo: { flexDirection: "row", alignItems: "center", gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.warning },
  demoText: { color: colors.textSecondary, fontSize: 9, fontFamily: "monospace", letterSpacing: 0.6 },
  avatar: { width: 34, height: 34, borderRadius: 17, borderColor: colors.border, borderWidth: 1, backgroundColor: colors.raised, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.primary, fontSize: 10, fontWeight: "700" },
  searchWrap: { zIndex: 5, paddingHorizontal: space[4], paddingTop: 10, paddingBottom: 4 },
  searchBox: { minHeight: 44, borderRadius: radius.field, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 12 },
  searchInput: { flex: 1, minWidth: 0, color: colors.text, fontSize: 13, paddingVertical: 8 },
  clearSearch: { width: 28, height: 30, alignItems: "center", justifyContent: "center" },
  suggestions: { position: "absolute", top: 57, left: 16, right: 16, backgroundColor: colors.raised, borderColor: colors.border, borderWidth: 1, borderRadius: radius.field, overflow: "hidden", zIndex: 10 },
  suggestion: { minHeight: 54, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 8, borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
  suggestionCopy: { flex: 1, gap: 3 },
  suggestionTitle: { color: colors.text, fontSize: 12, fontWeight: "700" },
  suggestionNote: { color: colors.textMuted, fontSize: 10, fontFamily: "monospace" },
  scroll: { flex: 1 },
  content: { paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: 20, gap: space[3], width: "100%", maxWidth: 720, alignSelf: "center" },
  pageIntro: { gap: 6, marginBottom: 2 },
  eyebrow: { color: colors.primary, fontFamily: "monospace", fontSize: type.hud, fontWeight: "700", letterSpacing: 1.4 },
  pageTitle: { color: colors.text, fontSize: 27, lineHeight: 33, fontWeight: "800", letterSpacing: -0.7 },
  description: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  footer: { color: colors.textMuted, textAlign: "center", fontFamily: "monospace", fontSize: 9, letterSpacing: 0.6, paddingVertical: 9 },
  bottomNav: { minHeight: 62, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, flexDirection: "row", justifyContent: "space-around", alignItems: "stretch", paddingTop: 7 },
  tab: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", gap: 3, position: "relative" },
  tabText: { color: colors.textMuted, fontSize: 9, fontWeight: "600" },
  tabActive: { color: colors.primary },
  tabGlow: { position: "absolute", top: -7, width: 24, height: 2, backgroundColor: colors.primary, borderRadius: 3 },
});

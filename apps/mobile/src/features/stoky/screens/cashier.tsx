import { useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ArrowRight, Check, Clock3, Minus, Plus, ReceiptText, ScanLine, Search, ShoppingCart, Smartphone, Trash2 } from "lucide-react-native";
import { AppShell } from "@/components/stoky/app-shell";
import { BodyText, Button, Callout, Card, Chip, Divider, Field, SectionTitle } from "@/components/stoky/ui";
import { Dropdown, ModelCard } from "@/features/stoky/shared";
import { customers, phoneBrands, phoneModels, rupiah, serviceItems, spareparts, stockStatus, transactions } from "@/features/stoky/mock-data";
import { colors, radius, space } from "@/theme/tokens";

const route = (screen: string) => ({ pathname: "/[screen]" as const, params: { screen } });

export function CashierScreen() {
  const router = useRouter();
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [brand, setBrand] = useState("Xiaomi / Redmi");
  const [modelSearch, setModelSearch] = useState("Redmi Note 10");
  const [ticket] = useState(() => `SRV-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${String(Date.now()).slice(-4)}`);
  const [selectedServices, setSelectedServices] = useState<Record<string, number>>({ s1: 1 });
  const [partQty, setPartQty] = useState<Record<string, number>>({});
  const [payMethod, setPayMethod] = useState("Tunai");
  const [paid, setPaid] = useState("");
  const matchingModels = useMemo(() => phoneModels.filter((item) => item.brand === brand && `${item.name} ${item.code}`.toLowerCase().includes(modelSearch.toLowerCase())), [brand, modelSearch]);
  const selectedModel = matchingModels[0];
  const matchingParts = useMemo(() => selectedModel ? spareparts.filter((part) => part.phoneBrands.includes(brand) || part.name.toLowerCase().includes(selectedModel.name.toLowerCase())) : [], [brand, selectedModel]);
  const serviceTotal = serviceItems.reduce((sum, item) => sum + item.price * (selectedServices[item.id] ?? 0), 0);
  const partTotal = spareparts.reduce((sum, item) => sum + item.sell * (partQty[item.id] ?? 0), 0);
  const total = serviceTotal + partTotal;
  const submit = () => {
    if (!customerName.trim()) { Alert.alert("Nama pelanggan diperlukan", "Isi nama pelanggan agar riwayat servis mudah dicari."); return; }
    spareparts.forEach((part) => { part.stock = Math.max(0, part.stock - (partQty[part.id] ?? 0)); });
    transactions.unshift({ id: `t-${Date.now()}`, invoice: ticket, customer: customerName.trim(), model: `${brand} ${selectedModel?.name ?? modelSearch}`.trim(), total, status: Number(paid) >= total ? "Lunas" : "Belum bayar", time: "Baru" });
    Alert.alert("Transaksi tersimpan", `Nomor antrean ${ticket} · total ${rupiah(total)}.`, [{ text: "Lihat struk", onPress: () => router.push({ ...route("receipt"), params: { screen: "receipt", invoice: ticket } }) }]);
  };
  return <AppShell screen="cashier" eyebrow="Kasir servis" title="Transaksi baru" description="Catat perangkat, jasa, sparepart, dan pembayaran dalam satu alur.">
    <Card><View style={styles.sectionHead}><SectionTitle title="Perangkat & pelanggan" /><View style={styles.inlineActions}><Button label="Riwayat" variant="ghost" compact onPress={() => router.push(route("transactions"))} /><Button label="Pelanggan" variant="ghost" compact onPress={() => router.push(route("customers"))} /><Button label="Pindai tipe HP" icon={ScanLine} variant="secondary" compact onPress={() => router.push(route("scan-camera"))} /></View></View>
      <Field label="Nama pelanggan" value={customerName} onChangeText={setCustomerName} placeholder="Nama pelanggan" autoCapitalize="words" />
      <View style={styles.twoFields}><Field label="Nomor HP pelanggan" value={customerPhone} onChangeText={setCustomerPhone} placeholder="08…" keyboardType="phone-pad" /><Field label="Nomor antrean" value={ticket} editable={false} /></View>
      <Dropdown label="Merek HP" value={brand} options={phoneBrands} onSelect={(value) => { setBrand(value); setModelSearch(""); }} />
      <Field label={`Tipe HP ${brand}`} value={modelSearch} onChangeText={setModelSearch} placeholder={`Ketik model ${brand}, misalnya Y12`} />
      {matchingModels.length ? <View style={styles.modelChoices}>{matchingModels.slice(0, 4).map((model) => <Pressable key={model.id} onPress={() => setModelSearch(model.name)} style={styles.modelChoice}><Smartphone size={14} color={colors.primary} /><Text style={styles.modelChoiceName}>{model.name}</Text><Text style={styles.sub}>{model.code}</Text></Pressable>)}</View> : <Text style={styles.sub}>Belum ada model {brand} dengan kata itu. Isi nama model manual tetap bisa disimpan.</Text>}
      <BodyText muted>{selectedModel ? `Dipilih: ${brand} ${selectedModel.name} · ${selectedModel.code}` : `Tipe manual: ${modelSearch || "belum diisi"}`}</BodyText>
      <Field label="Keluhan" placeholder="Ceritakan kendala perangkat…" multiline />
    </Card>
    <Card><View style={styles.sectionHead}><SectionTitle title="Jasa servis" /><Button label="Kelola katalog" variant="ghost" compact onPress={() => router.push(route("services"))} /></View>{serviceItems.map((service) => <View key={service.id} style={styles.cartRow}><View style={{ flex: 1 }}><Text style={styles.rowTitle}>{service.name}</Text><Text style={styles.sub}>{service.detail} · {rupiah(service.price)}</Text></View><Quantity value={selectedServices[service.id] ?? 0} onMinus={() => setSelectedServices((current) => ({ ...current, [service.id]: Math.max(0, (current[service.id] ?? 0) - 1) }))} onPlus={() => setSelectedServices((current) => ({ ...current, [service.id]: (current[service.id] ?? 0) + 1 }))} /> </View>)}</Card>
    <Card><View style={styles.sectionHead}><SectionTitle title="Sparepart cocok" /><Chip label={`${matchingParts.length} item`} small /></View>{matchingParts.length ? matchingParts.map((part) => <View key={part.id} style={styles.partLine}><View style={{ flex: 1, minWidth: 0 }}><Text style={styles.rowTitle}>{part.name}</Text><Text style={styles.sub}>{part.sku} · stok {part.stock} · {part.sell > 0 ? rupiah(part.sell) : "harga belum diatur"}</Text>{(part.phoneBrands.includes(brand) || (selectedModel && part.name.toLowerCase().includes(selectedModel.name.toLowerCase()))) ? <Text style={styles.compatText}>● Cocok untuk {brand} {selectedModel?.name}</Text> : null}</View><Quantity value={partQty[part.id] ?? 0} max={part.stock} onMinus={() => setPartQty((current) => ({ ...current, [part.id]: Math.max(0, (current[part.id] ?? 0) - 1) }))} onPlus={() => { if (part.sell <= 0) { Alert.alert("Harga jual belum diatur", `Isi harga jual ${part.sku} sebelum menambahkannya ke transaksi.`); return; } if ((partQty[part.id] ?? 0) >= part.stock) { Alert.alert("Unit tidak cukup", `Stok ${part.sku} tersisa ${part.stock} unit.`); return; } setPartQty((current) => ({ ...current, [part.id]: (current[part.id] ?? 0) + 1 })); }} /></View>) : <Callout title="Pilih model HP" message="Pilih merek dan tipe HP untuk melihat sparepart yang tersedia." tone="info" />}<Button label="Cari semua sparepart" icon={Search} variant="secondary" onPress={() => router.push(route("spareparts"))} /></Card>
    <Card><SectionTitle title="Pembayaran" /><View style={styles.wrapRow}>{["Tunai", "Transfer", "QRIS"].map((item) => <Chip key={item} label={item} selected={payMethod === item} onPress={() => setPayMethod(item)} small />)}</View><Field label="Jumlah dibayar" value={paid} onChangeText={setPaid} keyboardType="numeric" placeholder={String(total)} /><View style={styles.totalRow}><Text style={styles.totalLabel}>TOTAL TRANSAKSI</Text><Text style={styles.totalValue}>{rupiah(total)}</Text></View><Button label="Simpan transaksi" icon={Check} onPress={submit} /></Card>
  </AppShell>;
}

function Quantity({ value, max, onMinus, onPlus }: { value: number; max?: number; onMinus: () => void; onPlus: () => void }) {
  return <View style={styles.quantity}><Pressable accessibilityRole="button" accessibilityLabel="Kurangi jumlah" onPress={onMinus} style={styles.qtyButton}><Minus size={14} color={colors.primary} /></Pressable><Text style={styles.qtyValue}>{value}</Text><Pressable accessibilityRole="button" accessibilityLabel="Tambah jumlah" onPress={onPlus} style={styles.qtyButton}><Plus size={14} color={colors.primary} /></Pressable></View>;
}

export function TransactionsScreen({ initialQuery = "" }: { initialQuery?: string }) {
  const router = useRouter();
  const [filter, setFilter] = useState("Semua");
  const [query, setQuery] = useState(initialQuery);
  const shown = transactions.filter((item) => (filter === "Semua" || item.status === filter) && `${item.invoice} ${item.customer} ${item.model}`.toLowerCase().includes(query.toLowerCase()));
  return <AppShell screen="transactions" eyebrow="Kasir servis" title="Transaksi" description="Daftar invoice dan status pembayaran.">
    <Card><Field label="Cari invoice atau pelanggan" value={query} onChangeText={setQuery} placeholder="Nomor invoice, nama, atau model HP" /></Card>
    <View style={styles.wrapRow}>{["Semua", "Lunas", "Belum bayar", "Batal"].map((item) => <Chip key={item} label={item} selected={filter === item} onPress={() => setFilter(item)} small />)}</View>
    <Card><SectionTitle title="Riwayat transaksi" action="Tambah transaksi" onAction={() => router.push(route("cashier"))} />{shown.map((item) => <Pressable key={item.id} onPress={() => router.push({ ...route("transaction-detail"), params: { screen: "transaction-detail", id: item.id } })} style={styles.transactionRow}><View style={styles.receiptIcon}><ReceiptText size={16} color={colors.primary} /></View><View style={{ flex: 1, minWidth: 0 }}><Text style={styles.rowTitle}>{item.invoice}</Text><Text style={styles.sub}>{item.customer} · {item.model}</Text><Text style={styles.sub}>{item.time}</Text></View><View style={styles.amountWrap}><Text style={styles.amount}>{rupiah(item.total)}</Text><Chip label={item.status} tone={item.status === "Lunas" ? "success" : item.status === "Batal" ? "danger" : "warning"} small /></View></Pressable>)}<Button label="Lihat pelanggan" variant="secondary" onPress={() => router.push(route("customers"))} /></Card>
    <Card><SectionTitle title="Antrean sinkronisasi" action="Buka antrean →" onAction={() => router.push(route("offline-queue"))} /><Callout title="1 transaksi menunggu" message="Data tetap tersimpan di perangkat sampai koneksi tersedia." tone="warning" /><Button label="Lihat antrean offline" variant="secondary" onPress={() => router.push(route("offline-queue"))} /></Card>
  </AppShell>;
}

export function TransactionDetailScreen({ id }: { id?: string }) {
  const router = useRouter();
  const transaction = transactions.find((item) => item.id === id) ?? transactions[0];
  return <AppShell screen="transaction-detail" eyebrow="Kasir servis" title="Detail transaksi" description={transaction.invoice}>
    <Card><SectionTitle title="Pelanggan" /><Text style={styles.bigName}>{transaction.customer}</Text><BodyText muted>{transaction.model} · nomor antrean SRV-0268</BodyText><Divider /><View style={styles.keyRow}><Text style={styles.sub}>Status pembayaran</Text><Chip label={transaction.status} tone={transaction.status === "Lunas" ? "success" : "warning"} small /></View><View style={styles.keyRow}><Text style={styles.sub}>Waktu</Text><Text style={styles.rowTitle}>{transaction.time}</Text></View></Card>
    <Card><SectionTitle title="Rincian biaya" /><View style={styles.keyRow}><Text style={styles.sub}>Jasa ganti LCD</Text><Text style={styles.rowTitle}>{rupiah(150000)}</Text></View><View style={styles.keyRow}><Text style={styles.sub}>LCD Redmi Note 10</Text><Text style={styles.rowTitle}>{rupiah(transaction.total - 150000)}</Text></View><Divider /><View style={styles.totalRow}><Text style={styles.totalLabel}>TOTAL</Text><Text style={styles.totalValue}>{rupiah(transaction.total)}</Text></View><View style={styles.actionLine}><Button label="Buka struk" icon={ReceiptText} variant="secondary" onPress={() => router.push({ ...route("receipt"), params: { screen: "receipt", invoice: transaction.invoice } })} /><Button label="Transaksi baru" onPress={() => router.push(route("cashier"))} /></View></Card>
  </AppShell>;
}

export function CustomersScreen() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const shown = customers.filter((item) => `${item.name} ${item.phone}`.toLowerCase().includes(query.toLowerCase()));
  return <AppShell screen="customers" eyebrow="Kasir servis" title="Pelanggan" description="Kontak dan riwayat kunjungan pelanggan servis.">
    <Card><View style={styles.search}><Search size={16} color={colors.textMuted} /><Field label="Cari pelanggan" value={query} onChangeText={setQuery} placeholder="Nama atau nomor HP" /></View><SectionTitle title={`${shown.length} pelanggan`} action="Tambah pelanggan" onAction={() => router.push(route("cashier"))} />{shown.map((item) => <View key={item.phone} style={styles.customerRow}><View style={styles.customerAvatar}><Text style={styles.customerInitial}>{item.name.split(" ").map((part) => part[0]).join("").slice(0, 2)}</Text></View><View style={{ flex: 1 }}><Text style={styles.rowTitle}>{item.name}</Text><Text style={styles.sub}>{item.phone} · {item.visits} kunjungan</Text></View><View style={{ alignItems: "flex-end" }}><Text style={styles.sub}>Terakhir</Text><Text style={styles.rowTitle}>{item.last}</Text></View></View>)}</Card>
  </AppShell>;
}

export function OfflineQueueScreen() {
  const router = useRouter();
  return <AppShell screen="offline-queue" eyebrow="Kasir servis" title="Antrean offline" description="Transaksi yang menunggu dikirim saat koneksi tersedia.">
    <Callout title="Sinkronisasi tertunda" message="Perangkat sedang menyiapkan data lokal. Transaksi akan dikirim otomatis setelah online." tone="warning" />
    <Card><SectionTitle title="1 transaksi menunggu" action="Sinkronkan" onAction={() => Alert.alert("Belum tersambung", "Antrean akan tersinkron setelah API online.")} /><View style={styles.transactionRow}><Clock3 size={18} color={colors.warning} /><View style={{ flex: 1 }}><Text style={styles.rowTitle}>SRV-20261227-0268</Text><Text style={styles.sub}>Rizky Maulana · 2 item · 09:14</Text></View><Text style={styles.amount}>{rupiah(335000)}</Text></View><Button label="Coba sinkronisasi" onPress={() => Alert.alert("Menunggu koneksi", "Data lokal tetap aman di antrean.")} /></Card>
    <Button label="Kembali ke transaksi" variant="secondary" onPress={() => router.push(route("transactions"))} />
  </AppShell>;
}

export function ReceiptScreen({ invoice = transactions[0].invoice }: { invoice?: string }) {
  const router = useRouter();
  return <AppShell screen="receipt" eyebrow="Kasir servis" title="Struk transaksi" description="Pratinjau struk untuk pelanggan.">
    <Card style={styles.receipt}><Text style={styles.shopName}>Servis Prima</Text><Text style={styles.sub}>Jl. Melati Raya No. 18, Jakarta Selatan</Text><Divider /><View style={styles.keyRow}><Text style={styles.sub}>Invoice</Text><Text style={styles.rowTitle}>{invoice}</Text></View><View style={styles.keyRow}><Text style={styles.sub}>Tanggal</Text><Text style={styles.rowTitle}>27 Des 2026 · 09:14</Text></View><Divider /><View style={styles.keyRow}><Text style={styles.rowTitle}>Ganti LCD</Text><Text style={styles.rowTitle}>{rupiah(150000)}</Text></View><View style={styles.keyRow}><Text style={styles.rowTitle}>LCD Redmi Note 10</Text><Text style={styles.rowTitle}>{rupiah(185000)}</Text></View><Divider /><View style={styles.totalRow}><Text style={styles.totalLabel}>TOTAL</Text><Text style={styles.totalValue}>{rupiah(335000)}</Text></View><BodyText muted style={{ textAlign: "center" }}>Terima kasih telah mempercayakan perangkat Anda kepada kami.</BodyText></Card>
    <Button label="Selesai" onPress={() => router.push(route("dashboard"))} /><Button label="Transaksi lainnya" variant="secondary" onPress={() => router.push(route("transactions"))} />
  </AppShell>;
}

const styles = StyleSheet.create({
  twoFields: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 7 },
  inlineActions: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" },
  modelChoices: { padding: 8, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, borderRadius: radius.field },
  modelChoice: { minHeight: 39, flexDirection: "row", alignItems: "center", gap: 7, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  modelChoiceName: { color: colors.text, fontSize: 12, fontWeight: "700", flex: 1 },
  sub: { color: colors.textMuted, fontSize: 10, lineHeight: 15 },
  rowTitle: { color: colors.text, fontSize: 12, fontWeight: "700", lineHeight: 17 },
  compatText: { color: colors.warning, fontSize: 9, fontWeight: "700", marginTop: 5 },
  cartRow: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 8, borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
  partLine: { paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 7, borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
  quantity: { flexDirection: "row", alignItems: "center", gap: 7 },
  qtyButton: { width: 30, height: 30, borderWidth: 1, borderColor: `${colors.primary}66`, backgroundColor: `${colors.primary}12`, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  qtyValue: { width: 18, textAlign: "center", color: colors.text, fontFamily: "monospace", fontWeight: "700" },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  totalRow: { minHeight: 45, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  totalLabel: { color: colors.textSecondary, fontFamily: "monospace", fontSize: 10, fontWeight: "800", letterSpacing: 0.8 },
  totalValue: { color: colors.primary, fontSize: 20, fontWeight: "800", fontFamily: "monospace" },
  transactionRow: { minHeight: 74, flexDirection: "row", alignItems: "center", gap: 10, borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
  receiptIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  amountWrap: { alignItems: "flex-end", gap: 5 },
  amount: { color: colors.text, fontFamily: "monospace", fontSize: 11, fontWeight: "700" },
  bigName: { color: colors.text, fontSize: 20, fontWeight: "800" },
  keyRow: { minHeight: 38, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  actionLine: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" },
  search: { flexDirection: "row", alignItems: "center", gap: 8 },
  customerRow: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  customerAvatar: { width: 38, height: 38, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  customerInitial: { color: colors.primary, fontWeight: "800", fontSize: 11 },
  receipt: { borderColor: colors.focus, borderStyle: "dashed" },
  shopName: { color: colors.text, fontSize: 21, fontWeight: "800", textAlign: "center" },
});

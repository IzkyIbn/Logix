import { useMemo, useState, type ReactNode } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import { ArrowDownLeft, ArrowUpRight, BarChart3, Boxes, Check, ChevronDown, ChevronRight, FileSpreadsheet, Plus, Search, Sparkles, TrendingUp } from "lucide-react-native";
import { AppShell } from "@/components/stoky/app-shell";
import { BodyText, Button, Callout, Card, Chip, Divider, Field, SectionTitle, StatCard } from "@/components/stoky/ui";
import { Dropdown, EntryModal, PartCard } from "@/features/stoky/shared";
import { categories, customFolders, findParts, phoneBrands, phoneModels, rupiah, serviceItems, spareparts, stockStatus, weekSales } from "@/features/stoky/mock-data";
import { colors, radius, space } from "@/theme/tokens";

const route = (name: string) => ({ pathname: "/[screen]" as const, params: { screen: name } });
const page = (screen: string, eyebrow: string, title: string, description: string | undefined, children: ReactNode) => (
  <AppShell screen={screen} eyebrow={eyebrow} title={title} description={description}>{children}</AppShell>
);

export function DashboardScreen() {
  const router = useRouter();
  const [period, setPeriod] = useState("7 hari");
  const max = Math.max(...weekSales.map((item) => item.total));
  return page("dashboard", "Ringkasan toko", "Beranda", "Selamat pagi, Ayu. Ini kondisi Servis Prima hari ini.", <>
    <View style={styles.statsGrid}>
      <StatCard label="Penjualan hari ini" value="Rp 2,48 jt" note="↑ 12,8% dibanding kemarin" tone="success" />
      <StatCard label="Transaksi" value="08" note="3 transaksi belum lunas" />
      <StatCard label="Laba kotor" value="Rp 1,12 jt" note="Margin hari ini 45,2%" />
      <StatCard label="Stok minim" value="04 item" note="Lihat daftar →" tone="warning" />
    </View>
    <Card>
      <SectionTitle title="Grafik penjualan" action="Rincian →" onAction={() => router.push(route("reports"))} />
      <BodyText muted>Ringkasan penjualan sesuai periode.</BodyText>
      <View style={styles.periodRow}>{["7 hari", "30 hari", "Bulan ini"].map((item) => <Chip key={item} label={item} selected={period === item} onPress={() => setPeriod(item)} small />)}</View>
      <View style={styles.chartBars}>
        {weekSales.map((item) => <View key={item.day} style={styles.chartColumn}><View style={styles.barTrack}><View style={[styles.bar, { height: `${Math.max(12, item.total / max * 100)}%` }]} /></View><Text style={styles.chartLabel}>{item.day}</Text></View>)}
      </View>
      <Text style={styles.chartCaption}>Rata-rata transaksi harian Rp 310 rb</Text>
    </Card>
    <Card>
      <SectionTitle title="Stok perlu dicek" action="Lihat semua →" onAction={() => router.push(route("spareparts"))} />
      {spareparts.filter((part) => stockStatus(part) !== "Aman").slice(0, 4).map((part) => <Pressable key={part.id} onPress={() => router.push({ ...route("stock-card"), params: { screen: "stock-card", sku: part.sku } })} style={styles.alertRow}><View style={[styles.statusDot, { backgroundColor: stockStatus(part) === "Habis" ? colors.danger : colors.warning }]} /><View style={{ flex: 1 }}><Text style={styles.rowTitle} numberOfLines={1}>{part.name}</Text><Text style={styles.rowSub}>Stok {part.stock} unit · minimum {part.lowAt}</Text></View><Text style={styles.rowValue}>{part.stock}/{part.safeAt}</Text></Pressable>)}
      <Button label="Catat stok masuk" icon={ArrowDownLeft} variant="secondary" onPress={() => router.push(route("stock-in"))} />
    </Card>
    <View style={styles.twoCols}>
      <Card style={{ flex: 1 }}><SectionTitle title="Komposisi pendapatan" /><View style={styles.donut}><Text style={styles.donutValue}>Rp 12,8 jt</Text></View><BodyText muted>Jasa servis 64% · Sparepart 28% · lainnya 8%</BodyText></Card>
      <Card style={{ flex: 1 }}><SectionTitle title="Sparepart terlaris" action="Semua →" onAction={() => router.push(route("spareparts"))} /><BodyText>◉  LCD Redmi Note 10</BodyText><BodyText muted>12 unit terpakai minggu ini</BodyText><Divider /><BodyText>◉  Ganti LCD</BodyText><BodyText muted>9 layanan minggu ini</BodyText></Card>
    </View>
    <Card><SectionTitle title="Aksi cepat" /><View style={styles.actionGrid}>
      <ActionTile label="Kasir servis" icon={Plus} onPress={() => router.push(route("cashier"))} />
      <ActionTile label="Tambah sparepart" icon={Boxes} onPress={() => router.push(route("part-form"))} />
      <ActionTile label="Pindai tipe HP" icon={Search} onPress={() => router.push(route("scan-camera"))} />
      <ActionTile label="Laporan" icon={BarChart3} onPress={() => router.push(route("reports"))} />
    </View></Card>
  </>);
}

function ActionTile({ label, icon: Icon, onPress }: { label: string; icon: typeof Plus; onPress: () => void }) {
  return <Pressable onPress={onPress} style={styles.actionTile}><Icon size={18} color={colors.primary} /><Text style={styles.actionText}>{label}</Text></Pressable>;
}

export function SparepartsScreen({ initialQuery = "" }: { initialQuery?: string }) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState("Semua kategori");
  const [brand, setBrand] = useState("Semua merek");
  const [status, setStatus] = useState("Semua status");
  const [open, setOpen] = useState<string[]>([...categories]);
  const [folders, setFolders] = useState<string[]>([...customFolders]);
  const [folderModal, setFolderModal] = useState(false);
  const allCategories = [...new Set([...spareparts.map((part) => part.category), ...folders])].sort((a, b) => a.localeCompare(b, "id"));
  const shown = useMemo(() => spareparts.filter((part) => {
    const text = `${part.name} ${part.sku} ${part.supplierCode} ${part.category} ${part.phoneBrands.join(" ")} ${part.partBrand}`.toLowerCase();
    return (!query || text.includes(query.toLowerCase())) && (category === "Semua kategori" || part.category === category) && (brand === "Semua merek" || part.phoneBrands.includes(brand)) && (status === "Semua status" || stockStatus(part) === status);
  }), [query, category, brand, status]);
  const grouped = allCategories.map((name) => ({ name, items: shown.filter((part) => part.category === name) })).filter((group) => group.items.length || (!query && category === "Semua kategori"));
  function toggle(name: string) { setOpen((current) => current.includes(name) ? current.filter((item) => item !== name) : [...current, name]); }
  function addFolder(value: string) { if (allCategories.some((item) => item.toLowerCase() === value.toLowerCase())) { Alert.alert("Folder sudah ada", "Gunakan nama folder lain."); return; } customFolders.push(value); setFolders([...customFolders]); setOpen((current) => [...current, value]); setFolderModal(false); }
  return page("spareparts", "Inventaris", "Master sparepart", "Cari barang, cek stok, dan buka riwayat mutasi.", <>
    <View style={styles.statsGrid}>
      <StatCard label="Total item" value="75" note="Dari file contoh Kyy" />
      <StatCard label="Stok tersedia" value="124" note="Unit di semua SKU" />
      <StatCard label="Nilai persediaan" value="Rp 4,49 jt" note="Stok × harga modal" />
      <StatCard label="Perlu dicek" value="33" note="75 harga jual belum diisi" tone="warning" />
    </View>
    <Card>
      <View style={styles.searchBox}><Search size={16} color={colors.textMuted} /><Field label="Cari sparepart" value={query} onChangeText={setQuery} placeholder="Nama utuh, SKU, kode pemasok, merek HP…" /></View>
      <View style={styles.wrapRow}><Button label="Bersihkan filter" variant="ghost" compact onPress={() => { setQuery(""); setCategory("Semua kategori"); setBrand("Semua merek"); setStatus("Semua status"); }} /><Button label="Buka semua kategori" variant="secondary" compact onPress={() => setOpen(open.length === allCategories.length ? [] : allCategories)} /><Button label="Impor CSV / Excel" icon={FileSpreadsheet} variant="secondary" compact onPress={() => router.push(route("spareparts-import"))} /><Button label="Tambah barang" icon={Plus} compact onPress={() => router.push(route("part-form"))} /><Button label="Folder" icon={Plus} variant="ghost" compact onPress={() => setFolderModal(true)} /></View>
      <Button label="Buka katalog tipe HP" variant="ghost" compact onPress={() => router.push(route("phone-models"))} />
      <View style={styles.filters}>
        <Dropdown label="Kategori" value={category} options={["Semua kategori", ...allCategories]} onSelect={setCategory} />
        <Dropdown label="Kompatibel" value={brand} options={["Semua merek", ...phoneBrands]} onSelect={setBrand} />
      </View>
      <View style={styles.statusWrap}><Text style={styles.hudLabel}>STATUS STOK</Text>{["Semua status", "Aman", "Menipis", "Habis"].map((item) => <Chip key={item} label={item} selected={status === item} tone={item === "Aman" ? "success" : item === "Menipis" ? "warning" : item === "Habis" ? "danger" : "default"} small onPress={() => setStatus(item)} />)}</View>
      <Divider />
      <BodyText muted>{shown.length} dari 75 SKU · nama barang ditampilkan utuh, margin dan status dihitung otomatis.</BodyText>
      {grouped.map(({ name, items }) => <View key={name} style={styles.folderGroup}>
        <Pressable onPress={() => toggle(name)} style={styles.folderHead}>{open.includes(name) ? <ChevronDown size={16} color={colors.primary} /> : <ChevronRight size={16} color={colors.primary} />}<Text style={styles.folderTitle}>{name}</Text><Text style={styles.folderCount}>{items.length} SKU</Text><Text style={styles.folderTotal}>{items.reduce((total, item) => total + item.stock, 0)} unit</Text></Pressable>
        {open.includes(name) ? items.length ? items.map((part) => <PartCard key={part.id} part={part} query={query} onPress={() => router.push({ ...route("stock-card"), params: { screen: "stock-card", sku: part.sku } })} actionLabel="Riwayat" onAction={() => router.push({ ...route("stock-card"), params: { screen: "stock-card", sku: part.sku } })} />) : <Text style={styles.emptyFolder}>Folder kosong</Text> : null}
      </View>)}
      <Text style={styles.note}>75 SKU · data contoh dari stok-kyy-all55.csv</Text>
      <Button label="Tinjau usulan kompatibilitas dari nama barang" variant="ghost" compact onPress={() => router.push(route("compatibility-extract"))} />
    </Card>
    <EntryModal visible={folderModal} title="Buat folder kategori" label="Nama folder" placeholder="Contoh: IC power" onClose={() => setFolderModal(false)} onSave={addFolder} />
  </>);
}

export function PartFormScreen() {
  const router = useRouter();
  const [brand, setBrand] = useState<string[]>(["Xiaomi / Redmi"]);
  const [category, setCategory] = useState("LCD");
  const [name, setName] = useState("LCD Redmi Note 10");
  const [sku, setSku] = useState("SKU-076");
  const [initial, setInitial] = useState("6");
  const [minimum, setMinimum] = useState("2");
  const [safeAt, setSafeAt] = useState("4");
  const [cost, setCost] = useState("123000");
  const [sell, setSell] = useState("180000");
  const [partBrand, setPartBrand] = useState("");
  const [rack, setRack] = useState("R-02 / B3");
  const save = () => {
    if (!name.trim() || !sku.trim()) { Alert.alert("Data belum lengkap", "Isi nama barang dan SKU terlebih dulu."); return; }
    if (spareparts.some((part) => part.sku.toLowerCase() === sku.trim().toLowerCase())) { Alert.alert("SKU sudah dipakai", "Gunakan SKU lain agar barang tidak tergandakan."); return; }
    spareparts.unshift({ id: `local-${Date.now()}`, sku: sku.trim(), name: name.trim(), category, phoneBrands: brand, partBrand: partBrand.trim(), stock: Number(initial) || 0, lowAt: Number(minimum) || 0, safeAt: Number(safeAt) || 0, cost: Number(cost) || 0, sell: Number(sell) || 0, rack: rack.trim() || "Belum diatur", supplierCode: name.match(/\/(\d+)\s*$/)?.[1] ?? "" });
    Alert.alert("Barang tersimpan", `${sku} ditambahkan ke master sparepart.`, [{ text: "Lihat stok", onPress: () => router.push(route("spareparts")) }]);
  };
  return page("part-form", "Master sparepart", "Tambah sparepart", "Isi nama barang, kategori, stok, harga, dan merek yang kompatibel.", <>
    <Card><SectionTitle title="Informasi barang" />
      <Field label="Nama barang" value={name} onChangeText={setName} placeholder="Nama barang utuh" />
      <View style={styles.filters}><Field label="SKU / kode" value={sku} onChangeText={setSku} /><Dropdown label="Kategori" value={category} options={[...new Set([...categories, ...customFolders])]} onSelect={setCategory} /></View>
      <View style={styles.filters}><Field label="Merek part" value={partBrand} onChangeText={setPartBrand} placeholder="ORI Super / Black Meetoo" /><Field label="Lokasi rak" value={rack} onChangeText={setRack} /></View>
      <View style={styles.filters}><Field label="Harga modal" value={cost} onChangeText={setCost} keyboardType="numeric" /><Field label="Harga jual" value={sell} onChangeText={setSell} keyboardType="numeric" /></View>
      <View style={styles.filters}><Field label="Stok awal" value={initial} onChangeText={setInitial} keyboardType="numeric" /><Field label="Menipis ≤" value={minimum} onChangeText={setMinimum} keyboardType="numeric" /></View>
      <Field label="Aman ≥" value={safeAt} onChangeText={setSafeAt} keyboardType="numeric" />
      <SectionTitle title="Merek HP kompatibel" />
      <View style={styles.wrapRow}>{phoneBrands.map((item) => <Chip key={item} label={item} selected={brand.includes(item)} onPress={() => setBrand((current) => current.includes(item) ? current.filter((value) => value !== item) : [...current, item])} small />)}</View>
      <Callout title="Data contoh" message={`Margin akan dihitung otomatis: ${rupiah(Number(sell) - Number(cost))}. Barang yang cocok akan ditandai kuning saat dicari.`} tone="info" />
      <View style={styles.buttonRow}><Button label="Batal" variant="ghost" onPress={() => router.back()} /><Button label="Simpan barang" onPress={save} /></View>
    </Card>
    <Card><SectionTitle title="Pratinjau stok" /><Text style={styles.previewCount}>{initial || "0"} <Text style={styles.previewUnit}>unit</Text></Text><BodyText muted>Batas pengingat aktif di bawah {minimum || "0"} unit.</BodyText></Card>
  </>);
}

export function StockMoveScreen({ direction }: { direction: "in" | "out" }) {
  const router = useRouter();
  const [part, setPart] = useState(spareparts[0].sku);
  const [quantity, setQuantity] = useState("1");
  const [note, setNote] = useState("");
  const selected = spareparts.find((item) => item.sku === part) ?? spareparts[0];
  const incoming = direction === "in";
  return page(incoming ? "stock-in" : "stock-out", "Kartu stok", incoming ? "Barang masuk" : "Barang keluar", incoming ? "Catat stok baru dan simpan jejak sumber barang." : "Catat pemakaian atau koreksi stok dengan cepat.", <>
    <Card><SectionTitle title={incoming ? "Penerimaan stok" : "Pengeluaran stok"} />
      <Dropdown label="Sparepart" value={`${selected.sku} · ${selected.name}`} options={spareparts.map((item) => `${item.sku} · ${item.name}`)} onSelect={(value) => setPart(value.split(" · ")[0])} />
      <Callout title={`${selected.stock} unit tersedia`} message={`${selected.name} · ${selected.rack}`} tone={selected.stock <= 1 ? "warning" : "info"} />
      <Field label="Jumlah unit" value={quantity} onChangeText={setQuantity} keyboardType="numeric" />
      <Field label={incoming ? "Sumber / catatan" : "Alasan / teknisi"} value={note} onChangeText={setNote} placeholder={incoming ? "Pembelian dari pemasok" : "Servis perangkat"} />
      <Field label="Nomor referensi" value={incoming ? "PO-20261227-001" : "SRV-20261227-001"} />
      <View style={styles.buttonRow}><Button label="Batal" variant="ghost" onPress={() => router.back()} /><Button label={incoming ? "Simpan barang masuk" : "Simpan barang keluar"} icon={incoming ? ArrowDownLeft : ArrowUpRight} onPress={() => { const count = Number(quantity); if (!count || count < 1) { Alert.alert("Jumlah tidak valid", "Masukkan jumlah unit minimal 1."); return; } if (!incoming && count > selected.stock) { Alert.alert("Unit tidak cukup", `Stok saat ini ${selected.stock} unit.`); return; } selected.stock += incoming ? count : -count; Alert.alert("Mutasi tersimpan", `${count} unit ${incoming ? "masuk" : "keluar"} · ${selected.sku}`, [{ text: "Buka kartu stok", onPress: () => router.push({ ...route("stock-card"), params: { screen: "stock-card", sku: selected.sku } }) }]); }} /></View>
    </Card>
    <Card><SectionTitle title="Dampak stok" /><View style={styles.previewCount}><Text style={styles.previewCount}>{incoming ? selected.stock + Number(quantity || 0) : Math.max(0, selected.stock - Number(quantity || 0))}</Text><Text style={styles.previewUnit}> unit setelah disimpan</Text></View></Card>
  </>);
}

export function StockCardScreen({ sku = "SKU-056" }: { sku?: string }) {
  const router = useRouter();
  const part = spareparts.find((item) => item.sku === sku) ?? spareparts[0];
  const movements = [{ date: "27 Des 2026 · 09:14", title: "Saldo awal", note: "Impor stok-kyy-all55.csv", amount: part.stock, balance: part.stock }, { date: "26 Des 2026 · 15:22", title: "Barang keluar", note: "Invoice INV-20261226-0268", amount: -1, balance: Math.max(0, part.stock - 1) }, { date: "22 Des 2026 · 11:08", title: "Barang masuk", note: "Pembelian pemasok", amount: 2, balance: part.stock + 1 }];
  return page("stock-card", "Inventaris", "Kartu stok", part.name, <>
    <Card><SectionTitle title="Ringkasan sparepart" action="Edit →" onAction={() => router.push(route("part-form"))} /><Text style={styles.modelTitle}>{part.name}</Text><Text style={styles.note}>{part.sku} · KODE {part.supplierCode}</Text><View style={styles.statsGrid}><StatCard label="Stok sekarang" value={`${part.stock} unit`} tone={stockStatus(part) === "Aman" ? "success" : "warning"} /><StatCard label="Lokasi rak" value={part.rack} /></View><View style={styles.buttonRow}><Button label="Barang masuk" icon={ArrowDownLeft} variant="secondary" onPress={() => router.push(route("stock-in"))} /><Button label="Barang keluar" icon={ArrowUpRight} variant="secondary" onPress={() => router.push(route("stock-out"))} /></View></Card>
    <Card><SectionTitle title="Riwayat mutasi" />{movements.map((movement, index) => <View key={`${movement.date}-${index}`} style={styles.movement}><View style={[styles.movementIcon, { borderColor: movement.amount > 0 ? `${colors.success}66` : `${colors.warning}66` }]}><Text style={{ color: movement.amount > 0 ? colors.success : colors.warning }}>{movement.amount > 0 ? "+" : "−"}</Text></View><View style={{ flex: 1 }}><Text style={styles.rowTitle}>{movement.title}</Text><Text style={styles.rowSub}>{movement.note}</Text><Text style={styles.note}>{movement.date}</Text></View><View style={{ alignItems: "flex-end" }}><Text style={[styles.rowValue, { color: movement.amount > 0 ? colors.success : colors.warning }]}>{movement.amount > 0 ? "+" : ""}{movement.amount}</Text><Text style={styles.rowSub}>saldo {movement.balance}</Text></View></View>)}</Card>
  </>);
}

export function ImportScreen() {
  const [file, setFile] = useState("stok-kyy-all55.csv");
  const [ready, setReady] = useState(false);
  async function chooseFile() {
    const result = await DocumentPicker.getDocumentAsync({
      type: ["text/csv", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (!result.canceled && result.assets[0]) {
      setFile(result.assets[0].name);
      setReady(false);
    }
  }
  return page("spareparts-import", "Master sparepart", "Impor CSV / Excel", "Pratinjau kolom dan baris sebelum data digabungkan.", <>
    <Card><SectionTitle title="Pilih file" /><Callout title={file} message="CSV atau Excel · pratinjau dulu sebelum disimpan." tone="success" /><View style={styles.buttonRow}><Button label="Pilih file dari perangkat" icon={FileSpreadsheet} variant="secondary" onPress={() => void chooseFile()} /><Button label="Pratinjau data" onPress={() => setReady(true)} /></View></Card>
    {ready ? <><View style={styles.statsGrid}><StatCard label="Baris siap" value="75" tone="success" /><StatCard label="SKU baru" value="68" /><StatCard label="SKU diperbarui" value="7" /><StatCard label="Bermasalah" value="0" tone="warning" /></View><Card><SectionTitle title="Pratinjau baris" /><BodyText muted>Nama barang tetap utuh. Margin dan status dihitung otomatis; SKU dipakai untuk mendeteksi duplikasi.</BodyText>{spareparts.slice(0, 3).map((part) => <View key={part.id} style={styles.previewRow}><Text style={styles.rowTitle}>{part.sku} · {part.name}</Text><Text style={styles.rowSub}>{part.category} · {part.stock} unit · modal {rupiah(part.cost)} · jual {part.sell > 0 ? rupiah(part.sell) : "belum diatur"}</Text></View>)}<Button label="Konfirmasi impor 75 baris" onPress={() => Alert.alert("Impor selesai", "75 baris siap diproses setelah API tersambung.")} /></Card></> : null}
  </>);
}

export function CompatibilityExtractScreen() {
  const [selected, setSelected] = useState<string[]>(["p5", "p8"]);
  return page("compatibility-extract", "Master sparepart", "Usulan kompatibilitas", "Periksa model yang dikenali dari nama barang, lalu setujui yang tepat.", <>
    <Callout title="Tidak ada yang disimpan otomatis" message="Setiap usulan perlu ditinjau. Kecocokan disarankan berdasarkan kode dan nama model dalam barang." tone="info" />
    <Card><SectionTitle title="Usulan untuk ditinjau" action="Pilih semua" onAction={() => setSelected(spareparts.slice(0, 5).map((item) => item.id))} />{spareparts.slice(0, 5).map((part) => <Pressable key={part.id} onPress={() => setSelected((current) => current.includes(part.id) ? current.filter((id) => id !== part.id) : [...current, part.id])} style={styles.suggestionCard}><View style={[styles.checkBox, selected.includes(part.id) && styles.checkBoxSelected]}>{selected.includes(part.id) ? <Check size={14} color={colors.onPrimary} /> : null}</View><View style={{ flex: 1, gap: 5 }}><Text style={styles.rowTitle}>{part.name}</Text><View style={styles.wrapRow}>{part.phoneBrands.map((brand) => <Chip key={brand} label={brand} tone="warning" small />)}</View><Text style={styles.rowSub}>SKU {part.sku} · cocok dari nama sparepart</Text></View></Pressable>)}<Button label={`Setujui ${selected.length} usulan`} onPress={() => Alert.alert("Usulan disetujui", `${selected.length} kecocokan ditambahkan ke katalog lokal.`)} /></Card>
  </>);
}

const styles = StyleSheet.create({
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  periodRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chartBars: { height: 168, flexDirection: "row", alignItems: "flex-end", gap: 10, paddingTop: 8 },
  chartColumn: { flex: 1, minWidth: 0, alignItems: "center", gap: 7, height: "100%", justifyContent: "flex-end" },
  barTrack: { flex: 1, width: "100%", maxWidth: 34, borderBottomColor: colors.border, borderBottomWidth: 1, justifyContent: "flex-end" },
  bar: { width: "100%", borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: colors.primary, minHeight: 12 },
  chartLabel: { color: colors.textMuted, fontFamily: "monospace", fontSize: 8 },
  chartCaption: { color: colors.textMuted, fontSize: 10 },
  alertRow: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 10, borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  rowTitle: { color: colors.text, fontSize: 12, fontWeight: "700", lineHeight: 17 },
  rowSub: { color: colors.textMuted, fontSize: 10, lineHeight: 15 },
  rowValue: { color: colors.textSecondary, fontSize: 10, fontFamily: "monospace", fontWeight: "700" },
  twoCols: { flexDirection: "row", flexWrap: "wrap", gap: space[3] },
  donut: { width: 110, height: 110, alignSelf: "center", borderWidth: 12, borderColor: colors.primary, borderRightColor: colors.purple, borderBottomColor: colors.success, borderRadius: 60, alignItems: "center", justifyContent: "center" },
  donutValue: { color: colors.text, fontSize: 10, fontWeight: "800" },
  actionGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  actionTile: { width: "48%", flexGrow: 1, minHeight: 66, padding: 11, borderWidth: 1, borderColor: colors.border, borderRadius: radius.field, backgroundColor: colors.bg, flexDirection: "row", alignItems: "center", gap: 9 },
  actionText: { color: colors.text, fontSize: 11, fontWeight: "700", flexShrink: 1 },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 8 },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7 },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  statusWrap: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7 },
  hudLabel: { color: colors.textSecondary, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  folderGroup: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.field, overflow: "hidden" },
  folderHead: { minHeight: 48, paddingHorizontal: 11, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.bg },
  folderTitle: { color: colors.text, fontSize: 12, fontWeight: "800" },
  folderCount: { color: colors.textMuted, fontSize: 9, flex: 1 },
  folderTotal: { color: colors.textSecondary, fontSize: 9, fontFamily: "monospace" },
  emptyFolder: { color: colors.textMuted, fontSize: 11, padding: 12 },
  note: { color: colors.textMuted, fontFamily: "monospace", fontSize: 9 },
  buttonRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8, marginTop: 4 },
  previewCount: { color: colors.text, fontSize: 26, fontWeight: "800", fontFamily: "monospace" },
  previewUnit: { color: colors.textSecondary, fontSize: 12, fontWeight: "400", fontFamily: undefined },
  modelTitle: { color: colors.text, fontSize: 14, fontWeight: "700" },
  movement: { minHeight: 74, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  movementIcon: { width: 34, height: 34, borderWidth: 1, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  previewRow: { paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, gap: 4 },
  suggestionCard: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  checkBox: { width: 22, height: 22, borderColor: colors.border, borderWidth: 1, borderRadius: 6, alignItems: "center", justifyContent: "center" },
  checkBoxSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
});

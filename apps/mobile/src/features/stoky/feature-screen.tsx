import { useLocalSearchParams, useRouter } from "expo-router";
import { AppShell } from "@/components/stoky/app-shell";
import { BodyText, Button, Card } from "@/components/stoky/ui";
import {
  CashierScreen,
  CustomersScreen,
  OfflineQueueScreen,
  ReceiptScreen,
  TransactionDetailScreen,
  TransactionsScreen,
} from "@/features/stoky/screens/cashier";
import { ServicesScreen } from "@/features/stoky/screens/catalog";
import {
  CompatibilityExtractScreen,
  DashboardScreen,
  ImportScreen,
  PartFormScreen,
  SparepartsScreen,
  StockCardScreen,
  StockMoveScreen,
} from "@/features/stoky/screens/inventory";
import {
  ProfileScreen,
  ReportsScreen,
  ShopInfoScreen,
  ShopSettingsScreen,
  TechniciansScreen,
} from "@/features/stoky/screens/misc";
import {
  LearningSummaryScreen,
  ScanCameraScreen,
  ScanHistoryScreen,
  ScanResultScreen,
} from "@/features/stoky/screens/scanner";

function single(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export function FeatureScreen({ screen: explicitScreen }: { screen?: string }) {
  const router = useRouter();
  const params = useLocalSearchParams<{
    screen?: string | string[];
    q?: string | string[];
    category?: string | string[];
    status?: string | string[];
    sku?: string | string[];
    id?: string | string[];
    model?: string | string[];
    scanId?: string | string[];
    code?: string | string[];
    invoice?: string | string[];
    partId?: string | string[];
  }>();
  const screen = explicitScreen ?? single(params.screen) ?? "dashboard";
  const query = single(params.q) ?? "";
  const category = single(params.category) ?? "";
  const status = single(params.status) ?? "";
  const itemId = single(params.id) ?? single(params.partId);
  const txId = single(params.id) ?? single(params.invoice);
  const modelId = single(params.model);
  const scanId = single(params.scanId);
  const skuParam = single(params.sku);

  switch (screen) {
    case "dashboard":
      return <DashboardScreen />;
    case "spareparts":
      return (
        <SparepartsScreen
          key={`sp-${query}-${category}-${status}`}
          initialQuery={query}
          initialCategory={category}
          initialStatus={status}
        />
      );
    case "part-form":
      return <PartFormScreen key={`pf-${itemId ?? "new"}`} partId={itemId} />;
    case "stock-in":
      return <StockMoveScreen key={`in-${itemId ?? "pick"}`} direction="in" initialPartId={itemId} />;
    case "stock-out":
      return <StockMoveScreen key={`out-${itemId ?? "pick"}`} direction="out" initialPartId={itemId} />;
    case "stock-card":
      return <StockCardScreen key={`sc-${itemId ?? skuParam ?? "none"}`} partId={itemId} sku={skuParam} />;
    case "spareparts-import":
      return <ImportScreen />;
    case "compatibility-extract":
      return <CompatibilityExtractScreen />;
    case "services":
      return <ServicesScreen />;
    case "cashier":
      return <CashierScreen />;
    case "transactions":
      return <TransactionsScreen key={`tx-${query}`} initialQuery={query} />;
    case "transaction-detail":
      return <TransactionDetailScreen key={`td-${txId ?? "none"}`} id={txId} />;
    case "customers":
      return <CustomersScreen />;
    case "offline-queue":
      return <OfflineQueueScreen />;
    case "receipt":
      return <ReceiptScreen key={`rc-${txId ?? "none"}`} idOrInvoice={txId} />;
    case "scan-camera":
      return <ScanCameraScreen />;
    case "scan-result":
      return <ScanResultScreen key={`sr-${scanId ?? ""}-${modelId ?? ""}`} scanId={scanId} modelId={modelId} />;
    case "scan-history":
      return <ScanHistoryScreen />;
    case "learning-summary":
      return <LearningSummaryScreen />;
    case "reports":
      return <ReportsScreen />;
    case "profile":
      return <ProfileScreen />;
    case "shop-settings":
      return <ShopSettingsScreen />;
    case "shop-info":
      return <ShopInfoScreen />;
    case "technicians":
      return <TechniciansScreen />;
    default:
      return (
        <AppShell screen={screen} title="Halaman tidak ditemukan">
          <Card>
            <BodyText muted>Gunakan menu bawah untuk membuka Beranda, Stok, Pindai, Transaksi, atau Toko.</BodyText>
            <Button label="Kembali ke Beranda" pill onPress={() => router.push("/")} />
          </Card>
        </AppShell>
      );
  }
}

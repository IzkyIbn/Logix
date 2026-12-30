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
    code?: string | string[];
    invoice?: string | string[];
    partId?: string | string[];
  }>();
  const screen = explicitScreen ?? single(params.screen) ?? "dashboard";
  const query = single(params.q) ?? "";
  const category = single(params.category) ?? "";
  const status = single(params.status) ?? "";

  switch (screen) {
    case "dashboard":
      return <DashboardScreen />;
    case "spareparts":
      return <SparepartsScreen initialQuery={query} initialCategory={category} initialStatus={status} />;
    case "part-form":
      return <PartFormScreen partId={single(params.id) ?? single(params.partId)} />;
    case "stock-in":
      return <StockMoveScreen direction="in" initialPartId={single(params.id) ?? single(params.partId)} />;
    case "stock-out":
      return <StockMoveScreen direction="out" initialPartId={single(params.id) ?? single(params.partId)} />;
    case "stock-card":
      return <StockCardScreen partId={single(params.id)} sku={single(params.sku)} />;
    case "spareparts-import":
      return <ImportScreen />;
    case "compatibility-extract":
      return <CompatibilityExtractScreen />;
    case "services":
      return <ServicesScreen />;
    case "cashier":
      return <CashierScreen />;
    case "transactions":
      return <TransactionsScreen initialQuery={query} />;
    case "transaction-detail":
      return <TransactionDetailScreen id={single(params.id) ?? single(params.invoice)} />;
    case "customers":
      return <CustomersScreen />;
    case "offline-queue":
      return <OfflineQueueScreen />;
    case "receipt":
      return <ReceiptScreen idOrInvoice={single(params.id) ?? single(params.invoice)} />;
    case "scan-camera":
      return <ScanCameraScreen />;
    case "scan-result":
      return <ScanResultScreen modelId={single(params.model)} />;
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

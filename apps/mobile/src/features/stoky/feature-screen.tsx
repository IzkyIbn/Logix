import { useLocalSearchParams } from "expo-router";
import { useRouter } from "expo-router";
import { AppShell } from "@/components/stoky/app-shell";
import { BodyText, Button, Card } from "@/components/stoky/ui";
import { CashierScreen, CustomersScreen, OfflineQueueScreen, ReceiptScreen, TransactionDetailScreen, TransactionsScreen } from "@/features/stoky/screens/cashier";
import { PhoneModelFormScreen, PhoneModelsScreen, ServicesScreen } from "@/features/stoky/screens/catalog";
import { CompatibilityExtractScreen, DashboardScreen, ImportScreen, PartFormScreen, SparepartsScreen, StockCardScreen, StockMoveScreen } from "@/features/stoky/screens/inventory";
import { ProfileScreen, ReportsScreen, ShopSettingsScreen } from "@/features/stoky/screens/misc";
import { LearningSummaryScreen, ReferenceCatalogScreen, ScanCameraScreen, ScanHistoryScreen, ScanResultScreen } from "@/features/stoky/screens/scanner";

function single(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export function FeatureScreen({ screen: explicitScreen }: { screen?: string }) {
  const router = useRouter();
  const params = useLocalSearchParams<{ screen?: string | string[]; q?: string | string[]; sku?: string | string[]; id?: string | string[]; model?: string | string[]; brand?: string | string[]; invoice?: string | string[] }>();
  const screen = explicitScreen ?? single(params.screen) ?? "dashboard";
  const query = single(params.q) ?? "";
  switch (screen) {
    case "dashboard": return <DashboardScreen />;
    case "spareparts": return <SparepartsScreen initialQuery={query} />;
    case "part-form": return <PartFormScreen />;
    case "stock-in": return <StockMoveScreen direction="in" />;
    case "stock-out": return <StockMoveScreen direction="out" />;
    case "stock-card": return <StockCardScreen sku={single(params.sku)} />;
    case "spareparts-import": return <ImportScreen />;
    case "compatibility-extract": return <CompatibilityExtractScreen />;
    case "phone-models": return <PhoneModelsScreen initialQuery={query} />;
    case "phone-model-form": return <PhoneModelFormScreen modelId={single(params.model)} />;
    case "services": return <ServicesScreen />;
    case "cashier": return <CashierScreen />;
    case "transactions": return <TransactionsScreen initialQuery={query} />;
    case "transaction-detail": return <TransactionDetailScreen id={single(params.id)} />;
    case "customers": return <CustomersScreen />;
    case "offline-queue": return <OfflineQueueScreen />;
    case "receipt": return <ReceiptScreen invoice={single(params.invoice)} />;
    case "scan-camera": return <ScanCameraScreen />;
    case "scan-result": return <ScanResultScreen brand={single(params.brand)} model={single(params.model)} />;
    case "scan-history": return <ScanHistoryScreen />;
    case "reference-catalog": return <ReferenceCatalogScreen />;
    case "learning-summary": return <LearningSummaryScreen />;
    case "reports": return <ReportsScreen />;
    case "profile": return <ProfileScreen />;
    case "shop-settings": return <ShopSettingsScreen />;
    default: return <AppShell screen={screen} eyebrow="Stoky" title="Halaman belum tersedia" description="Halaman yang diminta tidak ditemukan."><Card><BodyText muted>Gunakan navigasi utama untuk membuka halaman lain.</BodyText><Button label="Kembali ke beranda" onPress={() => router.push("/")} /></Card></AppShell>;
  }
}

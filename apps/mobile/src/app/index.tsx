import { useLocalSearchParams } from "expo-router";
import { isRootTabKey } from "@/components/logix/root-tabs-context";
import { RootTabsHost } from "@/components/logix/root-tabs-host";

function single(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default function HomeScreen() {
  const params = useLocalSearchParams<{
    tab?: string | string[];
    q?: string | string[];
    category?: string | string[];
    status?: string | string[];
  }>();
  const rawTab = single(params.tab);
  const initialTab = isRootTabKey(rawTab) ? rawTab : "dashboard";
  const q = single(params.q);
  const category = single(params.category);
  const status = single(params.status);
  const initialParams = q || category || status ? { q, category, status } : undefined;

  return <RootTabsHost initialTab={initialTab} initialParams={initialParams} />;
}

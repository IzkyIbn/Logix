import { useLocalSearchParams } from "expo-router";
import { FeatureScreen } from "@/features/stoky/feature-screen";

export default function StokyScreenRoute() {
  const { screen } = useLocalSearchParams<{ screen: string }>();
  return <FeatureScreen screen={screen ?? "dashboard"} />;
}

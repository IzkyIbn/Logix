import { describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Animated, Appearance, Text } from "react-native";

jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
}));

jest.mock("lucide-react-native", () => {
  const Icon = () => null;
  return {
    AlertCircle: Icon,
    Eye: Icon,
    EyeOff: Icon,
    Inbox: Icon,
    RefreshCw: Icon,
  };
});

import {
  DailyPulseChart,
  ProportionalSplitBar,
  StockHealthBar,
} from "@/components/logix/design-widgets";
import { ROOT_TAB_ORDER, buildAppRoute, isRootTabKey } from "@/components/logix/root-tabs-context";
import { Chip } from "@/components/stoky/ui";
import { buildDailyPulseSeries } from "@/features/logix/daily-pulse";
import { formatDigitsWithDots, type TransactionListItem } from "@/features/logix/types";
import { AccessibilityProvider, useAccessibility } from "@/lib/accessibility-context";
import { colors, darkColors } from "@/theme/tokens";

function ThemeProbe() {
  const { themeMode, resolvedScheme, isDark, backdropBg, themeWave, setThemeMode } = useAccessibility();
  return (
    <>
      <Text testID="theme-state">{`${themeMode}:${resolvedScheme}:${isDark}:${Boolean(themeWave)}:${backdropBg}`}</Text>
      <Text testID="switch-dark" onPress={() => setThemeMode("dark", { x: 300, y: 640 })}>
        Dark
      </Text>
      <Text testID="switch-light" onPress={() => setThemeMode("light", { x: 180, y: 640 })}>
        Light
      </Text>
    </>
  );
}

describe("Modern Precision Workbench widgets", () => {
  it("formats currency inputs with Indonesian thousand separators", () => {
    expect(formatDigitsWithDots("0")).toBe("0");
    expect(formatDigitsWithDots("25000")).toBe("25.000");
    expect(formatDigitsWithDots("00258000")).toBe("258.000");
    expect(formatDigitsWithDots("Rp 1.450.000")).toBe("1.450.000");
  });

  it("renders ProportionalSplitBar percentages accurately", async () => {
    await render(
      <ProportionalSplitBar
        leftLabel="Jasa servis"
        leftValue={150000}
        rightLabel="Sparepart"
        rightValue={108000}
      />,
    );
    expect(screen.getByText("Jasa servis 58%")).toBeTruthy();
    expect(screen.getByText("Sparepart 42%")).toBeTruthy();
  });

  it("updates selected day pill and inline header when tapping DailyPulseChart bars", async () => {
    const onSelect = jest.fn();
    const series = [
      { day: "2026-12-28", total: 100000, count: 1 },
      { day: "2026-12-29", total: 258000, count: 3 },
      { day: "2026-12-30", total: 0, count: 0 },
    ];
    await render(
      <DailyPulseChart
        title="Daily Pulse"
        subtitle="7 hari terakhir"
        data={series}
        selectedIndex={1}
        onSelectIndex={onSelect}
      />,
    );
    expect(screen.getByText("Daily Pulse")).toBeTruthy();
    expect(screen.getByText("7 hari terakhir")).toBeTruthy();
    expect(screen.getByText("Sel · Rp 258.000")).toBeTruthy();
    await fireEvent.press(screen.getByText("Sen"));
    expect(onSelect).toHaveBeenCalledWith(0);
  });

  it("builds distinct 7-screw Daily Pulse series for today, 7d, and 30d without dropping revenue", () => {
    const now = new Date(2027, 0, 1, 14, 30, 0);
    const makeTx = (id: string, hour: number, total: number, status: "paid" | "unpaid" = "paid"): TransactionListItem => ({
      id,
      invoice_no: `INV-${id}`,
      client_uuid: `uuid-${id}`,
      status,
      subtotal_parts: 0,
      subtotal_services: total,
      discount: 0,
      total,
      payment_method: "cash",
      paid_amount: status === "paid" ? total : 0,
      change_amount: 0,
      complaint: null,
      created_at: new Date(2027, 0, 1, hour, 15, 0).toISOString(),
      paid_at: status === "paid" ? new Date(2027, 0, 1, hour, 15, 0).toISOString() : null,
      customer_name: null,
      phone_number: null,
      phone_brand: null,
      phone_model: null,
      technician_name: null,
    });

    const todaySeries = buildDailyPulseSeries({
      period: "today",
      daily: [],
      transactions: [
        makeTx("1", 9, 100000),
        makeTx("2", 14, 250000),
        makeTx("3", 14, 50000, "unpaid"),
      ],
      now,
    });
    expect(todaySeries.subtitle).toBe("Hari ini · per jam");
    expect(todaySeries.points).toHaveLength(7);
    expect(todaySeries.points.reduce((sum, p) => sum + p.total, 0)).toBe(350000);
    expect(todaySeries.points[0].total).toBe(100000);
    expect(todaySeries.points[3].total).toBe(250000);
    expect(todaySeries.defaultIndex).toBe(3);

    const thirtyDays = Array.from({ length: 30 }, (_, idx) => {
      const d = new Date(Date.UTC(2026, 11, 3 + idx));
      return {
        day: d.toISOString().slice(0, 10),
        total: (idx + 1) * 10000,
        count: 1,
      };
    });
    const expectedSum30 = thirtyDays.reduce((sum, d) => sum + d.total, 0);

    const sevenSeries = buildDailyPulseSeries({ period: "7d", daily: thirtyDays });
    expect(sevenSeries.subtitle).toBe("7 hari terakhir");
    expect(sevenSeries.points).toHaveLength(7);
    expect(sevenSeries.points.reduce((sum, p) => sum + p.total, 0)).toBe(
      thirtyDays.slice(-7).reduce((sum, d) => sum + d.total, 0),
    );

    const thirtySeries = buildDailyPulseSeries({ period: "30d", daily: thirtyDays });
    expect(thirtySeries.subtitle).toBe("30 hari terakhir");
    expect(thirtySeries.points).toHaveLength(7);
    expect(thirtySeries.points.reduce((sum, p) => sum + p.total, 0)).toBe(expectedSum30);
    expect(thirtySeries.points.reduce((sum, p) => sum + p.count, 0)).toBe(30);
  });

  it("animates every screw bar on mount and when switching Daily Pulse period", async () => {
    const timingSpy = jest.spyOn(Animated, "timing");
    try {
      const onSelect = jest.fn();
      const seriesA = [
        { day: "2026-12-26", label: "09", pillLabel: "00-09", total: 100000, count: 1 },
        { day: "2026-12-27", label: "11", pillLabel: "10-11", total: 0, count: 0 },
        { day: "2026-12-28", label: "13", pillLabel: "12-13", total: 200000, count: 2 },
      ];
      const seriesB = [
        { day: "2026-12-26", label: "Sen", pillLabel: "Sen", total: 100000, count: 1 },
        { day: "2026-12-27", label: "Sel", pillLabel: "Sel", total: 0, count: 0 },
        { day: "2026-12-28", label: "Rab", pillLabel: "Rab", total: 150000, count: 1 },
      ];

      const view = await render(
        <DailyPulseChart
          title="Daily Pulse"
          subtitle="Hari ini · per jam"
          data={seriesA}
          selectedIndex={2}
          onSelectIndex={onSelect}
          animationKey="today"
        />,
      );
      // Every screw bar runs GPU-driven timing animations on mount (including 0-value bars).
      expect(timingSpy.mock.calls.length).toBeGreaterThanOrEqual(9);
      for (const [, config] of timingSpy.mock.calls) {
        expect((config as { useNativeDriver?: boolean }).useNativeDriver).toBe(true);
      }

      timingSpy.mockClear();
      await view.rerender(
        <DailyPulseChart
          title="Daily Pulse"
          subtitle="7 hari terakhir"
          data={seriesB}
          selectedIndex={2}
          onSelectIndex={onSelect}
          animationKey="7d"
        />,
      );
      // Switching period triggers animations on ALL 3 screws (even those whose ratio stayed identical).
      expect(timingSpy.mock.calls.length).toBeGreaterThanOrEqual(9);
    } finally {
      timingSpy.mockRestore();
    }
  });

  it("triggers status filter callbacks from StockHealthBar legend and segments", async () => {
    const onSelectStatus = jest.fn();
    await render(<StockHealthBar safe={42} low={32} out={1} onSelectStatus={onSelectStatus} />);
    await fireEvent.press(screen.getByText("Aman (42)"));
    await fireEvent.press(screen.getByText("Menipis (32)"));
    await fireEvent.press(screen.getByText("Habis (1)"));
    expect(onSelectStatus).toHaveBeenNthCalledWith(1, "Aman");
    expect(onSelectStatus).toHaveBeenNthCalledWith(2, "Menipis");
    expect(onSelectStatus).toHaveBeenNthCalledWith(3, "Habis");
  });

  it("keeps Chip labels single-line with explicit AlbertSans typography", async () => {
    await render(<Chip label="5 habis · 28 menipis" tone="danger" small />);
    const labelNode = screen.getByText("5 habis · 28 menipis");
    expect(labelNode.props.numberOfLines).toBe(1);
  });

  it("defines 5 ordered root tabs with Floating Dock and translucent surface tokens", () => {
    expect(ROOT_TAB_ORDER).toEqual(["dashboard", "spareparts", "scan-camera", "transactions", "shop-settings"]);
    expect(isRootTabKey("scan-camera")).toBe(true);
    expect(isRootTabKey("cashier")).toBe(false);
    expect(buildAppRoute("scan-camera")).toEqual({ pathname: "/", params: { tab: "scan-camera" } });
    expect(buildAppRoute("spareparts", { status: "Habis" })).toEqual({
      pathname: "/",
      params: { tab: "spareparts", status: "Habis" },
    });
    expect(buildAppRoute("cashier")).toEqual({ pathname: "/[screen]", params: { screen: "cashier" } });
    expect(colors.dockBg).toBe("rgba(255, 255, 255, 0.92)");
    expect(darkColors.dockBg).toBe("rgba(24, 36, 39, 0.92)");
    expect(colors.dockBorder).toBe("#E5E9E7");
    expect(darkColors.dockBorder).toBe("#26383C");
  });

  it("tracks live Appearance changes and behind-UI wave lifecycle smoothly", async () => {
    jest.useFakeTimers();
    let listener: Parameters<typeof Appearance.addChangeListener>[0] | null = null;
    const getSpy = jest.spyOn(Appearance, "getColorScheme").mockReturnValue("light");
    const addSpy = jest.spyOn(Appearance, "addChangeListener").mockImplementation((cb) => {
      listener = cb;
      return { remove: jest.fn() };
    });

    try {
      await render(
        <AccessibilityProvider>
          <ThemeProbe />
        </AccessibilityProvider>,
      );
      expect(screen.getByTestId("theme-state").props.children).toBe(`system:light:false:false:${colors.bg}`);

      // Trigger OS dark mode while Otomatis is active: wave begins behind UI while backdrop holds old bg
      getSpy.mockReturnValue("dark");
      await act(async () => {
        listener?.({ colorScheme: "dark" });
      });
      expect(screen.getByTestId("theme-state").props.children).toBe(`system:light:false:true:${colors.bg}`);

      // Mid-wave (~150ms): cards/scheme commit to dark while background wave is still completing
      await act(async () => {
        jest.advanceTimersByTime(150);
      });
      expect(screen.getByTestId("theme-state").props.children).toBe(`system:dark:true:true:${colors.bg}`);

      // Wave finishes: backdrop switches to dark bg with wave cleared
      await act(async () => {
        jest.advanceTimersByTime(400);
      });
      expect(screen.getByTestId("theme-state").props.children).toBe(`system:dark:true:false:${darkColors.bg}`);

      // Manual tap to light mode then rapid cancel back to dark before commit delay
      await fireEvent.press(screen.getByTestId("switch-light"));
      expect(screen.getByTestId("theme-state").props.children).toBe(`light:dark:true:true:${darkColors.bg}`);
      await act(async () => {
        jest.advanceTimersByTime(60);
      });
      await fireEvent.press(screen.getByTestId("switch-dark"));
      expect(screen.getByTestId("theme-state").props.children).toBe(`dark:dark:true:false:${darkColors.bg}`);
    } finally {
      getSpy.mockRestore();
      addSpy.mockRestore();
      jest.useRealTimers();
    }
  });
});

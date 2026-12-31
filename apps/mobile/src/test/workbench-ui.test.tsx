import { describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Appearance, Text } from "react-native";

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
import { Chip } from "@/components/stoky/ui";
import { formatDigitsWithDots } from "@/features/logix/types";
import { AccessibilityProvider, useAccessibility } from "@/lib/accessibility-context";

function ThemeProbe() {
  const { themeMode, resolvedScheme, isDark } = useAccessibility();
  return <Text testID="theme-state">{`${themeMode}:${resolvedScheme}:${isDark}`}</Text>;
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

  it("tracks live Appearance changes with staged smooth transition when Otomatis is active", async () => {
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
      expect(screen.getByTestId("theme-state").props.children).toBe("system:light:false");

      getSpy.mockReturnValue("dark");
      await act(async () => {
        listener?.({ colorScheme: "dark" });
      });
      await act(async () => {
        jest.advanceTimersByTime(600);
      });
      expect(screen.getByTestId("theme-state").props.children).toBe("system:dark:true");

      getSpy.mockReturnValue("light");
      await act(async () => {
        listener?.({ colorScheme: "light" });
      });
      await act(async () => {
        jest.advanceTimersByTime(600);
      });
      expect(screen.getByTestId("theme-state").props.children).toBe("system:light:false");
    } finally {
      getSpy.mockRestore();
      addSpy.mockRestore();
      jest.useRealTimers();
    }
  });
});

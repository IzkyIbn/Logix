import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import {
  DailyPulseChart,
  ProportionalSplitBar,
  StockHealthBar,
} from "@/components/logix/design-widgets";
import { formatDigitsWithDots } from "@/features/logix/types";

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
});

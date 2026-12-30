import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { act, render, screen } from "@testing-library/react-native";
import { Keyboard, Platform, Text, View, type KeyboardEvent } from "react-native";
import { useKeyboardInset } from "@/lib/use-keyboard-inset";

function KeyboardProbe({ topOffset = 0 }: { topOffset?: number }) {
  const kb = useKeyboardInset({ topOffset });
  return (
    <View testID="probe-root" onLayout={kb.onLayout}>
      <Text testID="probe-visible">{kb.visible ? "yes" : "no"}</Text>
      <Text testID="probe-height">{String(kb.height)}</Text>
      <Text testID="probe-inset">{String(kb.inset)}</Text>
    </View>
  );
}

describe("useKeyboardInset", () => {
  const originalOS = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, "OS", { value: originalOS, configurable: true });
    jest.restoreAllMocks();
  });

  it("computes only uncompensated inset on Android edge-to-edge vs adjustResize", async () => {
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    const listeners: Record<string, (e: KeyboardEvent) => void> = {};
    jest.spyOn(Keyboard, "addListener").mockImplementation(((event: string, cb: (e: KeyboardEvent) => void) => {
      listeners[event] = cb;
      return { remove: jest.fn() };
    }) as unknown as typeof Keyboard.addListener);

    const view = await render(<KeyboardProbe />);
    const root = screen.getByTestId("probe-root");

    await act(async () => {
      root.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 800 } } });
    });

    await act(async () => {
      listeners.keyboardDidShow?.({
        duration: 0,
        easing: "keyboard",
        endCoordinates: { screenX: 0, screenY: 480, width: 390, height: 320 },
      });
    });

    expect(screen.getByTestId("probe-visible")).toHaveTextContent("yes");
    expect(screen.getByTestId("probe-inset")).toHaveTextContent("320");

    // When Android adjustResize shrinks the view to 480, extra inset drops to 0.
    await act(async () => {
      root.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 480 } } });
    });
    expect(screen.getByTestId("probe-inset")).toHaveTextContent("0");

    // Keyboard height change (e.g. suggestion strip/emoji bar) updates uncompensated inset.
    await act(async () => {
      listeners.keyboardDidChangeFrame?.({
        duration: 0,
        easing: "keyboard",
        endCoordinates: { screenX: 0, screenY: 430, width: 390, height: 370 },
      });
    });
    expect(screen.getByTestId("probe-height")).toHaveTextContent("370");
    expect(screen.getByTestId("probe-inset")).toHaveTextContent("50");

    await act(async () => {
      listeners.keyboardDidHide?.({
        duration: 0,
        easing: "keyboard",
        endCoordinates: { screenX: 0, screenY: 800, width: 390, height: 0 },
      });
    });
    expect(screen.getByTestId("probe-visible")).toHaveTextContent("no");
    expect(screen.getByTestId("probe-inset")).toHaveTextContent("0");
    await view.unmount();
  });

  it("picks up an already-open keyboard on mount (modal opened while typing)", async () => {
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    jest.spyOn(Keyboard, "isVisible").mockReturnValue(true);
    jest.spyOn(Keyboard, "metrics").mockReturnValue({
      screenX: 0,
      screenY: 500,
      width: 390,
      height: 300,
    });

    const view = await render(<KeyboardProbe />);
    expect(screen.getByTestId("probe-visible")).toHaveTextContent("yes");
    expect(screen.getByTestId("probe-height")).toHaveTextContent("300");
    await view.unmount();
  });
});

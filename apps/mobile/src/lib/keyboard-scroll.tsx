import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ComponentRef,
  type ReactNode,
} from "react";
import {
  ScrollView,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
  type TextInput,
  type View,
} from "react-native";

export type ScrollViewRef = ComponentRef<typeof ScrollView>;
export type TextInputRef = ComponentRef<typeof TextInput>;
export type ViewRef = ComponentRef<typeof View>;

export type MeasurableTarget = {
  measureInWindow?: (cb: (x: number, y: number, width: number, height: number) => void) => void;
};

type KeyboardScrollContextValue = {
  onInputFocus: (target: MeasurableTarget | null, extraBottom?: number) => void;
  onInputBlur: (target: MeasurableTarget | null) => void;
  onInputGrow: (target: MeasurableTarget | null, extraBottom?: number) => void;
};

const KeyboardScrollContext = createContext<KeyboardScrollContextValue | null>(null);

export function KeyboardAwareScrollView({
  keyboard,
  onScroll,
  children,
  ...scrollProps
}: ScrollViewProps & {
  keyboard: { visible: boolean; height: number; screenY: number };
  children: ReactNode;
}) {
  const scrollViewRef = useRef<ScrollViewRef>(null);
  const scrollOffsetRef = useRef(0);
  const focusedTargetRef = useRef<MeasurableTarget | null>(null);
  const focusedExtraBottomRef = useRef(48);
  const keyboardRef = useRef(keyboard);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    keyboardRef.current = keyboard;
  }, [keyboard]);

  const clearTimers = useCallback(() => {
    for (const timer of timersRef.current) clearTimeout(timer);
    timersRef.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const scrollTargetIntoView = useCallback(
    (target: MeasurableTarget | null, extraBottom = 48) => {
      const scrollView = scrollViewRef.current;
      const measurableScroll = scrollView as unknown as MeasurableTarget;
      if (
        !target ||
        !scrollView ||
        typeof target.measureInWindow !== "function" ||
        typeof measurableScroll.measureInWindow !== "function"
      ) {
        return;
      }

      measurableScroll.measureInWindow((_sx, sy, _sw, sh) => {
        if (sh <= 0) return;
        target.measureInWindow?.((_ix, iy, _iw, ih) => {
          if (ih <= 0) return;
          const kb = keyboardRef.current;
          const viewportTop = sy + 12;
          const viewportBottom =
            kb.visible && kb.screenY > sy + 60 ? Math.min(sy + sh, kb.screenY) : sy + sh;
          const targetBottom = iy + ih + extraBottom;

          if (targetBottom > viewportBottom) {
            const rawDelta = targetBottom - viewportBottom;
            const maxSafeDelta = Math.max(0, iy - viewportTop);
            const delta = Math.min(rawDelta, maxSafeDelta);
            if (delta > 2) {
              scrollView.scrollTo({
                y: Math.max(0, scrollOffsetRef.current + delta),
                animated: true,
              });
            }
          } else if (iy < viewportTop) {
            const delta = viewportTop - iy;
            scrollView.scrollTo({
              y: Math.max(0, scrollOffsetRef.current - delta),
              animated: true,
            });
          }
        });
      });
    },
    [],
  );

  const scheduleScroll = useCallback(
    (target: MeasurableTarget | null, delays: number[], extraBottom = 48) => {
      clearTimers();
      if (!target) return;
      for (const delay of delays) {
        const timer = setTimeout(() => {
          if (focusedTargetRef.current === target) {
            scrollTargetIntoView(target, extraBottom);
          }
        }, delay);
        timersRef.current.push(timer);
      }
    },
    [clearTimers, scrollTargetIntoView],
  );

  useEffect(() => {
    if (!keyboard.visible) {
      clearTimers();
      return;
    }
    if (focusedTargetRef.current) {
      scheduleScroll(focusedTargetRef.current, [90, 330], focusedExtraBottomRef.current);
    }
  }, [clearTimers, keyboard.height, keyboard.screenY, keyboard.visible, scheduleScroll]);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollOffsetRef.current = event.nativeEvent.contentOffset.y;
      onScroll?.(event);
    },
    [onScroll],
  );

  const onInputFocus = useCallback(
    (target: MeasurableTarget | null, extraBottom = 48) => {
      focusedTargetRef.current = target;
      focusedExtraBottomRef.current = extraBottom;
      if (keyboardRef.current.visible && target) {
        scheduleScroll(target, [60, 240], extraBottom);
      }
    },
    [scheduleScroll],
  );

  const onInputBlur = useCallback((target: MeasurableTarget | null) => {
    if (focusedTargetRef.current === target) {
      focusedTargetRef.current = null;
    }
  }, []);

  const onInputGrow = useCallback(
    (target: MeasurableTarget | null, extraBottom?: number) => {
      if (focusedTargetRef.current === target && keyboardRef.current.visible) {
        scrollTargetIntoView(target, extraBottom ?? Math.max(52, focusedExtraBottomRef.current));
      }
    },
    [scrollTargetIntoView],
  );

  const contextValue = useMemo<KeyboardScrollContextValue>(
    () => ({ onInputFocus, onInputBlur, onInputGrow }),
    [onInputBlur, onInputFocus, onInputGrow],
  );

  return (
    <ScrollView
      ref={scrollViewRef}
      onScroll={handleScroll}
      scrollEventThrottle={16}
      {...scrollProps}
    >
      <KeyboardScrollContext.Provider value={contextValue}>
        {children}
      </KeyboardScrollContext.Provider>
    </ScrollView>
  );
}

export function useKeyboardScroll() {
  return useContext(KeyboardScrollContext);
}

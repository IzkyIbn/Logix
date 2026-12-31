import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  Easing,
  Keyboard,
  Platform,
  type KeyboardEvent,
  type LayoutChangeEvent,
  type ScaledSize,
} from "react-native";
import { useReducedMotion } from "@/components/logix/design-widgets";

let trackedWindowWidth = 0;
let trackedFullWindowHeight = 0;

function recordFullWindowHeight(width: number, height: number) {
  if (height <= 0 || width <= 0) return;
  if (Math.abs(width - trackedWindowWidth) > 2) {
    trackedWindowWidth = width;
    trackedFullWindowHeight = height;
  } else if (height > trackedFullWindowHeight) {
    trackedFullWindowHeight = height;
  }
}

function readInitialKeyboardState() {
  const visible = typeof Keyboard.isVisible === "function" ? Boolean(Keyboard.isVisible()) : false;
  const metrics = typeof Keyboard.metrics === "function" ? Keyboard.metrics() : undefined;
  const height = visible && metrics?.height ? metrics.height : 0;
  const screenY = visible && metrics?.screenY ? metrics.screenY : 0;
  return { visible, height, screenY };
}

function clampDuration(duration: number | undefined, fallback: number, min: number, max: number) {
  return duration && duration > 0 ? Math.min(max, Math.max(min, duration)) : fallback;
}

export function useKeyboardInset(options?: { topOffset?: number }) {
  const topOffset = options?.topOffset ?? 0;
  const reducedMotion = useReducedMotion();
  const [initial] = useState(() => {
    const state = readInitialKeyboardState();
    const win = Dimensions.get("window");
    if (!state.visible) recordFullWindowHeight(win.width, win.height);
    return state;
  });

  const [visible, setVisible] = useState(initial.visible);
  const [keyboardHeight, setKeyboardHeight] = useState(initial.height);
  const [keyboardScreenY, setKeyboardScreenY] = useState(initial.screenY);
  const [keyboardDuration, setKeyboardDuration] = useState(240);
  const [baseSize, setBaseSize] = useState({ width: 0, height: 0 });
  const [currentHeight, setCurrentHeight] = useState(0);

  const visibleRef = useRef(initial.visible);
  const insetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevInsetRef = useRef(0);
  const prevAnimVisibleRef = useRef(initial.visible);

  const [animatedInset] = useState(() => new Animated.Value(0));
  const [progress] = useState(() => new Animated.Value(initial.visible ? 1 : 0));
  const [navCollapse] = useState(() => new Animated.Value(initial.visible ? 0 : 1));

  useEffect(() => {
    visibleRef.current = visible;
  }, [visible]);

  useEffect(() => {
    const dimSub = Dimensions.addEventListener("change", ({ window }: { window: ScaledSize }) => {
      if (!visibleRef.current) {
        recordFullWindowHeight(window.width, window.height);
      }
    });
    return () => {
      dimSub.remove();
    };
  }, []);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const frameEvent = Platform.OS === "ios" ? "keyboardWillChangeFrame" : "keyboardDidChangeFrame";

    const applyShow = (event: KeyboardEvent) => {
      const nextHeight = event.endCoordinates?.height ?? 0;
      const nextScreenY = event.endCoordinates?.screenY ?? 0;
      const winHeight = Dimensions.get("window").height;
      const isHiddenByFrame =
        nextHeight <= 0 || (Platform.OS === "ios" && nextScreenY >= winHeight - 1);

      if (isHiddenByFrame) {
        setVisible(false);
        setKeyboardHeight(0);
        setKeyboardScreenY(0);
        setKeyboardDuration(clampDuration(event.duration, 210, 160, 300));
        return;
      }

      setVisible(true);
      setKeyboardHeight(nextHeight);
      setKeyboardScreenY(nextScreenY);
      setKeyboardDuration(clampDuration(event.duration, 240, 180, 320));
    };

    const showSub = Keyboard.addListener(showEvent, applyShow);
    const frameSub = Keyboard.addListener(frameEvent, applyShow);
    const hideSub = Keyboard.addListener(hideEvent, (event) => {
      setVisible(false);
      setKeyboardHeight(0);
      setKeyboardScreenY(0);
      setKeyboardDuration(clampDuration(event.duration, 210, 160, 300));
    });

    return () => {
      showSub.remove();
      frameSub.remove();
      hideSub.remove();
    };
  }, []);

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setCurrentHeight(height);
    if (!visibleRef.current && height > 0) {
      const win = Dimensions.get("window");
      recordFullWindowHeight(win.width, win.height);
      setBaseSize((prev) => {
        if (Math.abs(width - prev.width) > 2) {
          return { width, height };
        }
        return height > prev.height ? { width, height } : prev;
      });
    }
  }, []);

  // Android edge-to-edge windows may not shrink under adjustResize; apply only the uncompensated inset.
  const fallbackBaseHeight =
    trackedFullWindowHeight > 0 ? Math.max(0, trackedFullWindowHeight - topOffset) : 0;
  const effectiveBaseHeight = baseSize.height > 0 ? baseSize.height : fallbackBaseHeight;
  const windowShrink =
    effectiveBaseHeight > 0 && currentHeight > 0
      ? Math.max(0, effectiveBaseHeight - currentHeight)
      : 0;
  const androidInset =
    Platform.OS === "android" && visible
      ? Math.max(0, Math.round(keyboardHeight - windowShrink))
      : 0;

  useEffect(() => {
    if (insetTimerRef.current) {
      clearTimeout(insetTimerRef.current);
      insetTimerRef.current = null;
    }

    if (prevInsetRef.current === androidInset) return;
    prevInsetRef.current = androidInset;

    let anim: Animated.CompositeAnimation | null = null;
    const duration = reducedMotion ? 0 : keyboardDuration;
    const runAnim = () => {
      anim = Animated.timing(animatedInset, {
        toValue: androidInset,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      });
      anim.start();
    };

    // Wait one frame before expanding on Android so adjustResize onLayout can settle without a bounce.
    if (Platform.OS === "android" && androidInset > 0 && !reducedMotion) {
      insetTimerRef.current = setTimeout(runAnim, 28);
    } else {
      runAnim();
    }

    return () => {
      if (insetTimerRef.current) {
        clearTimeout(insetTimerRef.current);
        insetTimerRef.current = null;
      }
      anim?.stop();
    };
  }, [animatedInset, androidInset, keyboardDuration, reducedMotion]);

  useEffect(() => {
    if (prevAnimVisibleRef.current === visible) return;
    prevAnimVisibleRef.current = visible;
    const duration = reducedMotion ? 0 : Math.min(240, keyboardDuration);
    const anim = Animated.parallel([
      Animated.timing(progress, {
        toValue: visible ? 1 : 0,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(navCollapse, {
        toValue: visible ? 0 : 1,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [keyboardDuration, navCollapse, progress, reducedMotion, visible]);

  return {
    visible,
    height: keyboardHeight,
    screenY: keyboardScreenY,
    inset: androidInset,
    animatedInset,
    progress,
    navCollapse,
    onLayout,
  };
}

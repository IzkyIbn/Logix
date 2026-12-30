import { useCallback, useEffect, useState } from "react";
import { Animated, Easing, Keyboard, Platform, type LayoutChangeEvent } from "react-native";
import { useReducedMotion } from "@/components/logix/design-widgets";

export function useKeyboardInset() {
  const reducedMotion = useReducedMotion();
  const [visible, setVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [keyboardDuration, setKeyboardDuration] = useState(240);
  const [baseHeight, setBaseHeight] = useState(0);
  const [currentHeight, setCurrentHeight] = useState(0);

  const [animatedInset] = useState(() => new Animated.Value(0));
  const [progress] = useState(() => new Animated.Value(0));
  const [navCollapse] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvent, (event) => {
      setVisible(true);
      setKeyboardHeight(event.endCoordinates?.height ?? 0);
      setKeyboardDuration(event.duration && event.duration > 0 ? Math.min(320, Math.max(180, event.duration)) : 240);
    });
    const hideSub = Keyboard.addListener(hideEvent, (event) => {
      setVisible(false);
      setKeyboardHeight(0);
      setKeyboardDuration(event.duration && event.duration > 0 ? Math.min(300, Math.max(160, event.duration)) : 210);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const nextHeight = event.nativeEvent.layout.height;
      setCurrentHeight(nextHeight);
      if (!visible) {
        setBaseHeight((prev) => (nextHeight > prev ? nextHeight : prev));
      }
    },
    [visible],
  );

  // Android edge-to-edge windows may not shrink under adjustResize; apply only the uncompensated inset.
  const windowShrink =
    baseHeight > 0 && currentHeight > 0 ? Math.max(0, baseHeight - currentHeight) : 0;
  const androidInset =
    Platform.OS === "android" && visible ? Math.max(0, Math.round(keyboardHeight - windowShrink)) : 0;

  useEffect(() => {
    const duration = reducedMotion ? 0 : keyboardDuration;
    Animated.timing(animatedInset, {
      toValue: androidInset,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [animatedInset, androidInset, keyboardDuration, reducedMotion]);

  useEffect(() => {
    const duration = reducedMotion ? 0 : Math.min(240, keyboardDuration);
    Animated.parallel([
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
    ]).start();
  }, [keyboardDuration, navCollapse, progress, reducedMotion, visible]);

  return {
    visible,
    height: keyboardHeight,
    inset: androidInset,
    animatedInset,
    progress,
    navCollapse,
    onLayout,
  };
}

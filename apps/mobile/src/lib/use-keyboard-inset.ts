import { useCallback, useEffect, useState } from "react";
import { Keyboard, Platform, type LayoutChangeEvent } from "react-native";

export function useKeyboardInset() {
  const [visible, setVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [baseHeight, setBaseHeight] = useState(0);
  const [currentHeight, setCurrentHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvent, (event) => {
      setVisible(true);
      setKeyboardHeight(event.endCoordinates?.height ?? 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setVisible(false);
      setKeyboardHeight(0);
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

  return {
    visible,
    height: keyboardHeight,
    inset: androidInset,
    onLayout,
  };
}

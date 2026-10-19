/**
 * Keeps its children above the software keyboard, on both platforms.
 *
 * React Native's `KeyboardAvoidingView` works from its own layout frame, which
 * is relative to its parent, so under a navigation header or inside a Modal it
 * needs a hand-tuned offset per screen. And since Expo 54 Android is
 * edge-to-edge, so the window no longer resizes for the keyboard either. This
 * measures where it actually sits in the window and pads its bottom by
 * exactly the part the keyboard covers.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, View, type StyleProp, type ViewStyle } from 'react-native';

export interface KeyboardAvoiderProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Off on iOS where a ScrollView already insets itself natively. */
  isEnabled?: boolean;
}

export const KeyboardAvoider: React.FC<KeyboardAvoiderProps> = ({
  children,
  style,
  isEnabled = true,
}) => {
  const ref = useRef<View>(null);
  const [inset, setInset] = useState(0);

  useEffect(() => {
    if (!isEnabled) return undefined;

    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const show = Keyboard.addListener(showEvent, (event) => {
      ref.current?.measureInWindow((_x, y, _width, height) => {
        setInset(Math.max(0, y + height - event.endCoordinates.screenY));
      });
    });
    const hide = Keyboard.addListener(hideEvent, () => setInset(0));

    return () => {
      show.remove();
      hide.remove();
      setInset(0);
    };
  }, [isEnabled]);

  // The outer view never changes size, so measuring it is stable while the
  // inner one gives up the covered space.
  return (
    <View ref={ref} style={[{ flex: 1 }, style]} collapsable={false}>
      <View style={{ flex: 1, paddingBottom: inset }}>{children}</View>
    </View>
  );
};

export default KeyboardAvoider;

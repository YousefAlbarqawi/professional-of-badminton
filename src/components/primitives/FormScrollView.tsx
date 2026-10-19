/**
 * A ScrollView for any screen with text fields, so the keyboard never sits on
 * top of the field being typed in.
 *
 * iOS insets the scroll view and scrolls the focused field into view itself
 * (`automaticallyAdjustKeyboardInsets`). Android has no equivalent once the
 * app is edge-to-edge, so there the scroll view is shrunk by `KeyboardAvoider`
 * and Android's own ScrollView keeps the focused field visible as it shrinks.
 */
import React from 'react';
import { Platform, ScrollView, type ScrollViewProps } from 'react-native';

import { KeyboardAvoider } from './KeyboardAvoider';

export const FormScrollView: React.FC<ScrollViewProps> = (props) => (
  <KeyboardAvoider isEnabled={Platform.OS === 'android'}>
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      automaticallyAdjustKeyboardInsets
      {...props}
    />
  </KeyboardAvoider>
);

export default FormScrollView;

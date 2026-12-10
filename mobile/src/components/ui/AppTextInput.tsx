import React, { forwardRef } from 'react';
import { Platform, TextInput as RNTextInput, type TextInputProps } from 'react-native';

const FONT = Platform.OS === 'android' ? { fontFamily: 'Inter' } : null;

/** RN TextInput with the app font applied (Android bundles Inter). */
export const TextInput = forwardRef<RNTextInput, TextInputProps>(function TextInput(
  { style, ...rest },
  ref,
) {
  return <RNTextInput ref={ref} style={FONT ? [FONT, style] : style} {...rest} />;
});
export type TextInput = RNTextInput;

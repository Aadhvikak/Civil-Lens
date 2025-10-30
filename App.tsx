import 'react-native-gesture-handler';
import 'react-native-reanimated';
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { Text, TextInput, Platform } from 'react-native';
import AppNavigator from './src/navigation/AppNavigator';
import { FONTS } from './src/constants/theme';

const defaultFamily = FONTS.regular || 'serif';
if ((Text as any).defaultProps == null) (Text as any).defaultProps = {};
if ((Text as any).defaultProps.style == null) {
  (Text as any).defaultProps.style = { fontFamily: defaultFamily };
} else {
  (Text as any).defaultProps.style = {
    ...(Text as any).defaultProps.style,
    fontFamily: defaultFamily,
  };
}

if ((TextInput as any).defaultProps == null) (TextInput as any).defaultProps = {};
if ((TextInput as any).defaultProps.style == null) {
  (TextInput as any).defaultProps.style = { fontFamily: defaultFamily };
} else {
  (TextInput as any).defaultProps.style = {
    ...(TextInput as any).defaultProps.style,
    fontFamily: defaultFamily,
  };
}

export default function App() {
  return (
    <NavigationContainer>
      <AppNavigator />
    </NavigationContainer>
  );
}

import { DynamicColorIOS, Platform } from 'react-native';

// iPhone switches these live. Android stays dark.
const pair = (dark, light) => (Platform.OS === 'ios' ? DynamicColorIOS({ dark, light }) : dark);
export const T = {
  bg: pair('#071a20', '#eef6f5'), card: pair('#0f2b33', '#ffffff'), text: pair('#e6f3f2', '#0d2b33'),
  muted: pair('#93b2b8', '#4c6a72'), line: pair('#1c3a43', '#cfe2e0'), raised: pair('#163c46', '#e1efed'),
};

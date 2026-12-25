import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, Text } from 'react-native';

// A "Done" button above the keyboard. Needed on iPhone, where number pads have no return key.
export default function KeyboardDone() {
  const [height, setHeight] = useState(null);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', e => setHeight(ios ? e.endCoordinates.height : 0));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setHeight(null));
    return () => { show.remove(); hide.remove(); };
  }, []);
  if (height === null) return null;
  return (
    <Pressable onPress={Keyboard.dismiss} accessibilityLabel="Hide keyboard"
      style={{ position: 'absolute', right: 8, bottom: height + 6, zIndex: 20, elevation: 20, backgroundColor: '#fff', borderColor: '#ff8059', borderWidth: 3, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 10 }}>
      <Text style={{ color: '#071a20', fontWeight: 'bold', fontSize: 16 }}>Done ⌄</Text>
    </Pressable>
  );
}

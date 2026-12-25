import React, { useEffect, useState } from 'react';
import { Image, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { T } from './theme';

// The newest host shows the popup, so it can appear on top of another full-screen page.
const hosts = [];
// Same arguments as Alert.alert, plus an optional photo.
export const dialog = (title, message, buttons = [{ text: 'OK' }], image) => hosts[hosts.length - 1]?.({ title, message, buttons, image });

export function DialogHost() {
  const [d, setD] = useState(null);
  useEffect(() => { hosts.push(setD); return () => { hosts.splice(hosts.indexOf(setD), 1); }; }, []);
  if (!d) return null;
  // iOS must finish closing this popup before a camera or another screen can open.
  const press = b => { setD(null); setTimeout(() => b.onPress?.(), Platform.OS === 'ios' ? 450 : 0); };
  // Main action first, Close or Cancel last.
  const buttons = [...d.buttons].reverse();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => setD(null)}>
      <View style={s.shade}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setD(null)} />
        <View style={s.sheet}>
          <View style={s.grip} />
          {!!d.image && <Image source={{ uri: d.image }} style={s.photo} />}
          <Text style={s.title}>{d.title}</Text>
          {!!d.message && <Text style={s.message}>{d.message}</Text>}
          {buttons.map(b => {
            const quiet = b.text === 'Close' || b.text === 'Cancel';
            const danger = b.style === 'destructive';
            return (
              <Pressable key={b.text} onPress={() => press(b)} style={({ pressed }) => [s.btn, quiet && s.quiet, danger && s.danger, pressed && { opacity: 0.7 }]}>
                <Text style={[s.label, quiet && { color: T.text }, danger && { color: '#ff8b7a' }]}>{b.text}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  shade: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(2,12,16,0.7)' },
  sheet: { backgroundColor: T.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 32, borderWidth: 1, borderColor: '#21505c' },
  grip: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#3d6b76', marginBottom: 16 },
  photo: { width: '100%', height: 180, borderRadius: 16, marginBottom: 14 },
  title: { color: T.text, fontSize: 22, fontWeight: 'bold', marginBottom: 6 },
  message: { color: T.muted, fontSize: 15, lineHeight: 23, marginBottom: 12 },
  btn: { backgroundColor: '#c93f1d', borderRadius: 14, padding: 14, marginTop: 8, alignItems: 'center' },
  quiet: { backgroundColor: T.line },
  danger: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#ff8b7a' },
  label: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});

import React, { useState } from 'react';
import { Appearance, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { T } from './theme';

export const prefs = { theme: 'dark', units: 'imperial', coords: 'decimal', share: true, layer: 'Standard', name: '' };
export async function loadPrefs() {
  try { Object.assign(prefs, JSON.parse(await AsyncStorage.getItem('prefs'))); } catch {}
  Appearance.setColorScheme(prefs.theme);
}

// Catches are always stored in inches and pounds; these convert for display and entry.
const factor = kind => (prefs.units === 'metric' ? (kind === 'len' ? 2.54 : 0.45359) : 1);
export const unit = kind => (prefs.units === 'metric' ? { len: 'cm', wt: 'kg' } : { len: 'in', wt: 'lb' })[kind];
export const shown = (v, kind) => (parseFloat(v) ? String(Number((parseFloat(v) * factor(kind)).toFixed(2))) : '');
export const stored = (v, kind) => (parseFloat(v) ? String(Number((parseFloat(v) / factor(kind)).toFixed(3))) : '');
export const withUnit = (v, kind) => (parseFloat(v) ? `${shown(v, kind)} ${unit(kind)}` : '');

export const parseCoords = s => {
  const m = s?.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  return m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180 ? [+m[1], +m[2]] : null;
};
function angle(value, plus, minus) {
  const side = value >= 0 ? plus : minus;
  const a = Math.abs(value);
  let total = prefs.coords === 'dms' ? Math.round(a * 3600) : Math.round(a * 60000) / 1000;
  if (prefs.coords === 'dms') return `${Math.floor(total / 3600)}°${Math.floor(total / 60) % 60}′${total % 60}″${side}`;
  return `${Math.floor(total / 60)}° ${(total % 60).toFixed(3)}′ ${side}`;
}
export function formatCoords(text) {
  const c = parseCoords(text);
  if (!c) return text || '';
  if (prefs.coords === 'decimal') return `${c[0].toFixed(5)}, ${c[1].toFixed(5)}`;
  return `${angle(c[0], 'N', 'S')}, ${angle(c[1], 'E', 'W')}`;
}
// What to show for a catch's location: the town when all we have is coordinates.
export const placeName = f => (parseCoords(f.loc) ? (f.cityFor === f.loc && f.city) || formatCoords(f.loc) : f.loc);

export const LAYERS = ['Standard', 'Satellite', 'Terrain', 'Nautical'];
const CHOICES = [
  ['theme', 'Appearance (iPhone)', [['dark', 'Dark'], ['light', 'Light']]],
  ['units', 'Units', [['imperial', 'Imperial'], ['metric', 'Metric']]],
  ['coords', 'GPS coordinate format', [['decimal', '30.26715'], ['ddm', '30° 16.029′'], ['dms', '30°16′2″']]],
  ['share', 'Share my catches with other anglers', [[true, 'On'], [false, 'Off']]],
  ['layer', 'Default map layer', LAYERS.map(l => [l, l])],
];
const HELP = [
  ['How do I log a catch?', 'Tap the white + button, add a photo and details, then save.'],
  ['What does skunked mean?', 'You checked in at a water and logged no fish there that day.'],
  ['Why is Local Waters empty?', 'Sharing must be set up, and others must log catches under the same lake name.'],
  ['Why does the AI fail?', 'Check your Gemini API key on the Tips tab. Busy or usage-limit errors pass with time.'],
  ['Is my data backed up?', 'No. Catches stay on this phone, so deleting the app erases them.'],
  ['Can I navigate with the nautical chart?', 'No. It is a reference only, and most lakes have no depth data.'],
  ['Why did my app stop opening?', 'A free Apple ID install lasts 7 days. Reinstall over it from your Mac.'],
];

export default function Settings({ onChange, onClose }) {
  const [page, setPage] = useState('main');
  const text = { color: T.text, fontSize: 16 };
  const muted = { color: T.muted, fontSize: 14, marginBottom: 8 };
  const card = { backgroundColor: T.card, borderRadius: 14, padding: 14, marginBottom: 10 };
  const title = { color: T.text, fontSize: 28, fontWeight: 'bold', marginBottom: 12 };
  const set = (key, value) => {
    prefs[key] = value;
    if (key === 'theme') Appearance.setColorScheme(value);
    AsyncStorage.setItem('prefs', JSON.stringify(prefs)).catch(() => {});
    onChange(key, value);
  };
  const link = (label, to) => (
    <Pressable style={card} onPress={() => setPage(to)}><Text style={text}>{label}  ›</Text></Pressable>
  );
  return (
    <ScrollView key={page} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Pressable onPress={() => (page === 'main' ? onClose() : setPage('main'))} hitSlop={10}><Text style={[text, { color: '#ff8059', marginBottom: 10 }]}>‹ Back</Text></Pressable>
      {page === 'main' && <>
        <Text style={title}>Settings</Text>
        {CHOICES.map(([key, label, options]) => (
          <View key={key} style={card}>
            <Text style={[text, { marginBottom: 8 }]}>{label}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{options.map(([value, name]) => (
              <Pressable key={name} onPress={() => set(key, value)} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: prefs[key] === value ? '#c93f1d' : T.raised }}>
                <Text style={[text, prefs[key] === value && { color: '#fff', fontWeight: 'bold' }]}>{name}</Text>
              </Pressable>
            ))}</View>
          </View>
        ))}
        {link('Help and questions', 'help')}
        {link('Account and subscription', 'account')}
      </>}
      {page === 'help' && <>
        <Text style={title}>Help</Text>
        {HELP.map(([q, a]) => <View key={q} style={card}><Text style={[text, { fontWeight: 'bold', marginBottom: 4 }]}>{q}</Text><Text style={muted}>{a}</Text></View>)}
      </>}
      {page === 'account' && <>
        <Text style={title}>Account</Text>
        <View style={card}>
          <Text style={muted}>Display name (kept on this phone)</Text>
          <TextInput style={[text, { backgroundColor: T.raised, borderRadius: 10, padding: 10 }]} defaultValue={prefs.name} placeholder="Your name" placeholderTextColor="#8fb3b9" onChangeText={v => set('name', v)} />
        </View>
        <View style={card}>
          <Text style={[text, { fontWeight: 'bold', marginBottom: 4 }]}>Plan: Free</Text>
          <Text style={muted}>Every feature is included. There is no sign-in or paid subscription yet, and nothing will be charged by this app. A Gemini key may have its own costs from Google.</Text>
        </View>
      </>}
    </ScrollView>
  );
}

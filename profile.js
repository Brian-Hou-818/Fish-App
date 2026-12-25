import React, { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Account from './auth';
import Settings, { prefs, withUnit } from './settings';
import { T } from './theme';

export default function Profile({ fish, visits, onChange, onClose }) {
  const [settings, setSettings] = useState(false);
  const [name, setName] = useState(prefs.name);
  if (settings) return <Settings onChange={onChange} onClose={() => setSettings(false)} />;

  const rename = v => {
    setName(v);
    prefs.name = v;
    AsyncStorage.setItem('prefs', JSON.stringify(prefs)).catch(() => {});
  };
  const card = { backgroundColor: T.card, borderRadius: 14, padding: 14, marginBottom: 10 };
  const text = { color: T.text, fontSize: 16 };
  const longest = Math.max(0, ...fish.map(f => parseFloat(f.len) || 0));
  const stats = [
    ['Fish caught', fish.length],
    ['Species', new Set(fish.map(f => f.sp.toLowerCase())).size],
    ['Check-ins', visits.length],
    ['Longest', withUnit(longest, 'len') || '-'],
  ];
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Pressable onPress={onClose} hitSlop={10}><Text style={[text, { color: '#ff8059', marginBottom: 10 }]}>‹ Back</Text></Pressable>
      <Text style={[text, { fontSize: 28, fontWeight: 'bold', marginBottom: 12 }]}>Profile</Text>
      <TextInput style={[card, text]} value={name} onChangeText={rename} placeholder="Your name" placeholderTextColor="#8fb3b9" />
      <Account />
      <View style={[card, { flexDirection: 'row', flexWrap: 'wrap' }]}>
        {stats.map(([label, value]) => (
          <View key={label} style={{ width: '50%', paddingVertical: 6 }}>
            <Text style={[text, { fontSize: 22, fontWeight: 'bold' }]}>{value}</Text>
            <Text style={{ color: T.muted }}>{label}</Text>
          </View>
        ))}
      </View>
      <Pressable style={card} onPress={() => setSettings(true)}><Text style={text}>⚙️ Settings  ›</Text></Pressable>
    </ScrollView>
  );
}

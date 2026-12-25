import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { T } from './theme';

// A visit's catches are those logged at the same water on the same day.
const catchesFor = (visit, fish, dayOf) =>
  fish.filter(f => f.pond?.toLowerCase() === visit.pond.toLowerCase() && dayOf(f) === visit.day);
const verdict = (visit, count) =>
  count ? `🐟 ${count} caught` : visit.day === new Date().toDateString() ? '⏳ No fish yet' : '🦨 Skunked';

export function CheckIn({ pond, setPond, onRename, onSearch, onLocate, finding, visits, fish, dayOf, onCheckIn, onSkip }) {
  const today = new Date().toDateString();
  const past = (visits || []).filter(v => v.pond.toLowerCase() === pond.trim().toLowerCase() && v.day !== today);
  const skunks = past.filter(v => !catchesFor(v, fish, dayOf).length).length;
  const lastSkunked = past.length > 0 && !catchesFor(past[0], fish, dayOf).length;
  const ready = visits && pond.trim();

  return (
    <View style={s.cover}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
        <Text style={s.title}>Check in</Text>
        <Text style={s.small}>Where are you fishing? Type a name and press search, or use 📍.</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Pressable onPress={onLocate} hitSlop={12}><Text style={s.title}>📍 </Text></Pressable>
          <TextInput style={s.input} value={pond} onChangeText={setPond} onEndEditing={onRename} onSubmitEditing={onSearch} returnKeyType="search" selectTextOnFocus />
        </View>
        {!!finding && <Text style={s.small}>{finding}</Text>}
        <View style={s.card}>
          <Text style={s.text}>{past.length ? `${past.length} past visit(s), skunked ${skunks}` : 'No past visits here.'}</Text>
          {lastSkunked && <Text style={[s.text, { color: '#ff8059' }]}>🦨 You were skunked last time. You might try another spot.</Text>}
          {past.slice(0, 3).map(v => <Text key={v.id} style={s.small}>{v.day}: {verdict(v, catchesFor(v, fish, dayOf).length)}</Text>)}
        </View>
        <Pressable style={[s.btn, !ready && { opacity: 0.5 }]} disabled={!ready} onPress={onCheckIn}><Text style={[s.text, { color: '#fff' }]}>I’m here: check in</Text></Pressable>
        <Pressable onPress={onSkip}><Text style={[s.small, { textAlign: 'center', padding: 14 }]}>Not fishing right now, skip</Text></Pressable>
      </ScrollView>
    </View>
  );
}

export function LogPage({ refreshControl, visits, fish, dayOf, row, onRemove }) {
  const items = [
    ...(visits || []).map(v => ({ at: Number(v.id), visit: v })),
    ...fish.map(f => ({ at: Number(f.id), fish: f })),
  ].sort((a, b) => b.at - a.at);
  return (
    <ScrollView refreshControl={refreshControl} contentContainerStyle={{ padding: 16, paddingBottom: 100 }} alwaysBounceVertical>
      <Text style={s.title}>Log</Text>
      {!items.length && <Text style={s.small}>Your check-ins and catches will appear here.</Text>}
      {items.map(i => i.fish ? row(i.fish) : (
        <Pressable key={'v' + i.visit.id} style={s.card} onPress={() => onRemove(i.visit)}>
          <Text style={s.text}>📌 Checked in at {i.visit.pond}</Text>
          <Text style={s.small}>{new Date(i.at).toLocaleString()} · {verdict(i.visit, catchesFor(i.visit, fish, dayOf).length)}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFillObject, backgroundColor: T.bg, zIndex: 10, elevation: 10 },
  title: { color: T.text, fontSize: 28, fontWeight: 'bold', marginBottom: 10 },
  text: { color: T.text, fontSize: 16, marginVertical: 3 },
  small: { color: T.muted, fontSize: 13, marginBottom: 6 },
  input: { flex: 1, backgroundColor: T.card, color: T.text, fontSize: 18, borderRadius: 10, padding: 12, marginBottom: 10 },
  card: { backgroundColor: T.card, borderRadius: 14, padding: 14, marginBottom: 10 },
  btn: { backgroundColor: '#c93f1d', borderRadius: 12, padding: 14, alignItems: 'center' },
});

import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { T } from './theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FishShape, SPECIES } from './fish';
import { dialog } from './dialog';

const FAMILIES = [/bass$|bass\b/i, /crappie|bluegill|sunfish|pumpkinseed|warmouth/i, /catfish|bullhead/i, /trout|salmon|steelhead/i,
  /walleye|perch|sauger/i, /pike|muskel|pickerel|gar$/i, /snapper|grouper|rockfish/i, /tuna|mackerel|wahoo|mahi|marlin|sword|sailfish/i,
  /flounder|halibut/i, /cod|haddock|whiting|croaker|drum|seatrout|weakfish/i];
const family = n => FAMILIES.findIndex(r => r.test(n));
const similar = (a, b) => a.sp.toLowerCase() === b.sp.toLowerCase() || (family(a.sp) >= 0 && family(a.sp) === family(b.sp));

// Elo: result is 1 if a tasted better, 0.5 for a tie, 0 if worse.
function elo(a, b, result) {
  const expected = 1 / (1 + 10 ** ((b - a) / 400));
  const change = 32 * (result - expected);
  return [a + change, b - change];
}

// Elo is tracked internally and shown out of 10. A new fish starts at 5.0.
const outOf10 = rating => (10 / (1 + 10 ** ((1500 - rating) / 150))).toFixed(1);

const nextRival = (cook, list, played) => list.filter(c => !played.includes(c.id))
  .sort((a, b) => similar(cook, b) - similar(cook, a) || Math.abs(a.rating - cook.rating) - Math.abs(b.rating - cook.rating))[0];

export default function Taste({ refreshControl, reload, start, clearStart }) {
  const [cooks, setCooks] = useState(null);
  const [sp, setSp] = useState('');
  const [how, setHow] = useState('');
  const [match, setMatch] = useState(null);

  useEffect(() => {
    AsyncStorage.getItem('cooks').then(v => setCooks(v ? JSON.parse(v) : []))
      .catch(() => dialog('Could not load your rankings', 'Reopen the app and try again.'));
  }, [reload]);
  useEffect(() => { if (start) { setSp(start); setMatch(null); clearStart(); } }, [start]);

  const commit = async list => {
    setCooks(list); setMatch(null); setSp(''); setHow('');
    try { await AsyncStorage.setItem('cooks', JSON.stringify(list)); } catch { dialog('Could not save your ranking'); }
  };

  function begin() {
    if (!sp.trim()) return dialog('Which fish did you eat?');
    const name = SPECIES.find(n => n.toLowerCase() === sp.trim().toLowerCase()) || sp.trim();
    const cook = { id: String(Date.now()), sp: name, how: how.trim(), day: new Date().toLocaleDateString(), rating: 1500 };
    const rival = nextRival(cook, cooks, []);
    if (!rival) return commit([cook]);
    setMatch({ cook, list: cooks, played: [], rival });
  }

  function answer(result) {
    const { cook, list, played, rival } = match;
    const [mine, theirs] = elo(cook.rating, rival.rating, result);
    const nextCook = { ...cook, rating: mine };
    const nextList = list.map(c => (c.id === rival.id ? { ...c, rating: theirs } : c));
    const done = [...played, rival.id];
    const next = done.length < 3 && nextRival(nextCook, nextList, done);
    if (next) setMatch({ cook: nextCook, list: nextList, played: done, rival: next });
    else commit([...nextList, nextCook]);
  }

  const label = c => `${c.sp}${c.how ? `, ${c.how}` : ''}`;
  const remove = c => dialog(label(c), 'Remove this cook from your rankings?', [
    { text: 'Cancel' }, { text: 'Remove', style: 'destructive', onPress: () => commit(cooks.filter(x => x.id !== c.id)) },
  ]);

  if (!cooks) return <Text style={s.text}>Loading...</Text>;
  const ranked = [...cooks].sort((a, b) => b.rating - a.rating);
  const hints = sp ? SPECIES.filter(n => n.toLowerCase().includes(sp.toLowerCase()) && n !== sp).slice(0, 4) : [];

  return (
    <ScrollView refreshControl={refreshControl} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
      <Text style={s.title}>Taste rankings</Text>
      {match ? (
        <View style={s.card}>
          <Text style={s.head}>Which tasted better? ({match.played.length + 1})</Text>
          {[[match.cook, 'New', 1], [match.rival, match.rival.day, 0]].map(([c, when, result]) => (
            <Pressable key={c.id} style={s.choice} onPress={() => answer(result)}>
              <FishShape name={c.sp} size={90} />
              <Text style={s.text}>{label(c)}</Text>
              <Text style={s.small}>{when}</Text>
            </Pressable>
          ))}
          <Pressable style={s.btn} onPress={() => answer(0.5)}><Text style={s.text}>About the same</Text></Pressable>
          <Pressable onPress={() => setMatch(null)}><Text style={[s.small, { textAlign: 'center', padding: 8 }]}>Cancel</Text></Pressable>
        </View>
      ) : (
        <View style={s.card}>
          <Text style={s.head}>I ate a fish</Text>
          <TextInput style={s.input} placeholder="Species" placeholderTextColor="#8fb3b9" value={sp} onChangeText={setSp} />
          {hints.map(n => <Pressable key={n} onPress={() => setSp(n)}><Text style={s.text}>{n}</Text></Pressable>)}
          <TextInput style={s.input} placeholder="How was it cooked? e.g. fried" placeholderTextColor="#8fb3b9" value={how} onChangeText={setHow} />
          <Pressable style={s.btn} onPress={begin}><Text style={[s.text, { color: '#fff' }]}>Rank it</Text></Pressable>
        </View>
      )}
      {!ranked.length && <Text style={s.small}>Your first cook starts the list. Comparisons begin with your second.</Text>}
      {ranked.map((c, i) => (
        <Pressable key={c.id} style={[s.card, s.row]} onPress={() => !match && remove(c)}>
          <Text style={s.head}>{['🥇', '🥈', '🥉'][i] || i + 1}</Text>
          <View style={{ flex: 1 }}><Text style={s.text}>{label(c)}</Text><Text style={s.small}>{c.day}</Text></View>
          <Text style={s.head}>{outOf10(c.rating)}/10</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  title: { color: T.text, fontSize: 28, fontWeight: 'bold', marginBottom: 12 },
  head: { color: '#ff8059', fontSize: 18, fontWeight: 'bold', marginBottom: 6 },
  text: { color: T.text, fontSize: 16, marginVertical: 3 },
  small: { color: T.muted, fontSize: 13 },
  card: { backgroundColor: T.card, borderRadius: 16, padding: 14, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  choice: { alignItems: 'center', backgroundColor: T.raised, borderRadius: 14, padding: 14, marginBottom: 8 },
  input: { backgroundColor: T.bg, color: T.text, borderRadius: 10, padding: 12, marginBottom: 8 },
  btn: { backgroundColor: '#c93f1d', borderRadius: 12, padding: 10, alignItems: 'center' },
});

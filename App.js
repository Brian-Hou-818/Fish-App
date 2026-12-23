import React, { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as FileSystem from 'expo-file-system/legacy';
import * as SecureStore from 'expo-secure-store';

const EMPTY = { sp: '', len: '', wt: '', when: '', loc: '', lure: '', fate: 'Released' };
const hue = s => [...s.toLowerCase()].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);

async function askClaude(content) {
  const key = await SecureStore.getItemAsync('key');
  if (!key) throw new Error('Add your API key on the Tips screen first.');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: 'claude-sonnet-5-6', max_tokens: 4000, messages: [{ role: 'user', content }] }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || 'Request failed');
  return data.content.filter(b => b.type === 'text').map(b => b.text).join('');
}

function Swimmer({ fish, i, width, onPress }) {
  const x = useRef(new Animated.Value(0)).current;
  const [right, setRight] = useState(true);
  const size = Math.min(110, 40 + (Number(fish.len) || 12) * 2);
  useEffect(() => {
    let alive = true;
    const swim = toRight => {
      setRight(toRight);
      Animated.timing(x, { toValue: toRight ? 1 : 0, duration: 6000 + (i % 5) * 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true })
        .start(() => alive && swim(!toRight));
    };
    swim(true);
    return () => { alive = false; x.stopAnimation(); };
  }, []);
  const color = `hsl(${hue(fish.sp)}, 75%, 62%)`;
  const move = x.interpolate({ inputRange: [0, 1], outputRange: [0, Math.max(0, width - size * 1.3)] });
  return (
    <Animated.View style={{ position: 'absolute', top: 20 + ((i * 67) % 300), transform: [{ translateX: move }] }}>
      <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', transform: [{ scaleX: right ? 1 : -1 }] }}>
        <View style={{ borderTopWidth: size / 5, borderBottomWidth: size / 5, borderLeftWidth: size / 3, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: color }} />
        <View style={{ width: size, height: size / 2, marginLeft: -8, borderRadius: size, backgroundColor: color }}>
          <View style={{ position: 'absolute', right: size / 6, top: size / 8, width: 7, height: 7, borderRadius: 4, backgroundColor: '#06212b' }} />
        </View>
      </Pressable>
    </Animated.View>
  );
}

const Button = ({ title, onPress, disabled }) => (
  <Pressable style={[s.btn, disabled && { opacity: 0.5 }]} onPress={onPress} disabled={disabled}><Text style={s.btnText}>{title}</Text></Pressable>
);
const Field = props => <TextInput style={s.input} placeholderTextColor="#8fb3b9" {...props} />;

export default function App() {
  const [tab, setTab] = useState('Tank');
  const [fish, setFish] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [where, setWhere] = useState('');
  const [tips, setTips] = useState('');
  const [key, setKey] = useState('');
  const [width, setWidth] = useState(0);
  const set = k => v => setForm(f => ({ ...f, [k]: v }));

  useEffect(() => {
    AsyncStorage.getItem('fish').then(v => setFish(v ? JSON.parse(v) : []))
      .catch(() => Alert.alert('Could not load your log', 'Close the app and reopen it.'));
  }, []);
  const store = async list => { await AsyncStorage.setItem('fish', JSON.stringify(list)); setFish(list); };

  async function locate() {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return setNote('Location permission is off. Type the spot instead.');
    try {
      const { coords } = await Location.getCurrentPositionAsync({});
      set('loc')(`${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`);
    } catch { setNote('Could not get a location. Type the spot instead.'); }
  }

  async function pick(camera) {
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return setNote('Camera permission is off.');
    const open = camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
    const r = await open({ mediaTypes: ['images'], quality: 0.4, base64: true, exif: true });
    if (r.canceled) return;
    const a = r.assets[0];
    const taken = a.exif?.DateTimeOriginal?.replace(/^(\d+):(\d+):/, '$1-$2-');
    setPhoto(a); setNote('');
    set('when')(taken || (camera ? new Date().toLocaleString() : ''));
    set('loc')('');
    if (camera) locate();
  }

  async function identify() {
    setBusy(true); setNote('Identifying...');
    try {
      const answer = await askClaude([
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: photo.base64 } },
        { type: 'text', text: `Identify this fish. Location: ${form.loc || 'unknown'}. First line: only the common name, or "Unsure". Then briefly, in plain text: confidence, look-alikes, safe handling. Do not say it is safe to eat.` },
      ]);
      setNote(answer);
      const name = answer.split('\n')[0].trim();
      if (name.length < 50 && !/unsure|no fish/i.test(name)) set('sp')(name);
    } catch (e) { setNote(e.message); }
    setBusy(false);
  }

  async function save() {
    setBusy(true);
    try {
      const id = String(Date.now());
      let uri = null;
      if (photo) { uri = `${FileSystem.documentDirectory}${id}.jpg`; await FileSystem.copyAsync({ from: photo.uri, to: uri }); }
      await store([{ ...form, id, uri, sp: form.sp.trim() || 'Unknown fish' }, ...fish]);
      setForm(EMPTY); setPhoto(null); setNote(''); setTab('Tank');
    } catch { setNote('Could not save. Check your phone storage.'); }
    setBusy(false);
  }

  const remove = f => Alert.alert(f.sp, [f.when, f.loc, f.lure && `Lure: ${f.lure}`, f.len && `${f.len} in`, f.wt && `${f.wt} lb`, f.fate].filter(Boolean).join('\n'), [
    { text: 'Close' },
    { text: 'Delete', style: 'destructive', onPress: () => store(fish.filter(x => x.id !== f.id)) },
  ]);

  async function suggest() {
    setBusy(true); setTips('Thinking...');
    try {
      setTips(await askClaude(`Date: ${new Date().toDateString()}. Place and water type: ${where || 'not given'}. Past catches: ${fish.slice(0, 20).map(f => `${f.sp} ${f.lure}`).join('; ') || 'none'}. Suggest 3 fish to target, each with lures, technique and time of day. Plain text, under 200 words. Remind me to check local regulations.`));
    } catch (e) { setTips(e.message); }
    setBusy(false);
  }

  const longest = Math.max(0, ...(fish || []).map(f => Number(f.len) || 0));

  return (
    <SafeAreaProvider><SafeAreaView style={s.app}>
      <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
        <Text style={s.title}>{tab}</Text>
        {!fish ? <Text style={s.text}>Loading...</Text> : tab === 'Tank' ? <>
          <View style={s.tank} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
            {width > 0 && fish.slice(0, 25).map((f, i) => <Swimmer key={f.id} fish={f} i={i} width={width} onPress={() => remove(f)} />)}
            {!fish.length && <Text style={[s.text, { margin: 20 }]}>Your tank is empty. Log your first catch.</Text>}
          </View>
          <Text style={s.text}>{fish.length} caught, {new Set(fish.map(f => f.sp.toLowerCase())).size} species, longest {longest} in</Text>
        </> : tab === 'Add' ? <>
          <Button title="Take photo" onPress={() => pick(true)} />
          <Button title="Choose from gallery" onPress={() => pick(false)} />
          {photo && <><Image source={{ uri: photo.uri }} style={s.photo} /><Button title="Identify this fish" onPress={identify} disabled={busy} /></>}
          {!!note && <Text style={s.text}>{note}</Text>}
          <Field placeholder="Species" value={form.sp} onChangeText={set('sp')} />
          <Field placeholder="Length (in)" keyboardType="numeric" value={form.len} onChangeText={set('len')} />
          <Field placeholder="Weight (lb)" keyboardType="numeric" value={form.wt} onChangeText={set('wt')} />
          <Field placeholder="Date and time" value={form.when} onChangeText={set('when')} />
          <Field placeholder="Location" value={form.loc} onChangeText={set('loc')} />
          <Button title="Use my current location" onPress={locate} />
          <Field placeholder="Lure or bait" value={form.lure} onChangeText={set('lure')} />
          <Button title={`${form.fate} (tap to change)`} onPress={() => set('fate')(form.fate === 'Kept' ? 'Released' : 'Kept')} />
          <Button title="Add to tank" onPress={save} disabled={busy} />
        </> : tab === 'Log' ? fish.map(f => (
          <Pressable key={f.id} onPress={() => remove(f)} style={s.card}>
            {f.uri && <Image source={{ uri: f.uri }} style={s.photo} />}
            <Text style={s.text}>{f.sp}{'\n'}{f.when}{'\n'}{f.loc}</Text>
          </Pressable>
        )) : <>
          <Field placeholder="Where and what water? e.g. Lake Travis" value={where} onChangeText={setWhere} />
          <Button title="Suggest fish and lures" onPress={suggest} disabled={busy} />
          <Text style={s.text}>{tips}</Text>
          <Field placeholder="Anthropic API key" secureTextEntry autoCapitalize="none" value={key} onChangeText={setKey} />
          <Button title="Save key" onPress={async () => { await SecureStore.setItemAsync('key', key.trim()); setKey(''); Alert.alert('Key saved'); }} />
        </>}
      </ScrollView>
      <View style={s.tabs}>{['Tank', 'Add', 'Log', 'Tips'].map(t => (
        <Pressable key={t} style={s.tab} onPress={() => setTab(t)}><Text style={[s.text, tab === t && { color: '#ff8059', fontWeight: 'bold' }]}>{t}</Text></Pressable>
      ))}</View>
    </SafeAreaView></SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  app: { flex: 1, backgroundColor: '#071a20' },
  page: { padding: 16 },
  title: { color: '#e6f3f2', fontSize: 28, fontWeight: 'bold', marginBottom: 12 },
  text: { color: '#e6f3f2', fontSize: 16, marginVertical: 6 },
  tank: { height: 400, backgroundColor: '#0e5263', borderRadius: 24, borderBottomWidth: 24, borderBottomColor: '#c9a86a', overflow: 'hidden' },
  input: { backgroundColor: '#0f2b33', color: '#e6f3f2', borderRadius: 8, padding: 12, marginVertical: 4 },
  btn: { backgroundColor: '#c93f1d', borderRadius: 10, padding: 13, marginVertical: 4, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  card: { backgroundColor: '#0f2b33', borderRadius: 14, padding: 12, marginBottom: 10 },
  photo: { width: '100%', height: 220, borderRadius: 10, marginVertical: 6 },
  tabs: { flexDirection: 'row', backgroundColor: '#0f2b33' },
  tab: { flex: 1, alignItems: 'center', padding: 12 },
});
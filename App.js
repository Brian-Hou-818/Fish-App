import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Image, Keyboard, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as FileSystem from 'expo-file-system/legacy';
import * as SecureStore from 'expo-secure-store';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Tank, Bucket, FishShape, SPECIES } from './fish';
import FishMap from './map';
import FishPage from './info';
import Profile from './profile';
import { prefs, loadPrefs, unit, shown, stored, withUnit, placeName, formatCoords, parseCoords } from './settings';
import { T } from './theme';
import KeyboardDone from './keyboard';
import { CheckIn, LogPage } from './checkin';
import { searchPlaces } from './places';
import Taste from './taste';
import { dialog, DialogHost } from './dialog';
import { findPond, renamePond } from './pond';
import { shared, send, others, unshare, flush } from './share';

const EMPTY = { sp: '', len: '', wt: '', when: '', loc: '', lure: '', fate: 'Released', pond: '' };
// Species listed from Red Drum onward are saltwater, plus those that run between river and sea.
const SALT = [...SPECIES.slice(SPECIES.indexOf('Red Drum')), 'Striped Bass', 'Steelhead', 'Chinook Salmon', 'Coho Salmon', 'Sockeye Salmon', 'Pink Salmon', 'Atlantic Salmon', 'White Sturgeon', 'American Shad'];
const dayOf = f => {
  let m = f.when?.match(/(\d{4})-(\d\d)-(\d\d)/);
  if (m) return new Date(m[1], m[2] - 1, m[3]).toDateString();
  m = f.when?.match(/(\d+)\/(\d+)\/(\d{4})/);
  return new Date(...(m ? [m[3], m[1] - 1, m[2]] : [Number(f.id)])).toDateString();
};

// A 1024px copy uploads far faster than the original photo and is enough to identify a fish.
async function shrink(photo) {
  const edit = ImageManipulator.manipulate(photo.uri);
  if (Math.max(photo.width, photo.height) > 1024) edit.resize(photo.width > photo.height ? { width: 1024 } : { height: 1024 });
  const image = await edit.renderAsync();
  return (await image.saveAsync({ base64: true, compress: 0.7, format: SaveFormat.JPEG })).base64;
}

// Takes a text prompt, or a list of text and image parts.
async function askGemini(content) {
  const key = await SecureStore.getItemAsync('geminiKey');
  if (!key) throw new Error('Add your Gemini API key on the Tips screen first.');
  const parts = typeof content === 'string' ? [{ text: content }] : content.map(c =>
    (c.type === 'image' ? { inline_data: { mime_type: c.source.media_type, data: c.source.data } } : { text: c.text }));
  // If a model is busy or stalls, try the next one instead of giving up.
  const photo = parts.some(p => p.inline_data);
  const models = photo ? ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'] : ['gemini-3.5-flash-lite', 'gemini-3.6-flash'];
  let problem = '';
  for (const model of models) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 20000);
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { thinkingConfig: { thinkingLevel: 'low' } } }),
        signal: stop.signal,
      });
      const data = await res.json();
      if (res.ok) {
        const text = (data.candidates?.[0]?.content?.parts || []).filter(p => p.text && !p.thought).map(p => p.text).join('');
        if (text) return text;
        problem = 'Gemini returned an empty answer.';
      } else {
        problem = `${res.status}: ${data.error?.message || 'Request failed'}`;
        // A bad key or request fails the same way on every model.
        if ([400, 401, 403].includes(res.status)) break;
      }
    } catch (e) {
      problem = e.name === 'AbortError' ? 'Gemini took too long to answer.' : 'Could not reach Gemini.';
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(`${problem} Try again in a minute, or type the species in yourself.`);
}

const Button = ({ title, onPress, disabled }) => (
  <Pressable style={[s.btn, disabled && { opacity: 0.5 }]} onPress={onPress} disabled={disabled}><Text style={s.btnText}>{title}</Text></Pressable>
);
const Field = props => <TextInput style={s.input} placeholderTextColor="#8fb3b9" {...props} />;

export default function App() {
  const [tab, setTab] = useState('Home');
  const [fish, setFish] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [where, setWhere] = useState('');
  const [tips, setTips] = useState('');
  const [key, setKey] = useState('');
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [back, setBack] = useState('Home');
  const screen = useWindowDimensions();
  const [pond, setPond] = useState('My pond');
  const [theirs, setTheirs] = useState([]);
  const [pondNote, setPondNote] = useState('');

  const [finding, setFinding] = useState('');
  const [pondAt, setPondAt] = useState(null);
  const [entered, setEntered] = useState(false);
  const [visits, setVisits] = useState(null);
  const [reload, setReload] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [, setPrefsVersion] = useState(0);
  const tried = useRef(new Set());
  const [signedIn, setSignedIn] = useState(false);
  const [ate, setAte] = useState('');
  const [salt, setSalt] = useState(false);
  const [sub, setSub] = useState('On the Water');
  async function locatePond(reset) {
    setFinding('Finding the closest water...');
    try {
      if (reset) await AsyncStorage.removeItem('pondFix');
      const name = await findPond();
      setPond(name);
      await AsyncStorage.setItem('pond', name);
      setFinding('');
    } catch (e) { setFinding(e.message); }
  }
  useEffect(() => { AsyncStorage.getItem('pondAt').then(v => v && setPondAt(JSON.parse(v))); }, []);
  async function choose(place) {
    const at = { name: place.name, lat: place.lat, lon: place.lon };
    setPond(place.name); setPondAt(at); setFinding('');
    await AsyncStorage.setItem('pondAt', JSON.stringify(at));
    await renamePond(place.name);
  }
  useEffect(() => {
    AsyncStorage.getItem('visits').then(v => setVisits(v ? JSON.parse(v) : []))
      .catch(() => dialog('Could not load your check-ins', 'Close the app and reopen it.'));
  }, []);
  async function saveVisits(list) {
    try { await AsyncStorage.setItem('visits', JSON.stringify(list)); setVisits(list); }
    catch { dialog('Could not save your check-in'); }
  }
  async function checkIn() {
    const name = pond.trim();
    const day = new Date().toDateString();
    if (!visits.some(v => v.day === day && v.pond.toLowerCase() === name.toLowerCase())) {
      await saveVisits([{ id: String(Date.now()), pond: name, day }, ...visits]);
    }
    setEntered(true);
  }
  const removeVisit = v => dialog(v.pond, 'Delete this check-in?', [
    { text: 'Cancel' }, { text: 'Delete', style: 'destructive', onPress: () => saveVisits(visits.filter(x => x.id !== v.id)) },
  ]);

  async function refresh() {
    setRefreshing(true);
    try {
      await flush().catch(() => {});
      const [f, v] = await Promise.all([AsyncStorage.getItem('fish'), AsyncStorage.getItem('visits')]);
      setFish((f ? JSON.parse(f) : []).map(x => (x.uri ? { ...x, uri: FileSystem.documentDirectory + x.uri.split('/').pop() } : x)));
      setVisits(v ? JSON.parse(v) : []);
      setReload(n => n + 1);
    } catch { dialog('Could not refresh', 'Try again in a moment.'); }
    setRefreshing(false);
  }
  const puller = <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#ff8059" colors={['#c93f1d']} />;

  useEffect(() => { loadPrefs().then(() => setPrefsVersion(n => n + 1)); }, []);
  // Look up the town for catches that only have coordinates.
  useEffect(() => {
    const need = (fish || []).filter(f => parseCoords(f.loc) && f.cityFor !== f.loc && !tried.current.has(f.loc)).slice(0, 10);
    if (!need.length) return;
    need.forEach(f => tried.current.add(f.loc));
    (async () => {
      const found = {};
      for (const f of need) {
        try {
          const [latitude, longitude] = parseCoords(f.loc);
          const [a] = await Location.reverseGeocodeAsync({ latitude, longitude });
          const city = [a?.city || a?.subregion, a?.region].filter(Boolean).join(', ');
          if (city) found[f.loc] = city;
        } catch {}
      }
      setFish(list => {
        const next = list.map(f => (found[f.loc] ? { ...f, city: found[f.loc], cityFor: f.loc } : f));
        AsyncStorage.setItem('fish', JSON.stringify(next)).catch(() => {});
        return next;
      });
    })();
  }, [fish]);
  async function changed(key, value) {
    setPrefsVersion(n => n + 1);
    if (key === 'share' && !value) {
      // Queue every removal, even if the first one can't be sent yet.
      let failed = false;
      for (const f of fish || []) await unshare(f.id).catch(() => { failed = true; });
      if (failed) dialog('Sharing is off', 'Catches already shared will be removed when you are back online.');
    }
  }

  useEffect(() => {
    SecureStore.getItemAsync('session').then(v => setSignedIn(!!v)).catch(() => {});
  }, [tab]);

  async function searchLake() {
    if (!pond.trim()) return;
    setFinding('Searching...');
    try {
      const found = await searchPlaces(pond);
      setFinding(found.length ? '' : 'No matches found.');
      if (found.length) dialog('Which lake?', '© OpenStreetMap contributors', [
        { text: 'Cancel' },
        ...found.map(p => ({ text: `${p.name}\n${p.address}`, onPress: () => choose(p) })).reverse(),
      ]);
    } catch (e) { setFinding(e.message); }
  }
  useEffect(() => { AsyncStorage.getItem('pond').then(v => { if (v) setPond(v); locatePond(); }); }, []);
  useEffect(() => {
    if (tab !== 'Home') return;
    let alive = true;
    setTheirs([]);
    if (!shared) { setPondNote('Sharing is not set up yet, so no one else\'s fish can show.'); return; }
    setPondNote('Loading...');
    flush().catch(() => {}).then(() => others(pond)).then(list => { if (alive) { setTheirs(list); setPondNote(list.length ? '' : 'No one else has logged a fish here yet.'); } })
      .catch(() => alive && setPondNote('Could not load other anglers\' fish.'));
    return () => { alive = false; };
  }, [tab, pond, reload]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!selected || tab !== 'Handbook') return false;
      setSelected(null);
      return true;
    });
    return () => sub.remove();
  }, [selected, tab]);
  const [dropdown, setDropdown] = useState(false);
  const set = k => v => setForm(f => ({ ...f, [k]: v }));

  useEffect(() => {
    AsyncStorage.getItem('fish').then(v => setFish((v ? JSON.parse(v) : []).map(f =>
      // iOS can move the app's folder on reinstall, so rebuild photo paths from the file name.
      (f.uri ? { ...f, uri: FileSystem.documentDirectory + f.uri.split('/').pop() } : f))))
      .catch(() => dialog('Could not load your log', 'Close the app and reopen it.'));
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
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) { setNote('Camera permission is off.'); return; }
    const open = camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
    const r = await open({ mediaTypes: ['images'], quality: 0.4, base64: true, exif: true });
    if (r.canceled) return;
    const a = r.assets[0];
    const taken = a.exif?.DateTimeOriginal?.replace(/^(\d+):(\d+):/, '$1-$2-');
    setPhoto(a); setNote('');
    set('when')(taken || (camera ? new Date().toLocaleString() : ''));
    set('loc')('');
    if (camera) locate();
    return a;
  }

  async function identify(shot = photo) {
    setBusy(true); setNote('Identifying...');
    try {
      const answer = await askGemini([
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await shrink(shot) } },
        { type: 'text', text: `Identify this fish. Location: ${form.loc || 'unknown'}. First line: only the common name, or "Unsure". Then in under 50 words of plain text: confidence, look-alikes, safe handling. Do not say it is safe to eat.` },
      ]);
      setNote(answer);
      const name = answer.split('\n')[0].trim();
      const clean = name.replace(/[*#.]/g, '').trim();
      if (clean && clean.length < 50 && !/unsure|no fish/i.test(clean)) set('sp')(SPECIES.find(n => n.toLowerCase() === clean.toLowerCase()) || clean);
    } catch (e) { setNote(e.message); }
    setBusy(false);
  }

  async function detect() {
    if (photo) return identify(photo);
    const run = async camera => { const shot = await pick(camera); if (shot) identify(shot); };
    dialog('Detect my fish', 'Where is the photo?', [
      { text: 'Cancel' },
      { text: 'Gallery', onPress: () => run(false) },
      { text: 'Camera', onPress: () => run(true) },
    ]);
  }

  function reset() { setForm(EMPTY); setPhoto(null); setNote(''); setEditing(null); setDropdown(false); }
  function go(next) { setSelected(null); if (editing || next === 'Add') reset(); setTab(next); }
  function edit(f) {
    reset();
    setSelected(null);
    setEditing(f);
    setBack(tab);
    setForm(Object.fromEntries(Object.keys(EMPTY).map(k => [k, f[k] || EMPTY[k]])));
    setForm(x => ({ ...x, len: shown(f.len, 'len'), wt: shown(f.wt, 'wt') }));
    setTab('Add');
  }

  async function save() {
    Keyboard.dismiss();
    setBusy(true);
    try {
      const id = editing ? editing.id : String(Date.now());
      let uri = editing?.uri || null;
      if (photo) { uri = `${FileSystem.documentDirectory}${Date.now()}.jpg`; await FileSystem.copyAsync({ from: photo.uri, to: uri }); }
      const entry = { ...form, id, uri, len: stored(form.len, 'len'), wt: stored(form.wt, 'wt'), sp: form.sp.trim() || 'Unknown fish', pond: form.pond.trim() || (editing ? '' : pond.trim()) };
      await store(editing ? fish.map(f => (f.id === id ? entry : f)) : [entry, ...fish]);
      // An edit replaces the shared copy, so a corrected catch shows correctly to others.
      const post = () => (prefs.share ? send(entry) : null);
      (editing ? unshare(id).then(post) : Promise.resolve(post())).catch(() => {});
      const next = editing ? back : 'Home';
      reset(); setTab(next);
      if (!editing && entry.fate === 'Kept') dialog('Did you eat it?', `Rank how your ${entry.sp} tasted. You can also do this later on the Taste tab.`, [
        { text: 'Cancel' }, { text: 'Rank it now', onPress: () => { setAte(entry.sp); setTab('Taste'); } },
      ]);
    } catch { setNote('Could not save. Check your phone storage.'); }
    setBusy(false);
  }

  const remove = f => dialog(f.sp, [f.when, placeName(f), parseCoords(f.loc) && formatCoords(f.loc), f.lure && `Lure: ${f.lure}`, withUnit(f.len, 'len'), withUnit(f.wt, 'wt'), f.fate].filter(Boolean).join('\n'), [
    { text: 'Close' },
    { text: 'Delete', style: 'destructive', onPress: () => dialog('Delete this catch?', f.sp, [{ text: 'Cancel' }, { text: 'Delete', style: 'destructive', onPress: () => store(fish.filter(x => x.id !== f.id)).then(() => unshare(f.id)).catch(() => {}) }]) },
    { text: 'Edit', onPress: () => edit(f) },
  ], f.uri);

  async function suggest() {
    setBusy(true); setTips('Thinking...');
    try {
      setTips(await askGemini(`Date: ${new Date().toDateString()}. Place and water type: ${where || 'not given'}. Past catches: ${fish.slice(0, 20).map(f => `${f.sp} ${f.lure}`).join('; ') || 'none'}. Suggest 3 fish to target, each with lures, technique and time of day. Plain text, under 200 words. Remind me to check local regulations.`));
    } catch (e) { setTips(e.message); }
    setBusy(false);
  }

  const longest = Math.max(0, ...(fish || []).map(f => Number(f.len) || 0));

  const recent = [...(fish || [])].sort((a, b) => Number(b.id) - Number(a.id)).slice(0, 5);
  const history = (fish || []).filter(f => f.sp.toLowerCase() === selected?.toLowerCase());
  const row = f => (
    <Pressable key={f.id} onPress={() => remove(f)} style={s.row}>
      {f.uri ? <Image source={{ uri: f.uri }} style={s.thumb} /> : <View style={s.thumb}><FishShape name={f.sp} size={50} /></View>}
      <View style={{ flex: 1 }}>
        <Text style={s.text}>{f.sp}{f.len ? `, ${withUnit(f.len, 'len')}` : ''}</Text>
        <Text style={s.small}>{[f.when, placeName(f), f.lure].filter(Boolean).join(' · ')}</Text>
      </View>
    </Pressable>
  );

  const here = (fish || []).filter(f => f.pond?.toLowerCase() === pond.trim().toLowerCase());
  const today = new Date().toDateString();

  const typed = form.sp.trim().toLowerCase();
  const matches = SPECIES.filter(n => n.toLowerCase().includes(typed));

  const caught = (fish || []).map(f => f.sp.toLowerCase());
  const book = [...SPECIES, ...new Map((fish || []).map(f => [f.sp.toLowerCase(), f.sp])).values()].filter((n, i, all) => all.findIndex(x => x.toLowerCase() === n.toLowerCase()) === i);
  const shelf = book.filter(n => SALT.includes(n) === salt);

  return (
    <SafeAreaProvider><SafeAreaView style={s.app}>
      <View style={{ flex: 1 }}>
      {tab === 'Home' ? (
        <ScrollView key={`home-${sub}`} style={{ flex: 1 }} contentContainerStyle={[s.home, { flexGrow: 1 }]} refreshControl={sub === 'On the Water' ? puller : undefined}
          scrollEnabled={sub === 'On the Water'} alwaysBounceVertical keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Pressable onPress={() => locatePond(true)} hitSlop={12} accessibilityLabel="Use the closest water to me"><Text style={[s.title, { marginBottom: 0 }]}>📍 </Text></Pressable>
            <TextInput style={[s.input, s.heading, { flex: 1, marginTop: 0 }]} value={pond} onChangeText={setPond} onEndEditing={() => renamePond(pond)}
              returnKeyType="search" onSubmitEditing={searchLake} selectTextOnFocus placeholder="Search for a lake" placeholderTextColor="#8fb3b9" />
            <Pressable onPress={searchLake} hitSlop={12} accessibilityLabel="Search for a lake"><Text style={[s.title, { marginBottom: 0 }]}> 🔍</Text></Pressable>
            <Pressable onPress={() => go('Profile')} hitSlop={12} accessibilityLabel={signedIn ? 'Profile, signed in' : 'Profile, not signed in'}>
              <Text style={[s.title, { marginBottom: 0 }]}> 👤</Text>
              {signedIn && <View style={{ position: 'absolute', right: -2, top: 2, width: 12, height: 12, borderRadius: 6, backgroundColor: '#3ddc84' }} />}
            </Pressable>
          </View>
          {!!finding && <Text style={s.small}>{finding}</Text>}
          <View style={{ flexDirection: 'row', marginBottom: 4 }}>{['On the Water', 'My Trophy Tank'].map(n => (
            <Pressable key={n} style={[s.sub, sub === n && s.subOn]} onPress={() => setSub(n)}>
              <Text style={[s.text, sub === n && { color: '#ff8059', fontWeight: 'bold' }]}>{n}</Text>
            </Pressable>
          ))}</View>
          {!fish ? <Text style={s.text}>Loading...</Text> : sub === 'On the Water' ? <>
            <Text style={s.text}>🌊 Local Waters · {pondNote || `${theirs.length} from other anglers`}</Text>
            <Tank fish={theirs} ghost height={Math.round(screen.height * 0.36)} />
            <Text style={s.text}>🪣 Today’s Haul · {here.filter(f => dayOf(f) === today).length} caught here today</Text>
            <Bucket fish={here.filter(f => dayOf(f) === today)} onPress={remove} height={Math.round(screen.height * 0.23)} />
          </> : <>
            <Tank fish={fish} onPress={remove} height={Math.round(screen.height * 0.38)} />
            <Text style={s.small}>{fish.length} caught all time</Text>
            <Text style={s.heading}>Recent catches</Text>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 90 }} refreshControl={puller} alwaysBounceVertical>
              {recent.length ? recent.map(row) : <Text style={s.small}>Nothing logged yet.</Text>}
            </ScrollView>
          </>}
        </ScrollView>
      ) : tab === 'Profile' ? (
        <Profile fish={fish || []} visits={visits || []} onChange={changed} onClose={() => go('Home')} />
      ) : tab === 'Map' ? (fish ? <View style={{ flex: 1 }}>
        <Pressable onPress={refresh}><Text style={[s.text, { textAlign: 'center' }]}>{refreshing ? 'Refreshing...' : '↻ Refresh map'}</Text></Pressable>
        <FishMap fish={fish} />
      </View> : null) : tab === 'Log' ? (
        <LogPage refreshControl={puller} visits={visits} fish={fish || []} dayOf={dayOf} row={row} onRemove={removeVisit} />
      ) : tab === 'Taste' ? (
        <Taste refreshControl={puller} reload={reload} start={ate} clearStart={() => setAte('')} />
      ) : (
      <ScrollView key={tab} refreshControl={tab === 'Add' ? undefined : puller} keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
        <Text style={s.title}>{tab === 'Add' && editing ? 'Edit catch' : tab}</Text>
        {!fish ? <Text style={s.text}>Loading...</Text> : tab === 'Add' ? <>
          <Button title="Take photo" onPress={() => pick(true)} />
          <Button title="Choose from gallery" onPress={() => pick(false)} />
          {!!(photo?.uri || editing?.uri) && <Image source={{ uri: photo?.uri || editing.uri }} style={s.photo} />}
          <Button title="Detect my fish with AI" onPress={detect} disabled={busy} />
          {!!note && <Text style={s.text}>{note}</Text>}
          <Field placeholder="Species (type or pick)" value={form.sp} onFocus={() => setDropdown(true)}
            onChangeText={v => { set('sp')(v); setDropdown(true); }} />
          {dropdown && matches.length > 0 && (
            <ScrollView style={s.dropdown} nestedScrollEnabled keyboardShouldPersistTaps="handled">
              {matches.map(n => (
                <Pressable key={n} style={s.option} onPress={() => { set('sp')(n); setDropdown(false); Keyboard.dismiss(); }}>
                  <Text style={s.text}>{n}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
          <Field placeholder={`Length (${unit('len')})`} keyboardType="numeric" value={form.len} onChangeText={set('len')} />
          <Field placeholder={`Weight (${unit('wt')})`} keyboardType="numeric" value={form.wt} onChangeText={set('wt')} />
          <Field placeholder="Date and time" value={form.when} onChangeText={set('when')} />
          <Button title="Use today's date" onPress={() => set('when')(new Date().toLocaleString())} />
          <Field placeholder="Location" value={form.loc} onChangeText={set('loc')} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button title="📍 Use my current location" onPress={locate} /></View>
            <View style={{ flex: 1 }}><Button title="🌊 Use my current lake" onPress={() => setForm(f => ({ ...f, pond, loc: f.loc || (pondAt?.name === pond ? `${pondAt.lat.toFixed(5)}, ${pondAt.lon.toFixed(5)}` : pond) }))} /></View>
          </View>
          <Field placeholder={editing ? 'Lake name' : `Lake: ${pond}`} value={form.pond} onChangeText={set('pond')} />
          <Field placeholder="Lure or bait" value={form.lure} onChangeText={set('lure')} />
          <Button title={`${form.fate} (tap to change)`} onPress={() => set('fate')(form.fate === 'Kept' ? 'Released' : 'Kept')} />
          <Button title={editing ? 'Save changes' : 'Add to tank'} onPress={save} disabled={busy} />
        </> : tab === 'Handbook' ? <>
          <View style={{ flexDirection: 'row', marginBottom: 6 }}>{[['Freshwater', false], ['Saltwater', true]].map(([label, value]) => (
            <Pressable key={label} style={[s.sub, salt === value && s.subOn]} onPress={() => setSalt(value)}>
              <Text style={[s.text, salt === value && { color: '#ff8059', fontWeight: 'bold' }]}>{label}</Text>
            </Pressable>
          ))}</View>
          <Text style={s.text}>{shelf.filter(n => caught.includes(n.toLowerCase())).length} of {shelf.length} species caught</Text>
          <Field placeholder="Search fish" value={search} onChangeText={setSearch} autoCorrect={false} />
          {!shelf.some(n => n.toLowerCase().includes(search.trim().toLowerCase())) && <Text style={s.text}>No fish match that search.</Text>}
          <View style={s.grid}>{shelf.filter(n => n.toLowerCase().includes(search.trim().toLowerCase())).map(n => {
            const count = caught.filter(c => c === n.toLowerCase()).length;
            return (
              <Pressable key={n} onPress={() => setSelected(n)} style={[s.cell, count > 0 && s.got]}>
                <FishShape name={n} size={70} shadow={count ? undefined : '#3d5a63'} />
                <Text style={[s.text, { textAlign: 'center' }, !count && { color: '#7d989e' }]}>{n}{'\n'}{count ? `✓ Caught ${count}` : 'Not caught'}</Text>
              </Pressable>
            );
          })}</View>
        </> : <>
          <Field placeholder="Where and what water? e.g. Lake Travis" value={where} onChangeText={setWhere} />
          <Button title="Suggest fish and lures" onPress={suggest} disabled={busy} />
          <Text style={s.text}>{tips}</Text>
          <Field placeholder="Gemini API key" secureTextEntry autoCapitalize="none" value={key} onChangeText={setKey} />
          <Button title="Save key" onPress={async () => { await SecureStore.setItemAsync('geminiKey', key.trim()); setKey(''); dialog('Key saved'); }} />
        </>}
      </ScrollView>
      )}
        {tab !== 'Add' && tab !== 'Map' && tab !== 'Profile' && tab !== 'Taste' && (
          <Pressable style={s.fab} onPress={() => go('Add')} accessibilityLabel="Log a catch">
            <Text style={s.plus}>+</Text>
          </Pressable>
        )}
      </View>
      {!!selected && <FishPage name={selected} history={history} row={row} ask={askGemini} onClose={() => setSelected(null)} />}
      {!entered && (
        <CheckIn pond={pond} setPond={setPond} onRename={() => renamePond(pond)} onSearch={searchLake} onLocate={() => locatePond(true)}
          finding={finding} visits={visits} fish={fish || []} dayOf={dayOf} onCheckIn={checkIn} onSkip={() => setEntered(true)} />
      )}
      <DialogHost />
      <KeyboardDone />
      <View style={s.tabs}>{[['Home', '🏠'], ['Log', '📋'], ['Map', '🗺️'], ['Handbook', '📖'], ['Taste', '🍽️'], ['Tips', '🎣']].map(([name, icon]) => (
        <Pressable key={name} style={s.tab} onPress={() => go(name)} accessibilityRole="tab" accessibilityState={{ selected: tab === name }}>
          <Text style={[s.icon, tab !== name && { opacity: 0.5 }]} allowFontScaling={false}>{icon}</Text>
          <Text style={[s.tabText, tab === name && { color: '#ff8059', fontWeight: 'bold' }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>{name}</Text>
        </Pressable>
      ))}</View>
    </SafeAreaView></SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  app: { flex: 1, backgroundColor: T.bg },
  page: { padding: 16, paddingBottom: 100 },
  sub: { flex: 1, alignItems: 'center', borderBottomWidth: 3, borderBottomColor: T.line },
  subOn: { borderBottomColor: '#ff8059' },
  home: { flex: 1, paddingHorizontal: 16 },
  fab: { position: 'absolute', right: 18, bottom: 14, width: 62, height: 62, borderRadius: 31, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', elevation: 6 },
  plus: { color: '#071a20', fontSize: 36, lineHeight: 40 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  cell: { width: '48%', alignItems: 'center', padding: 10, marginBottom: 10, borderRadius: 14, borderWidth: 2, borderColor: T.line },
  got: { backgroundColor: T.raised, borderColor: '#ff8059' },
  title: { color: T.text, fontSize: 28, fontWeight: 'bold', marginBottom: 12 },
  text: { color: T.text, fontSize: 16, marginVertical: 6 },
  input: { backgroundColor: T.card, color: T.text, borderRadius: 8, padding: 12, marginVertical: 4 },
  btn: { backgroundColor: '#c93f1d', borderRadius: 10, padding: 13, marginVertical: 4, alignItems: 'center' },
  btnText: { textAlign: 'center', color: '#fff', fontWeight: 'bold', fontSize: 16 },
  dropdown: { maxHeight: 220, backgroundColor: T.card, borderRadius: 8 },
  option: { paddingHorizontal: 12, paddingVertical: 4 },
  heading: { color: T.text, fontSize: 20, fontWeight: 'bold', marginTop: 14, marginBottom: 6 },
  small: { color: T.muted, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: T.card, borderRadius: 14, padding: 10, marginBottom: 8 },
  thumb: { width: 70, height: 56, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: T.card, borderRadius: 14, padding: 12, marginBottom: 10 },
  photo: { width: '100%', height: 220, borderRadius: 10, marginVertical: 6 },
  tabs: { flexDirection: 'row', backgroundColor: T.card },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8, paddingHorizontal: 2 },
  icon: { fontSize: 22 },
  tabText: { color: T.muted, fontSize: 11, marginTop: 2 },
});

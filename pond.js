import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';

const meters = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180)) * 111000;

async function position() {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) throw new Error('Location permission is off.');
  const { coords } = await Location.getCurrentPositionAsync({});
  return { lat: coords.latitude, lon: coords.longitude };
}

// Nearest named pond, lake or river within 3 km, from OpenStreetMap.
export async function findPond() {
  const me = await position();
  const saved = JSON.parse(await AsyncStorage.getItem('pondFix'));
  if (saved && meters(me, saved) < 400) return saved.name; // your rename wins nearby
  const near = `(around:3000,${me.lat},${me.lon})`;
  const query = `[out:json][timeout:20];(wr["natural"="water"]["name"]${near};way["waterway"~"^(river|stream)$"]["name"]${near};);out geom;`;
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'User-Agent': 'TankFishLog/1.0' },
    body: 'data=' + encodeURIComponent(query),
  });
  if (!res.ok) throw new Error('The map service is busy. Try again shortly.');
  let best = null;
  for (const el of (await res.json()).elements) {
    const points = el.geometry || (el.members || []).flatMap(m => m.geometry || []);
    for (const p of points) {
      const d = p ? meters(me, p) : Infinity;
      if (!best || d < best.d) best = { d, name: el.tags.name };
    }
  }
  if (!best) throw new Error('No named water found nearby. Type the name instead.');
  return best.name;
}

export async function renamePond(name) {
  await AsyncStorage.setItem('pond', name);
  try { await AsyncStorage.setItem('pondFix', JSON.stringify({ name, ...(await position()) })); } catch {}
}

import AsyncStorage from '@react-native-async-storage/async-storage';
// Fill these in from your Supabase project to see other anglers' fish.
export const URL = 'https://bwyeargbgfyhudxxgzyf.supabase.co';
export const KEY = 'sb_publishable_3VlhGpdUcDy6gxR9nyERVg_EVm0RpjD';
export const shared = !!(URL && KEY);
const headers = { apikey: KEY, 'content-type': 'application/json' };

async function device() {
  let id = await AsyncStorage.getItem('device');
  if (!id) { id = Math.random().toString(36).slice(2); await AsyncStorage.setItem('device', id); }
  return id;
}

// A private token proves a shared catch is yours when you remove it. It is never readable by others.
async function secret() {
  let s = await AsyncStorage.getItem('secret');
  if (!s) { s = [0, 1, 2].map(() => Math.random().toString(36).slice(2)).join(''); await AsyncStorage.setItem('secret', s); }
  return s;
}

async function post(path, body) {
  const res = await fetch(`${URL}/rest/v1/${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  if (!res.ok) throw new Error('sharing failed');
}

// Removals are queued first, so a delete made with no signal is sent later.
let queue = Promise.resolve();
function withQueue(change) {
  queue = queue.catch(() => {}).then(async () => {
    const waiting = change(JSON.parse(await AsyncStorage.getItem('removals')) || []);
    await AsyncStorage.setItem('removals', JSON.stringify(waiting));
  });
  return queue;
}
export async function flush() {
  if (!shared) return;
  await queue;
  for (const id of JSON.parse(await AsyncStorage.getItem('removals')) || []) {
    await post('rpc/remove_catch', { p_secret: await secret(), p_local: id });
    await withQueue(list => list.filter(x => x !== id));
  }
}
export async function unshare(id) {
  if (!shared) return;
  await withQueue(list => [...new Set([...list, id])]);
  await flush();
}

// Only pond name, species and length are shared. No photos or coordinates.
export async function send(f) {
  if (!shared || !f.pond) return;
  await flush();
  await post('catches', { pond: f.pond.trim().toLowerCase(), sp: f.sp, len: parseFloat(f.len) || null,
    device: await device(), local_id: f.id, secret: await secret() });
}

export async function others(pond) {
  const q = `pond=eq.${encodeURIComponent(pond.trim().toLowerCase())}&device=neq.${await device()}&order=created_at.desc&limit=25`;
  const res = await fetch(`${URL}/rest/v1/catches?select=id,sp,len&${q}`, { headers });
  if (!res.ok) throw new Error('load failed');
  return res.json();
}

import React, { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import * as Crypto from 'expo-crypto';
import { URL as BASE, KEY } from './share';
import { T } from './theme';

const REDIRECT = 'tankfishlog://auth';

async function api(path, body, token) {
  const res = await fetch(`${BASE}/auth/v1/${path}`, {
    method: 'POST',
    headers: { apikey: KEY, 'content-type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.msg || data.error_description || data.message || 'Sign-in failed.');
  return data;
}

// Only the email and refresh token are kept, in the phone's secure storage.
async function remember(data) {
  const session = { email: data.user.email, refresh: data.refresh_token };
  await SecureStore.setItemAsync('session', JSON.stringify(session));
  return session;
}

async function google() {
  const verifier = (Crypto.randomUUID() + Crypto.randomUUID()).replace(/-/g, '');
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 });
  const challenge = hash.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const url = `${BASE}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(REDIRECT)}&code_challenge=${challenge}&code_challenge_method=s256`;
  const result = await WebBrowser.openAuthSessionAsync(url, REDIRECT);
  if (result.type !== 'success') return null;
  const code = result.url.match(/[?&]code=([^&#]+)/)?.[1];
  if (!code) {
    const reason = result.url.match(/error_description=([^&#]+)/)?.[1] || result.url.match(/error=([^&#]+)/)?.[1];
    throw new Error(`Google sign-in failed: ${reason ? decodeURIComponent(reason.replace(/\+/g, ' ')) : 'no sign-in code came back.'}`);
  }
  return remember(await api('token?grant_type=pkce', { auth_code: code, code_verifier: verifier }));
}

export default function Account() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    SecureStore.getItemAsync('session').then(v => v && setSession(JSON.parse(v))).catch(() => {});
  }, []);

  async function run(task) {
    if (!BASE || !KEY) return setNote('Add your Supabase URL and key in share.js first.');
    setBusy(true); setNote('');
    try { await task(); } catch (e) { setNote(e.message); }
    setBusy(false);
  }
  const creds = () => ({ email: email.trim(), password });
  const signIn = () => run(async () => { setSession(await remember(await api('token?grant_type=password', creds()))); setPassword(''); });
  const signUp = () => run(async () => {
    const data = await api('signup', creds());
    if (data.access_token) setSession(await remember(data));
    else setNote('Check your email to confirm your address, then tap Sign in.');
    setPassword('');
  });
  const signOut = () => run(async () => {
    try {
      const fresh = await api('token?grant_type=refresh_token', { refresh_token: session.refresh });
      await api('logout?scope=local', {}, fresh.access_token);
    } catch {} // Sign out on this phone even when offline.
    await SecureStore.deleteItemAsync('session');
    setSession(null);
  });

  const input = { backgroundColor: T.raised, color: T.text, fontSize: 16, borderRadius: 10, padding: 12, marginBottom: 8 };
  const button = (title, onPress, color = '#c93f1d') => (
    <Pressable onPress={onPress} disabled={busy} style={{ backgroundColor: color, borderRadius: 10, padding: 13, alignItems: 'center', marginBottom: 8, opacity: busy ? 0.5 : 1 }}>
      <Text style={{ color: color === '#fff' ? '#071a20' : '#fff', fontWeight: 'bold', fontSize: 16 }}>{title}</Text>
    </Pressable>
  );
  return (
    <View style={{ backgroundColor: T.card, borderRadius: 14, padding: 14, marginBottom: 10 }}>
      {session ? <>
        <Text style={{ color: T.text, fontSize: 16, marginBottom: 10 }}>✅ Signed in as {session.email}</Text>
        {button('Sign out', signOut)}
      </> : <>
        <Text style={{ color: T.text, fontSize: 16, marginBottom: 10 }}>You are not signed in.</Text>
        <TextInput style={input} placeholder="Email" placeholderTextColor="#8fb3b9" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" value={email} onChangeText={setEmail} />
        <TextInput style={input} placeholder="Password (6+ characters)" placeholderTextColor="#8fb3b9" secureTextEntry value={password} onChangeText={setPassword} />
        {button('Sign in', signIn)}
        {button('Create account', signUp, '#146c8c')}
        {button('Continue with Google', () => run(async () => { const s = await google(); if (s) setSession(s); }), '#fff')}
      </>}
      {!!note && <Text style={{ color: T.muted }}>{note}</Text>}
    </View>
  );
}

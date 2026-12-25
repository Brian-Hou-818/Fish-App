import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FishShape } from './fish';
import { DialogHost } from './dialog';

const FIELDS = {
  binomial: 'Binomial name', about: 'About', habitat: 'Habitat', diet: 'Diet',
  avgSize: 'Average size', avgWeight: 'Average weight', depth: 'Average water depth',
  recordLength: 'Longest caught (record)', recordWeight: 'Heaviest caught (record)',
  howTo: 'How to fish it', lure: 'Lures', bait: 'Bait',
};
const white = { color: '#e6f3f2', fontSize: 16, marginBottom: 10 };
const bold = { ...white, fontWeight: 'bold', marginBottom: 2, color: '#ff8059' };

export default function FishPage({ name, history, row, ask, onClose }) {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    (async () => {
      const slot = 'info:' + name.toLowerCase();
      try {
        let data = JSON.parse(await AsyncStorage.getItem(slot));
        if (!data) {
          const text = await ask(`Give facts about the fish "${name}" for an angler. Reply with only a JSON object with these string keys: ${Object.keys(FIELDS).join(', ')}. Use inches, pounds and feet. For records, give the all-tackle record only if you are confident, otherwise "Not sure". If this is not a real fish, use "Unknown" for every key.`);
          data = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
          await AsyncStorage.setItem(slot, JSON.stringify(data));
        }
        if (alive) setInfo(data);
      } catch (e) { if (alive) setError(e.message); }
    })();
    return () => { alive = false; };
  }, [name]);
  const best = key => Math.max(0, ...history.map(f => parseFloat(f[key]) || 0)) || '-';

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider><SafeAreaView style={{ flex: 1, backgroundColor: '#071a20' }}>
        <ScrollView contentContainerStyle={{ padding: 16 }}>
          <Pressable onPress={onClose}><Text style={bold}>‹ Back to handbook</Text></Pressable>
          <Text style={[white, { fontSize: 28, fontWeight: 'bold' }]}>{name}</Text>
          <View style={{ alignItems: 'center', marginBottom: 12 }}><FishShape name={name} size={180} shadow={history.length ? undefined : '#3d5a63'} /></View>
          <Text style={white}>Your longest: {best('len')} in{'\n'}Your heaviest: {best('wt')} lb</Text>
          {info ? Object.entries(FIELDS).map(([k, label]) => (
            <View key={k}><Text style={bold}>{label}</Text><Text style={white}>{String(info[k] || 'Unknown')}</Text></View>
          )) : <Text style={white}>{error || 'Loading fish details...'}</Text>}
          {info && <Text style={{ color: '#93b2b8' }}>Details are AI-generated. Check records with IGFA and rules with your local agency.</Text>}
          <Text style={[bold, { marginTop: 14 }]}>Your catches ({history.length})</Text>
          {history.map(row)}
        </ScrollView>
        <DialogHost />
      </SafeAreaView></SafeAreaProvider>
    </Modal>
  );
}

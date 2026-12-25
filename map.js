import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import * as Location from 'expo-location';
import * as FileSystem from 'expo-file-system/legacy';

// "30.41, -97.90" is used as is; a place name is looked up by the phone.
async function coords(text) {
  const m = text.match(/^\s*(-?\d+(\.\d+)?)\s*,\s*(-?\d+(\.\d+)?)\s*$/);
  if (m) return Math.abs(+m[1]) <= 90 && Math.abs(+m[3]) <= 180 ? [+m[1], +m[3]] : null;
  try {
    const [hit] = await Location.geocodeAsync(text);
    return hit ? [hit.latitude, hit.longitude] : null;
  } catch { return null; }
}

const page = pins => `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>html,body,#m{margin:0;height:100%}.leaflet-popup-content-wrapper,.leaflet-popup-tip{background:#0f2b33;color:#e6f3f2;box-shadow:0 6px 20px #0007}.leaflet-popup-content-wrapper{border-radius:16px}.leaflet-popup-content{font:600 14px/1.5 sans-serif;margin:14px 18px}.pin{width:44px;height:44px;border-radius:50%;border:3px solid #fff;object-fit:cover;background:#146c8c;box-shadow:0 1px 5px #0008;display:flex;align-items:center;justify-content:center;font-size:24px}</style>
</head><body><div id="m"></div><script>
const pins=${JSON.stringify(pins).replace(/</g, '\\u003c')};
const map=L.map('m').setView([39,-98],3);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,referrerPolicy:'strict-origin-when-cross-origin',attribution:'&copy; OpenStreetMap contributors'}).addTo(map);
pins.forEach((p,i)=>{
  const html=p.img?'<img class="pin" src="'+p.img+'">':'<div class="pin">🐟</div>';
  const text=document.createElement('div');text.textContent=p.label;
  L.marker([p.at[0]+(i%5)*0.00008,p.at[1]+(i%3)*0.00008],{icon:L.divIcon({html,className:'',iconSize:[50,50],iconAnchor:[25,25]})}).addTo(map).bindPopup(text);
});
if(pins.length)map.fitBounds(pins.map(p=>p.at),{padding:[50,50],maxZoom:13});
</script></body></html>`;

export default function FishMap({ fish }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      await Location.requestForegroundPermissionsAsync().catch(() => {});
      const pins = [];
      let missing = 0;
      for (const f of fish) {
        const at = f.loc ? await coords(f.loc) : null;
        if (!at) { missing++; continue; }
        let img = null;
        if (f.uri && pins.length < 40) {
          try { img = 'data:image/jpeg;base64,' + await FileSystem.readAsStringAsync(f.uri, { encoding: 'base64' }); } catch {}
        }
        pins.push({ at, img, label: [f.sp, f.when, f.loc].filter(Boolean).join(' · ') });
      }
      if (alive) setData({ pins, missing });
    })();
    return () => { alive = false; };
  }, [fish]);

  const text = { color: '#e6f3f2', padding: 12 };
  if (!data) return <Text style={text}>Placing your catches...</Text>;
  return (
    <View style={{ flex: 1 }}>
      {data.missing > 0 && <Text style={text}>{data.missing} catch(es) have no location the map could find. Edit them and add a town or coordinates.</Text>}
      <WebView originWhitelist={['*']} source={{ html: page(data.pins), baseUrl: 'https://localhost/' }} applicationNameForUserAgent="TankFishLog/1.0" />
    </View>
  );
}

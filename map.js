import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { T } from './theme';
import { WebView } from 'react-native-webview';
import * as Location from 'expo-location';
import * as FileSystem from 'expo-file-system/legacy';
import { prefs, parseCoords, placeName } from './settings';

// "30.41, -97.90" is used as is; a place name is looked up by the phone.
async function coords(text) {
  const m = text.match(/^\s*(-?\d+(\.\d+)?)\s*,\s*(-?\d+(\.\d+)?)\s*$/);
  if (m) return Math.abs(+m[1]) <= 90 && Math.abs(+m[3]) <= 180 ? [+m[1], +m[3]] : null;
  try {
    const [hit] = await Location.geocodeAsync(text);
    return hit ? [hit.latitude, hit.longitude] : null;
  } catch { return null; }
}

const page = (pins, me, layer) => `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>html,body,#m{margin:0;height:100%}.leaflet-popup-content-wrapper,.leaflet-popup-tip{background:#0f2b33;color:#e6f3f2;box-shadow:0 6px 20px #0007}.leaflet-popup-content-wrapper{border-radius:16px}.leaflet-popup-content{font:600 14px/1.5 sans-serif;margin:14px 18px}.pin{width:44px;height:44px;border-radius:50%;border:3px solid #fff;object-fit:cover;background:#146c8c;box-shadow:0 1px 5px #0008;display:flex;align-items:center;justify-content:center;font-size:24px}</style>
</head><body><div id="m"></div><script>
const pins=${JSON.stringify(pins).replace(/</g, '\\u003c')};
const map=L.map('m').setView([39,-98],3);
const tiles=(url,attribution,maxNativeZoom)=>L.tileLayer(url,{maxZoom:19,maxNativeZoom,attribution,referrerPolicy:'strict-origin-when-cross-origin'});
const osm=()=>tiles('https://tile.openstreetmap.org/{z}/{x}/{y}.png','&copy; OpenStreetMap contributors',19);
const esri=(name,zoom)=>tiles('https://server.arcgisonline.com/ArcGIS/rest/services/'+name+'/MapServer/tile/{z}/{y}/{x}','Tiles &copy; Esri',zoom);
const layers={
  Standard:osm(),
  Satellite:esri('World_Imagery',18),
  Terrain:tiles('https://tile.opentopomap.org/{z}/{x}/{y}.png','&copy; OpenStreetMap contributors, SRTM | &copy; OpenTopoMap',17),
  Nautical:L.layerGroup([esri('Ocean/World_Ocean_Base',13),tiles('https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png','&copy; OpenSeaMap',18)])
};
layers[${JSON.stringify(layer)}].addTo(map);
L.control.layers(layers).addTo(map);
const me=${JSON.stringify(me)};
if(me)L.circleMarker(me,{radius:9,color:'#fff',weight:3,fillColor:'#1a73e8',fillOpacity:1}).addTo(map).bindPopup('You are here');
pins.forEach((p,i)=>{
  const html=p.img?'<img class="pin" src="'+p.img+'">':'<div class="pin">🐟</div>';
  const text=document.createElement('div');text.textContent=p.label;
  L.marker([p.at[0]+(i%5)*0.00008,p.at[1]+(i%3)*0.00008],{icon:L.divIcon({html,className:'',iconSize:[50,50],iconAnchor:[25,25]})}).addTo(map).bindPopup(text);
});
if(me)map.setView(me,13);else if(pins.length)map.fitBounds(pins.map(p=>p.at),{padding:[50,50],maxZoom:13});
</script></body></html>`;

export default function FishMap({ fish }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      let me = null;
      try {
        if ((await Location.requestForegroundPermissionsAsync()).granted) {
          const { coords: c } = await Location.getCurrentPositionAsync({});
          me = [c.latitude, c.longitude];
        }
      } catch {}
      const pins = [];
      let missing = 0;
      for (const f of fish) {
        const at = f.loc ? await coords(f.loc) : null;
        if (!at) { missing++; continue; }
        let img = null;
        if (f.uri && pins.length < 40) {
          try { img = 'data:image/jpeg;base64,' + await FileSystem.readAsStringAsync(f.uri, { encoding: 'base64' }); } catch {}
        }
        pins.push({ at, img, label: [f.sp, f.when, placeName(f)].filter(Boolean).join(' · ') });
      }
      if (alive) setData({ pins, missing, me });
    })();
    return () => { alive = false; };
  }, [fish]);

  const text = { color: T.text, padding: 12 };
  if (!data) return <Text style={text}>Placing your catches...</Text>;
  return (
    <View style={{ flex: 1 }}>
      {data.missing > 0 && <Text style={text}>{data.missing} catch(es) have no location the map could find. Edit them and add a town or coordinates.</Text>}
      <WebView originWhitelist={['*']} source={{ html: page(data.pins, data.me, prefs.layer), baseUrl: 'https://localhost/' }} applicationNameForUserAgent="TankFishLog/1.0" />
    </View>
  );
}

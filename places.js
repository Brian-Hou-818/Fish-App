// OpenStreetMap (Nominatim) search: no key needed. Only call it when the person presses search.
export async function searchPlaces(text) {
  const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=4&q=${encodeURIComponent(text)}`, {
    headers: { 'User-Agent': 'TankFishLog/1.0' },
  });
  if (!res.ok) throw new Error('Search is unavailable. Wait a moment and try again.');
  return (await res.json()).map(p => ({
    name: p.name || p.display_name.split(',')[0],
    address: p.display_name.split(',').slice(1, 4).join(',').trim(),
    lat: Number(p.lat),
    lon: Number(p.lon),
  }));
}

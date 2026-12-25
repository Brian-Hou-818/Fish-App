import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, View } from 'react-native';
import Svg, { Ellipse, Path, Circle, Defs, LinearGradient, Stop, Rect } from 'react-native-svg';

export const SPECIES = [
  'Largemouth Bass', 'Smallmouth Bass', 'Spotted Bass', 'Guadalupe Bass', 'White Bass', 'Striped Bass', 'Hybrid Striped Bass', 'Rock Bass',
  'Black Crappie', 'White Crappie', 'Bluegill', 'Redear Sunfish', 'Redbreast Sunfish', 'Green Sunfish', 'Pumpkinseed', 'Warmouth',
  'Channel Catfish', 'Blue Catfish', 'Flathead Catfish', 'Bullhead', 'Common Carp', 'Grass Carp', 'Freshwater Drum', 'Buffalo',
  'Alligator Gar', 'Longnose Gar', 'Spotted Gar', 'Bowfin', 'Walleye', 'Sauger', 'Yellow Perch', 'White Perch', 'Northern Pike',
  'Muskellunge', 'Chain Pickerel', 'Rainbow Trout', 'Brown Trout', 'Brook Trout', 'Cutthroat Trout', 'Lake Trout', 'Steelhead',
  'Chinook Salmon', 'Coho Salmon', 'Sockeye Salmon', 'Pink Salmon', 'Atlantic Salmon', 'Whitefish', 'White Sturgeon', 'American Shad',
  'Red Drum', 'Black Drum', 'Spotted Seatrout', 'Southern Flounder', 'Summer Flounder', 'Snook', 'Tarpon', 'Bonefish', 'Permit',
  'Sheepshead', 'Spanish Mackerel', 'King Mackerel', 'Cobia', 'Mahi-Mahi', 'Red Snapper', 'Mangrove Snapper', 'Gag Grouper',
  'Red Grouper', 'Greater Amberjack', 'Jack Crevalle', 'Bluefish', 'Weakfish', 'Atlantic Croaker', 'Whiting', 'Pompano',
  'Yellowfin Tuna', 'Bluefin Tuna', 'Wahoo', 'Sailfish', 'Blue Marlin', 'Swordfish', 'Pacific Halibut', 'California Halibut',
  'Lingcod', 'Rockfish', 'Atlantic Cod', 'Haddock', 'Tautog', 'Black Sea Bass', 'Barracuda', 'Blacktip Shark',
];

// [name match, back, belly, fins, pattern, height]
const LOOKS = [
  [/largemouth|spotted bass|guadalupe/, '#4f6b2a', '#e3e6bd', '#46581f', 'stripe', 1],
  [/smallmouth|rock bass|warmouth/, '#7a5c2e', '#d9c28c', '#5d4320', 'bars', 1],
  [/white bass|striped/, '#8d9ea6', '#f2f4f2', '#66777f', 'lines', 1],
  [/crappie/, '#6f8278', '#e8ede6', '#4d5c55', 'spots', 1.25],
  [/bluegill/, '#3f5f73', '#e8a23c', '#2c4252', 'bars', 1.35],
  [/sunfish|pumpkinseed/, '#5d7a3a', '#f0873a', '#3f5a2c', 'spots', 1.35],
  [/catfish|bullhead/, '#5b6b78', '#d7dcdf', '#3f4b55', 'whiskers', 0.85],
  [/carp|buffalo/, '#9a7b2f', '#e8cf7a', '#b5622a', '', 1.1],
  [/gar$|pike|muskel|pickerel|barracuda|wahoo/, '#556b3a', '#d8dcae', '#7a5a2a', 'spots', 0.6],
  [/walleye|sauger|perch/, '#9a8a2c', '#f1e6a0', '#d96a1c', 'bars', 0.9],
  [/rainbow|steelhead/, '#5f7f5c', '#e6e3dc', '#c4687a', 'stripe pink spots', 0.85],
  [/brown trout|cutthroat|brook|lake trout/, '#6b5a2a', '#e8b765', '#b4582a', 'spots', 0.85],
  [/salmon/, '#4f6e84', '#e4cfc8', '#47606f', 'spots', 0.9],
  [/red drum/, '#b5582c', '#f0d2b4', '#9c451f', 'tailspot', 0.95],
  [/snapper|grouper|rockfish/, '#c4392f', '#f3a895', '#a92c25', '', 1.15],
  [/flounder|halibut/, '#7a6547', '#c9b594', '#5e4c34', 'spots', 1.3],
  [/mahi/, '#1f9a6a', '#f4dc2e', '#1e6fb0', 'spots', 1],
  [/tuna|mackerel|marlin|sailfish|sword|bluefish|jack|amberjack/, '#1f4b78', '#d9e3ea', '#d8b62c', '', 0.8],
  [/snook|sheepshead|tautog|black/, '#59636a', '#dfe2da', '#d5b02f', 'bars', 1.05],
  [/shark/, '#6d7b85', '#e4e8ea', '#4a555d', '', 0.7],
];
const lookFor = name => LOOKS.find(l => l[0].test(name.toLowerCase())) || [null, '#71909c', '#e3ecee', '#506b76', '', 1];
const rand = (a, b) => a + Math.random() * (b - a);

// YOUR OWN PICTURES: drop transparent PNGs (fish facing right) into assets/fish/,
// named after the species, e.g. largemouth-bass.png. Missing fish use the drawings below.
const slug = s => s.toLowerCase().trim().replace(/\.png$/, '').replace(/[\s_-]+/g, '-');
const found = require.context('./assets/fish', false, /\.png$/i);
const PICTURES = Object.fromEntries(found.keys().map(file => [slug(file.replace('./', '')), found(file)]));

export function FishShape({ name, size, shadow, wag }) {
  const picture = PICTURES[slug(name)];
  if (picture) {
    return <Image source={picture} resizeMode="contain" style={{ width: size * 1.23, height: size * 0.6, tintColor: shadow }} />;
  }
  const [, back, belly, fin, pattern, tall] = lookFor(name);
  const c = x => shadow || x;
  const h = size * 0.6 * tall;
  const tailW = size * 0.3;
  const mark = pattern.includes('pink') ? '#d9607a' : '#1d2a1c';
  const tail = wag && {
    transform: [
      { translateX: wag.interpolate({ inputRange: [0, 1], outputRange: [0, tailW * 0.22] }) },
      { scaleX: wag.interpolate({ inputRange: [0, 1], outputRange: [1, 0.55] }) },
    ],
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Animated.View style={[{ marginRight: -size * 0.07 }, tail]}>
        <Svg width={tailW} height={size * 0.45} viewBox="0 0 30 45">
          <Path d="M30 22 Q14 18 0 0 Q10 22 0 45 Q14 27 30 22Z" fill={c(fin)} />
        </Svg>
      </Animated.View>
      <Svg width={size} height={h} viewBox="0 0 100 60" preserveAspectRatio="none">
        <Path d="M30 16 Q48 -2 68 14Z M35 44 Q40 60 55 47Z" fill={c(fin)} />
        <Path d="M0 30 Q30 4 68 12 Q92 18 100 31 Q88 46 62 48 Q28 52 0 30Z" fill={c(back)} />
        {!shadow && <>
          <Path d="M6 33 Q45 40 97 33 Q86 46 62 48 Q30 51 6 33Z" fill={belly} />
          {pattern.includes('bars') && <Path d="M24 19 V40 M39 14 V43 M54 12 V44 M67 13 V42" stroke={mark} strokeWidth="5" opacity="0.4" />}
          {pattern.includes('stripe') && <Path d="M8 31 Q45 27 76 31" stroke={mark} strokeWidth="5" opacity="0.65" fill="none" />}
          {pattern.includes('lines') && <Path d="M12 27 H74 M14 33 H76 M22 21 H72" stroke="#3b4a52" strokeWidth="1.6" />}
          {pattern.includes('spots') && [[22, 25], [34, 19], [41, 30], [52, 18], [59, 27], [31, 36], [68, 20]].map(([x, y]) => <Circle key={x} cx={x} cy={y} r="2.2" fill="#1d231c" opacity="0.7" />)}
          {pattern === 'tailspot' && <Circle cx="14" cy="28" r="4" fill="#1d1a18" />}
          {pattern === 'whiskers' && <Path d="M97 33 Q108 36 100 52 M94 37 Q98 50 84 56" stroke={fin} strokeWidth="1.5" fill="none" />}
          <Path d="M73 18 Q66 31 74 44" stroke={fin} strokeWidth="2" fill="none" />
          <Ellipse cx="62" cy="36" rx="10" ry="4" fill={fin} opacity="0.8" />
          <Circle cx="85" cy="26" r="4.5" fill="#fff" />
          <Circle cx="86" cy="26" r="2.5" fill="#06212b" />
        </>}
      </Svg>
    </View>
  );
}

const move = (value, toValue, duration) =>
  Animated.timing(value, { toValue, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true });

function Swimmer({ name, size, width, height, shadow, solid, onPress }) {
  const maxX = Math.max(1, width - size * 1.3);
  const maxY = Math.max(10, height * 0.85 - size * 0.6);
  const start = useRef({ x: rand(0, maxX), y: rand(10, maxY) }).current;
  const pos = useRef(new Animated.ValueXY(start)).current;
  const face = useRef(new Animated.Value(1)).current;
  const wag = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let alive = true;
    let from = start;
    const tail = Animated.loop(Animated.sequence([move(wag, 1, 220), move(wag, 0, 220)]));
    const swim = () => {
      const to = { x: rand(0, maxX), y: Math.min(maxY, Math.max(10, from.y + rand(-90, 90))) };
      const time = (1500 + Math.hypot(to.x - from.x, to.y - from.y) * rand(14, 24)) * (shadow ? 2 : 1);
      const dir = to.x >= from.x ? 1 : -1;
      from = to;
      Animated.parallel([move(face, dir, 450), move(pos, to, time)]).start(({ finished }) => finished && alive && swim());
    };
    tail.start();
    swim();
    return () => { alive = false; tail.stop(); pos.stopAnimation(); face.stopAnimation(); };
  }, [width, height, size]);
  return (
    <Animated.View pointerEvents={shadow ? 'none' : 'auto'} style={{ position: 'absolute', opacity: solid ? 0.75 : shadow ? 0.3 : 1, transform: pos.getTranslateTransform() }}>
      <Animated.View style={{ transform: [{ scaleX: face }] }}>
        <Pressable onPress={onPress} hitSlop={14}><FishShape name={name} size={size} wag={wag} shadow={shadow} /></Pressable>
      </Animated.View>
    </Animated.View>
  );
}

function Plant({ left, height, color, delay }) {
  const sway = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([move(sway, 1, 1800 + delay), move(sway, 0, 1800 + delay)]));
    loop.start();
    return () => loop.stop();
  }, []);
  const rotate = sway.interpolate({ inputRange: [0, 1], outputRange: ['-5deg', '5deg'] });
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', bottom: 18, left, transform: [{ translateY: height / 2 }, { rotate }, { translateY: -height / 2 }] }}>
      <Svg width={44} height={height} viewBox="0 0 44 100" preserveAspectRatio="none">
        <Path d="M22 100 Q4 70 18 45 Q28 25 14 2 Q40 22 30 48 Q20 72 26 100Z" fill={color} />
        <Path d="M20 100 Q2 85 3 55 Q18 70 24 100Z M24 100 Q28 70 43 58 Q42 85 28 100Z" fill={color} opacity="0.75" />
      </Svg>
    </Animated.View>
  );
}

export function Tank({ fish, onPress, height, ghost }) {
  const [width, setWidth] = useState(0);
  const shadows = useMemo(() => {
    const caught = new Set(fish.map(f => f.sp.toLowerCase()));
    return SPECIES.filter(n => !caught.has(n.toLowerCase())).sort(() => Math.random() - 0.5).slice(0, 5);
  }, [fish]);
  // One shared pixels-per-inch keeps every catch in true proportion.
  const longest = Math.max(1, ...fish.map(f => parseFloat(f.len) || 12));
  const perInch = Math.min(6, (width * 0.7) / 1.23 / longest, (height * 0.55) / 0.81 / longest);
  return (
    <View onLayout={e => setWidth(e.nativeEvent.layout.width)} style={{ height, borderRadius: 24, overflow: 'hidden' }}>
      {width > 0 && <>
        <Svg width={width} height={height} viewBox={`0 0 ${width} 420`} preserveAspectRatio="none" style={{ position: 'absolute' }}>
          <Defs>
            <LinearGradient id="water" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#4fc3d9" /><Stop offset="0.5" stopColor="#146c8c" /><Stop offset="1" stopColor="#062b45" />
            </LinearGradient>
            <LinearGradient id="sand" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#d9bd82" /><Stop offset="1" stopColor="#8a6a3e" />
            </LinearGradient>
          </Defs>
          <Rect width={width} height={420} fill="url(#water)" />
          <Path d={`M${width * 0.15} 0 L${width * 0.3} 0 L${width * 0.2} 340 L0 340Z M${width * 0.55} 0 L${width * 0.65} 0 L${width * 0.75} 340 L${width * 0.5} 340Z`} fill="#fff" opacity="0.08" />
          <Path d={`M0 385 Q${width * 0.25} 355 ${width * 0.5} 382 T${width} 372 V420 H0Z`} fill="url(#sand)" />
          <Ellipse cx={width * 0.2} cy="392" rx="34" ry="18" fill="#59656a" />
          <Ellipse cx={width * 0.27} cy="398" rx="20" ry="11" fill="#77848a" />
          <Ellipse cx={width * 0.74} cy="394" rx="28" ry="14" fill="#6a6f66" />
          {Array.from({ length: 30 }, (_, i) => <Circle key={i} cx={(i * 73) % width} cy={396 + (i * 7) % 22} r={1.5 + (i % 3)} fill="#6e5432" opacity="0.6" />)}
        </Svg>
        {!ghost && shadows.map((n, i) => <Swimmer key={n} name={n} size={50 + i * 9} width={width} height={height} shadow="#021722" />)}
        {[0.01, 0.1, 0.38, 0.6, 0.8, 0.88].map((x, i) => <Plant key={x} left={width * x} height={(70 + (i * 37) % 100) * height / 420} color={['#2f9e62', '#1f7a4d', '#63a83b'][i % 3]} delay={i * 230} />)}
        {fish.map(f => <Swimmer key={f.id + f.sp + f.len} name={f.sp} size={(parseFloat(f.len) || 12) * perInch} width={width} height={height} shadow={ghost ? '#021722' : undefined} solid={ghost} onPress={() => onPress?.(f)} />)}
      </>}
    </View>
  );
}

export function Bucket({ fish, onPress, height }) {
  const [width, setWidth] = useState(0);
  const inner = width * 0.64;
  const water = height * 0.66;
  const longest = Math.max(1, ...fish.map(f => parseFloat(f.len) || 12));
  const perInch = Math.min(6, (inner * 0.7) / 1.23 / longest, (water * 0.55) / 0.81 / longest);
  return (
    <View onLayout={e => setWidth(e.nativeEvent.layout.width)} style={{ width: '78%', height, alignSelf: 'center' }}>
      {width > 0 && <>
        <Svg width={width} height={height} viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute' }}>
          <Path d="M8 16 Q50 -14 92 16" stroke="#8b9296" strokeWidth="1.5" fill="none" />
          <Path d="M7 14 L93 14 L84 99 L16 99Z" fill="#b9b6a8" />
          <Path d="M11 26 L89 26 L82 95 L18 95Z" fill="#4d5a4c" />
          <Path d="M9 33 L91 33 M14 80 L86 80" stroke="#8f8c80" strokeWidth="1" opacity="0.4" />
          <Ellipse cx="50" cy="26" rx="39" ry="4" fill="#6c7864" />
          <Rect x="5" y="11" width="90" height="6" rx="2" fill="#d5d2c4" />
        </Svg>
        <View style={{ position: 'absolute', left: width * 0.18, top: height * 0.28, width: inner, height: water, overflow: 'hidden' }}>
          {fish.map(f => <Swimmer key={f.id + f.sp + f.len} name={f.sp} size={(parseFloat(f.len) || 12) * perInch} width={inner} height={water} onPress={() => onPress(f)} />)}
        </View>
      </>}
    </View>
  );
}

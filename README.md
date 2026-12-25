# Tank: a fishing log for iPhone and Android

Log your catches, watch them swim, check in at waters and rank how your fish taste. Built with Expo (React Native).

## Features
- **Check-in:** opens first. Shows past visits to the water and warns if you were skunked last time.
- **Home:** *On the Water* shows other anglers' fish (Local Waters) and today's bucket. *My Trophy Tank* shows every catch, sized by length, and recent catches. The + button logs a catch.
- **Catches:** photo, species, length, weight, date, location, lake, lure, kept or released. Editable.
- **AI:** fish identification from a photo, lure suggestions and species details.
- **Log:** catches and check-ins, newest first.
- **Map:** catch photos pinned where you caught them.
- **Handbook:** 90 species (All and Saltwater), caught and uncaught, with details and your history.
- **Taste:** Elo ranking of your catch-and-cooks, shown out of 10.

## Setup (once, on a computer)
Install Node.js (LTS) and create a free account at expo.dev. iPhone builds also need a Mac with Xcode.

    npx create-expo-app@latest tank --template blank
    cd tank
    npx expo install @react-native-async-storage/async-storage expo-image-picker expo-location expo-file-system expo-secure-store react-native-safe-area-context react-native-svg react-native-webview

Copy the .js files below into the folder, replacing App.js.

## Files
| File | Purpose |
|---|---|
| App.js | Main screens, saving, navigation |
| fish.js | Species list, fish drawings, tank and bucket |
| info.js | Species detail page |
| checkin.js | Check-in screen and Log page |
| map.js | Catch map |
| taste.js | Taste rankings |
| pond.js | Finds the closest water |
| places.js | Lake search |
| share.js | Shared catches (Supabase) |
| dialog.js | Popups |
| keyboard.js | Done button for the keyboard |
| sharing-setup.sql | Creates the shared database table |

## Services
| Service | Used for | Key |
|---|---|---|
| Google Gemini API | Fish ID, tips, species details | Each user enters their own on the Tips tab |
| Supabase | Other anglers' fish | Project URL and publishable key in share.js |
| OpenStreetMap, Overpass, Nominatim | Map, closest water, lake search | None; light use only |
| unpkg | Map library (Leaflet) | None |

### Shared catches
1. Create a project at supabase.com.
2. Run sharing-setup.sql in the SQL Editor.
3. Put the project URL and publishable key at the top of share.js. **Never use the secret key.**

## Install

### iPhone (free Apple ID)
Plug in the phone, tap Trust and turn on Developer Mode.

    npx expo run:ios --device --configuration Release

- Trust your Apple ID on the phone: Settings > General > VPN & Device Management.
- The app stops opening after 7 days. Run the command again, installing over the old app.
- A new iPhone may need registering:

      xcodebuild -workspace ios/tank.xcworkspace -scheme tank -configuration Release -destination 'id=DEVICE_ID' -allowProvisioningUpdates -allowProvisioningDeviceRegistration build

### Android
eas.json:

    { "build": {
      "preview": { "channel": "preview", "android": { "buildType": "apk" } },
      "production": { "channel": "production", "autoIncrement": true }
    } }

    npx eas-cli@latest build -p android --profile preview

Open the build link on the phone and install the APK over the old one.

Optional over-the-air updates (Android APK): run `npx expo install expo-updates` and `npx eas-cli@latest update:configure`, build once more, then publish changes with:

    npx eas-cli@latest update --channel preview --environment preview --message "what changed"

## Data and privacy
- Catches, photos, check-ins and rankings are stored only on the phone. There is **no backup**: deleting the app erases them.
- API key: kept in the phone's secure storage.
- Shared to Supabase (once set up): lake name, species, length and a random device ID. No photos or coordinates. Edits and deletions are not synced.
- Photos sent for fish ID go to Google. Location and lake searches go to the map services.

## Troubleshooting
| Problem | Fix |
|---|---|
| "permission denied" installing eas-cli | Use `npx eas-cli@latest` |
| No development build installed | `npx expo start --go` |
| Deployment target error (8.0) | See below |
| Silhouettes don't appear | Check share.js values, the SQL setup and matching lake names |
| Lake not found | Add the state to the search, or type the name |

Deployment target fix, needed again after any `expo prebuild --clean`:

    perl -0pi -e 's/(post_install do \|installer\|\n)/$1    installer.pods_project.targets.each { |t| t.build_configurations.each { |c| c.build_settings["IPHONEOS_DEPLOYMENT_TARGET"] = "15.1" if c.build_settings["IPHONEOS_DEPLOYMENT_TARGET"].to_f < 15.1 } }\n/' ios/Podfile
    cd ios && pod install && cd ..

## Known limits
- The shared database has no sign-ins, so anyone with the app's key could add fake entries.
- Lakes are matched by name only.
- AI identification and species facts can be wrong. Check local fishing rules.
- The map and water lookup need an internet connection.

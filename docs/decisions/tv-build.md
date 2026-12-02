# TV build setup

Date: 2026-11-06. Roadmap TV task 1. Background: `docs/research/apple-tv.md`.

## Decision

| What          | Choice                                                                                                                              | Why                                                                                                                                                                                                                                                                                        |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| React Native  | `"react-native": "npm:react-native-tvos@0.88.1-0"` for **every** build (phone + TV), pinned to the SDK's RN version                 | Expo's TV path. The fork is a superset of RN (same version, adds tvOS); npm can't switch the package per build. Phone builds run the fork too                                                                                                                                              |
| Config plugin | `@react-native-tvos/config-tv` (dev dep, last in `app.json` plugins)                                                                | Does nothing unless `EXPO_TV=1`, so phone prebuilds are unchanged                                                                                                                                                                                                                          |
| TV project    | `EXPO_TV=1 npx expo prebuild --clean -p ios`                                                                                        | Turns `ios/` into a tvOS project. Phone and TV can't share one `ios/` - prebuild again (`--clean`, without `EXPO_TV`) to go back                                                                                                                                                           |
| Swift crash   | `patch-package` (dev dep, `postinstall`) + `patches/expo-modules-core+58.1.0.patch`                                                 | Swift 6.4 crashes on `case .failure(let error as any Error)` in `AsyncFunctionDefinition.swift`. iOS uses Expo's precompiled xcframeworks; tvOS has none and builds from source. The patch drops a no-op cast. Re-check on every Expo / Xcode bump - drop the patch once upstream is fixed |
| Tab bar glass | `patches/react-native-screens+4.30.1.patch`: no `tabBarItem.standardAppearance` / `scrollEdgeAppearance` on tvOS                    | Any appearance replaces the tvOS Liquid Glass top tab bar with the classic opaque one. The TV shell takes the system's colours anyway. Re-check on every `react-native-screens` bump                                                                                                       |
| EAS           | `production_tv` profile (extends `production`, `EXPO_TV=1`)                                                                         | One `eas.json` for phone + TV                                                                                                                                                                                                                                                              |
| CI            | No extra job: `npm run bundle:check` already bundles the JS against the fork; TV JS is the same bundle (`Platform.isTV` at runtime) | KISS. A tvOS native build in CI needs macOS runners - later, with the release workflow                                                                                                                                                                                                     |

Upgrades: bump `react-native-tvos` with the SDK's RN version (`<rn version>-<n>` on npm, `latest` tag), then `patch-package` must still apply (it fails `npm install` loudly when it doesn't).

## Gating (task 2)

tvOS skips modules that don't declare it; importing them throws at launch. `Platform.isTV`: `modules/downloads` exports a stand-in (no tasks, calls do nothing), `src/orientation.ts` never loads `expo-screen-orientation`, the Downloads tab / buttons / offline link are hidden, the player renders no `GestureDetector` (tvOS has no pinch recogniser - attaching one aborts). Tests: `src/tv.test.ts`.

## Verified

| Check                                                  | Result                                                                                                                                                |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`, `npm run licenses`                    | Pass (fork is MIT)                                                                                                                                    |
| Expo doctor                                            | Accepts the fork (only the usual patch-version drift)                                                                                                 |
| `EXPO_TV=1` prebuild                                   | tvOS Podfile (`platform :tvos`), MpvPlayer + MPVKit install for tvOS                                                                                  |
| tvOS simulator Release build                           | Builds, installs, launches; before task 2 it stopped on `Cannot find native module 'Downloads'`, after it the TV Welcome shows and takes remote input |
| Phone iOS simulator Release build (fork, no `EXPO_TV`) | Builds (`platform :ios`, precompiled Expo modules)                                                                                                    |

## Android TV (roadmap Android TV task 1)

Date: 2026-12-01. Background: `docs/research/android-tv.md`.

| What          | Choice                                                                                                                                | Why                                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| TV project    | `EXPO_TV=1 npx expo prebuild --clean -p android` - no hand edits after it                                                             | `config-tv` adds the leanback launcher intent and marks touchscreen / leanback as not required            |
| Banner        | `androidTVBanner` in the `config-tv` options (`assets/tv/android-banner-320x180.png`, a crop of the Top Shelf art) → `android:banner` | The Google TV home tile is blank without it; Play requires it for TV apps                                 |
| Keyboard      | `android.softwareKeyboardLayoutMode: 'pan'` from `app.config.ts`, TV builds only                                                      | The keyboard covers the middle of a TV screen; pan moves the focused field above it. Phones keep `resize` |
| Phone project | Prebuild again without `EXPO_TV`                                                                                                      | Phone and TV can't share one `android/`, same as `ios/`                                                   |

Dev run on the Google TV emulator (Android Studio → Device Manager → TV → Google TV, arm64 image):

```bash
# from app/
EXPO_TV=1 npx expo prebuild --clean -p android
EXPO_TV=1 npx expo run:android --device <emulator>
# if run:android stops at install (the emulator's adb connection reset), install by hand:
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb reverse tcp:8081 tcp:8081
adb shell am start -a android.intent.action.VIEW -d "rillwood://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081" app.rillwood.client
```

After a reinstall the Expo dev menu intro opens over the app and takes focus - close it (Continue) before testing. A
local server is `http://10.0.2.2:8096` from the emulator.

| Check                          | Result                                                                               |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| `EXPO_TV=1` prebuild (Android) | Manifest: leanback launcher, `android:banner`, `adjustPan`, touchscreen not required |
| Phone prebuild (Android)       | `adjustResize`, no banner, no leanback                                               |

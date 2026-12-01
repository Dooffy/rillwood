# Android TV / Google TV - spike notes

Date: 2026-12-01. Throwaway spike: `main` @ `9cddb6a` (release 26.1) built as an Android TV app and run on the Android
Studio Google TV emulator (Android 16, API 36, arm64, 3840 × 2160 at density 640). Quick fixes were kept out of `main`; this file
keeps what we learned. Plan: `docs/roadmap.md` (Android TV). Tags: [V] verified on the emulator, [U] not tested.

## TL;DR

| What                       | Result                                                                                                     | Tag |
| -------------------------- | ---------------------------------------------------------------------------------------------------------- | --- |
| Builds for Android TV      | Yes: `EXPO_TV=1 npx expo prebuild --clean -p android` - leanback launcher intent, touchscreen not required | [V] |
| TV views                   | `Platform.isTV` is true, so `screenFor` picks the same `Tv<Screen>` views as Apple TV                      | [V] |
| Sizes                      | Everything 2× too big - Android TV is 960 × 540 dp, our TV tokens are 1920 × 1080 pt                       | [V] |
| Icons                      | Blank - TV components pass SF Symbol names only                                                            | [V] |
| Tabs                       | `NativeTabs` = a bottom navigation bar (tvOS has its own top bar)                                          | [V] |
| Settings, detail, player   | Crashed: `TvBackView` asked for the tvOS-only `TvBack` native view                                         | [V] |
| Back                       | Reaches `BackHandler` on every screen (tvOS: the native stack takes it first on pushed screens)            | [V] |
| Text fields                | The D-pad never focuses a `TextInput`; the tvOS hidden-input trick doesn't open the keyboard               | [V] |
| Focus between `Pressable`s | Works by geometry (shelves, rail, play row)                                                                | [V] |
| Focus loss                 | When the focused view goes away, nothing has focus - Up / Down only scroll, Left / Right do nothing        | [V] |
| mpv playback               | Plays (`dev.jdtech.mpv:libmpv`, same module as Android phones)                                             | [V] |
| Remote keys in JS          | `useTVEventHandler` gets key-up events: `select`, `left`, `playPause`, `rewind`, `fastForward` ...         | [V] |
| Real hardware (HDR, 4K)    | Not tested                                                                                                 | [U] |

## Screen size

- Android TVs report **960 × 540 dp** whatever the panel (1080p at density 2, 4K at density 4). Our `tv` tokens
  (`src/theme.ts`) are drawn for tvOS's 1920 × 1080 pt, so every size needs × 0.5.
- **Native density override doesn't work.** Overriding `densityDpi` in `attachBaseContext` (Activity + Application) to
  get a 1920-unit canvas lays boxes out right, but text is clipped: React Native's `DisplayMetricsHolder` calls
  `getRealMetrics()`, which restores the physical density, and `PixelUtil` / text layout read those "screen" metrics.
  RN is a prebuilt AAR here, so it can't be patched without building RN from source.
- **JS scale works:** `tvUnit = window width / 1920` (1 on tvOS, 0.5 on Android TV) multiplied into the `tv` tokens and
  the TV part of `deviceSizes`; ratios (focus scale, opacity, `belowAt`) stay. Shared components that render on TV with
  phone numbers still need a look.

## Focus and Back

| Topic                   | tvOS                                                           | Android TV                                                                                                                                                                                 |
| ----------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Focus engine            | Always finds something; remembers per container                | Plain Android focus search; nothing focused once the focused view unmounts                                                                                                                 |
| Back on a pushed screen | Native stack takes it - hence `TvBackView` (`modules/tv-back`) | `BackHandler` hears it on every screen                                                                                                                                                     |
| Menu key                | `TVEventControl.enableTVMenuKey()`                             | No-op; Back is always the app's                                                                                                                                                            |
| `holdBack`              | Latest holder ran (only tab screens reached `BackHandler`)     | Latest holder of **any** screen ran - a detail page scrolled down kept the player open. Fix: run only a holder whose screen is focused (`navigation.isFocused()`), else let navigation pop |
| Display-only items      | Focusable `Pressable` without `onPress` (Details columns)      | Not focusable - focus drops when Down reaches them                                                                                                                                         |
| Player bar              | Up from the scrubber reaches the track buttons                 | Doesn't - not diagnosed                                                                                                                                                                    |

Also tried: refocusing the first view from `MainActivity.dispatchKeyEvent` when nothing is focused - it swallows the key
press and made things worse. Removed.

## Text input

- A `TextInput` is listed as focusable but D-pad focus search never lands on it.
- Working approach: keep the tvOS capsule (a focusable `Pressable` we draw); on press, focus a hidden `TextInput` from
  code (`ref.focus()`) - not inside a `focusable={false}` parent and without `pointerEvents="none"`, or it can't take
  focus.
- Uncontrolled on Android (`defaultValue`, no `value`): a controlled value fights the keyboard's composing text and
  doubles characters.
- When the keyboard closes, the input keeps focus and the next OK reopens it: blur it and hand focus back to the capsule
  (`keyboardDidHide`, `onSubmitEditing`).
- The keyboard covers the middle of the screen; `windowSoftInputMode="adjustPan"` (TV only - `app.json`'s keyboard
  mode is shared with phones) with the hidden input at the field's bottom edge pans it into view.
- Typing felt slow in the debug build (4K emulator, dev JS); re-check on a release build.

## Remote

- Key events arrive as `onHWKeyEvent` with `eventKeyAction` 1 (up) after native focus handling: `select`, `up` /
  `down` / `left` / `right`, `playPause`, `play`, `pause`, `rewind`, `fastForward`, `next`, `previous`, `menu`, `info`.
- No `pan` (swipe scrub) and no `longLeft` / `longRight`; holding a key repeats key-downs, so hold-to-seek needs its own
  mapping.
- The emulator's D-pad centre key didn't always fire `onPress` from adb; Return did.

## Build and launcher

- `@react-native-tvos/config-tv` handles Android too: `androidTVBanner` (320 × 180 PNG) → `android:banner`; without it
  the Google TV home tile is blank. A crop of the Top Shelf image works as a stand-in.
- Phone and TV can't share one `android/` (same as `ios/`); prebuild without `EXPO_TV=1` brings the phone project back.
- `npx expo run:android` sometimes fails at install when the emulator's adb transport resets; installing the APK with
  `adb install -r` + `adb reverse tcp:8081 tcp:8081` + opening the dev-client link works.
- **Expo dev menu:** a development build shows the dev menu intro after a reinstall and it takes focus - every key goes
  to it and navigation looks broken. Close it (Continue) before testing.
- Local server from the emulator: `http://10.0.2.2:8096`.

## Storage

`features.lastingFiles` is false on every TV, so accounts and settings go to `expo-secure-store`. Needed on tvOS only
(kv-store in purgeable Caches); Android TV keeps files, so it should use the kv-store like Android phones.

## Smaller items

- Jellyfin device name: `src/api.ts` reports "Android" on Android TV and "iPhone" on Apple TV.
- `modules/downloads` is a stand-in on every TV, but the real Android module is still compiled into the TV app.
- Subtitle frame size is measured on iOS only (`src/player/mpv.tsx`); check subtitle scale on Android TV.
- Glass falls back to the translucent fill; `TvMenu` (no RN `Modal`) and the QR codes need no change. [U] beyond Home
  and Settings.

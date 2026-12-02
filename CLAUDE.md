# Rillwood

Open-source Jellyfin client for iOS and Android. This file is the project overview and the working rules for contributors and AI coding agents. Read it fully before writing code. Feature rules and contracts live in `docs/context/` - **read the matching doc before working on a feature** (table in §4). Checklists and open items live in `docs/`.

Writing style for code, docs and PRs: terse, tables/bullets, hyphens not em dashes, KISS.

> **Never add Claude as co-author** - no `Co-Authored-By` trailer or AI attribution in commits or PRs, ever. See §10 Git.

---

## 1. Product

Rillwood is a new, open-source mobile client for Jellyfin servers. Goals: browse your library fast, play any file as-is (MKV and every common codec, no transcoding), and download for reliable offline viewing.

| In MVP | Out (post-MVP) |
|---|---|
| Add server, login (password + Quick Connect), multiple accounts/servers, switch | Apple TV - plan in `docs/roadmap.md` (TV), spike notes `docs/research/apple-tv.md`; Android TV / Google TV - plan in `docs/roadmap.md` (Android TV), spike notes `docs/research/android-tv.md` |
| Home: Up Next hero, Continue Watching, Next Up, Recently Added | Android PiP, AirPlay, Chromecast, SyncPlay |
| Library: browse + search in one tab (All / Movies / Shows / Episodes, sort, filters) | Trickplay, intro skip |
| Movie + series detail (seasons, episodes) | Download quality presets / transcoded downloads |
| Playback via libmpv: direct play everything, resume, tracks, progress reporting | Live TV, music, books, admin |
| | LGPL player builds (iOS dynamic MPVKit, Android optional) - §7, §11 |
| Background downloads (movie / episode / season), pause/resume, survive app kill | Remote-access relay (separate project) |
| Offline mode + progress sync on reconnect | Localization (English only in MVP) |
| Auto-remove downloads (default: 90 days after download; optional sooner once watched) | |

Platforms: **iOS first**, Android phones in the same release. iPad layout before release (M7).

---

## 2. Locked decisions

| Area | Decision | Notes |
|---|---|---|
| Identity | Name **Rillwood**, bundle id / package `app.rillwood.client`, scheme `rillwood` | |
| Framework | Expo SDK 58, RN 0.88 (as `react-native-tvos`, npm alias - same RN plus tvOS), New Arch, CNG, `expo-dev-client` | Apple TV: `@react-native-tvos/config-tv` plugin, `EXPO_TV=1 npx expo prebuild --clean -p ios` makes `ios/` a tvOS project, `-p android` an Android TV one (`docs/decisions/tv-build.md`). SDK 58 stable (npm `latest`) + RN 0.88.1 since Oct 2026. No Expo Go (native player). Scene lifecycle is built in on SDK 58 (no `enableSceneSupport` needed). Min iOS 16.4 is the SDK 58 default |
| Navigation | expo-router | File routes, native stack + tabs. Tablet landscape: own fixed `TabsSidebar` on the left, native tab bar `hidden` (one navigator, rotation keeps tab state); iPad portrait: `sidebarAdaptable`. Apple TV: the system's top tab bar (Home / Library / Search + a profile icon, its own colours, no sidebar), player as a pushed screen. Sheets via `presentation: "formSheet"`. Tab screens: every vertical list spreads `tabList` from `src/theme.ts` (`contentInsetAdjustmentBehavior="automatic"` - iOS native tabs inset only a screen's first scroll view for the tab bar - and no scroll bar); other vertical lists spread `scrollList` |
| Platform deps | `expo-router` peers + template basics: `react-native-screens`, `react-native-safe-area-context`, `react-native-gesture-handler`, `react-native-reanimated`, `react-native-worklets`, `expo-symbols`, `@expo/ui`, `expo-font`, `expo-linking`, `expo-constants`, `react-dom`, `react-native-web`, `expo-splash-screen`, `expo-status-bar`, `expo-system-ui` | Required by the router / SDK - don't remove. Don't build UI on `@expo/ui` or web-only APIs without approval |
| Dev tooling | `typescript`, `@types/react`, `eslint` + `eslint-config-expo`, `prettier`, `jest` + `@jest/globals` + `jest-expo` + `@react-native/jest-preset` + `@testing-library/react-native`, `expo-doctor`, `license-checker-rseidelsohn`, `@react-native-tvos/config-tv`, `patch-package` (`app/patches/`: Expo Swift fix + `react-native-screens` tab bar appearance off on tvOS + an icon-only tab gets no title there, so the icon centres) | Tests import `describe` / `it` / `expect` from `@jest/globals` (no global test types in app code). `@react-native/jest-preset` must match the `react-native` version exactly. CI tools are pinned dev deps, never `npx --yes` |
| UI | **No design system.** `StyleSheet.create` + tokens in `src/theme.ts` | No Gluestack, NativeWind, Tailwind or other UI kit. Hand-build the few primitives. Appearance setting **System (default) / Dark / Light** (`userInterfaceStyle: "automatic"`, stored + native override in `src/settings.ts`). Palette resolved once in the root layout and passed down via `ColorsContext` - read it with `useColors()`, never static colours in `StyleSheet.create`. Player forces the dark palette (own provider + light status bar) |
| API | Plain `fetch` wrapper, hand-written types | **No `@jellyfin/sdk`, no axios** |
| State | React only: `useState`/`useReducer`, Context (theme), `useSyncExternalStore` stores (session, settings, downloads) | **No Zustand, Redux, TanStack Query, MMKV** |
| Persistence | `expo-sqlite/kv-store` (accounts, downloads index, settings, sync queue) | Sync reads on boot. Apple TV: accounts + settings in the Keychain (`expo-secure-store`) via `src/persist.ts` - tvOS keeps the kv-store in purgeable Caches |
| Secrets | `expo-secure-store` (token per account) | Never put tokens in URLs or files. Only exception: the native downloader keeps a copy in OS-protected storage so downloads resume after process death (`docs/context/downloads.md`) |
| Files | `expo-file-system` new API (`File`, `Directory`, `Paths`) | Store **relative** paths only (iOS container path changes). Opt-in dev builds (`RILLWOOD_FILE_SHARING=1` at prebuild, `app.config.ts`) share `Documents` with the Files app; every other build doesn't. Only legacy call: `getFreeDiskStorageAsync` (`expo-file-system/legacy`) for the download pre-flight - iOS free space incl. purgeable (`Paths.availableDiskSpace` leaves it out) |
| Orientation | `expo-screen-orientation` | Phones: upright portrait everywhere (config plugin `initialOrientation: PORTRAIT_UP` + `lockAppOrientation` in the root layout); the player unlocks (`DEFAULT`) while open and re-locks on leave. Tablets (screen's short side ≥ 600 pt, `src/orientation.ts`) rotate everywhere; `supportsTablet: true`. `app.json` `orientation: default` so the player can rotate. Native-stack / tabs `orientation` options don't hold in dev-client builds - don't use them |
| Glass | `expo-glass-effect` (`Glass` primitive) | Player controls over video (+ every Apple TV menu: the player popover dark, `tv.menu.glassTint`; long-press menus and side panels in the palette's scheme, `tv.menu.appGlass`): Liquid Glass on iOS / tvOS 26+, a translucent fill (`glassFallback` / the TV tokens' `fallback`) elsewhere. Glass never under opacity < 1 - hide by unmounting |
| Background playback | iOS: leaving the app while a video plays moves it into picture in picture (swipe home, no button; decided 2026-11-05); paused or PiP unsupported: pause. Android: pause when the app is left. iOS lock-screen / headphones Play carries on with audio (`UIBackgroundModes: audio`) | Video track off in the background unless PiP (I2). Android PiP and keep playing on leave (a setting) are post-MVP. Rules: `docs/context/player.md` |
| Images | `expo-image`, `cachePolicy="memory-disk"` | Disk keeps posters offline, memory avoids re-decoding on scroll. Caches clean themselves, no Clear cache button: Android (Glide) keeps the latest 250 MB, iOS capped at 500 MB (`Image.configureCache`, root layout); the OS may purge both when low on space. Downloads keep their own artwork copies |
| Downloads | **Own Expo module** `modules/downloads` (Swift + Kotlin, Expo Modules API). Native owns the queue, concurrency (max 2) and resume | No third-party downloader, no system `DownloadManager`. iOS: background `URLSession`; Android 14+: UIDT job, 8-13 (and a refused UIDT job): WorkManager (`androidx.work:work-runtime-ktx`, only inside `modules/downloads`, decided 2026-10-11) + `dataSync` FGS. Design: `docs/context/downloads.md` |
| Download network | User setting: **Wi-Fi only (default) / Any network** | Enforced natively by `modules/downloads`. No NetInfo |
| Player | libmpv via a vendored MPL-2.0 Expo module in `modules/mpv` (headers kept) behind own `PlayerEngine` interface (`docs/context/player.md`) | Fallback: `expo-libvlc-player` - under review (`docs/open-items.md`). See §7 - current mpv/FFmpeg builds are GPL, LGPL rebuild post-MVP |
| Offload cleanup | Runs after every progress sync run (launch, foreground, reconnect) | No expo-background-task in MVP |
| Network status | Fail-fast fetch (8s) + `/System/Info/Public` probe on foreground, rechecked while offline (`src/connection.ts`) | |
| Server target | **Jellyfin 12.1 base**, 12.0 + 10.11.x supported | Warn below 10.10.7. **Header auth only** (no `?api_key=` / `?ApiKey=`). Dev servers: `dev/jellyfin` (Docker, pinned 12.1 + 10.11). API rules: `docs/context/api.md` |
| Tests | `jest-expo` + `@testing-library/react-native` (dev deps in `app/`), `*.test.ts(x)` next to the code; screen tests in `src/__tests__/` (never put tests in `src/app/` - expo-router treats files there as routes) | Unit tests for pure logic, regression test per bug fix, render tests for non-trivial components. Mock fetch / storage / native modules - shared mocks (kv-store, expo-symbols, safe-area, glass, reanimated + worklets, gesture-handler) in `app/jest.setup.ts`. Native code: manual device test plans in `docs/test-plans/` |
| CI | GitHub Actions, GitHub-hosted `ubuntu-latest`. `.github/workflows/ci.yml` on every branch push + PRs to `main`; `release.yml` by hand on `main` | Shared `checks.yml`, one independent runner per check (matrix, `fail-fast: false`): Lint, Typecheck, Format, Unit tests (+ coverage), Bundle (iOS + Android), Licences, plus Website build (`web/`). CI adds Commit format + DCO: `[PREFIX]` format, blank line, DCO, no AI attribution. Expo doctor only in Release (Expo's online version list can fail it with no change of ours). Release: version check (`app.json` = `package.json`, tag free), checks + doctor, then tag `v<version>` + draft GitHub Release - nothing created on a failure |
| Website | `web/`: **Astro** (pinned exact, static output, client JS only for the theme toggle), GitHub Pages via `.github/workflows/pages.yml` on `web/**` changes to `main` | Landing + privacy policy (the store listings' privacy URL - keep it true to the app). Own palette in plain CSS (`Base.astro`: dark green-black + mint accent, light variant), dark by default, a header toggle switches to light (remembered in `localStorage`, the only script - inline in `Base.astro`), system fonts (no font requests). Address from the Pages settings (`SITE_URL` / `BASE_PATH`), repo links from the workflow (`PUBLIC_REPO_URL`). No other web deps without approval |
| Builds | `eas build --local` (or prebuild + Xcode/Gradle), manual upload (Transporter / Play Console) | `app/eas.json` `production` profile (`production_tv` for Apple TV), both with `EXPO_USE_PRECOMPILED_MODULES=0` (Expo modules from source - precompiled ones crashed a release at launch), run through `npm run build:ios:prod` / `build:tv:prod` (build + `scripts/check-ipa.mjs`), build numbers kept by EAS (`appVersionSource: remote`). Version `YY.N` (`26.0`, `26.1`, ... `27.0`), only in `app.json` (`package.json` has none). EAS project from `EAS_PROJECT_ID` (`app.config.ts`) - no account ids in the repo. Steps: `docs/release/ios.md`. See §9 Xcode 27 note |
| iOS network | ATS `NSAllowsLocalNetworking` only (decided 2026-10-19): plain `http` to IPs, `.local` and single-label names; other hosts need `https`. Own `NSLocalNetworkUsageDescription`. `ios.privacyManifests` in `app.json` lists every required-reason API (MPVKit is static, no own manifest). Camera / microphone purpose strings only because MPVKit links FFmpeg's unused capture input (ITMS-90683) | Encryption export: `ios.config.usesNonExemptEncryption: false` - only `https` to the user's own server. Arbitrary loads (Tailscale names over `http`) = later decision with a review justification (`docs/research/store-requirements.md` §A4) |
| License | **GPL-3.0-or-later + App Store additional permission** (§7) | DCO, no CLA |

---

## 3. Design

Dark-first, minimal, native-feeling. Content first, chrome out of the way. Light palette follows the iOS system light colours.

All values live in `src/theme.ts`. Never hardcode colours, radii or font sizes in screens. Read colours with `useColors()` (active palette).

| Token | Dark | Light |
|---|---|---|
| Background | `#000000` | `#FFFFFF` |
| Surface / elevated | `#1C1C1E` / `#2C2C2E` / `#3A3A3C` | `#F2F2F7` / `#E5E5EA` / `#D1D1D6` |
| Separator | `#38383A` | `#C6C6C8` |
| Text primary / secondary | `#FFFFFF` / `#98989F` | `#000000` / `#6C6C70` |
| Inactive icon | `#8E8E93` | `#8E8E93` |
| Danger (errors, destructive) | `#FF453A` | `#FF3B30` |
| Success (status dot: active account) | `#30D158` | `#34C759` |
| Warning (soon: a download expiring within a day) | `#FF9F0A` | `#C93400` |
| Backdrop (behind sheets / menus) | `rgba(0,0,0,0.5)` | same (`backdrop`) |
| On artwork (progress / watched status over images, bottom fade) | fill `#FFFFFF`, track `rgba(255,255,255,0.35)`, fade = black 0 → 0.75 gradient (`backgroundImage`) | same (`onArtwork`) |
| Accent | White (primary buttons white bg, black text) | Black (black bg, white text) |
| Font | System (SF on iOS) - leave `fontFamily` unset | same |
| Radii | Cards 8-14, large cards (profile) 20; buttons, icon buttons, segmented controls and pills full (capsule / circle, Apple TV style) | same |

Accent tweak options: `#0A84FF`, `#30D158`, `#FF9F0A` - flip button text to white when non-white accent.

Settings options (iOS Settings style): a row with the current value that opens a checkmark list (`OptionRow` → `/option/[key]`, `src/pickers.ts`); a long numeric range (Storage limit) opens its own page with a `StepSlider` instead; no controls inside cards; `Segmented` only bare on the background for switching what's shown, never for a saved setting. One exception: the Kids Mode card (`KidsModeCard`: the Kids Mode screen, and the top of Settings opened from kids mode) - age pills, the unrated toggle and its button inside one card.

Rules: large titles 34/700, section headers 20/700 with chevron, 16:9 landscape cards for resume, 2:3 posters, white progress bars (over artwork: bottom fade + time left after the bar, `[=====   ] 9m`; watched items show `✓ Watched` in the same spot); on detail screens the progress lives in the play button (`PlayButton`: `▶ [===  ] 1h 3m left`, a label like `S1, E4` before it), Play from Start a round button beside it, download ring built from plain views (grey track + white arc; stop square = downloading, arrow = paused; tap opens Pause / Resume + Cancel Download), min 44pt touch targets, tab bar: Home / Library / Downloads (search lives in Library; Apple TV: Home / Library / Search + the profile tab (an icon, no title: `TvProfile` - Switch Account, Settings, Sign Out), no titles in `Screen`). Tab header (`Screen`): large title + 44pt round buttons (the profile avatar too), one height with or without buttons (the title never jumps between tabs), the same `spacing.sm` gap above every tab's content; scroll bars hidden (`scrollList` / `tabList`). Splash (`app.json`, `expo-splash-screen`): white with the black pebble mark, black with the white one in dark mode (`splash-icon-light/dark.png`); the OS draws it from the system appearance, so the app's Dark / Light setting only applies once it opens. Apple TV: the same splash, mark 280 pt (`app.config.ts` under `EXPO_TV=1`); layered icon + Top Shelf images in `assets/tv/`, drawn by `scripts/make-tv-assets.swift` (`swift scripts/make-tv-assets.swift` from `app/` after a mark change), wired in app.json (`config-tv` `appleTVImages`).

Apple TV (in progress, roadmap TV): code structure in `docs/decisions/tv-code-structure.md` - a screen that differs on TV is two views, `src/screens/phone/Phone<Screen>` and `src/screens/tv/Tv<Screen>`, picked once by its route (`screenFor`, `src/device.ts`), logic in a shared hook, sizes as tokens, no `Platform.isTV` inside either view (`/tv-screen` builds one). Android TV (planned, roadmap Android TV) reuses the same `Tv<Screen>` views - tvOS vs Android TV only through `features`, tokens and `components/tv/` (rule 7). `Platform.isTV` gates what TV lacks - downloads (stand-in module, no tab / buttons), rotation, player touch gestures. TV screens use `tv` from `src/theme.ts` (1920 × 1080 pt type scale, sizes, focus = scale + lift, buttons turn the text colour) and `Tv*` components (`src/components/tv/`; device-only code is grouped per device, shared code stays at the folder root; device first, then feature - phone-only goes under `phone/` (`screens/phone/kids/`, `components/phone/`), moved when a file is added or edited, no big moves); text fields (`TvTextField`): a capsule we draw (label above, icon, our font) opens the keyboard through a hidden `TextInput` with no style - tvOS copies a field's font, colour and padding into its full-screen keyboard and lays them out badly (`docs/research/apple-tv.md` #9). No RN `Modal` on TV (remote presses don't reach it): `ActionSheet` draws a `TvMenu` through `TvMenuHost` (root layout); menus have no Cancel (Menu / Back closes, like tvOS context menus), `side` puts one down the right edge (Library Sort / Filter); every menu is glass in the palette's scheme (`tv.menu.appGlass`, over the dim; the player's popover darker); focus opens on the checked row (else the first), a checklist's labels line up under the ✓ (`TvButton` `iconSlot`); the app takes the remote's Menu key through `holdMenuKey` (counted: an open menu, a detail screen scrolled down), only a live-control sheet keeps its close button ("Done"). Focus moves by geometry: keep a screen's actions in one column (Up / Down) or add a `TVFocusGuideView`; one filled (`primary`) button per screen, other ways `quiet`; a round toggle that's on (`selected`: Watched, Favourite) is filled like `primary`; no button focused on open (a focusable anchor takes it); never disable a TV button - say what's missing instead. Shelves (`TvShelf`), the Library grid (`PagedList`), pill rows (`TvPills`) and button rows that sit over shelves are full-width `TvFocusRow`s (`src/components/tv/focus.tsx`), so a swipe from a card far along a row still lands (on the last-focused item); shelves keep that memory in JS (`TvFocusRow` `start`, `TvShelf`: its first card, which takes the cards' `ref`): first visit = the first card (or `start`), later = the card focused last while it's still there, else the first - tvOS's own memory picks by itself on a first visit and keeps stale views after a refetch (`docs/research/apple-tv.md` #13); focus only scrolls as far as the focused item, so a screen's top buttons scroll it back to the top (Home hero, `TvHero`). Focused looks from `focusStyles`: `lift` for buttons and fields, `pill` (soft shadow that fits a pill row's padding) for pills, `card` (bigger) for cards and profiles. A closing menu hands focus back to its opener (`rememberFocus` in the onFocus of any own focusable a menu opens from; menu buttons don't remember). Accounts: Who's Watching (`TvAccounts`) at launch with 2+ signed-in accounts (`launchHref`) and from the tab avatar; Settings from its gear; Settings (`TvSettings`) opens its pages in place (Back steps out) and shows links as QR codes (`TvQrCode`) - no browser on tvOS; hold an account for Sign Out / Remove. Screen drafts: `docs/research/apple-tv-screens.html`.

Tablet (in progress, roadmap M7): `useWide()` (window ≥ 600 pt, follows rotation / Split View) switches a screen to its wide layout; phones never hit it. Content never stretches: `Page` centres a column (`readableWidth.page` 680, forms / `narrow` 480). `Page` screens on wide screens get a plain centred title (`readablePage`, `src/navigation.ts`) instead of a large title. Tab screens size from `useTabContentWidth` (the window less the landscape sidebar), never the window; card rows and grids fit whole cards (`fitCards`, `src/components/Row.tsx`; about `WIDE_POSTER_WIDTH` 170 / `WIDE_LANDSCAPE_WIDTH` 300 - five ~190 pt posters and three ~325 pt landscape cards across a 13" iPad in portrait; More Like This posters 190 pt (`WIDE_SHELF_POSTER_WIDTH`)), phones keep the fixed sizes with the next card peeking in; every screen grows its artwork on wide screens: tab shelves (Home, Library) share `useShelfCards`, Downloads rows 140pt posters / 240pt stills with 20pt titles (56pt / 128pt on phones), episode rows 192pt stills (128), Library Episodes a landscape card grid (rows on phones), Cast & Crew 96pt photos (72); Home hero on wide screens (both orientations): 2.4:1 art (`useHeroAspect`) with the eyebrow, title, subtitle and play button (with progress) on it, white over a dark fade; detail screens get a landscape hero strip (`useHeroLayout`, at most 60% of the height) with the summary, facts, badges and play row on the art and, in windows ≥ 900 pt (`useTwoColumns`: 13" portrait, every iPad landscape), the credits (`Credits`) in a column on its right, body in one column; phones keep title, facts and play row on the art, summary and badges under it, no credits (Cast & Crew follows); series use the same hero, season pills with a ⋯ menu (mark watched, season download) and 340pt episode cards on wide screens (300 on phones); Details at the bottom of movie / episode / series pages (`DetailsSection`): read-only facts as plain text, label over value: About = tagline + whole overview, where the summary's More scrolls; then Information beside Production + On Your Server + Accessibility (when a track is SDH) - two columns in `useTwoColumns` windows, one elsewhere; Media (tracks, version, file, download) as a card; Ratings `⭐️ 8.1  🍅 91%`; Settings in tablet landscape = split view (`SettingsSplit`: list left, the page a row opens in a pane right - rows open pages through `useSettingsLink`, never `router.push`); player on tablets: wider margins, bigger centre buttons, tracks menu anchored under its button (`ActionSheet` `anchor`); `useWide` / `useWideLandscape` re-render only when the answer flips.

---

## 4. Folder structure

Repo layout:

```
/
  app/        mobile app (Expo SDK 58, iOS + Android) - everything in §2-§9 lives here
  web/        static project website (Astro): src/pages/index.astro (landing), privacy.astro (privacy policy), src/layouts/Base.astro, public/ (marks, favicon)
  dev/        local dev tooling: dev/jellyfin = pinned Jellyfin servers + test media generator + showcase library (screenshots)
  docs/       project docs: architecture, decisions, test plans, release process
  .github/    CI workflow + scripts
  .claude/    shared Claude Code skills (/task-init, /submit-code, /create-pull-request, /merge-pr, /update-modules, /showcase, /tv-screen)
  CLAUDE.md   this file
  CONTRIBUTING.md, TRADEMARKS.md
  LICENSE
  README.md
```

`app/` (paths elsewhere in this file are relative to `app/`; run app commands from `app/`):

```
src/app/                 expo-router
  _layout.tsx            providers, reconcile/cleanup/sync on AppState active
  (auth)/welcome.tsx, server.tsx, login.tsx, quick-connect.tsx, accounts.tsx, account.tsx   (no group layout - screens join the root stack)
  (tabs)/home.tsx, library.tsx (browse + search; TV: browse only), downloads.tsx, search.tsx (Apple TV only: `TvSearch`), profile.tsx (Apple TV only: `TvProfile`)
  item/[id].tsx          movie / episode detail
  series/[id].tsx
  player.tsx
  settings.tsx           accounts on top (tap switches), the 🦊 Kids Mode row (→ `/kids-mode`), then app settings (Display: appearance + Subtitles, Playback, Downloads, About Rillwood); from kids mode: the Kids Mode card (a kids account: then the app settings, no accounts); tablet landscape: split view (`SettingsSplit`); Apple TV: `TvSettings` (list right, focused row's preview / text left, pages in place, About = QR codes)
  subtitles.tsx          Settings → Subtitles: preview + option rows (size, font, colour, edge, preview text)
  show-downloads/[id].tsx  a show's downloaded episodes (from its Downloads row): show header, season pills, ⋯ = the row's menu (Reset Timers, Delete Downloads)
  kids.tsx               kids Home (`KidsHome`): where kids mode starts (`homeHref`), phones + tablets only, no back swipe
  kids-show/[id].tsx     kids show page (`KidsShow`): a show's episodes as big pictures, the next one marked ▶
  kids-search.tsx        kids search (`KidsSearch`): big field, shows + movies as posters, episodes as stills
  kids-downloads.tsx     kids mode's Downloads (gate): the kid's titles, search, movie ↓, show menu (Next 5 / Whole Show / seasons), ⋯ (Reset All Timers, Delete All); the tab's look (draft `docs/research/downloads-parity.html`)
  kids-show-downloads/[id].tsx  kids Downloads → a show's episodes one by one (`KidsShowDownloads`): show header, season pills (Specials last), each its own ↓ / ✓, ⋯ = the row's menu; a kept show's next 5 ("Kept") ask to stop keeping
  kids-mode.tsx          Settings → Kids Mode: the Kids Mode card (age, unrated, Start Kids Mode)
  kids-account.tsx       Account → Kids account: On / Off
  kids-library.tsx       Kids Mode → Library: All libraries or one
  kids-setup.tsx         Who's it for? after signing in a user the server limits (A grown-up / A kid)
  option/[key].tsx       one option's checkmark list (appearance, subtitle options, playback defaults, download network), preview on top for subtitles
  download-storage.tsx   Settings → Storage limit: step slider for the downloads' space limit
  about.tsx              Settings → About: mark, overview, Source code / Privacy policy / Report a problem (browser, fixed links from `app.json` `extra.sourceUrl` / `privacyUrl` / `supportUrl`), Licences, Stand with Ukraine line (UNITED24)
  licences.tsx, licence/[id].tsx  Settings → About → Licences: the list, one entry (source, packages, full texts)
src/theme.ts             design tokens (+ `kids`: kids mode sizes)
src/device.ts            phone / tablet vs Apple TV: `screenFor` (a route's two views), `features` (downloads, rotation, touch, cutout, lasting files)
src/screens/             a route's views when TV differs, per device: phone/ (phone + tablet: PhoneWelcome, PhoneSignIn, PhoneHome, PhoneAccounts, PhoneLibrary, PhoneItemDetail, PhoneSeriesDetail + SavedSeries), tv/ (TvWelcome, TvSignIn, TvHome, TvAccounts = Who's Watching, TvLibrary, TvItemDetail, TvSeriesDetail, TvSearch, TvProfile = the profile tab); kids/ (KidsHome, KidsShow, KidsSearch, KidsDownloads, KidsShowDownloads - kids mode, phones + tablets only; moves to phone/kids/ with its next change)
src/qr.ts                QR code encoder (pure, own: byte mode, level M, versions 1-10) - Apple TV About links
src/format.ts            display formatting (time left, clock, subtitle timing, file size)
src/api.ts               fetch client + endpoints + DTO types
src/items.ts             pure item logic: Home requests + layout, Latest shaping, time left, card titles, detail facts / tracks / cast, image picks + URLs
src/session.ts           session store: accounts (kv-store), tokens (secure-store), active account, 401 sign-out
src/auth.ts              auth flows for the (auth) screens: probe, sign in, Quick Connect
src/server.ts            server address → probe URLs, min version check (pure)
src/useServerConnect.ts  Add server form: address, probe, errors, then Sign in (Add server + TV Welcome)
src/useSignIn.ts         sign-in state: password form, Quick Connect on/off, Quick Connect code (Sign in, Quick Connect, TV Sign in); `finishSignIn`: Who's it for? when the server limits the user, else the start screen
src/useKidsHome.ts       kids Home data: every show + movie once (`kidsTitles`, last watched first), kids filter applied, offline / error / empty
src/useKidsShow.ts       kids show page data: the show, its episodes (`kidsEpisodes`), the next one (Next Up for the show)
src/useKidsSearch.ts     kids search data: debounced term, shows + movies and episodes (`kidsSearch`), episodes kept to allowed shows (shared phone)
src/useHome.ts           Home data for both views: top rows' fetches, layout (`homeLayout`), offline state, Recently Added counts
src/useItemDetail.ts     movie / episode detail for both views: `detailView`, play / play from start, watched / favourite, the episode's series
src/useSeriesDetail.ts   series detail for both views: seasons, Next Up, the season shown, what Play plays (`useSeriesPlayTarget`, `episodePlay`), show watched / favourite
src/useLibrary.ts        Library data for both views: search, type, sort, filters, All rows, paged list, offline state, card handlers
src/kids.ts              kids mode rating rules (pure): kids account detection (`/Users/Me` limit), age step → `maxOfficialRating` (+ `hasParentalRating`), allowed shows, `keepAllowed` (episodes by their show), kids requests (`kidsTitles`, `kidsEpisodes`, `kidsSearch`; the library pick as `parentId`), `allowedOffline` (a download's saved score vs the age), `episodeRows` (show page rows: season dividers, columns)
src/kidsSettings.ts      kids mode state per account (persisted): kids account mark, shared phone mode + age / unrated / libraries, kept shows (`keepShow`, `stopKeeping`); `kidsMode`, `kidsFilter`, `useKids`; dropped with the account
src/kidsGate.ts          kids grown-up gate (pure): the sum (10-20 + 2-20 as a formula, never the same twice), answer check
src/ratings.ts           rating scores for downloads: the server asked per age step (`/Items?ids=` + `maxOfficialRating`) → the lowest step that lets it through, an episode its show's (kids offline filter); old downloads scored after each sync run (`scoreUnrated`, downloads.ts)
src/kidsOffline.ts       kids mode offline (pure-ish): the account's finished downloads that pass the filter → titles, a show's episodes, saved art; next = first not watched
src/useOfflineKids.ts    kids mode's list from downloads while the offline flag is up (null online) - kids Home, show page, search
src/kidsKeep.ts          kids kept shows: after each sync run's auto-remove, start each kept show's next 5 (`topUpKept`)
src/kidsDownloads.ts     kids downloads (pure): a show's files, Next 5 from Next Up (`episodesToKeep`), the page's list (on the phone first, A-Z, search), what offline hides (`hiddenDownloads`)
src/connection.ts        offline mode: `/System/Info/Public` check at launch, foreground, account switch + backoff while offline; back online → failed screens reload
src/navigation.ts        resetTo (clear stack), signed-out redirect (`signedOutHref`: TV → Who's Watching / Sign in), openItem, openPlayer, openDownloads, openLibrary, tabs list, header options (page, plainPage, readablePage)
src/orientation.ts       rotation lock: phones upright (player excepted), tablets free; never loaded on Apple TV
src/useFetch.ts          in-memory cache, abort, invalidate()
src/useImage.ts          image URL for the active server, sized to the screen scale
src/useItem.ts           one item for a screen: the server's, else the one saved with a download (detail, series, player)
src/usePagedItems.ts     paged lists (Library): load more, refresh, retry, reset per list / account
src/usePullToRefresh.ts  RefreshControl state: spinner until loading ends + 500 ms hold (Home, Library)
src/useDebounced.ts      value once it stops changing (search while typing)
src/testDevice.ts        tests only: phone / tablet window + screen sizes (`setDevice`, `resetDevice`)
src/recentSearches.ts    recent search terms per account, in memory for the session
src/userData.ts          mark watched / favourite: optimistic cache + paged list patch, server answer, refetch
src/useUserFlag.ts       mark from a button / menu: failure toast, confirm before unwatching a season / show
src/useDownloadControl.ts  download from a button / menu: state (item or season), start (files looked up first; `useStartDownload`: any list of items, limit / space / toasts), pause / resume, cancel, delete after asking, menu actions (`downloadActions`), policy check
src/detail.ts            detailView: everything the detail screen shows, from one item (pure): chips, hero facts / badges / credits, media, people
src/playback.ts          PlaybackInfo → play source (pure): device profile, direct play check, stream + sidecar subtitle URLs, track options + `matchTracks` (real mpv ids) + `carryTracks` (picks to the next episode by language) + `preferredTracks` (Settings playback defaults)
src/downloads.ts         store, queue, reconcile, cleanup, storage, weekly orphan sweep
src/downloadSnapshot.ts  per-download snapshot: item JSON, poster, backdrop, episode still, external subtitles next to the file
src/downloadList.ts      Downloads tab (pure): one list per account (a row per movie / show, search + type), a show's seasons, status wording
src/notificationPermission.ts  Android 13+: notification permission asked once, when the first download starts
src/sync.ts              offline progress: queue (reports that missed the server), replay for the active account, saved UserData pull
src/offload.ts           auto-remove: timer per download + watched cooldown (a kids kept show's watched episode: a day), expiry labels, cleanup after every sync run, player hold
src/licences.ts          Settings → Licences data (`src/licences.json`, written on install by `scripts/generate-licences.mjs`; read on first use, never at launch)
src/persist.ts           accounts + settings storage: kv-store, the Keychain on Apple TV
src/settings.ts          user settings in kv-store (appearance, subtitle size + style, video zoom, playback defaults: autoplay next, audio language, subtitle mode + language, download network + storage limit, auto-remove days + watched cooldown)
src/pickers.ts           Settings options that open a checkmark list: key → title, choices, get / set
src/player/Player.tsx    PlayerEngine interface + re-export of active engine
src/player/mpv.tsx       mpv adapter
src/player/controls.ts   player controls logic (pure): seek clamp, pull-to-close threshold, scrubber maths, zoom (pinch, fit inset)
src/player/progress.ts   position + duration store outside React state (only the controls re-render)
src/player/tvRemote.ts   Apple TV remote in the player (pure): event → play / pause, ±10 s, held Left / Right (`holdStep`), show, scrub; `useTvRemote` wires it (pan events, hold repeats, Back hides the controls first)
src/player/useReporting.ts  Sessions/Playing, Progress (10 s, pause, seek, track change, background), Stopped + refetch; reports carry the tracks
src/components/          TabsSidebar (+ useTabContentWidth), AccountList (AccountsSection: Settings + saved accounts), Avatar, Button, IconButton (+ headerIconButton: a header's right button, native on iOS), Text (+ TextBone: a placeholder line as tall as the text's), TextField, Toast, Spinner, Screen, Page, List (+ Checkmark, Swatch), StepPills, ServerHelp, LogoMark, Segmented, Card (PosterCard, LandscapeCard, CardPlaceholder), Hero, Chips, PersonCard, Message (+ LoadError, Offline, Empty), DetailHero (+ useHeroLayout), Credits, DetailsSection, DetailHeader, DetailActions, PlayButton, Overview, CastRow, MoreLikeThis, EpisodeCard, ActionSheet, SeasonPills, MenuButton, ProgressRing (+ AnimatedProgressRing), SearchField, Chip, FilterSheet (+ FilterButton, useFilterDraft: the filters being edited + live count, phone sheet and TV panel), FilterChips, PagedList, EpisodeRow, Artwork, Row, HomeRows (Home's shelves under the hero, view passes `Row` / `TvShelf`), shelfCards (useShelfCards), ProgressBar, DownloadRing, DownloadButton, DownloadRow (+ DownloadRowFrame: the row every Downloads page shares - tab and kids, DownloadShowHeader: a show page's top, ShowDownloadRow, DownloadRowGap, useGroupExpiry), DownloadActions (useDownloadActions), OffloadToast, SwipeToDelete, StorageBar (+ useFreeSpace), MediaRow, PlayerControls (+ PlayerBottom, PlayerScrubber), Glass, TracksMenu, TimingSlider, StepSlider, UpNext, SubtitlePreview, OptionList (+ OptionRow), SettingsLink (useSettingsLink), SettingsSplit, SettingsPages (SubtitlesSettings, OptionSettings, StorageSettings, AboutSettings + aboutLinks, LicenceSettings), KidsSettingsPages (KidsModeCard: age pills + unrated toggle + Library row + Start, or Switch to Adult Mode, or Make an Adult Account (`confirmAdultAccount`) + Switch Account; KidsLibrarySettings, KidsAccountSettings, WhoIsItFor), LicencesList, AccountDetails, ItemMenu (+ ItemMenuProvider), Skeleton (CardRowPlaceholder, DetailPlaceholder, EpisodeCardsPlaceholder, EpisodeRowsPlaceholder, PosterGridPlaceholder, PosterRowsPlaceholder)
src/components/phone/    phone + tablet only components: new or edited phone-only ones land here (rule 6, docs/decisions/tv-code-structure.md); the rest move with their next change
src/components/kids/     kids mode only (moves to components/phone/kids/ with its next change): KidsCards (KidsPoster: 2:3, no text, `art` = saved art offline - a show sits on a card stack and opens its page, a movie plays; KidsEpisode: 16:9 still with its name on it, ✓ icon when watched, next marked ▶, tap plays; `once`: one action per fast double tap), KidsBrand (mark + "Rillwood" + kids tag; the gear beside it opens the gate), KidsGate (sheet: sum + keypad, right = green checkmark, then Settings / Switch Account or Leave Kids Mode)
src/components/tv/       Apple TV only: TvButton, TvTextField, TvPill (+ TvPills), TvPlayerControls (+ TvPlayerBar: player title on top, scrubber + track buttons), TvTimingSlider (subtitle timing: − / + / Reset), TvUpNext (Up Next card at the bottom-right over the video, text countdown, Play Now / Cancel), TvKeyboard (Search: our on-screen keyboard, abc / 123, keys six to a row), TvEmptyState (icon + title + next step, centred, actions under it), TvOffline (the server out of reach: Try Again + Switch Account - `Offline` hands off to it on TV), TvListRow (+ TvListSection: tvOS Settings rows - label, value, ›, ✓ in option lists), TvQrCode (a link as a QR code + its address, `src/qr.ts`), TvDetailScreen (movie / episode / series frame: art, hero, play row, scroll + dim + Back), TvSeasons (season pills switch the episode shelf on focus, hold a pill → mark the season; an episode click plays, hold → menu with Episode Details), TvCast (Cast & Crew, focus only), TvDetails (About / Information / Production - focusable columns in one full-width focus row, so Down from the cast reaches them - + focusable Media card → tracks panel), TvSkeleton (TvDetailPlaceholder, TvShelvesPlaceholder: TV-shaped loading in the screen's own paddings / gaps, text as line-high `TextBone`s - nothing jumps; shared placeholders take TV gaps / card text from `deviceSizes`), TvFilterPanel (Library filters, side panel, picks apply at once), TvHero, TvShelf, TvMenu (+ TvMenuHost; `ActionSheet` on TV: centred, side panel, or `above` - the player's popover over the track buttons), focus (focusStyles, TvFocusRow, rememberFocus / restoreFocus: a closing menu focuses its opener; holdBack / useTvBack: who takes Back, per screen)
modules/mpv/             vendored native module (+ UPSTREAM.md: upstream repo + commit)
modules/downloads/       own native background downloader (iOS + Android)
modules/tv-back/         Apple TV: `TvBackView` catches Back on a pushed screen while something there takes it (the native stack would pop first)
```

**Read first** - feature context, loaded on demand (repo-root paths):

| Working on | Read |
|---|---|
| `api.ts`, `items.ts`, `session.ts`, `auth.ts`, `useFetch.ts`, `useImage.ts`, `usePagedItems.ts`, `userData.ts`, auth / accounts, any server call | `docs/context/api.md` - endpoints, auth header, DeviceId, 401/403, tokens |
| `src/player/`, player screen | `docs/context/player.md` - `PlayerEngine` contract, resume, reporting, engine issues |
| `modules/mpv/`, player binaries | `docs/context/mpv.md` - binaries, NDK pin, mpv options, logs |
| `downloads.ts`, `offload.ts`, `modules/downloads/`, Downloads screen | `docs/context/downloads.md` - native contract, HTTP resume rules, store, offload |
| `sync.ts`, offline progress | `docs/context/sync.md` - offline sync flow |
| Kids mode (draft, not built) | `docs/context/kids.md` - two kinds, gate, rating filter, downloads |
| `dev/jellyfin/`, test media | `docs/context/dev-server.md` |
| Picking / ticking milestone work | `docs/roadmap.md` (§8) |
| Planning, decisions, releases | `docs/open-items.md` (§11) |

Keep non-route code out of `src/app/`. `app/` and `web/` are independent projects (own `package.json`, no shared workspace) until there is a real need to share code.

---

## 5. Jellyfin API

`docs/context/api.md` - endpoints, auth header, DeviceId, error semantics. Per-version test results: `docs/research/jellyfin-api.md`.

---

## 6. Key module contracts

| Contract | Where |
|---|---|
| `PlayerEngine` | `docs/context/player.md` |
| Downloader module + downloads store | `docs/context/downloads.md` |
| Offline sync | `docs/context/sync.md` |

---

## 7. Licensing rules (must follow)

- `LICENSE` = GPL-3.0 text + App Store additional permission (section 7). Don't edit it.
- Own files header: `// SPDX-License-Identifier: GPL-3.0-or-later`
- Vendored MPL-2.0 files: keep their headers, record commit in `modules/mpv/UPSTREAM.md`. Check none are marked "Incompatible With Secondary Licenses".
- **Player binaries:** the MVP uses the current prebuilt GPL builds (MPVKit fork on iOS, `dev.jdtech.mpv:libmpv` on Android; flags in `modules/mpv/UPSTREAM.md`). Post-MVP: rebuild **without** `enable-gpl` / `make gpl`, no `--enable-nonfree`, no libx264 / libsmbclient; dynamic framework on iOS (§11). Record exact binary provenance and publish build scripts / source per release.
- **Never add other GPL-only third-party libs to the iOS build** (e.g. `expo-mpv` npm is GPL-3.0-only) - the MPVKit exception above is the only one.
- `THIRD_PARTY_NOTICES.md` (repo root) lists vendored source + native binaries - update it with every vendored component or binary change. Check for upstream / binary updates with `/update-modules` before every release.
- `CONTRIBUTING.md` (DCO sign-off, contributions under GPL-3.0-or-later + the same exception, no CLA) and `TRADEMARKS.md` (forks welcome: rename, re-icon, own bundle id + scheme). Keep them in step with these rules.
- In-app licences screen (Settings → About → Licences): `scripts/generate-licences.mjs` writes `src/licences.json` on postinstall (gitignored) from the production npm packages + a hand-kept native list - keep that list in step with `THIRD_PARTY_NOTICES.md`. The FFmpeg credit line (`LicencesList.tsx`) says GPL-3.0 until the LGPL rebuild. No `react-native-legal`.
- CI: `npm run licenses` fails on any GPL/AGPL-only production dependency (LGPL and `X OR GPL` dual licences allowed). Native binaries (MPVKit, libmpv) aren't npm deps - verify them by hand (§11).
- Repo must be **public** before any build reaches external testers (exception requires public Corresponding Source).

---

## 8. Milestones

| # | Milestone | Exit criteria |
|---|---|---|
| M0 | Setup + player spike | Local MKV + auth'd stream play on physical iPhone (then Android) |
| M1 | Foundation | Router shell, theme tokens, api.ts, session, useFetch |
| M2 | Auth + accounts | 2 servers × 2 users, switch without restart, Quick Connect, 401 handled |
| M3 | Browse | Home, library (browse + search, paging/sort/filter), movie + series detail |
| M4 | Playback | Resume, tracks, progress visible in Jellyfin dashboard, autoplay next |
| M4S | UI cleanup | Dev previews gone, every screen has empty + error states (Retry) |
| M5 | Downloads | 20GB file survives kill, season download, reconcile works |
| M6 | Offline + offload + sync | Flight mode browse/play, auto-delete, progress syncs |
| M7 | Hardening + release | TestFlight + Play internal track |

**Current: M1** leftovers (`useFetch`, cards, release hardening) → **M3**. M2 done; M0 test matrix, Android run and gate still open. Checklists: [`docs/roadmap.md`](docs/roadmap.md).

---

## 9. Build & release

```bash
# dev (from app/)
npx expo prebuild && npx expo run:ios --device
# release (local, no EAS quota)
npm run build:ios:prod   # eas build --local (production) + ipa link check → rillwood.ipa → Transporter
npm run build:tv:prod    # same for Apple TV (production_tv) → rillwood-tv.ipa
eas build -p android --profile production --local --output app.aab  # → Play Console
```
- Accounts: Apple Developer, Play Console.
- Signing: EAS-managed credentials (fetched via `EXPO_TOKEN`) or `credentialsSource: "local"`. Keep Android upload keystore backed up.
- **Xcode 27:** `expo-modules-jsi`'s `build-xcframework.sh` has been known to break **archive** builds on Xcode 27. Verified OK on Xcode 27.0 (27A266a) + SDK 58 (2026-10-01): SDK 58 ships Expo modules precompiled, so the script doesn't run. Re-check on Xcode / SDK bumps. Fallback: Xcode 26.6 side by side.
- Later CI: public GitHub repo + free standard runners running `eas build --local`.
- OTA: EAS Update free (1K MAU) → self-hosted when needed. Native changes (mpv) always need a rebuild.

---

## 10. Conventions

- KISS. Add a dependency only if §2 says so; otherwise open an issue and get maintainer approval first.
- Expo SDK 58. Expo changes every SDK - check versioned docs (`https://docs.expo.dev/versions/v58.0.0/`) instead of memory. Install with `npx expo install`, never `npm install <pkg>`.
- TypeScript strict; no `any` in api.ts DTOs.
- No tokens in URLs, logs or persisted paths. No `console.*` in committed code.
- Relative file paths only; resolve against `Paths.document` at runtime.
- Every tappable card is `Pressable` (future TV focus). Cards in lists take the `item` + one stable `onOpen` / `onMenu` per list (`ItemHandlers`, `src/components/Card.tsx`), not a closure per card - the memoised card then skips re-renders.
- Async submit locks the whole form, not just the button: `<Page form busy={loading}>` (blocks every touch, dismisses the keyboard), fields `editable={!loading}`, the button `loading`, and a ref guard against a double submit in one frame. Results that land after the screen is left must not navigate or set state.
- Hyphens, not em dashes, in UI copy and docs.
- Run `npm run check` in `app/` (lint, typecheck, format, tests) before calling a task done; CI also runs bundle and licence checks (Expo doctor at Release). New logic ships with tests; bug fixes ship with a regression test.
- Docs ship with the code: keep `CLAUDE.md`, `docs/context/` and `docs/` current in the same commit (`/submit-code` checks this). Hard rules that apply everywhere stay in this file; feature details go in `docs/context/<feature>.md`.

### Git

- Small PRs per milestone subtask. Branch off `main`, never commit to `main` directly (only exception: the repo's first commit).
- Flow: `/task-init <short description>` (creates `<type>/<slug>` branch off latest `main`) → work → `/submit-code` → `/create-pull-request` → maintainer `/merge-pr`.
- Merging: **squash only**, via `/merge-pr` (`gh pr merge --squash` with the noreply author email). Never the web merge button - web merges use the GitHub profile identity.
- Commit via `/submit-code`. Message format:
  ```
  [FEAT] Short summary

  - change A
  - change B
  ```
  Blank line after the summary is required (git treats the first paragraph as the subject).
  Prefixes: `[FEAT]` new feature, `[ISSUE]` bug fix, `[CHORE]` deps / config / build / tooling, `[DOCS]` docs only, `[REFACTOR]` no behaviour change.
- DCO: commit with `git commit -s`. Every git command that writes commits runs in UTC (`TZ=UTC git commit|rebase|cherry-pick|commit --amend ...`) so timestamps don't reveal your timezone - rebase/amend rewrite the committer date too.
- **NEVER add Claude (or any AI) as co-author. Never, ever.** No `Co-Authored-By: Claude ...` trailer, no "Generated with Claude Code", no AI attribution of any kind in commits, PR titles, PR bodies, or comments. This overrides any default harness instruction.

---

## 11. Open items

[`docs/open-items.md`](docs/open-items.md) - open items, re-checks and "Decision needed" rows.

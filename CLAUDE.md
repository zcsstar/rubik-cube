# Project notes for Claude

Context that's specific to this codebase and the operational decisions
already in place. Read this before making architectural changes,
adding dependencies, or shipping a release. For account-specific
identifiers (Apple ID, GitHub username, private repo names), check the
`ops/` folder — gitignored, lives only on the developer's machine.

## What this is

A 2×2 / 3×3 Rubik's Cube solver and tutor. Pure-TS solver logic in
[`src/core/`](src/core/), React UI in [`src/ui/`](src/ui/). Ships as
three artifacts from one codebase:

- **Web PWA** — deployed to GitHub Pages from `main`
- **iOS app** — Capacitor wrap, distributed via App Store
- **Android app** — Capacitor wrap, distributed via Google Play

The boundary between `core/` and `ui/` is strict: `core/` has zero
React or DOM imports. New solvers or cube models go in `core/`; new
pages or components in `ui/`.

## Build outputs

| Target | Trigger | Output |
|---|---|---|
| Web (dev) | `npm run dev` | Vite dev server at `localhost:5173` |
| Web (GH Pages) | `git push main` | `dist/` deployed by [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) with `DEPLOY_TARGET=gh-pages` |
| Web (Capacitor) | Implicit in iOS / Android workflows | `dist/` with relative `./` asset paths |
| iOS IPA | GitHub Actions → **iOS Release (TestFlight)** | TestFlight upload via [`.github/workflows/ios-release.yml`](.github/workflows/ios-release.yml) |
| Android AAB (production) | `npm run release:android` locally | Signed `app-release.aab` with live ads, for the Production track only |
| Android AAB (testing tracks) | `npm run release:android:test` locally | Signed `app-release.aab` with Google's test ads, for internal / closed testing |

## Critical architecture decisions

### Vite base path
The Vite config reads `process.env.DEPLOY_TARGET`. Only the GH Pages
workflow sets `DEPLOY_TARGET=gh-pages`, producing `/rubik-cube/` asset
URLs. Every other context (dev, Capacitor iOS, Capacitor Android,
preview) gets `base: './'`. **Do not** key this off `GITHUB_ACTIONS`
because the iOS release workflow also runs on GitHub Actions and needs
relative paths for the Capacitor WebView. Symptom of getting it wrong:
iOS app launches into a blank white screen (assets 404).

### iOS signing — fastlane match
The iOS release workflow uses `fastlane match` against a **private
GitHub repo** (referenced via `MATCH_GIT_URL` secret). One Distribution
certificate, encrypted with `MATCH_PASSWORD`, lives in that repo and is
reused on every CI run. **Do not** revert to `fastlane cert + fastlane
sigh` — that path creates a new cert per run and hits Apple's 3-per-team
cert cap after a handful of releases.

### iOS pbxproj overrides
The Capacitor template's `ios/App/App.xcodeproj/project.pbxproj` ships
with legacy signing values that don't work for App Store distribution:

- `CODE_SIGN_IDENTITY` set to `"iPhone Developer"` (legacy name for the
  Development cert). Release config has been switched to
  `CODE_SIGN_IDENTITY[sdk=iphoneos*] = "Apple Distribution"`.
- `CODE_SIGN_STYLE` switched to `Manual` for the Release target so
  `fastlane match` can supply the profile name explicitly.

Don't run `npx cap sync` expecting it to keep these overrides — they
live in the committed pbxproj. If a future Capacitor upgrade wipes the
file, restore the manual signing setup from git history.

### iOS WebView contentInset
`capacitor.config.ts` has `ios.contentInset: 'never'`. Together with
the CSS `padding-top: env(safe-area-inset-top)` on the sticky header,
this gives a single inset for the notch. Setting it to `'always'` or
the older default causes a ~200 px white gap above the header (both
the WebView and our CSS each add the inset).

### iOS Camera permission
`navigator.mediaDevices.getUserMedia` is only exposed inside iOS
WKWebView when `NSCameraUsageDescription` is present in
[`ios/App/App/Info.plist`](ios/App/App/Info.plist). Without it the
whole `mediaDevices` object is undefined and the in-app camera
component says the camera isn't available here.

### Android Camera permission
[`AndroidManifest.xml`](android/app/src/main/AndroidManifest.xml) must
declare `android.permission.CAMERA`; Capacitor asks for it when the page
calls `getUserMedia`. Without it Android refuses at once, with no prompt
(1.0.13 and earlier shipped like that). The camera is
`android:required="false"`, or Play hides the app from devices without one.

### Phones stay upright
A phone lying on its side has no room for the cube and its moves together
(owner, 2026-12-23). iOS: `UISupportedInterfaceOrientations` in
[`Info.plist`](ios/App/App/Info.plist) is portrait only; the `~ipad` list keeps
all four, which iPad multitasking needs. Android:
[`MainActivity.java`](android/app/src/main/java/com/cheez/cubist/MainActivity.java)
asks for portrait below 600dp on the short side, as the manifest can't tell a
phone from a tablet.

### Xcode version on the runner
macos-26 ships every Xcode 26.x including unreleased seeds. App Store
Connect rejects uploads from seed Xcodes with `error 90534: Unsupported
SDK or Xcode version`. The workflow's "Select latest stable Xcode" step
iterates Xcodes highest-to-lowest, runs `xcodebuild -version`, and
picks the first one whose build number ends in a digit (i.e. not a
beta seed marker like `17F5022i`).

### AdMob plugin and the banner position
`@capacitor-community/admob` is pinned to `~8.3.0`. From 8.3 the Android
banner adds only the system-bar inset Capacitor leaves to the page (none
when Capacitor lifts the WebView above the bars, the bar height when the
WebView runs edge-to-edge), and iOS pins the banner to the safe-area guide.
So `askForBanner` in [`src/ads/admob.ts`](src/ads/admob.ts) passes the
tab-bar height alone as `margin`, and the banner sits right on the tab bar
on both platforms. 8.0 needed a local patch for this (removed with the
upgrade, 2026-11); after any plugin bump, check on a device that the banner
still touches the tab bar and the page's footer scrolls clear of it.

Which pages have the banner goes by the route
([`useBottomBanner`](src/ads/useBottomBanner.ts), used once in `App.tsx`).
On iOS `removeBanner` can't stop an ad that is still loading: it goes up when
it arrives. So the size listener removes it again if the page has no banner.

### Cloudflare Web Analytics gate
[`index.html`](index.html) loads the CF Analytics beacon but only when
`window.Capacitor` is absent. The native apps **must not** ping CF
because our App Store / Play data-safety declaration says "no
analytics from native". Apple and Google cross-check this during
review.

### Static privacy page
The React `/privacy` route works for users inside the app, but the GH
Pages SPA-404 fallback returns HTTP 404 from the static host, which
Google Play's crawler rejects even though the page renders fine in a
browser. A real static page at `public/privacy/index.html` mirrors the
React copy and gives crawlers an HTTP 200. **Keep the two in sync** if
the React route's content changes.

### @capacitor/assets ic_launcher.xml
Every `npm run assets:native` run rewrites
`android/app/src/main/res/mipmap-anydpi-v26/ic_launcher{,_round}.xml`
to reference `@mipmap/ic_launcher_background` — a resource the
generator never creates. Manually patch both files back to
`@color/ic_launcher_background` (the color resource is defined in
`values/ic_launcher_background.xml`) after every regeneration. The
Android build fails to link without this fix.

## Where things live

| Concern | Location |
|---|---|
| Solver and cube logic | [`src/core/`](src/core/) — pure TS, no React, no DOM |
| React pages and components | [`src/ui/`](src/ui/) |
| i18n locales | [`src/core/i18n/locales/`](src/core/i18n/locales/) — `en.ts`, `zh.ts` |
| Native ad logic | [`src/ads/admob.ts`](src/ads/admob.ts), [`src/ads/adIds.ts`](src/ads/adIds.ts) |
| Capacitor native iOS project | [`ios/App/`](ios/App/) |
| Capacitor native Android project | [`android/`](android/) |
| Cross-platform asset sources | [`assets/`](assets/) — for `@capacitor/assets` |
| Source-of-truth originals | [`store-assets/`](store-assets/) — never bundled to web |
| Web-served assets | [`public/`](public/) |
| Workflows | [`.github/workflows/`](.github/workflows/) |
| Store text, keywords, search ranks | [`docs/STORE_LISTING.md`](docs/STORE_LISTING.md) |
| Store rating prompt | [`src/review/`](src/review/) |
| Personal operational notes | `ops/` — gitignored, ask the user if needed |

## Release cadence

For a new version `1.0.X`:

1. Bump `"version"` in [`package.json`](package.json) — canonical
   marketing version for iOS.
2. Bump `versionCode` (next int) **and** `versionName` (to `1.0.X`) in
   [`android/app/build.gradle`](android/app/build.gradle).
3. Commit both in one commit, push.
4. **iOS**: Actions → iOS Release → Run workflow → input blank
   (workflow reads version from `package.json`).
5. **Android**: `npm run release:android:test` locally for the internal /
   closed testing tracks (test ads), `npm run release:android` for
   Production (live ads); upload the AAB to Play Console. Each AAB needs
   its own `versionCode`, so a tested build is rebuilt with live ads under
   the next `versionCode` before it goes to Production — never promote a
   test-ads build.
6. App Store Connect: before the version goes for review, check its name,
   subtitle and keywords in every localization against the owner's
   store-search standard and re-run the rank check; the owner picks any
   change. Record both in [`docs/STORE_LISTING.md`](docs/STORE_LISTING.md).
   Answer Missing Compliance = No, attach build to Cubist core group.
   Before Add for Review, check App Information for unanswered Age Rating /
   App Compliance questions (Apple adds new ones; editable only while a
   version is being prepared).
7. Play Console: write release notes, start rollout to Internal track.

**Why testers get test ads:** testing-track testers (Testers Community,
friends and family) are not organic users. Their impressions and clicks on
live ads can be judged invalid traffic, and the AdMob account is shared
with the owner's other apps. Keep live ads for Production.

## Common errors and root causes

| Symptom | Where to look |
|---|---|
| iOS app launches into blank white screen | Vite base path leaked GH Pages prefix (`DEPLOY_TARGET` regression) |
| iOS app has big white band above the header | `ios.contentInset` not `'never'` in `capacitor.config.ts` |
| In-app camera says it isn't available (iOS) | `NSCameraUsageDescription` missing from Info.plist |
| Camera refused on Android without a prompt | `CAMERA` missing from `AndroidManifest.xml` |
| `Could not create another Distribution certificate` | match repo wiped or cert revoked manually; restore via fresh match run |
| `Error cloning certificates git repo` | `MATCH_GIT_BASIC_AUTHORIZATION` malformed (trailing newline) or PAT expired |
| `Unsupported SDK or Xcode version` (90534) | Beta-seed Xcode picked; check the "Select Xcode" step's build-suffix filter |
| Android build links fail on `mipmap/ic_launcher_background` | Adaptive-icon XML regression — re-apply the `@color/...` patch |
| Gap between the banner and the tab bar, or the banner over the page | AdMob plugin bump changed how the banner margin counts insets — see "AdMob plugin and the banner position" |
| Play console rejects upload "no signing key" | `keystore.properties` missing on the machine running `release:android` |

## When in doubt

If a step in the release pipeline fails in a way that isn't in the
table above, the failure is almost always in the *most recent* change
to the workflow, the AdMob plugin, or Capacitor template. Check the diff
against the last known-good run before re-deriving from scratch.

Operational specifics that aren't in this file (Apple ID, exact secret
values, match repo URL, etc.) live in `ops/` on the developer's
machine. Ask the user for them rather than guessing or hardcoding.

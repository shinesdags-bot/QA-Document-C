# QA Document Control — native apps (Capacitor wrapper)

Thin Capacitor 6 shell that loads the live site https://shinesdags-bot.github.io/QA-Document-C/.
App id `io.github.shinesdagsbot.qadoc`, version 1.0. Navigation allowed: shinesdags-bot.github.io and *.supabase.co (everything else opens in the system browser).
Offline: `www/offline.html` (branded, auto-retries). Native helpers live in the site's `/native-bridge.js` (no-op in browsers): downloads → share sheet ("Save to Files"/Drive/open in…), PDFs open in the system viewer, Android "Take photo" option on file inputs, navy status bar.

## Build
`.github/workflows/native.yml` runs on push to `native/**` or manually (inputs: `only` = android|ios|both, `mac` = runner label; use `macos-15` if `macos-latest` sits queued).
- Android → release `qa-android-N` with an **unsigned** APK. Sign it outside CI with the QA keystore (alias `qadoc`; not in this repo — password in the Hark vault), then attach the signed APK via the `release-assets` branch (its workflow uploads `QA-Document-Control.apk` to the tag in `TAG`).
- iOS → release `qa-ios-N` with an **unsigned** IPA for SideStore/AltStore/Sideloadly (free Apple ID, re-sign every 7 days).

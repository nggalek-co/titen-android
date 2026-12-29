# Titen Mobile

A local meeting studio for Android ARM64 and mobile web. The Expo SDK 58 app uses TypeScript, NativeWind, and [React Native Reusables](https://reactnativereusables.com/). Button and Text are adapted from [registry NativeWind](https://github.com/founded-labs/react-native-reusables/tree/7df9e76c65c6f866a0865aa2697635c162d3484f/packages/registry/src/nativewind/components/ui) with local import adjustments. The license is in ui/LICENSE.

## Expo Go

Use Expo Go SDK 58 and run `pnpm go`. Your phone and computer must be reachable on the same local network. Run `pnpm dev` to open the web app and provide an Expo Go QR code. The app uses expo-audio to capture PCM and expo-secure-store for the Android device token. Rebuild native SDK 54 projects for SDK 58.

## Web

Use Node 24 and pnpm 12.29.0. Run these commands from the project directory.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Use localhost or HTTPS for microphone access. Build the static site and run the Chrome and Python 3 tests with:

```sh
pnpm build
pnpm test
```

The web build is written to dist. Metro forwards Titen API requests during development. For static hosting, route the /api paths listed in metro.config.js to https://titen.nggalek.co through an HTTPS reverse proxy on the same origin. Preserve authorization headers and avoid logging tokens or signed URLs.

Node tests use a synthetic clock. Playwright tests use a synthetic microphone and mocked Titen and Soniox responses. They do not use account credits or measure transcription accuracy.

## Install the APK on an ARM64 Android phone

1. Sign in to GitHub and open [Android APK](https://github.com/nggalek-co/titen-android/actions/workflows/android-apk.yml).
2. Choose a successful build from main. Download Titen-…-arm64 from Artifacts and extract the ZIP.
3. Open the APK on your phone and tap Install. If prompted, allow installs from the app opening the APK. You can turn that permission off after installation.
4. Open Titen, tap Sign in with browser, match the device code, and approve it. Return to Titen to open the studio.

The APK runs without Expo Go or Metro. Install newer builds signed with the same key to update. Android may reject an update signed differently from an older debug build. Save important recordings and transcripts before uninstalling the old app, since uninstalling deletes local data.

The workflow runs when code is pushed to main or when you select Run workflow on main. Artifacts are kept for 30 days. The build number sets versionCode. Signing uses the GitHub Actions secrets TITEN_KEYSTORE_BASE64 and TITEN_KEYSTORE_PASSWORD. Keep the same signing key for updates.

## Android dan TinyDroid

Use JDK 21, Android SDK 37.0, ANDROID_HOME, and adb. Run `pnpm dev:android` to select a device and install a development build with expo-dev-client. After installation, run `pnpm dev:metro` to start Metro without rebuilding. Rebuild when a native module changes.

Run [TinyDroid](https://github.com/zhinea/tinydroid) on Linux x86-64. On Apple Silicon Macs, use an amd64 Linux machine such as OrbStack. If /dev uses tmpfs, follow TinyDroid instructions to mount the host devtmpfs /dev/full device so its single-device lock works. Check TinyDroid licensing for business use.

```sh
./tinydroid --serve 8080 --adb --no-stats --size 390x844 --dpi 160
```

Open http://localhost:8080, then run these commands from the project in another terminal.

```sh
adb devices
ANDROID_SERIAL=emulator-5554 pnpm tinydroid
```

Choose the TinyDroid serial shown by adb devices. The script checks the device model before installing the local APK. The release build uses Expo’s default debug key for local testing. Do not distribute it as a production APK.

## Workflow and limitations

- In Settings, test the microphone and play the sample. Temporary samples are excluded from history.
- Sign in through a browser, approve the device code, then return to Titen. Web tokens stay in this tab’s sessionStorage. Signing out revokes the device session and removes the local token.
- Starting or resuming requires an account, microphone access, and at least 10 minutes of credit. A saved token allows local recording when the server is unreachable. A 401 or 403 while checking credit requires signing in again.
- Transcription mode sends audio to Soniox and final text to Titen. Account language preferences take priority. Audio-only mode stores WAV files on the device.
- Renewed sessions keep the same meeting ID and use the server-provided duration. If a Soniox v6 connection drops, Titen tries to resume for 10 seconds. If that fails, unconfirmed audio enters the recovery queue. The backend requires a Google Drive connection for audio uploads. Recovery requires the original device token.
- Keep the app open in the foreground. Screen locking, process termination, and phone calls can interrupt the microphone. Each completed or paused minute is saved as 16 kHz mono WAV, about 576 MB for five hours. An unfinished chunk can be lost if the app is force-closed. Keep enough free storage.
- Device history remains available after signing out. Deleting a local meeting also deletes its unsynced chunks. System audio recording is not supported.

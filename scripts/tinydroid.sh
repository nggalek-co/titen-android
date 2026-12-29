#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
serial=${ANDROID_SERIAL:-emulator-5554}
model=$(adb -s "$serial" shell getprop ro.product.model | tr -d '\r')
if [ "$model" != Tinydroid ]; then
  echo "Expected Tinydroid on $serial, found $model" >&2
  exit 1
fi
if [ ! -x android/gradlew ]; then
  ./node_modules/.bin/expo prebuild --platform android --no-install
fi
(cd android && NODE_ENV=production ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a)
adb -s "$serial" install -r android/app/build/outputs/apk/release/app-release.apk
adb -s "$serial" shell am start -n co.nggalek.titen/.MainActivity

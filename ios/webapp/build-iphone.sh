#!/bin/bash
# Builds the iPhone app on a Mac without any Apple account and packs it as an unsigned .ipa, which can be sent to someone
# who signs it with their own Apple ID while installing it (see BUILD.md). Usage: bash ios/webapp/build-iphone.sh
set -euo pipefail
cd "$(dirname "$0")"

[ "$(uname)" = "Darwin" ] || { echo "This needs a Mac."; exit 1; }
xcodebuild -version || { echo "Install Xcode 16 or later from the App Store and open it once."; exit 1; }
command -v xcodegen >/dev/null || { echo "Install XcodeGen first: brew install xcodegen"; exit 1; }

xcodegen generate
rm -rf build
xcodebuild -project BatteryFitness.xcodeproj -scheme BatteryFitness -configuration Release \
  -destination 'generic/platform=iOS' -derivedDataPath build/derived \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" build

APP="build/derived/Build/Products/Release-iphoneos/BatteryFitness.app"
for f in index.html models/pose_landmarker_full.task vendor/mediapipe/vision_bundle.mjs; do
  [ -f "$APP/www/$f" ] || { echo "The app is missing www/$f"; exit 1; }
done
mkdir -p build/Payload
cp -R "$APP" build/Payload/
(cd build && zip -qry BatteryFitness-unsigned.ipa Payload)
echo "Done: ios/webapp/build/BatteryFitness-unsigned.ipa ($(du -h build/BatteryFitness-unsigned.ipa | cut -f1))"

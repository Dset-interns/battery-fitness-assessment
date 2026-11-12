#!/bin/sh
# Copies the web app into the app bundle as www/, so there is one copy of it in the repository (ios/iphone-pwa).
# Run by Xcode before each build; see ios/webapp/BUILD.md.
set -eu

SRC="${SRCROOT}/../iphone-pwa"
DEST="${TARGET_BUILD_DIR}/${UNLOCALIZED_RESOURCES_FOLDER_PATH}/www"

if [ ! -f "${SRC}/vendor/mediapipe/pose_landmarker_full.task" ]; then
  echo "error: The pose-AI files are missing. Run: python3 ios/iphone-pwa/fetch_vendor.py" >&2
  exit 1
fi

mkdir -p "${DEST}"
rsync -a --delete \
  --include='index.html' --include='a4_marker.html' --include='manifest.json' --include='sai-logo.png' --include='dset_logo.png' \
  --include='vendor/' --include='vendor/**' \
  --exclude='*' \
  "${SRC}/" "${DEST}/"

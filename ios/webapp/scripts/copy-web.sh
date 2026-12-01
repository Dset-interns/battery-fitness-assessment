#!/bin/sh
# Copies the web app into the app bundle as www/, so there is one copy of it in the repository (ios/iphone-pwa).
# Run by Xcode before each build; see ios/webapp/BUILD.md.
set -eu

SRC="${SRCROOT}/../iphone-pwa"
DEST="${TARGET_BUILD_DIR}/${UNLOCALIZED_RESOURCES_FOLDER_PATH}/www"

if [ ! -f "${SRC}/models/pose_landmarker_full.task" ]; then
  echo "error: The pose-AI model files are missing from ios/iphone-pwa/models. They are committed: restore them with git." >&2
  exit 1
fi

mkdir -p "${DEST}"
rsync -a --delete \
  --include='index.html' --include='a4_marker.html' --include='manifest.json' --include='sai-logo.png' --include='dset_logo.png' \
  --include='vendor/' --include='vendor/**' --include='models/' --include='models/**' --include='src/' --include='src/**' \
  --exclude='*' \
  "${SRC}/" "${DEST}/"

#!/bin/sh
# Copies the web app into the app bundle as www/, so there is one copy of it in the repository (web).
# Run by Xcode before each build; see ios/webapp/BUILD.md.
set -eu

SRC="${SRCROOT}/../../web"
DEST="${TARGET_BUILD_DIR}/${UNLOCALIZED_RESOURCES_FOLDER_PATH}/www"

if [ ! -f "${SRC}/models/pose_landmarker_full.task" ]; then
  echo "error: The pose-AI model files are missing from web/models. They are committed: restore them with git." >&2
  exit 1
fi

mkdir -p "${DEST}"
rsync -a --delete \
  --include='index.html' --include='a4_marker.html' --include='manifest.json' --include='sai-logo.png' --include='sai-logo-white.svg' --include='home-light.png' --include='vertical-jump.webp' --include='phone-stand.webp' --include='phone-stand-back.webp' --include='height-film.webp' --include='reach-film.webp' --include='phone-stand-reach.webp' --include='broad-film.webp' --include='phone-stand-flat.webp' --include='throw-film.webp' --include='throw-ball.webp' --include='phone-stand-throw.webp' --include='dset_logo.png' \
  --include='vendor/' --include='vendor/**' --include='models/' --include='models/**' --include='src/' --include='src/**' --include='styles/' --include='styles/**' \
  --exclude='*' \
  "${SRC}/" "${DEST}/"

#!/usr/bin/env bash
# Prints the SHA-256 fingerprint of the release certificate, for app/release-cert.sha256.
#
#   export BFA_KEYSTORE_FILE=... BFA_KEY_ALIAS=... BFA_KEYSTORE_PASSWORD=...
#   tools/release/print_cert_fingerprint.sh > app/release-cert.sha256
#
# The fingerprint is public. The password is read by keytool from the environment and is never printed or put on a command line.
set -euo pipefail
: "${BFA_KEYSTORE_FILE:?set BFA_KEYSTORE_FILE}" "${BFA_KEY_ALIAS:?set BFA_KEY_ALIAS}" "${BFA_KEYSTORE_PASSWORD:?set BFA_KEYSTORE_PASSWORD}"
keytool -list -v -keystore "$BFA_KEYSTORE_FILE" -alias "$BFA_KEY_ALIAS" -storepass:env BFA_KEYSTORE_PASSWORD 2>/dev/null \
  | awk -F'SHA256: ' '/SHA256:/ {print $2; exit}' | tr -d ' \r'

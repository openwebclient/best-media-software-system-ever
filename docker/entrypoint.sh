#!/bin/sh
set -eu

SERVER_URL="${JELLYFIN_PUBLIC_URL:-/jellyfin}"
UI_MODE="${OPENCLIENT_UI_MODE:-web}"
if [ "$UI_MODE" != "tv" ]; then
  UI_MODE="web"
fi
ESCAPED_URL=$(printf '%s' "$SERVER_URL" | sed 's/\\/\\\\/g; s/"/\\"/g')

cat <<EOF > /usr/share/nginx/html/openclient-config.js
window.__OPENCLIENT_CONFIG__ = Object.assign({}, window.__OPENCLIENT_CONFIG__ || {}, {
  backendMode: "jellyfin-live",
  serverUrl: "${ESCAPED_URL}",
  uiMode: "${UI_MODE}"
});
EOF

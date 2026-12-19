#!/bin/sh
set -e

OPTIONS_FILE=/data/options.json

if [ -f "$OPTIONS_FILE" ]; then
  APP_SECRET=$(jq -r '.app_secret // empty' "$OPTIONS_FILE")
  DASHBOARD_PASSWORD=$(jq -r '.dashboard_password // empty' "$OPTIONS_FILE")
  UPLOAD_CODE=$(jq -r '.upload_code // empty' "$OPTIONS_FILE")
  PEXELS_API_KEY=$(jq -r '.pexels_api_key // empty' "$OPTIONS_FILE")
  IMMICH_URL=$(jq -r '.immich_url // empty' "$OPTIONS_FILE")
  IMMICH_API_KEY=$(jq -r '.immich_api_key // empty' "$OPTIONS_FILE")
  MUSIC_ASSISTANT_URL=$(jq -r '.music_assistant_url // empty' "$OPTIONS_FILE")
  MUSIC_ASSISTANT_TOKEN=$(jq -r '.music_assistant_token // empty' "$OPTIONS_FILE")
  DEFAULT_LANGUAGE=$(jq -r '.default_language // "en"' "$OPTIONS_FILE")
else
  APP_SECRET=""
  DASHBOARD_PASSWORD=""
  UPLOAD_CODE=""
  PEXELS_API_KEY=""
  IMMICH_URL=""
  IMMICH_API_KEY=""
  MUSIC_ASSISTANT_URL=""
  MUSIC_ASSISTANT_TOKEN=""
  DEFAULT_LANGUAGE="en"
fi

SECRET_FILE=/data/app_secret
if [ -z "$APP_SECRET" ] || [ "$APP_SECRET" = "null" ]; then
  if [ -f "$SECRET_FILE" ]; then
    APP_SECRET=$(cat "$SECRET_FILE")
  else
    APP_SECRET=$(openssl rand -hex 32)
    echo "$APP_SECRET" > "$SECRET_FILE"
    chmod 600 "$SECRET_FILE"
  fi
fi

export APP_SECRET
if [ -z "$DASHBOARD_PASSWORD" ] || [ "$DASHBOARD_PASSWORD" = "null" ]; then
  # Nessuna password richiesta: l'accesso passa da Home Assistant (Ingress).
  # Se non e' impostata, ne genero una interna casuale (non serve digitarla).
  if [ -f /data/internal_password ]; then
    DASHBOARD_PASSWORD=$(cat /data/internal_password)
  else
    DASHBOARD_PASSWORD=$(openssl rand -hex 16)
    echo "$DASHBOARD_PASSWORD" > /data/internal_password
    chmod 600 /data/internal_password
  fi
fi
export DASHBOARD_PASSWORD
# Reject short, placeholder, and repetitive secrets before Next, nginx, or the ingress proxy start.
node /app/src/lib/check-secrets.mjs
export INGRESS_AUTH_SECRET="$(openssl rand -hex 32)"
export HA_ADDON="1"
export DATABASE_URL="${DATABASE_URL:-file:/data/app.db}"
export UPLOAD_DIR="${UPLOAD_DIR:-/data/uploads}"
export NEXT_PUBLIC_DEFAULT_LANGUAGE="$DEFAULT_LANGUAGE"
if [ -n "$UPLOAD_CODE" ] && [ "$UPLOAD_CODE" != "null" ]; then
  export UPLOAD_CODE
fi
if [ -n "$PEXELS_API_KEY" ] && [ "$PEXELS_API_KEY" != "null" ]; then
  export PEXELS_API_KEY
fi
if [ -n "$IMMICH_URL" ] && [ "$IMMICH_URL" != "null" ]; then
  export IMMICH_URL
fi
if [ -n "$IMMICH_API_KEY" ] && [ "$IMMICH_API_KEY" != "null" ]; then
  export IMMICH_API_KEY
fi
if [ -n "$MUSIC_ASSISTANT_URL" ] && [ "$MUSIC_ASSISTANT_URL" != "null" ]; then
  export MUSIC_ASSISTANT_URL
fi
if [ -n "$MUSIC_ASSISTANT_TOKEN" ] && [ "$MUSIC_ASSISTANT_TOKEN" != "null" ]; then
  export MUSIC_ASSISTANT_TOKEN
fi

if [ -n "${SUPERVISOR_TOKEN:-}" ]; then
  export HA_SUPERVISOR_TOKEN="$SUPERVISOR_TOKEN"
fi

mkdir -p /data/uploads /run/nginx

# Foto e video del salvaschermo: cartella "media/screensaver" di Home Assistant (serve "media:rw" tra i "map").
# Se la cartella media non c'e', uso /data/screensaver (resta salvata). In entrambi i casi l'app (uid 1001) deve poterci scrivere.
if [ -d /media ]; then
  SCREENSAVER_DIR=/media/screensaver
else
  SCREENSAVER_DIR=/data/screensaver
fi
mkdir -p "$SCREENSAVER_DIR" 2>/dev/null || true
chown -R 1001:1001 "$SCREENSAVER_DIR" 2>/dev/null || true
export SCREENSAVER_PHOTO_DIR="$SCREENSAVER_DIR"
echo "[addon] Cartella salvaschermo: $SCREENSAVER_DIR"

# Card per le Plance di Home Assistant: la copio nella cartella www di Home Assistant.
# Serve "homeassistant_config:rw" tra i "map" del config.yaml. Lo stato resta in /data/ha-card.json.
CARD_SRC=/app/public/ha/dashboard-mag-card.js
CARD_STATE=no_mount
for base in /config /homeassistant; do
  if [ -d "$base" ] && { [ -f "$base/configuration.yaml" ] || [ -d "$base/.storage" ]; }; then
    if [ -f "$CARD_SRC" ] && [ -w "$base" ]; then
      CARD_STATE=ok
      if [ ! -d "$base/www" ]; then
        mkdir -p "$base/www" && CARD_STATE=restart || CARD_STATE=no_mount
      fi
      if [ "$CARD_STATE" != "no_mount" ]; then
        if cp "$CARD_SRC" "$base/www/dashboard-mag-card.js" 2>/dev/null; then
          chmod 644 "$base/www/dashboard-mag-card.js" 2>/dev/null || true
        else
          CARD_STATE=no_mount
        fi
      fi
    fi
    break
  fi
done
echo "{\"state\":\"$CARD_STATE\"}" > /data/ha-card.json
echo "[addon] Card Plance: $CARD_STATE"

if [ -d /data ]; then
  chown -R 1001:1001 /data 2>/dev/null || true
fi

# Next.js internal; ingress-proxy on :8099; nginx on :3000 (direct)
export HOSTNAME="127.0.0.1"
export PORT=3001

echo "[addon] Starting Dashboard MAG ${APP_VERSION:-unknown}"
echo "[addon] Next.js :3001 — ingress-proxy :8099 — nginx :3000"

rm -f /etc/nginx/http.d/default.conf
# Ingress is handled by Node (no nginx sub_filter on 8099)
rm -f /etc/nginx/http.d/ingress.conf

/app/docker-entrypoint.sh sh -c "npx prisma migrate deploy && node server.js" &
APP_PID=$!

i=0
until wget -q -O /dev/null "http://127.0.0.1:3001/__ha_ingress__" 2>/dev/null; do
  i=$((i + 1))
  if [ "$i" -gt 90 ]; then
    echo "[addon] Next.js did not become ready in time" >&2
    kill "$APP_PID" 2>/dev/null || true
    exit 1
  fi
  if ! kill -0 "$APP_PID" 2>/dev/null; then
    echo "[addon] Next.js process exited unexpectedly" >&2
    exit 1
  fi
  sleep 1
done

echo "[addon] Next.js is ready; starting ingress-proxy + nginx"

node /ingress-proxy.js &
PROXY_PID=$!

nginx -c /etc/nginx/nginx.conf -g "daemon off;" &
NGINX_PID=$!

shutdown() {
  kill "$APP_PID" "$PROXY_PID" "$NGINX_PID" 2>/dev/null || true
  wait "$APP_PID" "$PROXY_PID" "$NGINX_PID" 2>/dev/null || true
}
trap 'shutdown; exit 0' TERM INT

while kill -0 "$APP_PID" 2>/dev/null && kill -0 "$PROXY_PID" 2>/dev/null && kill -0 "$NGINX_PID" 2>/dev/null; do
  sleep 2
done

echo "[addon] A process exited; shutting down" >&2
shutdown
exit 1

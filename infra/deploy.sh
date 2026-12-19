#!/usr/bin/env bash
# Zero-downtime deploy of backend + frontend on the VPS (run by CI after
# `git reset --hard`; can also be run by hand from the repo root).
#
# For each service whose image changed:
#   1. start <svc>_standby from the NEW image on a spare port, wait healthy
#      (the backend standby applies pending migrations here);
#   2. replace the main container — while it restarts, nginx sends traffic
#      to the standby (`backup` upstream servers in nginx.docker.conf);
#   3. wait for the main container to be healthy, then remove the standby.
# If a standby never gets healthy, the running release is left untouched and
# the deploy fails — a broken build can't take the site down.
#
# Requirement this relies on: migrations must stay backward compatible
# (add columns/tables; drop or rename only in a later release), because the
# old release keeps serving for a minute after the new one has migrated.
set -euo pipefail
cd "$(dirname "$0")/.."

wait_http() { # url name
  for _ in $(seq 1 60); do
    # -s without -S: the expected "connection refused" while it boots stays quiet.
    curl -fs -o /dev/null --max-time 3 "$1" && { echo "  ✅ $2 healthy"; return 0; }
    sleep 3
  done
  echo "  ❌ $2 not healthy after 3 min"; return 1
}

roll() { # service main-port standby-port health-path
  local svc=$1 main=$2 standby=$3 path=$4
  local running new
  running=$(docker inspect -f '{{.Image}}' "look-immo-$svc" 2>/dev/null || echo none)
  new=$(docker image inspect -f '{{.Id}}' "look-immotn-$svc:latest")
  if [ "$running" = "$new" ]; then
    echo "⏭️  $svc: image unchanged, nothing to do"; return 0
  fi

  echo "🟡 $svc: starting standby on :$standby"
  docker compose --profile standby up -d --no-deps --force-recreate "${svc}_standby"
  if ! wait_http "http://127.0.0.1:$standby$path" "$svc standby"; then
    docker compose --profile standby logs --tail=50 "${svc}_standby" || true
    docker compose --profile standby rm -sf "${svc}_standby" || true
    echo "❌ Deploy aborted; the running $svc was not touched."; exit 1
  fi

  echo "♻️  $svc: replacing main container (standby is serving)"
  docker compose up -d --no-deps "$svc"
  if ! wait_http "http://127.0.0.1:$main$path" "$svc"; then
    docker compose logs --tail=50 "$svc" || true
    echo "❌ New $svc unhealthy — standby left running on :$standby so the site stays up."; exit 1
  fi

  docker compose --profile standby rm -sf "${svc}_standby"
  echo "✅ $svc deployed"
}

echo "🔨 Building images..."
docker compose build --pull backend frontend

roll backend 5000 5001 /health
roll frontend 8080 8081 /

# Each build leaves the previous image untagged ("dangling"); only those
# are removed — images used by running containers are kept.
docker image prune -f >/dev/null
echo "✅ Deployment finished"

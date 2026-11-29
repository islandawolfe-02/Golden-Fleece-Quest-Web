#!/usr/bin/env bash
# Usage: bash tests/e2e/composed-up.sh start | stop <workspace> | check-ports
# Starts the backend processes from ../Golden-Fleece-Quest-Services (already built, never edited) on a NEW
# temp workspace: session-store, the supplied Node hint server, game-api. Prints the workspace and the api URL.
# It does not build (building would write into the services repo) and it never kills a process it did not
# start: `stop` only signals the pids it recorded in the workspace.
# Ports default to the services repo's 5055-5058; PORT_API, PORT_HINT (Node model), PORT_STORE, PORT_HINT_SERVICE override them (used by the self-test).
set -u
cd "$(dirname "$0")/../.." || exit 2
services_repo="$(cd .. && pwd)/Golden-Fleece-Quest-Services"
api_port="${PORT_API:-5055}"
hint_port="${PORT_HINT:-5056}"
store_port="${PORT_STORE:-5057}"
# The C# hint service (backend step 12): game-api asks it, and it asks the Node model on hint_port.
hint_service_port="${PORT_HINT_SERVICE:-5058}"
health_wait_seconds=90 # same wait as the services repo's run-local.sh

# True when something already accepts connections on the port.
port_is_busy() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

check_ports() {
  local port busy=0
  for port in "$api_port" "$hint_port" "$store_port" "$hint_service_port"; do
    if port_is_busy "$port"; then
      echo "Port $port is already in use (another test run may be using it). Not starting; stop that process yourself."
      busy=1
    fi
  done
  return "$busy"
}

wait_for_health() {
  local name="$1" port="$2" log="$3" second
  for second in $(seq 1 "$health_wait_seconds"); do
    if curl -fs "http://127.0.0.1:$port/health" >/dev/null; then return 0; fi
    sleep 1
  done
  echo "The $name did not answer /health within $health_wait_seconds seconds. Its log:"
  cat "$log"
  return 1
}

start_backend() {
  local store_dll="$services_repo/src/SessionStore/bin/Release/net10.0/SessionStore.dll"
  local api_dll="$services_repo/src/GameApi/bin/Release/net10.0/GameApi.dll"
  # Backend step 17 renamed hint-server to model; the old folder name is still accepted for an older checkout.
  local hint_server="$services_repo/model/server.mjs"
  if [ ! -f "$hint_server" ]; then hint_server="$services_repo/hint-server/server.mjs"; fi
  local hint_service_dll="$services_repo/src/Hint/bin/Release/net10.0/Hint.dll"
  local file
  for file in "$store_dll" "$api_dll" "$hint_server" "$hint_service_dll"; do
    if [ ! -f "$file" ]; then echo "Missing $file. Build the services repo first (its scripts/run-local.sh builds it)."; return 1; fi
  done
  check_ports || return 1

  local work
  work=$(mktemp -d)
  echo "workspace: $work"
  GAME_DB="$work/game.db" dotnet "$store_dll" --migrate >"$work/migrate.log" 2>&1 || { cat "$work/migrate.log"; return 1; }
  GAME_DB="$work/game.db" TRAINING_FAILURES=1 LAB_ENV=local \
    dotnet "$store_dll" --urls "http://127.0.0.1:$store_port" >"$work/store.log" 2>&1 &
  echo $! >>"$work/pids"
  HINT_PORT="$hint_port" HINT_MODE="${HINT_MODE:-success}" node "$hint_server" >"$work/hint.log" 2>&1 &
  echo $! >>"$work/pids"
  MODEL_URL="http://127.0.0.1:$hint_port" LAB_ENV=local \
    dotnet "$hint_service_dll" --urls "http://127.0.0.1:$hint_service_port" >"$work/hint-service.log" 2>&1 &
  echo $! >>"$work/pids"
  SESSION_STORE_URL="http://127.0.0.1:$store_port" HINT_URL="http://127.0.0.1:$hint_service_port" TRAINING_FAILURES=1 LAB_ENV=local \
    dotnet "$api_dll" --urls "http://127.0.0.1:$api_port" >"$work/api.log" 2>&1 &
  echo $! >>"$work/pids"

  if wait_for_health "session-store" "$store_port" "$work/store.log" && wait_for_health "hint service" "$hint_service_port" "$work/hint-service.log" && wait_for_health "game-api" "$api_port" "$work/api.log"; then
    echo "api: http://127.0.0.1:$api_port"
    echo "stop with: bash tests/e2e/composed-up.sh stop $work"
    return 0
  fi
  stop_backend "$work"
  return 1
}

# Signals only the pids written by start_backend. The workspace and its logs stay (evidence is never deleted).
stop_backend() {
  local work="$1" pid
  if [ ! -f "$work/pids" ]; then echo "No pids file in $work; nothing to stop."; return 1; fi
  while read -r pid; do kill "$pid" 2>/dev/null; done <"$work/pids"
  mv "$work/pids" "$work/pids.stopped"
  echo "stopped; logs kept in $work"
}

case "${1:-}" in
  start) start_backend ;;
  stop) stop_backend "${2:?usage: stop <workspace>}" ;;
  check-ports) check_ports && echo "ports $api_port $hint_port $store_port $hint_service_port are free" ;;
  *) echo "usage: bash tests/e2e/composed-up.sh start | stop <workspace> | check-ports"; exit 2 ;;
esac

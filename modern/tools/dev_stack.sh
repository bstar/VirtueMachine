#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${VM_DEV_ENV_FILE:-$ROOT_DIR/.env.local}"

if [[ -f "$ENV_FILE" ]]; then
  # shellcheck source=/dev/null
  set -a
  source "$ENV_FILE"
  set +a
fi

DEV_WEB_BIND="${DEV_WEB_BIND:-0.0.0.0}"
DEV_WEB_PORT="${DEV_WEB_PORT:-8080}"
DEV_WEB_SERVER="${DEV_WEB_SERVER:-vite}"
BUN_TMPDIR="${BUN_TMPDIR:-$ROOT_DIR/.tmp-bun}"
VM_NET_HOST="${VM_NET_HOST:-127.0.0.1}"
VM_NET_PORT="${VM_NET_PORT:-8081}"
VM_NET_DATA_DIR="${VM_NET_DATA_DIR:-$ROOT_DIR/modern/net/data}"
VM_NET_RUNTIME_DIR="${VM_NET_RUNTIME_DIR:-}"
VM_NET_OBJECT_BASELINE_DIR="${VM_NET_OBJECT_BASELINE_DIR:-$ROOT_DIR/modern/assets/pristine/savegame}"
VM_SIM_CORE_INTERACT_BIN="${VM_SIM_CORE_INTERACT_BIN:-$ROOT_DIR/build/modern/sim-core/sim_core_world_interact_bridge}"
VM_SIM_CORE_INTERACT_REQUIRED="${VM_SIM_CORE_INTERACT_REQUIRED:-on}"
VM_EMAIL_MODE="${VM_EMAIL_MODE:-resend}"
VM_EMAIL_FROM="${VM_EMAIL_FROM:-no-reply@virtuemachine.local}"
VM_EMAIL_SMTP_HOST="${VM_EMAIL_SMTP_HOST:-127.0.0.1}"
VM_EMAIL_SMTP_PORT="${VM_EMAIL_SMTP_PORT:-25}"
VM_EMAIL_SMTP_SECURE="${VM_EMAIL_SMTP_SECURE:-off}"
VM_EMAIL_SMTP_USER="${VM_EMAIL_SMTP_USER:-}"
VM_EMAIL_SMTP_PASS="${VM_EMAIL_SMTP_PASS:-}"
VM_EMAIL_RESEND_API_KEY="${VM_EMAIL_RESEND_API_KEY:-}"
VM_EMAIL_RESEND_BASE_URL="${VM_EMAIL_RESEND_BASE_URL:-https://api.resend.com/emails}"

WEB_LOG="${DEV_WEB_LOG:-$ROOT_DIR/.tmp-dev-web.log}"
NET_LOG="${DEV_NET_LOG:-$ROOT_DIR/.tmp-dev-net.log}"

mkdir -p "$VM_NET_DATA_DIR"

if [[ -z "$VM_NET_RUNTIME_DIR" ]]; then
  # Prefer pristine external runtime dir when present.
  if [[ -d "$ROOT_DIR/../ultima6/savegame" ]]; then
    VM_NET_RUNTIME_DIR="$ROOT_DIR/../ultima6"
  else
    VM_NET_RUNTIME_DIR="$ROOT_DIR/modern/assets/runtime"
  fi
fi

collect_listener_pids() {
  local port="$1"
  if [[ -z "$port" ]]; then
    return 0
  fi
  if command -v lsof >/dev/null 2>&1; then
    lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true
    return 0
  fi
  if command -v ss >/dev/null 2>&1; then
    ss -ltnp "sport = :$port" 2>/dev/null \
      | sed -n 's/.*pid=\([0-9][0-9]*\).*/\1/p' \
      | sort -u
    return 0
  fi
}

kill_listener_port() {
  local port="$1"
  local pids
  pids="$(collect_listener_pids "$port" | tr '\n' ' ' | xargs -r echo || true)"
  if [[ -z "${pids:-}" ]]; then
    return 0
  fi
  echo "Stopping existing listeners on :$port -> $pids"
  # shellcheck disable=SC2086
  kill $pids 2>/dev/null || true
  sleep 0.2
  # shellcheck disable=SC2086
  kill -9 $pids 2>/dev/null || true
}

kill_listener_port "$DEV_WEB_PORT"
kill_listener_port "$VM_NET_PORT"

terminate_pid_if_running() {
  local pid="$1"
  if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
    kill "$pid" 2>/dev/null || true
  fi
}

cleanup() {
  local code=$?
  if [[ -n "${WEB_PID:-}" ]]; then
    pkill -P "$WEB_PID" 2>/dev/null || true
    terminate_pid_if_running "$WEB_PID"
  fi
  if [[ -n "${NET_PID:-}" ]]; then
    pkill -P "$NET_PID" 2>/dev/null || true
    terminate_pid_if_running "$NET_PID"
  fi
  pkill -f "bunx --bun vite --config $ROOT_DIR/vite.config.ts" 2>/dev/null || true
  pkill -f "python3 $ROOT_DIR/modern/tools/secure_web_server.py" 2>/dev/null || true
  pkill -f "bun $ROOT_DIR/modern/net/server.ts" 2>/dev/null || true
  kill_listener_port "$DEV_WEB_PORT"
  kill_listener_port "$VM_NET_PORT"
  wait 2>/dev/null || true
  exit "$code"
}
trap cleanup INT TERM EXIT

cd "$ROOT_DIR"

if ! command -v bun >/dev/null 2>&1; then
  echo "dev_stack.sh requires bun in PATH (net server runtime)." >&2
  exit 1
fi

BUILD_DIR="${U6M_BUILD_DIR:-$ROOT_DIR/build}"
"$ROOT_DIR/modern/tools/cmake_configure.sh" "$ROOT_DIR" "$BUILD_DIR" >/dev/null
cmake --build "$BUILD_DIR" --target sim_core_world_interact_bridge sim_core_assoc_chain_bridge sim_core_assoc_chain_batch_bridge sim_core_world_objects_query_bridge opl_register_render >/dev/null

# Real OPL recordings are generated local assets; a fresh checkout otherwise
# silently selects the interim Web Audio synth and sounds different.
if [[ ! -f "$ROOT_DIR/modern/assets/runtime/audio/adlib/bootup.m.wav" || ! -f "$ROOT_DIR/modern/assets/runtime/audio/adlib/intro.m.wav" || ! -f "$ROOT_DIR/modern/assets/runtime/audio/adlib/stones.m.wav" || ! -f "$ROOT_DIR/modern/assets/runtime/audio/adlib/ultima.m.wav" ]]; then
  U6M_BUILD_DIR="$BUILD_DIR" bun "$ROOT_DIR/modern/tools/prerender_u6m_adlib.ts"
fi

if [[ "$DEV_WEB_SERVER" == "vite" ]]; then
  mkdir -p "$BUN_TMPDIR"
  bash -lc "cd '$ROOT_DIR' && TMPDIR='$BUN_TMPDIR' bunx --bun vite --config '$ROOT_DIR/vite.config.ts' --host '$DEV_WEB_BIND' --port '$DEV_WEB_PORT' --strictPort --clearScreen false 2>&1 | tee '$WEB_LOG' | sed 's/^/[web] /'" &
  WEB_PID=$!
else
  bash -lc "cd '$ROOT_DIR' && python3 '$ROOT_DIR/modern/tools/secure_web_server.py' --root '$ROOT_DIR' --bind '$DEV_WEB_BIND' --port '$DEV_WEB_PORT' 2>&1 | tee '$WEB_LOG' | sed 's/^/[web] /'" &
  WEB_PID=$!
fi

VM_NET_HOST="$VM_NET_HOST" VM_NET_PORT="$VM_NET_PORT" VM_NET_DATA_DIR="$VM_NET_DATA_DIR" VM_NET_RUNTIME_DIR="$VM_NET_RUNTIME_DIR" VM_NET_OBJECT_BASELINE_DIR="$VM_NET_OBJECT_BASELINE_DIR" \
VM_SIM_CORE_INTERACT_BIN="$VM_SIM_CORE_INTERACT_BIN" VM_SIM_CORE_INTERACT_REQUIRED="$VM_SIM_CORE_INTERACT_REQUIRED" \
VM_EMAIL_MODE="$VM_EMAIL_MODE" VM_EMAIL_FROM="$VM_EMAIL_FROM" \
VM_EMAIL_SMTP_HOST="$VM_EMAIL_SMTP_HOST" VM_EMAIL_SMTP_PORT="$VM_EMAIL_SMTP_PORT" VM_EMAIL_SMTP_SECURE="$VM_EMAIL_SMTP_SECURE" \
VM_EMAIL_SMTP_USER="$VM_EMAIL_SMTP_USER" VM_EMAIL_SMTP_PASS="$VM_EMAIL_SMTP_PASS" \
VM_EMAIL_RESEND_API_KEY="$VM_EMAIL_RESEND_API_KEY" VM_EMAIL_RESEND_BASE_URL="$VM_EMAIL_RESEND_BASE_URL" \
  bun "$ROOT_DIR/modern/net/server.ts" \
  2>&1 | tee "$NET_LOG" | sed 's/^/[net] /' &
NET_PID=$!

sleep 0.3
if ! kill -0 "$WEB_PID" 2>/dev/null; then
  echo "Web server failed. Log: $WEB_LOG" >&2
  cat "$WEB_LOG" >&2 || true
  exit 1
fi
if ! kill -0 "$NET_PID" 2>/dev/null; then
  echo "Net server failed. Log: $NET_LOG" >&2
  cat "$NET_LOG" >&2 || true
  exit 1
fi

cat <<EOF
VirtueMachine dev stack is up.
Web client: http://${DEV_WEB_BIND}:${DEV_WEB_PORT}/modern/client-web/index.html (${DEV_WEB_SERVER})
Net API:    http://${VM_NET_HOST}:${VM_NET_PORT}/health
Runtime:    ${VM_NET_RUNTIME_DIR}
Baseline:   ${VM_NET_OBJECT_BASELINE_DIR}
Interact:   ${VM_SIM_CORE_INTERACT_BIN} (required=${VM_SIM_CORE_INTERACT_REQUIRED})
Email:      mode=${VM_EMAIL_MODE} smtp=${VM_EMAIL_SMTP_HOST}:${VM_EMAIL_SMTP_PORT} secure=${VM_EMAIL_SMTP_SECURE}
            resend=${VM_EMAIL_RESEND_BASE_URL} key=$([[ -n "${VM_EMAIL_RESEND_API_KEY}" ]] && echo set || echo missing)
Logs:
  web -> $WEB_LOG
  net -> $NET_LOG

Press Ctrl+C to stop both services.
EOF

NET_STOPPED=0
while true; do
  if ! kill -0 "$WEB_PID" 2>/dev/null; then
    echo "Web server stopped. Shutting down dev stack." >&2
    exit 1
  fi
  if [[ "$NET_STOPPED" -eq 0 ]] && ! kill -0 "$NET_PID" 2>/dev/null; then
    NET_STOPPED=1
    NET_PID=""
    echo "Net server stopped. Web client is still running for reconnect testing." >&2
    echo "Restart the dev stack or start modern/net/server.ts to restore the API." >&2
  fi
  sleep 1
done

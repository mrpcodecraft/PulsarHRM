#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
BACKEND_DIR="$PROJECT_ROOT/backend"
FRONTEND_DIR="$PROJECT_ROOT/frontend"

cd "$PROJECT_ROOT"

if [ ! -f "$BACKEND_DIR/.env" ]; then
  echo "==> Creating backend/.env from backend/.env.example..."
  cp "$BACKEND_DIR/.env.example" "$BACKEND_DIR/.env"
fi

if [ ! -d "$PROJECT_ROOT/node_modules" ]; then
  echo "==> Installing workspace dependencies..."
  npm install
fi

echo "==> Running database migrations..."
npm run migrate

if [ "${1:-}" = "--seed" ]; then
  echo "==> Seeding sample database records..."
  npm run seed
fi

# Run each server in its own process group so stopping this script stops all child processes.
set -m

BE_PID=""
FE_PID=""

cleanup() {
  trap - EXIT INT TERM
  echo ""
  echo "==> Shutting down..."
  for pid in "$BE_PID" "$FE_PID"; do
    if [ -n "$pid" ]; then
      kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
    fi
  done
  wait 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "==> Starting backend (http://localhost:4000)..."
(cd "$BACKEND_DIR" && npm run dev) &
BE_PID=$!

echo "==> Starting frontend (http://localhost:5173)..."
(cd "$FRONTEND_DIR" && npm run dev) &
FE_PID=$!

echo ""
echo "Both servers running. Open http://localhost:5173 in your browser."
echo "Press Ctrl+C to stop both."

if (( BASH_VERSINFO[0] > 4 || (BASH_VERSINFO[0] == 4 && BASH_VERSINFO[1] >= 3) )); then
  wait -n "$BE_PID" "$FE_PID" || true
else
  wait "$BE_PID" "$FE_PID" || true
fi

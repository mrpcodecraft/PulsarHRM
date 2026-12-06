#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_ROOT"

if [ ! -d "$PROJECT_ROOT/node_modules" ]; then
  npm install
fi

echo "==> Running TypeScript checks (backend & frontend)..."
npm run typecheck

echo "==> Building backend & frontend..."
npm run build

echo "==> Running backend & frontend test suites..."
npm run test

#!/usr/bin/env bash
set -euo pipefail

HOST="${HOST:-127.0.0.1}"
PORT="${PORT:-4173}"
SKIP_PREVIEW=false

for arg in "$@"; do
  case "$arg" in
    --skip-preview)
      SKIP_PREVIEW=true
      ;;
    *)
      echo "Unknown option: $arg" >&2
      echo "Usage: ./run.sh [--skip-preview]" >&2
      exit 1
      ;;
  esac
done

echo "==> Typechecking (tsc --noEmit)..."
npm run lint

echo "==> Running unit, edge-case, and timing-budget tests (Vitest)..."
npm test

echo "==> Building production bundle (Vite)..."
npm run build

if [ "$SKIP_PREVIEW" = true ]; then
  echo "==> Done (--skip-preview enabled)."
  exit 0
fi

echo "==> Starting production preview server at http://${HOST}:${PORT} ..."
exec npm run preview -- --host "$HOST" --port "$PORT"

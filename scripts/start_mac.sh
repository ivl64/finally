#!/usr/bin/env bash
# Build (if needed) and run the FinAlly container on macOS/Linux.
# Idempotent: safe to run repeatedly. Pass --build to force a rebuild,
# --open to open the browser when the app is up.
set -euo pipefail

IMAGE="finally"
CONTAINER="finally"
PORT=8000
VOLUME="finally-data"

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

FORCE_BUILD=false
OPEN_BROWSER=false
for arg in "$@"; do
  case "$arg" in
    --build) FORCE_BUILD=true ;;
    --open) OPEN_BROWSER=true ;;
    *) echo "Unknown option: $arg" >&2; exit 1 ;;
  esac
done

if [ ! -f .env ]; then
  echo "No .env file found. Copy .env.example to .env and add your keys:"
  echo "  cp .env.example .env"
  exit 1
fi

if $FORCE_BUILD || ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
  echo "Building $IMAGE image..."
  docker build -t "$IMAGE" .
fi

# Remove any existing container so this stays idempotent
docker rm -f "$CONTAINER" >/dev/null 2>&1 || true

docker run -d \
  --name "$CONTAINER" \
  -v "$VOLUME:/app/db" \
  -p "$PORT:8000" \
  --env-file .env \
  "$IMAGE" >/dev/null

echo "FinAlly is running at http://localhost:$PORT"

if $OPEN_BROWSER; then
  if command -v open >/dev/null 2>&1; then
    open "http://localhost:$PORT"
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "http://localhost:$PORT"
  fi
fi

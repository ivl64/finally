#!/usr/bin/env bash
# Stop and remove the FinAlly container. The data volume is preserved.
set -euo pipefail

CONTAINER="finally"

docker stop "$CONTAINER" >/dev/null 2>&1 || true
docker rm "$CONTAINER" >/dev/null 2>&1 || true

echo "FinAlly stopped. Your data is preserved in the 'finally-data' Docker volume."

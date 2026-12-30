#!/usr/bin/env bash
# Build an independent workspace client of the desktop Ink service.
set -euo pipefail
cd "$(dirname "$0")/../.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp -R desktop/blood "$tmp/blood"
mkdir "$tmp/src"
cp shared/workspace/workspace.blood "$tmp/blood/src/"
bash "$tmp/blood/build.sh"
install -m644 "$tmp/src/hud.wasm" prototype/threejs/src/workspace.wasm
cp desktop/src/ink.js prototype/threejs/src/ink.js

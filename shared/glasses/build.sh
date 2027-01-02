#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
rustc --edition 2021 --target wasm32-unknown-unknown --crate-type cdylib -C opt-level=s \
  -C panic=abort -C strip=symbols "$@" shared/glasses/layout.rs -o prototype/threejs/glasses/layout.wasm
chmod 644 prototype/threejs/glasses/layout.wasm

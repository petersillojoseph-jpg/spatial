#!/usr/bin/env bash
# Blood 0.0.23. The browser supplies only the drawing commands declared below.
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
ld=${BLOOD_WASM_LD:-$(command -v wasm-ld || true)}
if [ -z "$ld" ]; then
  ld="$(rustc --print sysroot)/lib/rustlib/$(rustc -vV | sed -n 's/^host: //p')/bin/gcc-ld/wasm-ld"
fi
export HUD_LD="$ld"
printf '%s\n' '#!/bin/sh' 'exec "$HUD_LD" --allow-undefined --strip-all "$@"' >"$tmp/link"
chmod +x "$tmp/link"
BLOOD_WASM_LD="$tmp/link" blood build hud --target wasm32-unknown-unknown --emit cdylib --release -o "$tmp/hud.wasm"
node - "$tmp/hud.wasm" <<'JS'
const fs = require('node:fs')
const m = new WebAssembly.Module(fs.readFileSync(process.argv[2]))
const allowed = new Set([...fs.readFileSync('src/ink.blood','utf8').matchAll(/= "(ink_\w+)"/g)].map(x=>x[1]))
for (const i of WebAssembly.Module.imports(m))
  if (i.module !== 'env' || i.kind !== 'function' || !allowed.has(i.name)) throw Error(i.name)
if (!WebAssembly.Module.exports(m).some(e => e.name === 'hud_dock')) throw Error('Missing HUD')
JS
install -m644 "$tmp/hud.wasm" ../src/hud.wasm

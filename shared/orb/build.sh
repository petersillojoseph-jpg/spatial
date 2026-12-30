#!/usr/bin/env bash
# Blood 0.0.23 uses BLOOD_WASM_LD for the WASM linker. All imports are
# explicitly checked before the two independent front ends are updated.
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
ld=${BLOOD_WASM_LD:-$(command -v wasm-ld || true)}
if [ -z "$ld" ]; then
  ld="$(rustc --print sysroot)/lib/rustlib/$(rustc -vV | sed -n 's/^host: //p')/bin/gcc-ld/wasm-ld"
fi
export ORB_LD="$ld"
printf '%s\n' '#!/bin/sh' 'exec "$ORB_LD" --allow-undefined --strip-all "$@"' >"$tmp/link"
chmod +x "$tmp/link"
BLOOD_WASM_LD="$tmp/link" blood build orb --target wasm32-unknown-unknown --emit cdylib --release -o "$tmp/orb.wasm"
node - "$tmp/orb.wasm" <<'JS'
const fs = require('node:fs')
const m = new WebAssembly.Module(fs.readFileSync(process.argv[2]))
const allowed = new Set([...fs.readFileSync('src/web.blood','utf8').matchAll(/= "(gl\w+)"/g)].map(x=>x[1]))
for (const i of WebAssembly.Module.imports(m))
  if (i.module !== 'env' || i.kind !== 'function' || !allowed.has(i.name)) throw Error(i.name)
if (!WebAssembly.Module.exports(m).some(e => e.name === 'draw_orb')) throw Error('Missing draw_orb')
JS
for dir in ../../desktop/src ../../prototype/threejs/src; do
  install -m644 "$tmp/orb.wasm" "$dir/orb.wasm"
  cp bloodOrb.js "$dir/"
done

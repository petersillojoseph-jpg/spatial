#!/usr/bin/env bash
# Blood 0.0.23 uses BLOOD_WASM_LD for the WASM linker. All imports are
# explicitly checked before the two independent front ends are updated.
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
ld=${BLOOD_WASM_LD:-$(command -v wasm-ld || true)}
if [ -z "$ld" ]; then
  sysroot=$(rustc --print sysroot)
  if [[ $(uname -s) == Darwin ]]; then
    export ORB_DYLD="$sysroot/lib${DYLD_LIBRARY_PATH:+:$DYLD_LIBRARY_PATH}"
    export DYLD_LIBRARY_PATH="$ORB_DYLD"
  fi
  ld="$sysroot/lib/rustlib/$(rustc -vV | sed -n 's/^host: //p')/bin/gcc-ld/wasm-ld"
fi
if [[ ${1:-} == --buffer-only ]]; then
  cp ../../desktop/src/orb.wasm "$tmp/orb.wasm"
else
  export ORB_LD="$ld"
  # macOS strips DYLD_* when starting /bin/sh. Restore Rust's libLLVM path
  # only for the linker we run inside the Blood compiler's wrapper.
  cat >"$tmp/link" <<'LINK'
#!/bin/sh
if [ -n "${ORB_DYLD:-}" ]; then export DYLD_LIBRARY_PATH="$ORB_DYLD"; fi
exec "$ORB_LD" --allow-undefined --strip-all "$@"
LINK
  chmod +x "$tmp/link"
  BLOOD_WASM_LD="$tmp/link" blood build orb --target wasm32-unknown-unknown --emit cdylib --release -o "$tmp/orb.wasm"
fi
node - "$tmp/orb.wasm" <<'JS'
const fs = require('node:fs')
const m = new WebAssembly.Module(fs.readFileSync(process.argv[2]))
const allowed = new Set([...fs.readFileSync('src/web.blood','utf8').matchAll(/= "(gl\w+)"/g)].map(x=>x[1]))
for (const i of WebAssembly.Module.imports(m))
  if (i.module !== 'env' || i.kind !== 'function' || !allowed.has(i.name)) throw Error(i.name)
if (!WebAssembly.Module.exports(m).some(e => e.name === 'draw_orb')) throw Error('Missing draw_orb')
JS
# Freestanding buffer imports only sin and cos. Use the shipped Blood module
# with --buffer-only to iterate on the batcher without a Blood toolchain.
"${CLANG:-clang}" --target=wasm32-unknown-unknown -ffreestanding -O3 -ffp-contract=off \
  -nostdlib -c buffer.c -o "$tmp/buffer.o"
"$ld" --no-entry --strip-all --export-all --allow-undefined "$tmp/buffer.o" -o "$tmp/buffer.wasm"
node pack.mjs "$tmp/orb.wasm" "$tmp/buffer.wasm" "$tmp/packed.wasm"
for dir in ../../desktop/src ../../prototype/threejs/src; do
  install -m644 "$tmp/packed.wasm" "$dir/orb.wasm"
  cp bloodOrb.js "$dir/"
done

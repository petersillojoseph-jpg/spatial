#!/usr/bin/env bash
# Run with BLOODSHOT_HOME and RETINA_HOME pointing to prepared engine checkouts.
set -euo pipefail
cd "$(dirname "$0")"
src="$PWD"
dest="$src/../../prototype/threejs/environments"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bs/target" "$tmp/rt"
cp -a "${BLOODSHOT_HOME:?}"/{workspace.blood,pkg,src,tools,scripts,assets} "$tmp/bs/"
cp -a "${RETINA_HOME:?}"/{src,package.blood,package.lock,shaders} "$tmp/rt/"
cp worlds.blood "$tmp/bs/src/examples/flagship/"
cp trace.blood "$tmp/rt/src/cortos/"
export LD_LIBRARY_PATH="$RETINA_HOME/.tools/oidn/lib:${LD_LIBRARY_PATH:-}"
(cd "$tmp/bs" && blood build bloodshot.worlds.main -o target/worlds)
cd "$tmp/rt"
blood build cortos.trace.main -o trace
i=0
for name in lake city garden reef orbit; do
  i=$((i+1))
  ../bs/target/worlds --set world=$i --lint
  ../bs/target/worlds --set world=$i --export-glb "$name.glb" --at f0
  ./trace "$name.glb" "$name.png" "$name"
  magick "$name.png" -strip -quality 91 "$name.jpg"
  cp "$name.glb" "$name.jpg" "$dest/"
done

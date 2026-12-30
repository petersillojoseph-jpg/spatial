#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
data="${XDG_DATA_HOME:-$HOME/.local/share}"
dest="$data/jarvis-desktop"
desktop="$data/applications/jarvis-desktop.desktop"
if [[ -e "$dest" && ! -f "$dest/.jarvis-install" ]]; then
  echo "An unrelated folder already exists at $dest" >&2; exit 1
fi
if [[ -e "$desktop" ]] && ! grep -q '^X-Jarvis-Desktop=true$' "$desktop"; then
  echo "An unrelated launcher already exists at $desktop" >&2; exit 1
fi
npm run build
mkdir -p "$data/applications" "$dest"
touch "$dest/.jarvis-install"
stage=$(mktemp -d "$dest/build-XXXXXXXX")
cp -a --reflink=auto node_modules/electron/dist/. "$stage/"
mv "$stage/electron" "$stage/jarvis-desktop"
bundle="$stage/resources/app"
mkdir -p "$bundle"
cp -a dist electron package.json LICENSE "$bundle/"
# Bundle the same release helper as Screen Viewer if built in this checkout.
for bridge in ../bazzite-bridge/target/release/screen-bridge spatial/bazzite-bridge/target/release/screen-bridge; do
  if [[ -x "$bridge" ]]; then
    install -m755 "$bridge" "$bundle/screen-bridge"
    break
  fi
done
tmp="$stage/jarvis-desktop.desktop"
cat > "$tmp" <<ENTRY
[Desktop Entry]
Type=Application
Name=JARVIS
GenericName=Codex Voice Assistant
Comment=Talk with Codex using a live voice HUD
Exec="$dest/current/jarvis-desktop" --class=jarvis-desktop --ozone-platform=x11
Icon=$dest/current/resources/app/dist/jarvis.png
Terminal=false
Categories=Utility;
Keywords=Codex;Voice;Assistant;Jarvis;
StartupWMClass=jarvis-desktop
StartupNotify=true
X-Jarvis-Desktop=true
ENTRY
desktop-file-validate "$tmp"
ln -s "$(basename "$stage")" "$stage/link"
mv -Tf "$stage/link" "$dest/current"
install -m 644 "$tmp" "$desktop"
if command -v update-desktop-database >/dev/null; then update-desktop-database "$data/applications"; fi
echo "Installed $desktop"

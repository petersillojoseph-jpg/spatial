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

# Keep expiry running after Quit on Linux hosts with a per-user service manager.
# The desktop also prunes at startup, on resume and while it is open.
install_chat_expiry() {
  local units="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
  local unit=jarvis-chat-expiry
  local script="$dest/current/resources/app/electron/chat-log.js"
  local node_path file
  node_path=$(command -v node) || return 1
  command -v systemctl >/dev/null && systemctl --user is-active timers.target >/dev/null 2>&1 || return 1
  mkdir -p "$units" || return 1
  for file in "$units/$unit.service" "$units/$unit.timer"; do
    if [[ -L "$file" || ( -e "$file" && ! -f "$file" ) ]]; then return 1; fi
    if [[ -f "$file" ]] && ! grep -qx '# Managed by JARVIS desktop' "$file"; then return 1; fi
  done
  # Quote the two fixed executable paths for systemd's ExecStart grammar.
  node - "$node_path" "$script" "$units/$unit.service" <<'JS' || return 1
const escape = s => JSON.stringify(s.replaceAll('%', '%%').replaceAll('$', () => '$$'))
const [runtime, script, file] = process.argv.slice(2)
require('node:fs').writeFileSync(file, `# Managed by JARVIS desktop
[Unit]
Description=Delete expired JARVIS transcripts

[Service]
Type=oneshot
ExecStart=${escape(runtime)} ${escape(script)} --prune
`)
JS
  cat > "$units/$unit.timer" <<'UNIT' || return 1
# Managed by JARVIS desktop
[Unit]
Description=Expire local JARVIS transcripts after 30 days

[Timer]
OnCalendar=*:0/15
Persistent=true

[Install]
WantedBy=timers.target
UNIT
  systemctl --user daemon-reload && systemctl --user enable --now "$unit.timer" && systemctl --user start "$unit.service"
}
if ! install_chat_expiry; then
  echo "Background chat cleanup unavailable. Jarvis will prune while running." >&2
fi

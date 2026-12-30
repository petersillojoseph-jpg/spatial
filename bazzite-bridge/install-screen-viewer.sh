#!/bin/bash
# Run once on the Mac. Build a local launcher with macOS's own Script Editor tools.
# No administrator access, remote downloads, or system trust changes.
set -euo pipefail
[[ $(uname -s) == Darwin ]] || { echo 'Run this installer on macOS.' >&2; exit 1; }
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
destination="$HOME/Applications/Screen Viewer.app"
if [[ $# -gt 1 || ${1:-} != "" && ${1:-} != --update ]]; then
  echo 'Expected no arguments or --update.'
  exit 1
fi
mkdir -p "$HOME/Applications"
stage=$(mktemp -d "$HOME/Applications/.screen-viewer.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
app="$stage/Screen Viewer.app"
osacompile -o "$app" <<'APPLESCRIPT'
on run
    set clientPath to POSIX path of (path to resource "client.sh")
    set runner to "/bin/bash " & quoted form of clientPath
    try
        set hostAnswer to display dialog "Open Screen Viewer — Share with Mac on your PC. Enter the PC address shown in its window." default answer "" with title "Screen Viewer" buttons {"Cancel", "Connect"} default button "Connect" cancel button "Cancel"
        set pcAddress to text returned of hostAnswer
        set identity to paragraphs of (do shell script runner & " check " & quoted form of pcAddress)
        set fingerprint to item 1 of identity
        set publicKeyPin to item 2 of identity
        set promptText to "Check this SHA-256 fingerprint against the PC before pairing." & return & return & fingerprint & return & return & "Only continue if every pair matches."
        display dialog promptText with title "Screen Viewer • Verify PC" buttons {"Cancel", "Matches"} default button "Cancel" cancel button "Cancel"
        do shell script runner & " open " & quoted form of pcAddress & " " & quoted form of publicKeyPin
    on error problem number errorNumber
        if errorNumber is not -128 then display alert "Screen Viewer" message problem
    end try
end run
APPLESCRIPT
cat > "$app/Contents/Resources/client.sh" <<'CLIENT'
#!/bin/bash
set -euo pipefail
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
fail() { echo "$1" >&2; exit 1; }
host=${2:-}
[[ $host =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]] || fail 'Enter only the numeric PC address.'
IFS=. read -r a b c d <<< "$host"
for octet in "$a" "$b" "$c" "$d"; do
  [[ $octet == 0 || $octet != 0* ]] && (( octet <= 255 )) || fail 'Invalid address.'
done
(( a == 10 || (a == 172 && b >= 16 && b <= 31) || (a == 192 && b == 168) )) || fail 'Use a private network address.'
browser="/Applications/Google Chrome.app"
if [[ ! -x "$browser/Contents/MacOS/Google Chrome" ]]; then browser="$HOME/Applications/Google Chrome.app"; fi
[[ -x "$browser/Contents/MacOS/Google Chrome" ]] || fail 'Install Google Chrome in Applications, then open Screen Viewer again.'
work=$(mktemp -d "${TMPDIR:-/tmp}/screen-viewer.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
case $1 in
  check)
    # Read one certificate before loading any remote page. The user verifies it
    # out of band and the viewer trusts only that additional key for this run.
    openssl s_client -connect "$host:8477" -showcerts </dev/null >"$work/certs" 2>/dev/null &
    pid=$!
    for ((i=0;i<80;i++)); do
      kill -0 "$pid" 2>/dev/null || break
      sleep 0.1
    done
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
    openssl x509 -in "$work/certs" -out "$work/leaf" 2>/dev/null || fail 'Cannot reach the PC. Check Wi-Fi, Local Network access and the PC sharing window.'
    openssl x509 -in "$work/leaf" -noout -fingerprint -sha256 | cut -d= -f2
    openssl x509 -in "$work/leaf" -pubkey -noout | openssl pkey -pubin -outform DER |
      openssl dgst -sha256 -binary | openssl base64 -A
    echo
    ;;
  open)
    [[ $3 =~ ^[A-Za-z0-9+/]{43}=$ ]] || fail 'Unexpected public key.'
    # The host may expire or restart while the fingerprint dialog is open.
    identity=$(/bin/bash "$0" check "$host" 2>/dev/null) || fail 'PC unavailable. Restart Share with Mac and reconnect within two minutes.'
    [[ ${identity##*$'\n'} == "$3" ]] || fail 'The PC session changed. Reconnect and compare the new fingerprint.'
    # Use Launch Services to launch Chrome as an independent Mac app.
    # Wait in a detached helper so the private profile lives until Chrome quits.
    (
      trap 'rm -rf -- "$work"' EXIT
      /usr/bin/open -n -W -a "$browser" --args \
        --user-data-dir="$work/profile" --no-first-run --no-default-browser-check \
        --disable-background-mode --no-proxy-server --ignore-certificate-errors-spki-list="$3" \
        --app="https://$host:8477/" ||
        osascript -e 'display alert "Screen Viewer" message "macOS could not open Google Chrome. Check the installation and reconnect."'
    ) </dev/null >/dev/null 2>&1 &
    trap - EXIT
    ;;
  *) fail 'Unknown action.' ;;
esac
CLIENT
plutil -replace NSLocalNetworkUsageDescription -string 'Screen Viewer checks the certificate of the PC you choose before pairing.' "$app/Contents/Info.plist"
codesign --force --sign - "$app"
backup=
if [[ -e "$destination" || -L "$destination" ]]; then
  if [[ ${1:-} != --update || -L "$destination" ]] ||
      ! grep -qF 'screen-viewer.XXXXXXXX' "$destination/Contents/Resources/client.sh"; then
    echo 'Screen Viewer.app already exists. Use --update for this launcher or move the app aside.'
    exit 1
  fi
  backup=$(mktemp -d "$HOME/Applications/.screen-viewer-backup.XXXXXXXX")
  mv "$destination" "$backup/previous"
  printf 'Saved previous launcher in %s/previous\n' "$backup"
fi
if ! mv "$app" "$destination"; then
  if [[ -n ${backup:-} ]]; then mv "$backup/previous" "$destination"; fi
  exit 1
fi
printf 'Installed %s\n' "$destination"
open "$destination"

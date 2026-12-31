#!/usr/bin/env bash
# Optional personal-use model installation. No audio, credentials or app settings are read.
set -euo pipefail
umask 077
base="$HOME/.local/share/jarvis"
mkdir -p "$base"
stage=$(mktemp -d "$base/wake-install.XXXXXXXX")
trap 'rm -rf "$stage"' EXIT
cd "$stage"
fetch() {
  curl --proto '=https' --proto-redir '=https' -fsSL --retry 3 "$1" -o "$2"
  echo "$3  $2" | sha256sum -c -
}
models=https://github.com/dscripka/openWakeWord/releases/download/v0.5.1
for model in melspectrogram embedding_model hey_jarvis_v0.1; do
  case "$model" in
    melspectrogram) sum=ba2b0e0f8b7b875369a2c89cb13360ff53bac436f2895cced9f479fa65eb176f ;;
    embedding_model) sum=70d164290c1d095d1d4ee149bc5e00543250a7316b59f31d056cff7bd3075c1f ;;
    hey_jarvis_v0.1) sum=94a13cfe60075b132f6a472e7e462e8123ee70861bc3fb58434a73712ee0d2cb ;;
  esac
  fetch "$models/$model.onnx" "$model.onnx" "$sum"
done
fetch https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.22.0.tgz runtime.tgz e293551f9d36d003e293d0f2937fee7b3dfdcef76d71d1449b55e2d4157c7aea
fetch https://raw.githubusercontent.com/microsoft/onnxruntime/v1.22.0/LICENSE ort.LICENSE 2f07c72751aed99790b8a4869cf2311df85a860b22ded05fa22803587a48922c
tar xzf runtime.tgz --strip-components=2 package/dist/ort.wasm.min.mjs package/dist/ort-wasm-simd-threaded.{mjs,wasm}
cat > NOTICE <<'NOTICE'
Unmodified openWakeWord models by David Scripka, release v0.5.1
https://github.com/dscripka/openWakeWord/releases/tag/v0.5.1
CC BY-NC-SA 4.0 https://creativecommons.org/licenses/by-nc-sa/4.0/
ONNX Runtime Web v1.22.0 by Microsoft, MIT. See ort.LICENSE.
NOTICE
mkdir -p "$base/wake-v1"
install -m600 *.onnx *.mjs *.wasm ort.LICENSE NOTICE "$base/wake-v1/"
echo "Installed local Hey Jarvis models. Enable in Settings → Audio."

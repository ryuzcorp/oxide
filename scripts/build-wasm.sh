#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/web/public/oxide.wasm}"

# Locate wasm-ld (PATH, BLOOD_WASM_LD, or rustup toolchain)
if [[ -z "${BLOOD_WASM_LD:-}" ]]; then
  if command -v wasm-ld >/dev/null 2>&1; then
    BLOOD_WASM_LD="$(command -v wasm-ld)"
  else
    FOUND="$(find "${HOME}/.rustup/toolchains" -name wasm-ld -type f 2>/dev/null | head -n 1 || true)"
    if [[ -n "$FOUND" ]]; then
      BLOOD_WASM_LD="$FOUND"
    else
      echo "error: wasm-ld not found (install lld or set BLOOD_WASM_LD)" >&2
      exit 1
    fi
  fi
fi

mkdir -p "$(dirname "$OUT")"
cd "$ROOT"
BLOOD_WASM_LD="$BLOOD_WASM_LD" blood build oxide.main \
  --target wasm32-unknown-unknown \
  --emit cdylib \
  --opt 2 \
  -o "$OUT"

ls -lh "$OUT"

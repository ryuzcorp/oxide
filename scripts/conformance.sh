#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OXIDE="$ROOT/bin/oxide"
NODE="${NODE:-node}"
if ! command -v "$NODE" >/dev/null 2>&1; then
  echo "error: node is required for JS conformance checks" >&2
  exit 1
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
echo '{"type":"module"}' > "$TMP/package.json"

passed=0
check_parity() {
  local name="$1"
  local file="$2"
  local check_native="$3"

  echo "=== $name ==="
  local vm_out js_out nat_out
  vm_out="$("$OXIDE" run "$file")"

  "$OXIDE" build "$file" --target js -o "$TMP/$name.js" >/dev/null
  js_out="$("$NODE" "$TMP/$name.js")"
  if [ "$vm_out" != "$js_out" ]; then
    echo "FAIL [JS mismatch] $name"
    echo "--- VM ---"; echo "$vm_out"
    echo "--- JS ---"; echo "$js_out"
    exit 1
  fi

  if [ "$check_native" = "1" ]; then
    "$OXIDE" build "$file" --target native -o "$TMP/${name}_native" >/dev/null
    nat_out="$("$TMP/${name}_native")"
    if [ "$vm_out" != "$nat_out" ]; then
      echo "FAIL [NATIVE mismatch] $name"
      echo "--- VM ---"; echo "$vm_out"
      echo "--- NATIVE ---"; echo "$nat_out"
      exit 1
    fi
  fi

  echo "PASS ($name)"
  passed=$((passed + 1))
}

check_parity "01_control_flow" "$ROOT/tests/conformance/01_control_flow.oxi" 1
check_parity "02_tco_and_lists" "$ROOT/tests/conformance/02_tco_and_lists.oxi" 1
check_parity "03_closure_effects" "$ROOT/tests/conformance/03_closure_effects.oxi" 0
check_parity "04_jsx_pascal_case" "$ROOT/tests/conformance/04_jsx_pascal_case.oxi" 0

echo ""
echo "ok: $passed conformance suite(s) matched across targets!"

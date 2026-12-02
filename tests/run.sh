#!/usr/bin/env bash
# Runs the logic tests against a mock of the Minecraft script API (no game needed).
#   bash tests/run.sh
set -e
REPO="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/node_modules/@minecraft/server" "$TMP/node_modules/@minecraft/server-ui"
cp "$REPO/tests/mocks/server/index.js" "$TMP/node_modules/@minecraft/server/"
cp "$REPO/tests/mocks/server-ui/index.js" "$TMP/node_modules/@minecraft/server-ui/"
for m in server server-ui; do echo "{\"name\":\"@minecraft/$m\",\"type\":\"module\",\"main\":\"index.js\"}" > "$TMP/node_modules/@minecraft/$m/package.json"; done
echo '{"type":"module"}' > "$TMP/package.json"
cp -r "$REPO/RyzenBackpacks_BP/scripts" "$TMP/"
cp "$REPO"/tests/*.test.mjs "$TMP/"
cd "$TMP"
fail=0
for t in *.test.mjs; do
  out="$(RB_REPO="file://$REPO" node "$t")"
  echo "$out" | grep -E "^FAIL" || true
  echo "$t: $(echo "$out" | tail -1)"
  echo "$out" | tail -1 | grep -q "ALL PASSED" || fail=1
done
exit $fail

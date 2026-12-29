#!/usr/bin/env bash
# Build the Bloodshot asset forge and regenerate web/assets/*.glb.
# Bloodshot is a source workspace, not a registry package, so the forge is compiled as a member
# of a pinned checkout under .toolchain/ (gitignored).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REV=e0c262696f7df29c6537df825f37bc90a14c27d4
BS="$ROOT/.toolchain/bloodshot"
if [ ! -d "$BS/pkg" ]; then
  mkdir -p "$BS"
  git -C "$BS" init -q
  git -C "$BS" remote add origin https://github.com/anomalyco/bloodshot.git 2>/dev/null || true
  git -C "$BS" fetch -q --depth 1 origin "$REV"
  git -C "$BS" checkout -q FETCH_HEAD
  (cd "$BS" && ./scripts/bloodshot setup --no-oidn)
fi
grep -q '"forge"' "$BS/workspace.blood" || perl -0pi -e 's/("tools",)/$1\n        "forge",/' "$BS/workspace.blood"
mkdir -p "$BS/forge"
rsync -a --delete "$ROOT/forge/" "$BS/forge/"
[ -x /opt/homebrew/opt/llvm@22/bin/clang ] && export BLOOD_CC="${BLOOD_CC:-/opt/homebrew/opt/llvm@22/bin/clang}"
BLOOD="$(ls -d "$BS"/.toolchain/blood-*/bin/blood | head -1)"
# Compiling waits in a queue shared by every Blood build on the machine, so only do it when the source changed.
# FORGE_DB=dir gives it a cache of its own, for when other builds keep pushing its objects out of the shared one.
KEY="$REV $(cd "$ROOT/forge" && cat *.blood | shasum | cut -d' ' -f1)"
if [ ! -x "$ROOT/.toolchain/forge" ] || [ "$(cat "$ROOT/.toolchain/forge.key" 2>/dev/null)" != "$KEY" ]; then
  rm -f "$ROOT/.toolchain/forge.key"
  (set +e; cd "$BS"; "$BLOOD" ${FORGE_DB:+--db "$FORGE_DB"} build forge.main -o "$ROOT/.toolchain/forge" 2>&1 | grep -v '^ok' | head -"${L:-60}"; exit "${PIPESTATUS[0]}")
  echo "$KEY" > "$ROOT/.toolchain/forge.key"
fi
[ -z "${FORGE_ONLY_BUILD:-}" ] || exit 0
OUT="${1:-$ROOT/web/assets}"
# Each pack is independent and deterministic, so sculpt them side by side.
pids=()
for pack in ${PACKS:-creatures colossi heroes props}; do "$ROOT/.toolchain/forge" "$OUT" "$pack" & pids+=($!); done
for p in "${pids[@]}"; do wait "$p"; done

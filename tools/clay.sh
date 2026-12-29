#!/usr/bin/env bash
# Build the forge from this checkout, then make just the named models, for a quick look.
#   tools/clay.sh creatures husk imp     -> .work/m/creatures.glb
#   node tools/look.mjs .work/a.jpg creatures 0 husk imp
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .work/m
FORGE_ONLY_BUILD=1 tools/forge.sh
[ $# -eq 0 ] || .toolchain/forge .work/m "$@"

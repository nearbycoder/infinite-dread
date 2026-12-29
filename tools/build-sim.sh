#!/bin/sh
# Type-check the simulation and compile it to web/assets/dread.wasm.
set -e
cd "$(dirname "$0")/../sim"
. ../tools/env.sh
blood check
mkdir -p ../web/assets
blood build dread.root -o ../web/assets/dread.wasm --emit cdylib --target wasm32-unknown-unknown --opt "${OPT:-3}"
ls -l ../web/assets/dread.wasm | awk '{print "dread.wasm", $5, "bytes"}'

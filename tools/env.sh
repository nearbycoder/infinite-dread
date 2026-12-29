# Blood needs a C compiler and a wasm linker that know wasm32. Override any of these.
export PATH="$HOME/.blood/bin:$PATH"
export BLOOD_CC="${BLOOD_CC:-/opt/homebrew/opt/llvm@22/bin/clang}"
export BLOOD_WASM_LD="${BLOOD_WASM_LD:-/opt/homebrew/opt/lld@22/bin/wasm-ld}"

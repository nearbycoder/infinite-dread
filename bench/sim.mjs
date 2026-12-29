// Headless loader for tests, bots and benchmarks: the same module and wrapper the browser runs.
import fs from 'node:fs'
import { Sim as Base } from '../web/src/sim.js'
const mod = await WebAssembly.compile(fs.readFileSync(new URL('../web/assets/dread.wasm', import.meta.url)))
export const imports = WebAssembly.Module.imports(mod)
export { H, DO, MODE } from '../web/src/sim.js'
/** A world with everything around the player already streamed. */
export async function open(o = {}) { const s = await Base.open(mod, o); s.overview(0, 512); settle(s); return s }
export function settle(s) { while (s.nextTile() >= 0); while (s.scatter(64)); }
export function stream(s, n = 1) { while (n-- > 0 && s.nextTile() >= 0); s.scatter(1) }

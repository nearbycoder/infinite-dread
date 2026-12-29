// Copies the numbers the interface quotes out of the simulation's own table, so a card never lies. node tools/kit.mjs
// Run it after changing sim/content/abilities.blood. A test fails if you forget.
import fs from 'node:fs'
const root = new URL('..', import.meta.url), src = fs.readFileSync(new URL('sim/content/abilities.blood', root), 'utf8')
export const rows = [...src.slice(src.indexOf('pub const ABILITY:')).matchAll(/Ability \{([^}]*)\}/g)].slice(0, 54).map((m) => { const v = Object.fromEntries(m[1].split(',').map((p) => p.split(':').map((q) => q.trim()))); return ['dmg', 'cd', 'count', 'radius', 'pierce'].map((k) => +v[k]) })
if (import.meta.url === `file://${process.argv[1]}`) fs.writeFileSync(new URL('web/src/kit.js', root), `// Written by tools/kit.mjs from sim/content/abilities.blood. Damage, seconds between casts, how many, how wide, how many it passes through.\nexport const KIT = ${JSON.stringify(rows)}\n`)

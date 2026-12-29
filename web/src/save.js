// One JSON document in localStorage. Exported as text so it can travel between browsers.
const KEY = 'infinite-dread/1'
const BLANK = { v: 1, embers: 0, earned: 0, refuge: 0, heroes: [0, 1, 2], hero: 0, fusions: [], foes: {}, bosses: {}, regions: [0], best: {}, runs: 0, kills: 0, time: 0, deaths: 0, feats: [], settings: { quality: 'auto', master: .8, music: .55, sfx: .7, sens: 1, invert: false, shake: 1, numbers: true, contrast: false, text: 1, still: null, safe: false, binds: {} } }
const merge = (s) => ({ ...structuredClone(BLANK), ...s, settings: { ...BLANK.settings, ...s?.settings } })
// A pasted save is a stranger's text: keep known fields, numbers as numbers, key names as key names.
const nums = (a) => (Array.isArray(a) ? a.filter(Number.isFinite) : [])
const table = (o, f) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => /^\w{1,24}$/.test(k) && f(v)))
function clean(s) {
  const o = {}; for (const [k, v] of Object.entries(BLANK)) if (typeof v === 'number' && Number.isFinite(s[k])) o[k] = s[k]
  o.heroes = [...new Set([0, 1, 2, ...nums(s.heroes)])]; o.fusions = nums(s.fusions); o.regions = nums(s.regions); o.foes = table(s.foes, Number.isFinite); o.bosses = table(s.bosses, Number.isFinite)
  o.feats = (Array.isArray(s.feats) ? s.feats : []).filter((f) => /^\w{1,12}$/.test(f)); o.best = Object.fromEntries(Object.entries(s.best ?? {}).filter(([k]) => /^m\d$/.test(k)).map(([k, r]) => [k, table(r, Number.isFinite)]))
  o.settings = table(s.settings, (v) => typeof v === 'boolean' || Number.isFinite(v)); if (['auto', 'low', 'medium', 'high', 'ultra'].includes(s.settings?.quality)) o.settings.quality = s.settings.quality; o.settings.binds = table(s.settings?.binds, (v) => /^\w{1,24}$/.test(v)); return o
}
export function load() { try { return merge(JSON.parse(localStorage.getItem(KEY)) ?? {}) } catch { return merge({}) } }
export function store(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true } catch { return false } }
export const exportText = (s) => btoa(unescape(encodeURIComponent(JSON.stringify(s))))
export function importText(t) { const s = JSON.parse(decodeURIComponent(escape(atob(t.trim())))); if (s?.v !== 1 || !Array.isArray(s.fusions) || typeof s.embers !== 'number') throw new Error('That is not an Infinite Dread save.'); return merge(clean(s)) }

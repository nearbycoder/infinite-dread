// Renders the instruments away from the game's thread and hands each over as soon as it is done.
import { BANK, bake } from './bank.js'
import { NOISES } from './noises.js'
export const ALL = { ...BANK, ...NOISES }
/** What the title and the first minute need comes first. */
export const ORDER = [...new Set(['tap', 'gem', 'strings', 'celesta', 'harp', 'ooh', 'bell', 'wind', 'sub', 'drone', 'kill', 'hit', 'swing', 'horn', 'pluck', 'taiko', 'dash', 'jump', 'touch', 'step', 'killBig', 'land', 'ring', 'hurt', 'spicc', 'bass', 'tom', 'frame', 'shaker', 'crit', 'coin', 'voice', ...Object.keys(ALL)])].filter((k) => ALL[k])
export const parcel = (inst) => inst.zones.flatMap((z) => (z.r ? [z.l.buffer, z.r.buffer] : [z.l.buffer]))
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = ({ data }) => { for (const k of ORDER.filter((_, i) => i % data.of === data.part)) { const inst = bake(k, ALL[k]); self.postMessage({ add: k, inst }, parcel(inst)) } self.close() }

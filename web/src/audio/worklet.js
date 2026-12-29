// The audio thread's side of the wire. One node plays everything, so nothing is created or leaked while the game runs.
import { Engine } from './engine.js'
import { Score } from './score.js'
import { Fx } from './fx.js'
/** The whole instrument, independent of where it runs: the tools drive the same class. */
export class Player {
  constructor(sr) { this.eng = new Engine(sr); this.score = new Score(this.eng); this.fx = new Fx(this.eng, this.score); this.tape = null }
  tell(m) {
    const { eng, score, fx } = this; if (m instanceof Float32Array) return fx.frame(m)
    if (m.tape) this.tape = m.tape; else if (m.add) eng.add(m.add, m.inst); else if (m.vol) Object.assign(eng.vol, m.vol); else if (m.region != null) score.want = m.region; else if (m.ui != null) fx.ui(m.ui); else if (m.cue) fx[m.cue]?.(m.with); else if (m.duck != null) { eng.fxTo = m.duck ? .3 : 1; eng.musicTo = m.duck ? .6 : 1 }
  }
  /** A tape is a list of [seconds, message], for rendering a scene exactly the same way every time. */
  process(l, r, n) { if (this.tape) while (this.tape.length && this.tape[0][0] <= this.eng.time / this.eng.sr) this.tell(this.tape.shift()[1]); this.score.run(n); this.fx.run(n); this.eng.process(l, r, n) }
}
if (globalThis.registerProcessor) registerProcessor('dread', class extends AudioWorkletProcessor {
  constructor() { super(); this.p = new Player(sampleRate); this.spare = new Float32Array(128); this.t = 0; this.port.onmessage = ({ data }) => { if (data.ask) this.port.postMessage({ live: this.p.eng.live, most: this.p.eng.most, started: this.p.eng.started, stolen: this.p.eng.stolen, bank: this.p.eng.bank.size, mode: this.p.score.mode, sec: this.p.score.sec, tier: this.p.score.tier, region: this.p.score.region, time: this.p.eng.time / sampleRate, gr: this.p.eng.gr }); else this.p.tell(data) } }
  process(_, out) { const [l, r] = out[0]; for (let i = 0; i < l.length; i += 128) this.p.process(l.length === 128 ? l : l.subarray(i, i + 128), r ?? this.spare, Math.min(128, l.length - i)); return true }
})

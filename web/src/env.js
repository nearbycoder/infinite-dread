// Light, weather and mood: two palettes per region, a slow day between them, and the Dread pulling everything red.
import { lerp, mix3, clamp, smooth } from './math.js'
// Each half: sky overhead, sky at the horizon, sun (or moon), light from everywhere else. Linear light, not screen colours.
// Then: haze per metre, water, grade, cloud cover, and how strongly passing clouds dim the ground.
const P = [
  { day: [[.036, .150, .53], [.44, .58, .72], [3.9, 2.95, 1.80], [.24, .35, .57]], night: [[.010, .022, .070], [.055, .10, .22], [.80, 1.08, 1.85], [.13, .19, .36]], fog: .0019, sea: [.025, .10, .13], grade: [1.02, 1.0, .98], cover: .50, shade: .50 }, // golden, wide, a little sad
  { day: [[.045, .15, .16], [.26, .42, .30], [3.1, 3.0, 1.75], [.17, .30, .28]], night: [[.006, .030, .045], [.028, .135, .145], [.70, 1.35, 1.45], [.11, .22, .26]], fog: .0050, sea: [.02, .09, .07], grade: [.97, 1.03, .98], cover: .62, shade: .30 }, // shafts of green light
  { day: [[.050, .22, .60], [.72, .69, .62], [4.5, 3.45, 2.15], [.38, .38, .44]], night: [[.014, .020, .065], [.15, .115, .19], [1.05, 1.12, 1.70], [.18, .19, .33]], fog: .0025, sea: [.05, .15, .16], grade: [1.03, 1.0, .95], cover: .30, shade: .30 }, // bleached noon, violet nights
  { day: [[.040, .026, .036], [.60, .190, .042], [2.9, 1.55, .80], [.175, .155, .190]], night: [[.012, .008, .016], [.33, .082, .016], [1.55, .95, .72], [.125, .110, .150]], fog: .0044, sea: [.08, .03, .02], grade: [1.05, .98, .94], cover: .80, shade: .35 }, // the sky is lit from below
  { day: [[.060, .19, .50], [.52, .68, .90], [3.1, 2.85, 2.65], [.34, .47, .68]], night: [[.008, .038, .100], [.085, .23, .36], [.92, 1.32, 1.95], [.16, .27, .46]], fog: .0032, sea: [.03, .13, .20], grade: [.98, 1.0, 1.04], cover: .46, shade: .42 }, // hard blue cold, and lights in the night
  { day: [[.055, .155, .185], [.36, .52, .44], [2.5, 2.6, 1.85], [.21, .34, .35]], night: [[.008, .030, .045], [.045, .16, .155], [.65, 1.28, 1.25], [.11, .22, .26]], fog: .0052, sea: [.025, .11, .10], grade: [.97, 1.02, 1.0], cover: .72, shade: .35 }, // drowned green
  { day: [[.070, .010, .034], [.56, .085, .075], [3.0, 1.45, 1.10], [.20, .135, .25]], night: [[.034, .004, .018], [.30, .036, .050], [1.80, .85, .85], [.155, .100, .185]], fog: .0042, sea: [.11, .015, .02], grade: [1.05, .96, .97], cover: .66, shade: .30 }, // wine and lamplight
  { day: [[.007, .006, .040], [.120, .060, .31], [1.95, 1.80, 2.9], [.130, .140, .34]], night: [[.005, .005, .034], [.110, .058, .30], [1.60, 1.60, 2.8], [.125, .140, .35]], fog: .0032, sea: [.03, .015, .09], grade: [.99, .97, 1.05], cover: .34, shade: .20 }, // no sun has ever risen here
  { day: [[.016, .062, .100], [.095, .37, .36], [1.45, 2.25, 2.2], [.19, .33, .42]], night: [[.006, .028, .052], [.030, .20, .22], [.62, 1.55, 1.65], [.12, .25, .33]], fog: .0050, sea: [.015, .12, .12], grade: [.96, 1.03, 1.03], cover: .68, shade: .22 }, // under the sea, almost
  { day: [[.062, .050, .050], [.62, .35, .15], [3.2, 2.15, 1.20], [.25, .235, .25]], night: [[.022, .016, .019], [.26, .135, .062], [1.45, 1.10, .88], [.185, .16, .185]], fog: .0040, sea: [.07, .05, .03], grade: [1.04, 1.0, .94], cover: .76, shade: .40 }, // brass and smoke
]
export const DAY = 460
export function mood(h, H, clock, st, k = 0.02) {
  const w = h.slice(H.blend, H.blend + 10), mixAll = (f) => { const o = [0, 0, 0]; for (let i = 0; i < 10; i++) if (w[i]) { const c = f(P[i]); for (let n = 0; n < 3; n++) o[n] += c[n] * w[i] } return o }, one = (f) => P.reduce((a, p, i) => a + p[f] * w[i], 0)
  const t = ((h[H.time] / DAY) + 0.35) % 1, el = Math.sin(t * 6.283), night = smooth(0.05, -0.45, el), dusk = smooth(0.50, 0.02, Math.abs(el - 0.02))
  let [top, low, sunCol, amb] = [0, 1, 2, 3].map((c) => mix3(mixAll((p) => p.day[c]), mixAll((p) => p.night[c]), night)); const sea = mixAll((p) => p.sea), grade = mixAll((p) => p.grade), fogD = one('fog')
  st.eclipse = lerp(st.eclipse ?? 0, h[H.event] === 3 ? 1 : 0, k); const ec = st.eclipse
  // High at noon and midnight, low and red as one hands over to the other. Swings across and back, so no moment is a jump.
  const az = 3.1 + 0.8 * Math.cos(t * 6.2832 - 0.323), elev = 0.27 + 0.50 * Math.abs(el), warm = dusk * (1 - ec)
  sunCol = mix3(sunCol, [sunCol[0] * 1.02 + .25, sunCol[1] * .58, sunCol[2] * .30], warm * .85); low = mix3(low, [low[0] * .85 + .22, low[1] * .62 + .035, low[2] * .72 + .03], warm * .8); top = mix3(top, [top[0] * .75 + .035, top[1] * .55, top[2] * .8 + .03], warm * .6); amb = mix3(amb, [amb[0] * .90 + .03, amb[1] * .78, amb[2] * .95], warm * .6)
  sunCol = mix3(sunCol, [2.3, .34, .18], ec * .85); top = mix3(top, [.06, .0, .012], ec * .9); low = mix3(low, [.52, .06, .035], ec * .85); amb = mix3(amb, [.30, .15, .18], ec * .8)
  const dread = clamp(h[H.time] / 1300 + h[H.foes] / 40000, 0, 1)
  return { sun: [Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev)], sunCol, top, low, fog: mix3(low, amb, .5), fogD, amb, sea, grade, sat: 1.10 - night * .04, night, dread, eclipse: ec, exposure: 1.0 + night * .30 + ec * .10, wind: 1 + ec * .8, cover: lerp(one('cover'), .85, ec * .6), shade: one('shade') * (1 - night * .35), aurora: night * w[4] * (1 - ec), nebula: w[7] * (1 - ec), hurt: h[H.hurt], low_hp: h[H.alive] ? clamp(1 - h[H.hp] / h[H.maxHp] / .35, 0, 1) : .8 }
}

// Light, weather and mood: a palette per region, a slow day, and the Dread pulling everything red.
import { lerp, mix3, clamp, smooth } from './math.js'
const P = [ // sky top, sky low, sun, ambient, fog density, water, grade
  [[.050, .095, .20], [.52, .31, .19], [2.35, 1.38, .74], [.18, .25, .40], .0025, [.03, .09, .11], [1.04, 1.0, .97]],
  [[.030, .080, .095], [.17, .25, .19], [1.55, 1.35, .80], [.13, .21, .21], .0062, [.02, .08, .07], [.97, 1.03, .98]],
  [[.085, .13, .21], [.66, .40, .20], [3.0, 1.95, 1.05], [.24, .23, .28], .0030, [.06, .14, .15], [1.05, 1.0, .93]],
  [[.045, .025, .032], [.44, .12, .05], [2.0, .92, .46], [.19, .13, .15], .0050, [.08, .03, .02], [1.06, .97, .93]],
  [[.070, .15, .27], [.42, .52, .64], [1.75, 1.65, 1.70], [.26, .35, .52], .0042, [.03, .13, .20], [.96, 1.0, 1.06]],
  [[.040, .10, .12], [.26, .34, .29], [1.5, 1.42, 1.02], [.17, .25, .27], .0064, [.03, .11, .11], [.96, 1.02, 1.0]],
  [[.060, .012, .028], [.50, .085, .07], [2.2, .88, .66], [.21, .12, .17], .0050, [.11, .015, .02], [1.07, .95, .96]],
  [[.012, .008, .040], [.12, .055, .26], [.95, .74, 1.85], [.14, .11, .30], .0044, [.03, .015, .09], [.99, .96, 1.07]],
  [[.014, .040, .070], [.075, .25, .27], [.80, 1.08, 1.2], [.14, .21, .29], .0066, [.015, .12, .12], [.95, 1.03, 1.04]],
  [[.050, .040, .036], [.46, .26, .11], [2.1, 1.35, .70], [.20, .18, .17], .0052, [.07, .05, .03], [1.06, 1.0, .92]],
]
export const DAY = 460
export function mood(h, H, clock, st, k = 0.02) {
  const w = h.slice(H.blend, H.blend + 10), mixAll = (k) => { const o = [0, 0, 0]; for (let i = 0; i < 10; i++) for (let c = 0; c < 3; c++) o[c] += P[i][k][c] * w[i]; return o }
  let top = mixAll(0), low = mixAll(1), sunCol = mixAll(2), amb = mixAll(3), sea = mixAll(5), grade = mixAll(6), fogD = 0; for (let i = 0; i < 10; i++) fogD += P[i][4] * w[i]
  const t = ((h[H.time] / DAY) + 0.35) % 1, el = Math.sin(t * 6.283), night = smooth(0.05, -0.45, el), dusk = smooth(0.55, 0.05, Math.abs(el - 0.05))
  st.eclipse = lerp(st.eclipse ?? 0, h[H.event] === 3 ? 1 : 0, k); const ec = st.eclipse
  const az = 2.3 + t * 1.6, elev = 0.42 + 0.34 * Math.abs(el)
  sunCol = mix3(sunCol, [sunCol[0] * 1.05, sunCol[1] * .78, sunCol[2] * .55], dusk * .6); sunCol = mix3(sunCol, [.42, .56, 1.0], night * .88)
  top = mix3(top, [top[0] * .10, top[1] * .13, top[2] * .26], night); low = mix3(low, [low[0] * .13 + .02, low[1] * .17 + .03, low[2] * .32 + .08], night); amb = mix3(amb, [amb[0] * .34, amb[1] * .44, amb[2] * .72], night)
  sunCol = mix3(sunCol, [1.5, .22, .12], ec * .85); top = mix3(top, [.05, .0, .01], ec * .9); low = mix3(low, [.42, .05, .03], ec * .85); amb = mix3(amb, [.26, .13, .15], ec * .8)
  const dread = clamp(h[H.time] / 1300 + h[H.foes] / 40000, 0, 1)
  return { sun: [Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev)], sunCol, top, low, fog: mix3(low, amb, .35), fogD, amb, sea, grade, sat: 1.12 - night * .1, night, dread, eclipse: ec, exposure: 1.0 + night * .35 + ec * .15, wind: 1 + ec * .8, hurt: h[H.hurt], low_hp: h[H.alive] ? clamp(1 - h[H.hp] / h[H.maxHp] / .35, 0, 1) : .8 }
}

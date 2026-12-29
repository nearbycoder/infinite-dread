// Turns burst records from the simulation into particles. One record is sixteen floats:
// x y z count | kind tint spread size | life up windX windZ | wide round out spare.
const TAU = Math.PI * 2, R = Math.random
/** Kinds that stand still, or that mean one exact thing and must not be thrown about. */
const EXACT = new Set([6, 7, 11])
/** Write the records into the ring `P` from `at`; returns how many particles were written. */
export function fill(P, at, size, b, clock, share) {
  let n = 0
  for (let i = 0; i < b.length; i += 16) {
    const kind = b[i + 4], exact = EXACT.has(kind), want = b[i + 3] * (exact ? 1 : share), c = Math.min(400, Math.floor(want) + (R() < want % 1 ? 1 : 0)), sp = b[i + 6], life = b[i + 8], up = b[i + 9], wide = b[i + 12]
    for (let k = 0; k < c; k++) {
      const o = at * 12, a = R() * TAU, y = R() * 1.7 - .7, r = Math.sqrt(Math.max(0, 1 - y * y)), v = sp * (.25 + .75 * R())
      // Where: anywhere in the disc, or on its rim.
      const t = wide ? R() * TAU : a, d = wide < 0 ? -wide * (.94 + .12 * R()) : wide > 0 ? wide * Math.sqrt(R()) : .1, cx = Math.cos(t), cz = Math.sin(t), turn = b[i + 13], out = b[i + 14] * (.75 + .5 * R())
      P[o] = b[i] + cx * d; P[o + 1] = b[i + 1]; P[o + 2] = b[i + 2] + cz * d; P[o + 3] = clock
      P[o + 4] = Math.cos(a) * r * v + b[i + 10] * (exact ? 1 : .6 + .6 * R()) + cx * out - cz * turn
      P[o + 5] = y * v * .7 + up * (exact ? 1 : .5 + R())
      P[o + 6] = Math.sin(a) * r * v + b[i + 11] * (exact ? 1 : .6 + .6 * R()) + cz * out + cx * turn
      P[o + 7] = life * (exact ? 1 : .6 + .8 * R()); P[o + 8] = b[i + 7] * (exact ? 1 : .6 + .8 * R()); P[o + 9] = kind; P[o + 10] = b[i + 5]; P[o + 11] = R()
      if (++at === size) at = 0; n++
    }
  }
  return n
}

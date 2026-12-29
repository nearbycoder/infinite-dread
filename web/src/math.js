// Column-major 4x4 matrices, reversed handedness kept simple: right-handed, z in 0..1.
export const perspective = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, f / (n - f), -1, 0, 0, n * f / (n - f), 0]) }
export const ortho = (r, t, n, f) => new Float32Array([1 / r, 0, 0, 0, 0, 1 / t, 0, 0, 0, 0, 1 / (n - f), 0, 0, 0, n / (n - f), 1])
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const lerp = (a, b, t) => a + (b - a) * t
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export function look(eye, at, up = [0, 1, 0]) {
  const z = norm(sub(eye, at)), x = norm(cross(up, z)), y = cross(z, x)
  return { m: new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]), x, y, z }
}
export function mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3]; return o }
export function invert(m) {
  const o = new Float32Array(16), [a, b, c, d, e, f, g, h, i, j, k, l, n, p, q, r] = m
  const A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, D = b * g - c * f, E = b * h - d * f, G = c * h - d * g, I = i * p - j * n, J = i * q - k * n, K = i * r - l * n, L = j * q - k * p, M = j * r - l * p, N = k * r - l * q
  const t = 1 / (A * N - B * M + C * L + D * K - E * J + G * I)
  o.set([(f * N - g * M + h * L) * t, (c * M - b * N - d * L) * t, (p * G - q * E + r * D) * t, (k * E - j * G - l * D) * t, (g * K - e * N - h * J) * t, (a * N - c * K + d * J) * t, (q * C - n * G - r * B) * t, (i * G - k * C + l * B) * t, (e * M - f * K + h * I) * t, (b * K - a * M - d * I) * t, (n * E - p * C + r * A) * t, (j * C - i * E - l * A) * t, (f * J - e * L - g * I) * t, (a * L - b * J + c * I) * t, (p * B - n * D - q * A) * t, (i * D - j * B + k * A) * t])
  return o
}
/** Inward-facing frustum planes: left, right, bottom, top, near, far. */
export function planes(m) {
  const o = new Float32Array(24), row = (i) => [m[i], m[i + 4], m[i + 8], m[i + 12]], w = row(3)
  ;[[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]].forEach(([r, s], i) => { const q = row(r), v = w.map((x, k) => (i === 4 ? q[k] : x + s * q[k])), l = Math.hypot(v[0], v[1], v[2]) || 1; for (let k = 0; k < 4; k++) o[i * 4 + k] = v[k] / l })
  return o
}

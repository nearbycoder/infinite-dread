// Grows the paper, wax, soot and gold leaf that the menus and the site are made of. node tools/stationery.mjs [name...]
// Everything here is arithmetic on noise. The pictures are small, tile or stretch, and live in web/art.
import { open } from './browser.mjs'
import fs from 'node:fs'
const kit = () => {
  const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), sm = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t) }, mix = (a, b, t) => a + (b - a) * t
  const h = (x, y, s) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296 }
  /** Value noise that repeats every px by py cells. */
  const vn = (x, y, px, py, s) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), m = (a, n) => ((a % n) + n) % n, q = (a, b) => h(m(a, px), m(b, py), s); return mix(mix(q(i, j), q(i + 1, j), u), mix(q(i, j + 1), q(i + 1, j + 1), u), v) }
  const fbm = (u, v, fx, fy, s, o = 5) => { let a = .5, t = 0, k = 0; for (let i = 0; i < o; i++) { t += a * vn(u * fx, v * fy, fx, fy, s + i); k += a; a *= .5; fx *= 2; fy *= 2 } return t / k }
  const make = (w, ht, f) => { const c = new OffscreenCanvas(w, ht), x = c.getContext('2d'), im = x.createImageData(w, ht), d = im.data; for (let j = 0; j < ht; j++) for (let i = 0; i < w; i++) { const r = f(i, j), o = (j * w + i) * 4; d[o] = r[0]; d[o + 1] = r[1]; d[o + 2] = r[2]; d[o + 3] = (r[3] ?? 1) * 255 } x.putImageData(im, 0, 0); return c }
  const blur = (a, w, ht, r) => { let s = a; for (let p = 0; p < 2; p++) for (const [dx, dy] of [[1, 0], [0, 1]]) { const t = new Float32Array(s.length); for (let j = 0; j < ht; j++) for (let i = 0; i < w; i++) { let v = 0; for (let k = -r; k <= r; k++) v += s[cl(j + dy * k, 0, ht - 1) * w + cl(i + dx * k, 0, w - 1)]; t[j * w + i] = v / (2 * r + 1) } s = t } return s }
  const star = (n, R, r, x, cx, cy, o = -Math.PI / 2) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = o + i * Math.PI / n, q = i % 2 ? r : R; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * q, cy + Math.sin(a) * q) } x.closePath() }
  /** A distance-to-edge frame whose sides repeat, for nine-slicing. */
  const frame = (N, S, f) => make(N, N, (i, j) => { const L = N - 2 * S, w = (a, s, k) => (fbm(((a - S) % L + L) % L / L, .5, k, 1, s, 4) - .5) * 2, e = [j, N - 1 - j, i, N - 1 - i]; return f(e, (k, s, q) => w(k < 2 ? i : j, s + k * 7, q), i, j) })
  return {
    paper() {
      const N = 1024, c = make(N, N, (i, j) => { const u = i / N, v = j / N, a = fbm(u, v, 3, 3, 1), b = fbm(u, v, 9, 9, 20, 4), fib = fbm(u, v, 14, 90, 40, 3), g = h(i, j, 9), l = 1 + (a - .5) * .15 + (b - .5) * .08 + (fib - .5) * .035 + (g - .5) * .012, w = (a - .5) * 10; return [233 * l + w * .3, 221 * l, 193 * l - w] }), x = c.getContext('2d')
      for (let k = 0; k < 900; k++) { const a = h(k, 1, 5) * N, b = h(k, 2, 5) * N, t = h(k, 3, 5) * 6.3, l = 8 + h(k, 4, 5) * 26; x.strokeStyle = h(k, 5, 5) > .5 ? '#5a3f2414' : '#fffaf01c'; x.lineWidth = .7; for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { x.beginPath(); x.moveTo(a + ox, b + oy); x.quadraticCurveTo(a + ox + Math.cos(t) * l * .5 + 3, b + oy + Math.sin(t) * l * .5 - 3, a + ox + Math.cos(t) * l, b + oy + Math.sin(t) * l); x.stroke() } }
      for (let k = 0; k < 9; k++) { const a = h(k, 7, 5) * N, b = h(k, 8, 5) * N, r = 3 + h(k, 9, 5) ** 3 * 34; for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { const g = x.createRadialGradient(a + ox, b + oy, 0, a + ox, b + oy, r); g.addColorStop(0, '#8a5a281c'); g.addColorStop(.7, '#8a5a280e'); g.addColorStop(1, '#8a5a2800'); x.fillStyle = g; x.fillRect(a + ox - r, b + oy - r, r * 2, r * 2) } }
      return [c, .74]
    },
    // Cut on three sides, torn at the foot.
    deckle() { return [frame(384, 96, (e, w) => { const cut = [w(0, 3, 12) * 4 + 6, w(1, 5, 5) * 13 + w(1, 9, 22) * 5 + w(1, 12, 60) * 2.5 + 15, w(2, 3, 12) * 4 + 6, w(3, 3, 12) * 4 + 6]; let a = 1; for (let k = 0; k < 4; k++) a = Math.min(a, sm(-1.3, 1.3, e[k] - cut[k])); return [0, 0, 0, a] }), 1] },
    // Mourning paper: one heavy black band and a hairline inside it, printed by a tired press.
    band() { return [frame(384, 96, (e, w) => { let a = 0, m = Math.min(...e); for (let k = 0; k < 4; k++) { const r = w(k, 11, 30) * 2.2; if (e[k] - m > 40 && e[k] !== m) continue; a = Math.max(a, (e[k] === m ? 1 : 0) * Math.max(sm(17 + r, 19.5 + r, m) * sm(47 + r, 44.5 + r, m), sm(57 + r, 58.6 + r, m) * sm(62.5 + r, 61 + r, m) * .85)) } return [0, 0, 0, a] }), 1] },
    // A single rule with a nail at each corner.
    hair() { return [frame(384, 96, (e, w, i, j) => { const m = Math.min(...e), k = e.indexOf(m), r = w(k, 13, 26) * 1.6; let a = sm(37 + r, 39 + r, m) * sm(45.5 + r, 43.5 + r, m); const X = Math.min(i, 383 - i), Y = Math.min(j, 383 - j), d = Math.abs(X - 41) + Math.abs(Y - 41); if (X < 62 && Y < 62) a *= sm(24, 26, d); a = Math.max(a, sm(17, 15, d)); return [0, 0, 0, a] }), 1] },
    // Two rules, crossed at the corners like boards.
    twin() { return [frame(384, 96, (e, w, i, j) => { const X = Math.min(i, 383 - i), Y = Math.min(j, 383 - j), l = (q, c, s) => sm(c - s - .8, c - s + .8, q) * sm(c + s + .8, c + s - .8, q), r = w(X < Y ? 2 : 0, 17, 26) * 1.4; const a = Math.max(l(X + r, 30, 3.6) * sm(9, 11, Y), l(Y + r, 30, 3.6) * sm(9, 11, X), l(X + r, 48, 1.7) * sm(38, 40, Y), l(Y + r, 48, 1.7) * sm(38, 40, X)); return [0, 0, 0, a] }), 1] },
    leaf() {
      const N = 384; return [make(N, N, (i, j) => { const u = i / N, v = j / N, a = fbm(u, v, 5, 5, 60), b = fbm(u + (a - .5) * .12, v, 8, 8, 70, 4), rid = 1 - Math.abs(b - .5) * 2, fold = rid ** 14, a2 = fbm(u + .004, v + .004, 5, 5, 60), li = (a2 - a) * 16, l = .8 + (a - .5) * .7 + li + fold * .34 - sm(.62, .7, fbm(u, v, 22, 22, 80, 3)) * .16; return [cl(218 * l + 10, 40, 255), cl(162 * l + 4, 24, 240), cl(70 * l, 8, 190)] }), .8]
    },
    // Lamp black, wiped once with a thumb.
    smear() { const W = 1024, H = 256; return [make(W, H, (i, j) => { const u = i / W, v = j / H, y = Math.abs(v - .5) * 2, x = Math.abs(u - .5) * 2, st = fbm(u, v, 4, 26, 90, 4), e = fbm(u, v, 9, 5, 97, 5), a = sm(1.02, .28, y + (e - .5) * .62) * sm(1, .5, x + (st - .5) * .62 + (e - .5) * .2); return [13, 9, 10, a * (.86 + (st - .5) * .34) * .9] }), .8] },
    blot() { const N = 512; return [make(N, N, (i, j) => { const u = i / N, v = j / N, e = fbm(u, v, 6, 6, 101, 5), r = Math.hypot(u - .5, v - .5) * 2, a = sm(1, .16, r + (e - .5) * .5); return [13, 9, 10, a * .84] }), .8] },
    // What the page looks like when it is nearly finished with you.
    burn() {
      const W = 1152, H = 648; return [make(W, H, (i, j) => {
        const u = i / W, v = j / H, n = fbm(u, v, 7, 4, 110, 6), n2 = fbm(u, v, 26, 15, 120, 4), dx = Math.min(u, 1 - u) * 1.5, dy = Math.min(v, 1 - v), d = Math.min(dx, dy) + .28 * Math.min(.22, Math.hypot(Math.max(0, .2 - dx), Math.max(0, .2 - dy)) * -1 + .1) - (n - .5) * .24 - (n2 - .5) * .05
        const c = d - .022, ch = sm(.012, -.012, c), em = Math.exp(-((c / .007) ** 2)) * (.55 + n2 * .7), gl = Math.exp(-Math.max(0, c) / .042) * (1 - ch) * .5, a = Math.max(ch * .97, em, gl); const ash = 12 + n2 * 26 * ch, t = cl(em * 1.5 + gl * .9)
        return [mix(ash, 255, t), mix(ash * .72, mix(46, 168, cl(em)), t), mix(ash * .7, mix(18, 66, em), t), a]
      }), .72]
    },
    // A cut, seen from the inside.
    gash() { const W = 768, H = 192; return [make(W, H, (i, j) => { const u = i / W, v = j / H, x = (u - .5) * 2, mid = .34 + x * x * .42, st = fbm(u, v, 5, 30, 130, 4), e = fbm(u, v, 14, 4, 137, 4), th = .2 * (1 - x * x) ** .8 * (.7 + e * .6), d = (v - mid) / Math.max(.004, th), a = sm(1, .55, Math.abs(d) + (st - .5) * .9) * sm(1, .86, Math.abs(x)), hot = sm(-.9, .2, -d); return [mix(120, 235, hot), mix(8, 42, hot), mix(14, 34, hot), a] }), .84] },
    // Wax. A height field under one candle, in nine colours. Each rank has its own stamp, so colour is never the only sign.
    seals() {
      const N = 256, C = [[196, 176, 138], [74, 116, 52], [44, 88, 150], [104, 58, 142], [214, 156, 44], [30, 24, 27], [168, 20, 30], [92, 82, 76], [38, 30, 33]], sheet = new OffscreenCanvas(N * C.length, N), X = sheet.getContext('2d')
      C.forEach((col, r) => {
        const st = new OffscreenCanvas(N, N), x = st.getContext('2d'), m = N / 2; x.fillStyle = '#fff'; x.strokeStyle = '#fff'; x.lineWidth = 7
        if (r === 6 || r === 7) { x.beginPath(); x.arc(m, m, 33, 0, 7); x.lineWidth = 9; x.stroke(); for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; x.lineWidth = k % 2 ? 5 : 8; x.beginPath(); x.moveTo(m + Math.cos(a) * 43, m + Math.sin(a) * 43); x.lineTo(m + Math.cos(a) * (k % 2 ? 54 : 63), m + Math.sin(a) * (k % 2 ? 54 : 63)); x.stroke() } x.beginPath(); x.ellipse(m, m, 20, 11, 0, 0, 7); x.fill(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(m, m, 6, 0, 7); x.fill() }
        else if (r < 6) { const n = r + 1; if (n === 1) { x.beginPath(); x.arc(m, m, 22, 0, 7); x.fill() } else if (n === 2) { for (const s of [-1, 1]) { x.beginPath(); x.ellipse(m + s * 21, m, 14, 40, 0, 0, 7); x.fill() } } else { star(n, 58, n === 3 ? 20 : 25, x, m, m); x.fill(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(m, m, n > 4 ? 13 : 9, 0, 7); x.fill(); x.globalCompositeOperation = 'source-over' } if (n > 4) { x.lineWidth = 5; x.beginPath(); x.arc(m, m, 68, 0, 7); x.stroke() } }
        const s = x.getImageData(0, 0, N, N).data, ht = new Float32Array(N * N), mask = new Float32Array(N * N)
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const dx = i - m, dy = j - m, a = Math.atan2(dy, dx) / 6.2832 + .5, d = Math.hypot(dx, dy), R = 108 + (fbm(a, r * .13, 5, 8, 150 + r, 3) - .5) * 34, o = j * N + i; mask[o] = sm(R + 1.2, R - 1.2, d); const rim = sm(R, R - 15, d) * (1 - .52 * sm(r === 8 ? 96 : 88, r === 8 ? 86 : 78, d)); ht[o] = rim * 25 + s[o * 4 + 3] / 255 * 9 + (fbm(i / N, j / N, 5, 5, 170 + r, 3) - .5) * 4 }
        const b = blur(ht, N, N, 2), im = X.createImageData(N, N)
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const o = j * N + i, gx = b[o + (i < N - 1 ? 1 : 0)] - b[o - (i > 0 ? 1 : 0)], gy = b[Math.min(N * N - 1, o + N)] - b[Math.max(0, o - N)], q = 1 / Math.hypot(gx, gy, 1.7), nx = -gx * q, ny = -gy * q, nz = 1.7 * q, df = cl(nx * -.46 + ny * -.62 + nz * .63), hx = -.27, hy = -.36, hz = .89, sp = cl(nx * hx + ny * hy + nz * hz) ** 46, low = sm(6, 22, b[o]), l = .3 + df * .92, gold = r === 4 ? 1.5 : 1, em = r === 5 ? s[o * 4 + 3] / 255 : 0, base = em ? [206, 150, 46] : col
          const k = o * 4; for (let c = 0; c < 3; c++) im.data[k + c] = cl(base[c] * l * (.72 + low * .34) + sp * (r === 5 ? 90 : 120) * gold * (c === 2 ? .8 : 1), 0, 255); im.data[k + 3] = mask[o] * 255
        }
        X.putImageData(im, N * r, 0)
      })
      return [sheet, .86]
    },
  }
}
const p = await open('/blank', { width: 400, height: 300 })
await p.eval(`window.K=(${kit})();0`)
const all = await p.eval('Object.keys(K)'), want = process.argv.slice(2)
for (const n of want.length ? want : all) {
  const b = await p.eval(`(async()=>{const [c,q]=K[${JSON.stringify(n)}](),b=await c.convertToBlob({type:'image/webp',quality:q}),a=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s)})()`)
  fs.writeFileSync(`web/art/${n}.webp`, Buffer.from(b, 'base64')); console.log(n, (b.length * .75 / 1024).toFixed(0) + ' KB')
}
await p.close()

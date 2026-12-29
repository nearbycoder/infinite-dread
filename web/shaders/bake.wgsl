// Every surface in the game starts here: sixteen tiling maps grown from noise at load time.
// Red and green hold the normal, blue the roughness, alpha the height.
struct V { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) id: u32 }
@vertex fn vs(@builtin(vertex_index) i: u32, @builtin(instance_index) k: u32) -> V { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); var o: V; o.pos = vec4f(p * vec2f(2, -2) + vec2f(-1, 1), 0, 1); o.uv = p; o.id = k; return o; }
fn wrap(p: vec2f, per: vec2f) -> vec2f { return p - floor(p / per) * per; }
fn h1(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn h2(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
fn pn(p: vec2f, per: vec2f) -> f32 {
  let i = floor(p); let f = p - i; let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(h1(wrap(i, per)), h1(wrap(i + vec2f(1, 0), per)), u.x), mix(h1(wrap(i + vec2f(0, 1), per)), h1(wrap(i + vec2f(1, 1), per)), u.x), u.y);
}
fn pf(uv: vec2f, per: vec2f, oct: i32) -> f32 { var a = 0.5; var s = 0.0; var n = 0.0; var r = per; for (var i = 0; i < oct; i++) { s += a * pn(uv * r + f32(i) * 0.0, r); n += a; a *= 0.52; r *= 2.0; } return s / n; }
fn ridge(x: f32, w: f32) -> f32 { return 1.0 - smoothstep(0.0, w, abs(x - 0.5)); }
struct C { a: f32, b: f32, id: vec2f, to: vec2f }
fn cell(uv: vec2f, per: vec2f, j: f32) -> C {
  let p = uv * per; let i = floor(p); var o = C(9.0, 9.0, vec2f(0), vec2f(0));
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let g = i + vec2f(f32(x), f32(y)); let w = wrap(g, per); let c = g + 0.5 + (h2(w + 7.0) - 0.5) * j - p; let d = length(c); if (d < o.a) { o.b = o.a; o.a = d; o.id = w; o.to = c; } else if (d < o.b) { o.b = d; } } }
  return o;
}
/// x: height, y: roughness.
fn H(u: vec2f, id: u32) -> vec2f {
  let big = pf(u, vec2f(4, 4), 5); let fine = pf(u, vec2f(32, 32), 4);
  switch id {
    case 0u: { let q = u * 56.0 + (big - 0.5) * 0.7; let a = abs(sin(q.x * 3.1416)); let b = abs(sin(q.y * 3.1416)); let over = step(0.5, fract((floor(q.x) + floor(q.y)) * 0.5)); let t = mix(a * (0.6 + 0.4 * b), b * (0.6 + 0.4 * a), over); let fold = pf(u, vec2f(3, 2), 3); return vec2f(t * 0.30 + fine * 0.18 + fold * 0.52, 0.93 - t * 0.08); }
    case 1u: { let c = cell(u, vec2f(11, 11), 0.8); let dent = smoothstep(0.0, 0.75, c.a); let sc = pow(pn(vec2f(u.x * 7.0, u.y * 210.0), vec2f(7, 210)), 7.0) + pow(pn(vec2f(u.x * 190.0 + sin(u.y * 6.2832) * 7.0, u.y * 5.0), vec2f(190, 5)), 9.0); let grime = pf(u, vec2f(6, 6), 5); return vec2f(0.55 + dent * 0.20 - sc * 0.20 + fine * 0.07, clamp(0.20 + grime * 0.42 + sc * 0.3, 0.1, 0.9)); }
    case 2u: { let c = cell(u, vec2f(34, 34), 0.95); let d = cell(u, vec2f(13, 9), 0.95); let w = pf(u, vec2f(5, 22), 4); return vec2f(smoothstep(0.02, 0.35, c.b - c.a) * 0.28 + smoothstep(0.0, 0.22, d.b - d.a) * 0.22 + w * 0.34 + big * 0.2, 0.46 + fine * 0.26); }
    case 3u: { let g = pf(u, vec2f(20, 4), 5); let c = cell(u, vec2f(15, 15), 0.9); let pit = (1.0 - smoothstep(0.05, 0.30, c.a)) * step(0.62, h1(c.id)); let cr = ridge(pf(u, vec2f(5, 3), 5), 0.022) * smoothstep(0.42, 0.62, big); return vec2f(0.62 + g * 0.30 - pit * 0.42 - cr * 0.5 + fine * 0.08, 0.60 + g * 0.2 + pit * 0.2); }
    case 4u: { let c = cell(u, vec2f(7, 7), 1.0); let chip = h1(c.id) * 0.22 + dot(c.to, h2(c.id) - 0.5) * 0.35; let cr = ridge(pf(u, vec2f(4, 4), 6), 0.018); return vec2f(big * 0.42 + fine * 0.26 + chip - cr * 0.38 + 0.12, 0.84 + fine * 0.14); }
    case 5u: { let wa = pf(u, vec2f(3, 2), 4); let x = u.x * 9.0 + wa * 2.4; let ring = abs(fract(x) - 0.5) * 2.0; let g = pn(vec2f(u.x * 96.0 + wa * 9.0, u.y * 5.0), vec2f(96, 5)); let sp = ridge(pn(vec2f(u.x * 13.0 + wa * 2.0, u.y * 2.0), vec2f(13, 2)), 0.05); return vec2f(0.30 + pow(ring, 0.6) * 0.34 + g * 0.30 - sp * 0.42 + fine * 0.06, 0.76 + g * 0.16); }
    case 6u: { let c = cell(u, vec2f(13, 13), 0.95); let e = cell(u + 0.37, vec2f(21, 21), 0.95); let r = h2(c.id) - 0.5; let leaf = 1.0 - c.a * 1.05 + dot(c.to, r) * 1.1; let vein = ridge(fract(abs(dot(c.to, normalize(r + 0.01))) * 3.0), 0.12); let s2 = 1.0 - e.a; return vec2f(max(leaf * 0.85, s2 * 0.62) + vein * 0.03 + h1(c.id) * 0.12, 0.52 + h1(c.id) * 0.2); }
    case 7u: { let c = cell(u, vec2f(5, 7), 1.0); let r = h2(c.id) - 0.5; let cr = ridge(pf(u, vec2f(6, 6), 5), 0.012); return vec2f(0.5 + dot(c.to, r) * 1.0 - cr * 0.12 + fine * 0.02, 0.10 + h1(c.id) * 0.12 + cr * 0.4); }
    case 8u: { let wa = pf(u, vec2f(6, 4), 3); let a = pn(vec2f(u.x * 110.0 + wa * 13.0, u.y * 9.0), vec2f(110, 9)); let b = pn(vec2f(u.x * 34.0 + wa * 9.0, u.y * 4.0), vec2f(34, 4)); return vec2f(a * 0.42 + b * 0.42 + big * 0.16, 0.82 - a * 0.14); }
    case 9u: { let c = cell(u, vec2f(9, 14), 0.75); let pl = smoothstep(0.0, 0.16, c.b - c.a); let g = pf(u, vec2f(40, 12), 3); return vec2f(pl * 0.42 + (1.0 - c.a) * 0.24 + g * 0.16 + 0.1, 0.24 + g * 0.22 + (1.0 - pl) * 0.4); }
    case 10u: { let row = floor(u.y * 6.0); let q = vec2f(u.x * 4.0 + 0.5 * (row % 2.0) + (h1(vec2f(row, 3.0)) - 0.5) * 0.0, u.y * 6.0) + (vec2f(fine, big) - 0.5) * 0.06; let i = vec2f(wrap(floor(q), vec2f(4, 6))); let f = fract(q); let e = min(min(f.x, 1.0 - f.x) * 1.5, min(f.y, 1.0 - f.y)); let b = smoothstep(0.02, 0.11, e + (fine - 0.5) * 0.05); let t = h2(i + 5.0) - 0.5; let cr = ridge(pf(u, vec2f(5, 5), 6), 0.014) * step(0.5, h1(i)); return vec2f(b * (0.48 + h1(i) * 0.2 + dot(f - 0.5, t) * 0.24) + fine * 0.14 + big * 0.14 - cr * 0.2, 0.88 - b * 0.1 + fine * 0.08); }
    case 11u: { var h = big * 0.34 + fine * 0.22; let c = cell(u, vec2f(17, 17), 0.95); let e = cell(u + 0.21, vec2f(34, 34), 0.95); let p1 = step(0.55, h1(c.id)) * smoothstep(0.40, 0.12, c.a); let p2 = step(0.5, h1(e.id)) * smoothstep(0.42, 0.14, e.a); h = max(h, max(p1 * (0.62 + 0.3 * h1(c.id + 3.0)), p2 * 0.55)); return vec2f(h, 0.94 - max(p1, p2) * 0.26); }
    case 12u: { var h = 0.0; for (var i = 0; i < 5; i++) { let a = f32(i); let q = select(vec2f(u.x * 60.0 + sin(u.y * 6.2832 + a * 2.0) * (4.0 + a * 2.0), u.y * 14.0), vec2f(u.y * 60.0 + sin(u.x * 6.2832 + a) * (4.0 + a * 2.0), u.x * 14.0), i % 2 == 0); h = max(h, pn(q + a * 13.0, vec2f(60, 14)) * (0.62 + a * 0.09)); } let c = cell(u, vec2f(12, 12), 1.0); let lf = step(0.8, h1(c.id)) * smoothstep(0.35, 0.2, c.a); return vec2f(h * 0.72 + big * 0.24 + lf * 0.1, 0.90 - lf * 0.2); }
    case 13u: { let wa = pf(u, vec2f(3, 3), 5); let y = u.y * 9.0 + wa * 3.0; let st = fract(y); let ledge = smoothstep(0.0, 0.2, st) * (1.0 - smoothstep(0.72, 1.0, st)); let c = cell(u, vec2f(9, 5), 1.0); let fr = 1.0 - smoothstep(0.0, 0.10, c.b - c.a); return vec2f(ledge * 0.34 + h1(vec2f(wrap(vec2f(floor(y)), vec2f(9)).x, 1.0)) * 0.12 + fine * 0.24 + wa * 0.26 - fr * 0.22 + 0.08, 0.86 + fine * 0.1); }
    case 14u: { let wa = pf(u, vec2f(3, 3), 4); let y = u.y * 14.0 + u.x * 2.0 + wa * 4.0; let r = 0.5 + 0.5 * sin(y * 6.2832); let g = pn(u * 256.0, vec2f(256)); return vec2f(pow(r, 1.5) * 0.34 + big * 0.4 + g * 0.08, 0.80 + g * 0.14); }
    default: { let a = pf(u, vec2f(5, 5), 4); let b = pf(u + 0.5, vec2f(9, 9), 3); let c = cell(u + (vec2f(a, b) - 0.5) * 0.10, vec2f(6, 6), 0.9); let d = cell(u + (vec2f(b, a) - 0.5) * 0.10, vec2f(9, 9), 0.9); return vec2f(a * 0.6 + b * 0.4, pow(1.0 - smoothstep(0.0, 0.42, c.b - c.a), 2.2) * 0.75 + pow(1.0 - smoothstep(0.0, 0.40, d.b - d.a), 2.6) * 0.45); }
  }
}
const BUMP = array<f32, 16>(5.0, 3.2, 5.0, 6.0, 9.0, 5.5, 9.0, 10.0, 6.0, 8.0, 12.0, 11.0, 9.0, 14.0, 9.0, 8.0);
@fragment fn fs(v: V) -> @location(0) vec4f {
  let e = 1.0 / 512.0; let c = H(v.uv, v.id); let x = H(fract(v.uv + vec2f(e, 0)), v.id).x - H(fract(v.uv - vec2f(e, 0) + 1.0), v.id).x; let y = H(fract(v.uv + vec2f(0, e)), v.id).x - H(fract(v.uv - vec2f(0, e) + 1.0), v.id).x;
  let n = normalize(vec3f(-x * BUMP[v.id], -y * BUMP[v.id], 1.0)); 
  if (v.id == 15u) { return vec4f(n.xy * 0.5 + 0.5, c.x, clamp(c.y, 0.0, 1.0)); }
  return vec4f(n.xy * 0.5 + 0.5, clamp(c.y, 0.0, 1.0), clamp(c.x, 0.0, 1.0));
}
@group(0) @binding(0) var up: texture_2d<f32>;
@group(0) @binding(1) var us: sampler;
@fragment fn shrink(v: V) -> @location(0) vec4f { return textureSampleLevel(up, us, v.uv, 0.0); }

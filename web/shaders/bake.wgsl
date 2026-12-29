// Every surface in the game starts here: twenty-two tiling maps grown from noise at load time,
// a block of 3D noise for clouds and mist, and a map of which land is which.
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
    case 0u: { let q = u * 56.0 + (big - 0.5) * 0.7; let a = abs(sin(q.x * 3.1416)); let b = abs(sin(q.y * 3.1416)); let over = step(0.5, fract((floor(q.x) + floor(q.y)) * 0.5)); let t = mix(a * (0.6 + 0.4 * b), b * (0.6 + 0.4 * a), over); let fold = pf(u, vec2f(3, 2), 3); return vec2f(t * 0.09 + fine * 0.20 + fold * 0.62 + 0.05, 0.92 - t * 0.05); }
    case 1u: { let c = cell(u, vec2f(11, 11), 0.8); let dent = smoothstep(0.0, 0.75, c.a); let sc = pow(pn(vec2f(u.x * 7.0, u.y * 210.0), vec2f(7, 210)), 7.0) + pow(pn(vec2f(u.x * 190.0 + sin(u.y * 6.2832) * 7.0, u.y * 5.0), vec2f(190, 5)), 9.0); let grime = pf(u, vec2f(6, 6), 5); return vec2f(0.55 + dent * 0.20 - sc * 0.20 + fine * 0.07, clamp(0.20 + grime * 0.42 + sc * 0.3, 0.1, 0.9)); }
    case 2u: { let c = cell(u, vec2f(34, 34), 0.95); let d = cell(u, vec2f(13, 9), 0.95); let w = pf(u, vec2f(5, 22), 4); return vec2f(smoothstep(0.02, 0.35, c.b - c.a) * 0.09 + smoothstep(0.0, 0.22, d.b - d.a) * 0.09 + w * 0.40 + big * 0.36, 0.46 + fine * 0.26); }
    case 3u: { let g = pf(u, vec2f(20, 4), 5); let c = cell(u, vec2f(15, 15), 0.9); let pit = (1.0 - smoothstep(0.05, 0.30, c.a)) * step(0.62, h1(c.id)); let cr = ridge(pf(u, vec2f(5, 3), 5), 0.022) * smoothstep(0.42, 0.62, big); return vec2f(0.62 + g * 0.30 - pit * 0.42 - cr * 0.5 + fine * 0.08, 0.60 + g * 0.2 + pit * 0.2); }
    case 4u: { let c = cell(u, vec2f(7, 7), 1.0); let chip = h1(c.id) * 0.22 + dot(c.to, h2(c.id) - 0.5) * 0.35; let cr = ridge(pf(u, vec2f(4, 4), 6), 0.018); return vec2f(big * 0.42 + fine * 0.26 + chip - cr * 0.38 + 0.12, 0.84 + fine * 0.14); }
    case 5u: { let wa = pf(u, vec2f(3, 2), 4); let x = u.x * 9.0 + wa * 2.4; let ring = abs(fract(x) - 0.5) * 2.0; let g = pn(vec2f(u.x * 96.0 + wa * 9.0, u.y * 5.0), vec2f(96, 5)); let sp = ridge(pn(vec2f(u.x * 13.0 + wa * 2.0, u.y * 2.0), vec2f(13, 2)), 0.05); return vec2f(0.30 + pow(ring, 0.6) * 0.34 + g * 0.30 - sp * 0.42 + fine * 0.06, 0.76 + g * 0.16); }
    case 6u: { let c = cell(u, vec2f(13, 13), 0.95); let e = cell(u + 0.37, vec2f(21, 21), 0.95); let r = h2(c.id) - 0.5; let leaf = 1.0 - c.a * 1.05 + dot(c.to, r) * 1.1; let vein = ridge(fract(abs(dot(c.to, normalize(r + 0.01))) * 3.0), 0.12); let s2 = 1.0 - e.a; return vec2f(max(leaf * 0.85, s2 * 0.62) + vein * 0.03 + h1(c.id) * 0.12, 0.52 + h1(c.id) * 0.2); }
    case 7u: { let c = cell(u, vec2f(5, 7), 1.0); let r = h2(c.id) - 0.5; let cr = ridge(pf(u, vec2f(6, 6), 5), 0.012); return vec2f(0.5 + dot(c.to, r) * 1.0 - cr * 0.12 + fine * 0.02, 0.10 + h1(c.id) * 0.12 + cr * 0.4); }
    case 8u: { let wa = pf(u, vec2f(6, 4), 3); let a = pn(vec2f(u.x * 110.0 + wa * 13.0, u.y * 9.0), vec2f(110, 9)); let b = pn(vec2f(u.x * 34.0 + wa * 9.0, u.y * 4.0), vec2f(34, 4)); return vec2f(a * 0.42 + b * 0.42 + big * 0.16, 0.82 - a * 0.14); }
    case 9u: { let c = cell(u, vec2f(9, 14), 0.75); let pl = smoothstep(0.0, 0.16, c.b - c.a); let g = pf(u, vec2f(40, 12), 3); return vec2f(pl * 0.42 + (1.0 - c.a) * 0.24 + g * 0.16 + 0.1, 0.24 + g * 0.22 + (1.0 - pl) * 0.4); }
    case 10u: { let row = floor(u.y * 6.0); let q = vec2f(u.x * 4.0 + 0.5 * (row % 2.0) + (h1(vec2f(row, 3.0)) - 0.5) * 0.0, u.y * 6.0) + (vec2f(fine, big) - 0.5) * 0.06; let i = vec2f(wrap(floor(q), vec2f(4, 6))); let f = fract(q); let e = min(min(f.x, 1.0 - f.x) * 1.5, min(f.y, 1.0 - f.y)); let b = smoothstep(0.02, 0.11, e + (fine - 0.5) * 0.05); let t = h2(i + 5.0) - 0.5; let cr = ridge(pf(u, vec2f(5, 5), 6), 0.014) * step(0.5, h1(i)); return vec2f(b * (0.48 + h1(i) * 0.2 + dot(f - 0.5, t) * 0.24) + fine * 0.14 + big * 0.14 - cr * 0.2, 0.88 - b * 0.1 + fine * 0.08); }
    case 11u: { var h = big * 0.34 + fine * 0.22; let c = cell(u, vec2f(17, 17), 0.95); let e = cell(u + 0.21, vec2f(34, 34), 0.95); let p1 = step(0.80, h1(c.id)) * smoothstep(0.40, 0.20, c.a + (fine - 0.5) * 0.25); let p2 = step(0.72, h1(e.id)) * smoothstep(0.42, 0.20, e.a + (fine - 0.5) * 0.25); h = max(h, max(p1 * (0.48 + 0.2 * h1(c.id + 3.0)), p2 * 0.44)); return vec2f(h, 0.94 - max(p1, p2) * 0.26); }
    case 12u: { var h = 0.0; for (var i = 0; i < 5; i++) { let a = f32(i); let q = select(vec2f(u.x * 60.0 + sin(u.y * 6.2832 + a * 2.0) * (4.0 + a * 2.0), u.y * 14.0), vec2f(u.y * 60.0 + sin(u.x * 6.2832 + a) * (4.0 + a * 2.0), u.x * 14.0), i % 2 == 0); h = max(h, pn(q + a * 13.0, vec2f(60, 14)) * (0.62 + a * 0.09)); } let c = cell(u, vec2f(12, 12), 1.0); let lf = step(0.8, h1(c.id)) * smoothstep(0.35, 0.2, c.a); return vec2f(h * 0.72 + big * 0.24 + lf * 0.1, 0.90 - lf * 0.2); }
    case 13u: { let wa = pf(u, vec2f(3, 3), 5); let y = u.y * 9.0 + wa * 3.0; let st = fract(y); let ledge = smoothstep(0.0, 0.2, st) * (1.0 - smoothstep(0.72, 1.0, st)); let c = cell(u, vec2f(9, 5), 1.0); let fr = 1.0 - smoothstep(0.0, 0.10, c.b - c.a); return vec2f(ledge * 0.34 + h1(vec2f(wrap(vec2f(floor(y)), vec2f(9)).x, 1.0)) * 0.12 + fine * 0.24 + wa * 0.26 - fr * 0.22 + 0.08, 0.86 + fine * 0.1); }
    case 14u: { let wa = pf(u, vec2f(3, 3), 4); let y = u.y * 14.0 + u.x * 2.0 + wa * 4.0; let r = 0.5 + 0.5 * sin(y * 6.2832); let g = pn(u * 256.0, vec2f(256)); return vec2f(pow(r, 1.5) * 0.34 + big * 0.4 + g * 0.08, 0.80 + g * 0.14); }
    // 16 snow: slow drifts, a crust of wind. 17 crust: dried plates, cracked twice. 18 litter: fallen leaves over soil.
    case 16u: { let wa = pf(u, vec2f(3, 3), 4); let sw = 0.5 + 0.5 * sin((u.y * 5.0 + wa * 3.0 + u.x) * 6.2832); return vec2f(wa * 0.62 + sw * 0.10 + fine * 0.10 + pn(u * 200.0, vec2f(200)) * 0.03, 0.62 + fine * 0.22); }
    case 17u: { let w = (vec2f(pf(u, vec2f(8, 8), 3), pf(u + 0.5, vec2f(8, 8), 3)) - 0.5) * 0.05; let c = cell(u + w, vec2f(6, 6), 0.95); let e = cell(u + w * 1.4, vec2f(17, 17), 0.95); let pl = smoothstep(0.015, 0.13, c.b - c.a); let p2 = smoothstep(0.0, 0.12, e.b - e.a); return vec2f(pl * (0.42 + 0.22 * h1(c.id) + dot(c.to, h2(c.id) - 0.5) * 0.18) * (0.80 + 0.20 * p2) + fine * 0.16 + big * 0.08, 0.86 - pl * 0.14 + fine * 0.1); }
    case 18u: { var h = big * 0.22 + fine * 0.16; for (var k = 0; k < 3; k++) { let per = vec2f(11.0 + f32(k) * 4.0); let c = cell(u + f32(k) * 0.29, per, 1.0); let a = h1(c.id + f32(k)) * 6.2832; let q = vec2f(c.to.x * cos(a) - c.to.y * sin(a), c.to.x * sin(a) + c.to.y * cos(a)); let l = 1.0 - smoothstep(0.24, 0.30, length(q * vec2f(0.72, 1.5)) + abs(q.x) * 0.12); let rib = 1.0 - smoothstep(0.0, 0.03, abs(q.y)); h = max(h, l * (0.36 + 0.14 * f32(k) + 0.16 * h1(c.id + 4.0) + q.x * 0.35 - rib * 0.06)); } return vec2f(h, 0.80 + fine * 0.14); }
    // 19 iron: riveted plates, scratched and pitted. 20 threads: a living web. 21 dark glass: broad tilted faces.
    case 19u: { let row = floor(u.y * 4.0); let q = vec2f(u.x * 3.0 + 0.5 * (row % 2.0), u.y * 4.0); let i = vec2f(wrap(floor(q), vec2f(3, 4))); let f = fract(q); let e = min(min(f.x, 1.0 - f.x) * 1.33, min(f.y, 1.0 - f.y)); let seam = smoothstep(0.012, 0.04, e); let r = abs(fract(f * vec2f(6.0, 4.5)) - 0.5) / vec2f(6.0, 4.5) * vec2f(1.33, 1.0); let riv = smoothstep(0.030, 0.016, length(r)) * step(e, 0.115) * step(0.04, e); let pit = smoothstep(0.50, 0.68, pf(u, vec2f(9, 9), 5)); return vec2f(seam * (0.46 + 0.08 * h1(i)) + riv * 0.20 - pit * 0.20 + fine * 0.05, 0.36 + pit * 0.45 + fine * 0.12); }
    case 20u: { let w = vec2f(pf(u, vec2f(5, 5), 4), pf(u + 0.5, vec2f(5, 5), 4)); let q = u + (w - 0.5) * 0.16; let a = ridge(pf(q, vec2f(5, 5), 4), 0.030); let b = ridge(pf(q + 0.37, vec2f(9, 9), 3), 0.035) * 0.7; let c = ridge(pf(q + 0.71, vec2f(16, 16), 3), 0.05) * 0.4; let web = max(a, max(b, c)); return vec2f(big * 0.32 + web * 0.52 + fine * 0.10, 0.82 - web * 0.35); }
    case 21u: { let w = (vec2f(pf(u, vec2f(6, 6), 3), pf(u + 0.5, vec2f(6, 6), 3)) - 0.5) * 0.03; let c = cell(u + w, vec2f(5, 5), 1.0); let r = h2(c.id) - 0.5; let e = smoothstep(0.0, 0.03, c.b - c.a); let k = ridge(pf(u, vec2f(7, 7), 4), 0.012); return vec2f(0.42 + dot(c.to, r) * 0.65 - (1.0 - e) * 0.14 - k * 0.08 + fine * 0.05, 0.24 + h1(c.id) * 0.24 + (1.0 - e) * 0.4 + fine * 0.1); }
    default: { let a = pf(u, vec2f(5, 5), 4); let b = pf(u + 0.5, vec2f(9, 9), 3); let c = cell(u + (vec2f(a, b) - 0.5) * 0.10, vec2f(6, 6), 0.9); let d = cell(u + (vec2f(b, a) - 0.5) * 0.10, vec2f(9, 9), 0.9); return vec2f(a * 0.6 + b * 0.4, pow(1.0 - smoothstep(0.0, 0.42, c.b - c.a), 2.2) * 0.75 + pow(1.0 - smoothstep(0.0, 0.40, d.b - d.a), 2.6) * 0.45); }
  }
}
const BUMP = array<f32, 22>(5.0, 3.2, 5.0, 6.0, 9.0, 5.5, 9.0, 10.0, 6.0, 8.0, 12.0, 11.0, 9.0, 8.5, 9.0, 8.0, 9.0, 13.0, 9.0, 12.0, 9.0, 12.0);
@fragment fn fs(v: V) -> @location(0) vec4f {
  let e = 1.0 / 512.0; let c = H(v.uv, v.id); let x = H(fract(v.uv + vec2f(e, 0)), v.id).x - H(fract(v.uv - vec2f(e, 0) + 1.0), v.id).x; let y = H(fract(v.uv + vec2f(0, e)), v.id).x - H(fract(v.uv - vec2f(0, e) + 1.0), v.id).x;
  let n = normalize(vec3f(-x * BUMP[v.id], -y * BUMP[v.id], 1.0)); 
  if (v.id == 15u) { return vec4f(n.xy * 0.5 + 0.5, c.x, clamp(c.y, 0.0, 1.0)); }
  return vec4f(n.xy * 0.5 + 0.5, clamp(c.y, 0.0, 1.0), clamp(c.x, 0.0, 1.0));
}
@group(0) @binding(0) var up: texture_2d<f32>;
@group(0) @binding(1) var us: sampler;
@fragment fn shrink(v: V) -> @location(0) vec4f { return textureSampleLevel(up, us, v.uv, 0.0); }

fn h33(p: vec3f) -> vec3f { var q = fract(p * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yxx) * q.zyx); }
fn lump(p: vec3f, per: f32) -> f32 { // 1 at the heart of a lump, 0 between lumps
  let q = p * per; let i = floor(q); var m = 9.0; for (var z = -1; z <= 1; z++) { for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let g = i + vec3f(f32(x), f32(y), f32(z)); let w = g - floor(g / per) * per; let d = g + h33(w + 3.0) - q; m = min(m, dot(d, d)); } } }
  return clamp(1.0 - sqrt(m), 0.0, 1.0);
}
fn vn3(p: vec3f, per: f32) -> f32 {
  let q = p * per; let i = floor(q); let f = q - i; let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); var s = 0.0;
  for (var k = 0; k < 8; k++) { let c = vec3f(f32(k & 1), f32((k >> 1) & 1), f32(k >> 2)); let g = i + c; let w = g - floor(g / per) * per; let a = mix(1.0 - u, u, c); s += h33(w + 17.0).x * a.x * a.y * a.z; } return s;
}
@fragment fn vol(v: V) -> @location(0) vec4f {
  let p = vec3f(v.uv, (f32(v.id) + 0.5) / 64.0); let soft = vn3(p, 4.0) * 0.5 + vn3(p, 8.0) * 0.27 + vn3(p, 16.0) * 0.15 + vn3(p, 32.0) * 0.08;
  let l = lump(p, 4.0) * 0.6 + lump(p, 8.0) * 0.27 + lump(p, 16.0) * 0.13; let billow = clamp((soft - (1.0 - l) * 0.62) / (1.0 - (1.0 - l) * 0.62) * 1.5, 0.0, 1.0);
  return vec4f(billow, lump(p, 8.0) * 0.65 + lump(p, 16.0) * 0.35, lump(p, 16.0) * 0.6 + lump(p, 32.0) * 0.4, clamp((soft - 0.5) * 1.8 + 0.5, 0.0, 1.0));
}
// The land map. The region borders repeat sim/world/terrain.blood `blend_at` and noise.blood exactly, bit for bit,
// so the ground changes character where the simulation says it does.
struct G { at: array<vec4f, 10>, sun: vec4f, seed: vec4u }
@group(0) @binding(2) var<uniform> L: G;
@group(0) @binding(3) var hills: texture_2d<f32>;
fn gh(x: i32, z: i32, s: u32) -> vec2f { var h = u32(x) * 374761393u + u32(z) * 668265263u + s * 2246822519u; h = (h ^ (h >> 13u)) * 1274126177u; h = (h ^ (h >> 16u)) * 2654435769u; h ^= h >> 15u; return vec2f(f32(h & 1023u), f32((h >> 10u) & 1023u)) * 0.001955 - 1.0; }
fn gn(p: vec2f, s: u32) -> f32 {
  let i = vec2i(floor(p)); let d = p - floor(p); let u = d * d * d * (d * (d * 6.0 - 15.0) + 10.0);
  return mix(mix(dot(gh(i.x, i.y, s), d), dot(gh(i.x + 1, i.y, s), d - vec2f(1, 0)), u.x), mix(dot(gh(i.x, i.y + 1, s), d - vec2f(0, 1)), dot(gh(i.x + 1, i.y + 1, s), d - vec2f(1, 1)), u.x), u.y) * 1.6;
}
fn hill(q: vec2f) -> f32 { let c = clamp(q, vec2f(0), vec2f(510.99)); let b = vec2i(c); let f = fract(c); return mix(mix(textureLoad(hills, b, 0).r, textureLoad(hills, b + vec2i(1, 0), 0).r, f.x), mix(textureLoad(hills, b + vec2i(0, 1), 0).r, textureLoad(hills, b + vec2i(1, 1), 0).r, f.x), f.y); }
@fragment fn land(v: V) -> @location(0) vec4f {
  let at = floor(v.uv * 512.0); let p = at * 8.0 - 2048.0; let s = L.seed.x;
  let q = p + vec2f(gn(p * 0.004, s + 11u), gn(p * 0.004, s + 13u)) * 130.0 + vec2f(gn(p * 0.017, s + 12u), gn(p * 0.017, s + 14u)) * 26.0;
  var best = 1e6; for (var i = 0; i < 10; i++) { best = min(best, distance(q, L.at[i].xy)); }
  var w = array<f32, 10>(); var sum = 0.0; for (var i = 0; i < 10; i++) { let k = max(1.0 - (distance(q, L.at[i].xy) - best) / 170.0, 0.0); w[i] = k * k; sum += w[i]; }
  if (v.id == 0u) { return vec4f(w[0], w[1], w[2], w[3]) / sum; } if (v.id == 1u) { return vec4f(w[4], w[5], w[6], w[7]) / sum; }
  let y = hill(at) + 0.5; var open = 0.0; // how much sky a spot sees between its hills
  for (var i = 0; i < 12; i++) { let a = f32(i) * 0.5236; let dir = vec2f(cos(a), sin(a)); var top = 0.0; for (var k = 1; k < 6; k++) { let r = f32(k * k) * 0.9 + 0.6; top = max(top, (hill(at + dir * r) - y) / (r * 8.0)); } open += 1.0 - top / sqrt(1.0 + top * top); }
  // Hill shadows, softer the farther they fall.
  let run = normalize(L.sun.xz + 0.0001); let rise = L.sun.y / max(length(L.sun.xz), 0.05); var lit = 1.0;
  for (var k = 1; k < 34; k++) { let r = f32(k) * 0.55 + f32(k * k) * 0.055; let m = r * 8.0; let over = y + rise * m - hill(at + run * r); lit = min(lit, 0.5 + over / (1.6 + m * 0.055)); }
  return vec4f(w[8] / sum, w[9] / sum, pow(open / 12.0, 1.6), smoothstep(0.0, 1.0, clamp(lit, 0.0, 1.0)));
}
/// One sheet of coarser shadow maps: averages of 2, 4 and 8 texels a side.
@group(0) @binding(4) var fine2: texture_depth_2d;
@group(0) @binding(5) var four: sampler; // takes four texels in one read
fn mean(at: vec2i, n: i32) -> f32 {
  let size = vec2f(textureDimensions(fine2)); var s = 0.0;
  for (var y = 1; y < n; y += 2) { for (var x = 1; x < n; x += 2) { s += dot(textureGather(fine2, four, vec2f(at * n + vec2i(x, y)) / size), vec4f(1.0)); } } return s / f32(n * n);
}
@fragment fn halve(v: V) -> @builtin(frag_depth) f32 {
  let half = i32(textureDimensions(fine2).x) / 2; let p = vec2i(v.pos.xy);
  if (p.x < half) { return mean(p, 2); } if (p.y < half / 2) { return mean(p - vec2i(half, 0), 4); } let q = p - vec2i(half, half / 2); if (q.x < half / 4 && q.y < half / 4) { return mean(q, 8); } return 1.0;
}

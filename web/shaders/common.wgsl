// Shared by every shader: frame constants, terrain lookups, light, fog and sky.
struct Frame {
  vp: mat4x4f, ivp: mat4x4f, sp: mat4x4f,
  eye: vec4f,      // xyz, w = clock
  player: vec4f,   // xyz, w = dread 0..1
  sun: vec4f,      // direction to the sun, w = night 0..1
  sunCol: vec4f,
  skyTop: vec4f, skyLow: vec4f,
  fog: vec4f,      // rgb, w = density
  amb: vec4f,      // rgb, w = eclipse 0..1
  right: vec4f,    // camera right, w = aspect
  up: vec4f,       // camera up, w = hurt 0..1
  misc: vec4f,     // light-splat half extent, exposure, grass density, wind
  res: vec4f,      // width, height, 1/width, 1/height
  sea: vec4f,      // water colour, w = grass radius
  tint: array<vec4f, 14>,
  opt: vec4f,      // detail textures on, shadow taps, mirror available, 1 while drawing the mirror
}
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var h0t: texture_2d<f32>;
@group(0) @binding(2) var h1t: texture_2d<f32>;
@group(0) @binding(3) var a0t: texture_2d<f32>;
@group(0) @binding(4) var a1t: texture_2d<f32>;
@group(0) @binding(5) var s0t: texture_2d<f32>;
@group(0) @binding(6) var s1t: texture_2d<f32>;
@group(0) @binding(7) var rep: sampler;
@group(0) @binding(8) var clp: sampler;
@group(0) @binding(9) var detT: texture_2d_array<f32>; // baked surfaces: normal xy, roughness, height
@group(0) @binding(10) var ani: sampler;
var<private> IG: f32 = 0.5; // per-pixel dither, set by each fragment entry point
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(floor(p), vec2f(0.06711056, 0.00583715)))); }

fn hash2(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn hash22(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
fn vnoise(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2f(1, 0)), u.x), mix(hash2(i + vec2f(0, 1)), hash2(i + vec2f(1, 1)), u.x), u.y);
}
fn fbm3(p: vec2f) -> f32 { return vnoise(p) * 0.55 + vnoise(p * 2.13 + 7.7) * 0.3 + vnoise(p * 4.31 + 3.1) * 0.15; }

fn hNear(p: vec2f) -> f32 {
  let b = floor(p); let f = p - b; let i = vec2i(b) + 8192;
  let a = textureLoad(h0t, i & vec2i(511), 0).r; let c = textureLoad(h0t, (i + vec2i(1, 0)) & vec2i(511), 0).r;
  let d = textureLoad(h0t, (i + vec2i(0, 1)) & vec2i(511), 0).r; let e = textureLoad(h0t, (i + vec2i(1, 1)) & vec2i(511), 0).r;
  return mix(mix(a, c, f.x), mix(d, e, f.x), f.y);
}
fn hFar(p: vec2f) -> f32 {
  let q = clamp((p + 2048.0) / 8.0, vec2f(0), vec2f(510.99)); let b = floor(q); let f = q - b; let i = vec2i(b);
  let a = textureLoad(h1t, i, 0).r; let c = textureLoad(h1t, i + vec2i(1, 0), 0).r;
  let d = textureLoad(h1t, i + vec2i(0, 1), 0).r; let e = textureLoad(h1t, i + vec2i(1, 1), 0).r;
  return mix(mix(a, c, f.x), mix(d, e, f.x), f.y);
}
/// 0 inside the fine window, 1 outside it.
fn farness(p: vec2f) -> f32 { let d = abs(p - F.player.xz); return smoothstep(160.0, 204.0, max(d.x, d.y)); }
fn height(p: vec2f) -> f32 {
  let k = farness(p);
  if (k <= 0.0) { return hNear(p); }
  if (k >= 1.0) { return hFar(p); }
  return mix(hNear(p), hFar(p), k);
}
fn uvNear(p: vec2f) -> vec2f { return (p + 0.5) / 512.0; }
fn uvFar(p: vec2f) -> vec2f { return ((p + 2048.0) / 8.0 + 0.5) / 512.0; }

fn skyColor(d: vec3f) -> vec3f {
  let y = max(d.y, 0.0);
  var c = mix(F.skyLow.rgb, F.skyTop.rgb, 1.0 - exp(-y * 4.2));
  let s = max(dot(d, F.sun.xyz), 0.0);
  c += F.sunCol.rgb * (pow(s, 4.0) * 0.045 + pow(s, 26.0) * 0.07) * (1.0 - F.sun.w * 0.7);
  return c;
}
fn fogged(c: vec3f, p: vec3f) -> vec3f {
  let v = p - F.eye.xyz; let d = length(v); let dir = v / max(d, 0.001);
  let low = exp(-max(p.y - 6.0, 0.0) * 0.012);
  // The first hundred metres belong to the lit volumetric haze; this takes over behind it.
  let f = 1.0 - exp(-pow(max(d - 25.0, 0.0) * F.fog.w * 0.86 * (0.55 + 0.45 * low), 1.35));
  let s = pow(max(dot(dir, F.sun.xyz), 0.0), 6.0);
  let fc = mix(F.fog.rgb, mix(F.skyLow.rgb, F.skyTop.rgb, 0.38) * 0.9, smoothstep(120.0, 700.0, d)) + F.sunCol.rgb * s * 0.09 * (1.0 - F.sun.w * 0.7);
  return mix(c, fc, min(f, 0.965));
}

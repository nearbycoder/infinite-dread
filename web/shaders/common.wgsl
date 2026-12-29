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
  far: mat4x4f,    // the sun's wider, coarser view: trees and towers out to the middle distance
  maps: vec4f,     // half width of the near sun map, its texel, half width of the far one (0: none), depth range; metres
  wind: vec4f,     // direction xz, how far gusts have travelled, how far clouds have
  sky: vec4f,      // cloud cover, how much passing clouds dim the ground, aurora, nebula
  turf: vec4f,     // blades per patch at full density, distance where thinning starts, blade reach, cloud steps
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
@group(0) @binding(11) var landT: texture_2d_array<f32>; // region weights 0-3, 4-7, then 8, 9, open sky, hill sunlight
@group(0) @binding(12) var volT: texture_3d<f32>;        // tiling 3D noise: billows, lumps, fine lumps, smooth
var<private> IG: f32 = 0.5; // per-pixel jitter for the blurred half-resolution passes; nothing sharp may use it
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

/// The bare sky: what fog fades into, what wet things reflect. Clouds and stars are drawn over it in sky.wgsl.
fn skyColor(d: vec3f) -> vec3f {
  let y = max(d.y, 0.0); let s = max(dot(d, F.sun.xyz), 0.0); let s2 = s * s; let calm = 1.0 - F.sun.w * 0.55;
  let side = 0.5 + 0.5 * dot(d.xz, F.sun.xz) / max(length(d.xz) * length(F.sun.xz), 0.001); let hug = exp(-y * 6.5);
  var c = mix(F.skyLow.rgb * (0.72 + 0.42 * side), F.skyTop.rgb, 1.0 - exp(-y * 3.6));
  c += F.sunCol.rgb * (s2 * s2 * 0.035 + pow(s, 14.0) * 0.075 + hug * side * side * side * 0.055) * calm;
  return c;
}
fn fogged(c: vec3f, p: vec3f) -> vec3f {
  let v = p - F.eye.xyz; let d = length(v); let dir = v / max(d, 0.001);
  let low = exp(-max(p.y - F.player.y, 0.0) * 0.010);
  // The first hundred metres belong to the lit volumetric haze; this takes over behind it.
  let f = 1.0 - exp(-pow(max(d - 40.0, 0.0) * F.fog.w * (0.45 + 0.45 * low), 1.25));
  // Far off, everything ends up exactly the colour of the sky behind it, so the horizon has no edge.
  let fc = mix(F.fog.rgb, skyColor(normalize(vec3f(dir.x, max(dir.y, 0.02), dir.z))), smoothstep(80.0, 520.0, d));
  return mix(c, fc, min(f, 0.985));
}
/// Which land this is: region weights and what the hills do to the light.
struct Land { a: vec4f, b: vec4f, c: vec4f }
fn landAt(p: vec2f) -> Land { let u = uvFar(p); return Land(textureSampleLevel(landT, clp, u, 0, 0.0), textureSampleLevel(landT, clp, u, 1, 0.0), textureSampleLevel(landT, clp, u, 2, 0.0)); }
/// The colour of growing things. Blades and the ground beyond them both use this, so neither shows where the other stops.
fn meadow(p: vec2f, soil: vec3f, W: Land) -> vec3f {
  let m = vnoise(p * 0.019 + 3.0) * 0.6 + vnoise(p * 0.067) * 0.4; let n = vnoise(p * 0.31 + 9.0);
  let lush = vec3f(0.72, 1.10, 0.66); let dry = vec3f(1.95, 1.42, 0.62);
  var c = soil * mix(lush, dry, smoothstep(0.42, 0.78, m) * (0.25 + 0.75 * W.a.x)) * (0.82 + 0.4 * n);
  c *= mix(vec3f(1.0), vec3f(1.0, 0.86, 0.78), W.a.y); c = mix(c, vec3f(0.115, 0.055, 0.21) * (0.7 + 0.8 * m), W.b.w * 0.75); return mix(c, vec3f(0.035, 0.13, 0.125) * (0.6 + n), W.c.x * 0.7);
}

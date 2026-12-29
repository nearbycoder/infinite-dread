@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var bloom: texture_2d<f32>;
struct P { a: vec4f, b: vec4f, c: vec4f, d: vec4f }
@group(0) @binding(3) var<uniform> U: P;
@group(0) @binding(4) var eye: texture_2d<f32>; // one texel: how wide the pupil is
struct V { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> V { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); var o: V; o.pos = vec4f(p * vec2f(2, -2) + vec2f(-1, 1), 0, 1); o.uv = p; return o; }
fn most(c: vec3f) -> f32 { return max(c.r, max(c.g, c.b)); }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
/// What glows. Each sample counts less the brighter it is, so one hot pixel cannot flash. Alpha carries how bright the
/// whole picture is, in stops, for `meter` to read at the bottom of the chain.
@fragment fn first(v: V) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(src)); var c = vec3f(0); var w = 0.0; var l = 0.0;
  for (var i = 0; i < 4; i++) { let q = min(textureSampleLevel(src, smp, v.uv + (vec2f(f32(i & 1), f32(i >> 1)) * 2.0 - 1.0) * t * 0.75, 0.0).rgb, vec3f(40.0)); let k = 1.0 / (1.0 + most(q)); c += q * k; w += k; l += log2(clamp(lum(q), 0.004, 4.0)); }
  c /= w; return vec4f(c * smoothstep(0.85, 2.4, most(c)), l * 0.25);
}
@fragment fn down(v: V) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(src)); var c = textureSampleLevel(src, smp, v.uv, 0.0) * 0.25;
  c += (textureSampleLevel(src, smp, v.uv + t * vec2f(1, 1), 0.0) + textureSampleLevel(src, smp, v.uv + t * vec2f(-1, 1), 0.0) + textureSampleLevel(src, smp, v.uv + t * vec2f(1, -1), 0.0) + textureSampleLevel(src, smp, v.uv + t * vec2f(-1, -1), 0.0)) * 0.1875; return c;
}
/// The eye: opens slowly in dark places, narrows in bright ones, and never all the way, so night still looks like night.
@fragment fn meter(v: V) -> @location(0) vec4f {
  var l = 0.0; var w = 0.0; for (var y = 0; y < 6; y++) { for (var x = 0; x < 8; x++) { let u = (vec2f(f32(x), f32(y)) + 0.5) / vec2f(8.0, 6.0); let k = exp(-dot(u - vec2f(0.5, 0.56), u - vec2f(0.5, 0.56)) * 5.0); l += textureSampleLevel(src, smp, u, 0.0).a * k; w += k; } }
  let want = clamp(exp2((log2(U.d.y) - l / w) * 0.45), 0.66, 1.65); let was = textureLoad(eye, vec2i(0), 0).r; return vec4f(select(mix(was, want, U.d.x), want, was <= 0.0), 0.0, 0.0, 1.0);
}
@fragment fn upf(v: V) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(src)); var c = vec3f(0);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let w = f32((2 - abs(x)) * (2 - abs(y))) / 16.0; c += textureSampleLevel(src, smp, v.uv + vec2f(f32(x), f32(y)) * t, 0.0).rgb * w; } }
  return vec4f(c * 0.88, 0.0);
}
/// ACES filmic curve: the reference transform fitted by Stephen Hill, through its own wide colour space,
/// so bright saturated light rolls off to white instead of clipping to a flat hue.
fn film(x: vec3f) -> vec3f {
  let into = mat3x3f(vec3f(0.59719, 0.07600, 0.02840), vec3f(0.35458, 0.90834, 0.13383), vec3f(0.04823, 0.01566, 0.83777));
  let back = mat3x3f(vec3f(1.60475, -0.10208, -0.00327), vec3f(-0.53108, 1.10813, -0.07276), vec3f(-0.07367, -0.00605, 1.07602));
  let v = into * x; return clamp(back * ((v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081)), vec3f(0), vec3f(1));
}
fn srgb(c: vec3f) -> vec3f { return select(1.055 * pow(max(c, vec3f(0.0031308)), vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308)); }
// a: exposure, bloom, dread, hurt   b: region grade rgb, saturation   c: clock, aspect, eclipse, low health
@fragment fn composite(v: V) -> @location(0) vec4f {
  let q = v.uv - 0.5; let r2 = dot(q * vec2f(min(U.c.y, 1.8) * 0.62, 1.0), q * vec2f(min(U.c.y, 1.8) * 0.62, 1.0));
  let ab = (U.a.w * 0.006 + U.a.z * 0.0012) * r2 * 4.0;
  var c = vec3f(textureSampleLevel(src, smp, v.uv + q * ab, 0.0).r, textureSampleLevel(src, smp, v.uv, 0.0).g, textureSampleLevel(src, smp, v.uv - q * ab, 0.0).b);
  // A touch of local contrast, held back where the picture is already hard.
  let px = 1.0 / vec2f(textureDimensions(src)); let around = (textureSampleLevel(src, smp, v.uv + vec2f(px.x, 0), 0.0).rgb + textureSampleLevel(src, smp, v.uv - vec2f(px.x, 0), 0.0).rgb + textureSampleLevel(src, smp, v.uv + vec2f(0, px.y), 0.0).rgb + textureSampleLevel(src, smp, v.uv - vec2f(0, px.y), 0.0).rgb) * 0.25;
  c = max(c + clamp((c - around) * 0.28, -0.10 * around, 0.10 * around), vec3f(0));
  c *= U.a.x * textureLoad(eye, vec2i(0), 0).r;
  // Glow is light spilled round a thing, not light laid over it: where the picture is already bright it adds little, so
  // a hundred overlapping spells still have edges.
  let halo = textureSampleLevel(bloom, smp, v.uv, 0.0).rgb * U.a.y; c += halo / (1.0 + most(c) * 0.9 + most(halo) * 0.8);
  c *= U.b.rgb; let l = lum(c); c = max(mix(vec3f(l), c, U.b.w), vec3f(0));
  // Squeeze the brightest channel and carry the others with it: fire stays orange, and only the very hottest goes white.
  let m = most(c); let over = max(m - 0.9, 0.0); c *= (min(m, 0.9) + over / (1.0 + over * 0.30)) / max(m, 0.0001);
  c = srgb(film(c * 1.75));
  let vig = smoothstep(1.05, 0.14, r2 * (1.35 + U.a.z * 0.45)); c *= mix(0.62, 1.0, vig);
  let edge = smoothstep(0.06, 0.42, r2); c = mix(c, vec3f(0.55, 0.02, 0.03), edge * clamp(U.a.w * 0.5 + U.c.w * (0.35 + 0.15 * sin(U.c.x * 5.0)), 0.0, 0.75));
  let g = fract(sin(dot(v.pos.xy + fract(U.c.x) * 61.0, vec2f(12.9898, 78.233))) * 43758.5453); c += (g - 0.5) * 0.005; // just enough to hide the steps in a dark sky
  return vec4f(c, 1.0);
}

/// Smooth the stair-steps of a finished picture, for the quality levels that draw one sample per pixel.
@fragment fn tidy(v: V) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(src)); let m = textureSampleLevel(src, smp, v.uv, 0.0).rgb; let g = vec3f(0.299, 0.587, 0.114); let lm = dot(m, g);
  let a = dot(textureSampleLevel(src, smp, v.uv + vec2f(-1, -1) * t, 0.0).rgb, g); let b = dot(textureSampleLevel(src, smp, v.uv + vec2f(1, -1) * t, 0.0).rgb, g); let c = dot(textureSampleLevel(src, smp, v.uv + vec2f(-1, 1) * t, 0.0).rgb, g); let d = dot(textureSampleLevel(src, smp, v.uv + vec2f(1, 1) * t, 0.0).rgb, g);
  let lo = min(lm, min(min(a, b), min(c, d))); let hi = max(lm, max(max(a, b), max(c, d))); if (hi - lo < max(0.035, hi * 0.11)) { return vec4f(m, 1.0); }
  var dir = vec2f((c + d) - (a + b), (a + c) - (b + d)); dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((a + b + c + d) * 0.03125, 0.008)), vec2f(-8.0), vec2f(8.0)) * t;
  let p = 0.5 * (textureSampleLevel(src, smp, v.uv + dir * (1.0 / 3.0 - 0.5), 0.0).rgb + textureSampleLevel(src, smp, v.uv + dir * (2.0 / 3.0 - 0.5), 0.0).rgb); let q = p * 0.5 + 0.25 * (textureSampleLevel(src, smp, v.uv - dir * 0.5, 0.0).rgb + textureSampleLevel(src, smp, v.uv + dir * 0.5, 0.0).rgb); let l = dot(q, g);
  return vec4f(select(q, p, l < lo || l > hi), 1.0);
}

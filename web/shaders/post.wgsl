@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var bloom: texture_2d<f32>;
struct P { a: vec4f, b: vec4f, c: vec4f, d: vec4f }
@group(0) @binding(3) var<uniform> U: P;
struct V { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> V { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); var o: V; o.pos = vec4f(p * vec2f(2, -2) + vec2f(-1, 1), 0, 1); o.uv = p; return o; }
fn box(uv: vec2f) -> vec3f {
  let t = 1.0 / vec2f(textureDimensions(src)); var c = textureSampleLevel(src, smp, uv, 0.0).rgb * 0.25;
  c += (textureSampleLevel(src, smp, uv + t * vec2f(1, 1), 0.0).rgb + textureSampleLevel(src, smp, uv + t * vec2f(-1, 1), 0.0).rgb + textureSampleLevel(src, smp, uv + t * vec2f(1, -1), 0.0).rgb + textureSampleLevel(src, smp, uv + t * vec2f(-1, -1), 0.0).rgb) * 0.1875;
  return c;
}
@fragment fn down(v: V) -> @location(0) vec4f { return vec4f(box(v.uv), 1.0); }
@fragment fn first(v: V) -> @location(0) vec4f {
  let c = min(box(v.uv), vec3f(24.0)); let l = max(c.r, max(c.g, c.b)); return vec4f(c * smoothstep(0.75, 1.7, l), 1.0);
}
@fragment fn upf(v: V) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(src)); var c = vec3f(0);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let w = f32((2 - abs(x)) * (2 - abs(y))) / 16.0; c += textureSampleLevel(src, smp, v.uv + vec2f(f32(x), f32(y)) * t, 0.0).rgb * w; } }
  return vec4f(c, 1.0);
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
  c = max(c + clamp((c - around) * 0.35, -0.12 * around, 0.12 * around + 0.004), vec3f(0));
  c += textureSampleLevel(bloom, smp, v.uv, 0.0).rgb * U.a.y;
  c *= U.a.x * U.b.rgb;
  let l = dot(c, vec3f(0.2126, 0.7152, 0.0722)); c = max(mix(vec3f(l), c, U.b.w), vec3f(0));
  c = srgb(film(c * 1.75));
  let vig = smoothstep(0.95, 0.12, r2 * (1.45 + U.a.z * 0.6)); c *= mix(0.42, 1.0, vig);
  let edge = smoothstep(0.06, 0.42, r2); c = mix(c, vec3f(0.55, 0.02, 0.03), edge * clamp(U.a.w * 0.5 + U.c.w * (0.35 + 0.15 * sin(U.c.x * 5.0)), 0.0, 0.75));
  let g = fract(sin(dot(v.pos.xy + fract(U.c.x) * 61.0, vec2f(12.9898, 78.233))) * 43758.5453); c += (g - 0.5) * 0.018;
  return vec4f(c, 1.0);
}

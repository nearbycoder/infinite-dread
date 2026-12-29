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
fn film(x: vec3f) -> vec3f { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0), vec3f(1)); }
// a: exposure, bloom, dread, hurt   b: region grade rgb, saturation   c: clock, aspect, eclipse, low health
@fragment fn composite(v: V) -> @location(0) vec4f {
  let q = v.uv - 0.5; let r2 = dot(q * vec2f(min(U.c.y, 1.8) * 0.62, 1.0), q * vec2f(min(U.c.y, 1.8) * 0.62, 1.0));
  let ab = (U.a.w * 0.006 + U.a.z * 0.0012) * r2 * 4.0;
  var c = vec3f(textureSampleLevel(src, smp, v.uv + q * ab, 0.0).r, textureSampleLevel(src, smp, v.uv, 0.0).g, textureSampleLevel(src, smp, v.uv - q * ab, 0.0).b);
  c += textureSampleLevel(bloom, smp, v.uv, 0.0).rgb * U.a.y;
  c *= U.a.x * U.b.rgb;
  let l = dot(c, vec3f(0.2126, 0.7152, 0.0722)); c = max(mix(vec3f(l), c, U.b.w), vec3f(0));
  c = film(c);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.28);
  c = pow(c, vec3f(1.0 / 2.2));
  let vig = smoothstep(0.95, 0.12, r2 * (1.45 + U.a.z * 0.6)); c *= mix(0.42, 1.0, vig);
  let edge = smoothstep(0.06, 0.42, r2); c = mix(c, vec3f(0.55, 0.02, 0.03), edge * clamp(U.a.w * 0.5 + U.c.w * (0.35 + 0.15 * sin(U.c.x * 5.0)), 0.0, 0.75));
  let g = fract(sin(dot(v.pos.xy + fract(U.c.x) * 61.0, vec2f(12.9898, 78.233))) * 43758.5453); c += (g - 0.5) * 0.018;
  return vec4f(c, 1.0);
}

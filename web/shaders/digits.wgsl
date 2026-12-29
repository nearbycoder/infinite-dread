struct Q { res: vec4f }
@group(0) @binding(0) var<uniform> R: Q;
@group(0) @binding(1) var atlas: texture_2d<f32>;
@group(0) @binding(2) var smp: sampler;
struct V { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) c: vec4f, @location(2) q: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32, @location(0) a: vec4f, @location(1) c: vec4f) -> V {
  let q = array<vec2f, 6>(vec2f(0, 0), vec2f(1, 0), vec2f(0, 1), vec2f(0, 1), vec2f(1, 0), vec2f(1, 1))[i];
  // Critical numbers lean into it.
  let crit = step(c.z, 0.45) * step(0.99, c.x); let p = a.xy + q * vec2f(a.z * 0.75, a.z) + vec2f((0.5 - q.y) * a.z * 0.2 * crit, 0.0);
  var o: V; o.pos = vec4f(p.x * R.res.z * 2.0 - 1.0, 1.0 - p.y * R.res.w * 2.0, 0, 1); o.uv = vec2f((a.w + q.x) / 16.0, q.y); o.c = c; o.q = vec2f(crit, q.y); return o;
}
@fragment fn fs(v: V) -> @location(0) vec4f {
  let t = textureSample(atlas, smp, v.uv); let a = max(t.r, t.g); let crit = v.q.x;
  // Lit from above; a critical is molten at the foot and rimmed in dark red instead of black.
  let top = mix(v.c.rgb * 1.05, vec3f(1.0, 0.98, 0.82), crit); let foot = mix(v.c.rgb * 0.68, vec3f(1.0, 0.42, 0.06), crit); let c = mix(top, foot, smoothstep(0.28, 0.78, v.q.y));
  return vec4f(c * t.r + vec3f(0.22, 0.02, 0.0) * crit * (a - t.r), a * mix(0.92, 1.0, crit)) * v.c.a;
}

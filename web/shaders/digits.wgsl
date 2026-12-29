struct Q { res: vec4f }
@group(0) @binding(0) var<uniform> R: Q;
@group(0) @binding(1) var atlas: texture_2d<f32>;
@group(0) @binding(2) var smp: sampler;
struct V { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) c: vec4f }
@vertex fn vs(@builtin(vertex_index) i: u32, @location(0) a: vec4f, @location(1) c: vec4f) -> V {
  let q = array<vec2f, 6>(vec2f(0, 0), vec2f(1, 0), vec2f(0, 1), vec2f(0, 1), vec2f(1, 0), vec2f(1, 1))[i];
  let p = a.xy + q * vec2f(a.z * 0.75, a.z); var o: V; o.pos = vec4f(p.x * R.res.z * 2.0 - 1.0, 1.0 - p.y * R.res.w * 2.0, 0, 1); o.uv = vec2f((a.w + q.x) / 16.0, q.y); o.c = c; return o;
}
@fragment fn fs(v: V) -> @location(0) vec4f { let t = textureSample(atlas, smp, v.uv); let a = max(t.r, t.g); return vec4f(v.c.rgb * t.r, a) * v.c.a; }

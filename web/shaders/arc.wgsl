// Lightning, beams and tethers: camera-facing ribbons.
struct V { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) c: vec4f, @location(2) @interpolate(flat) k: f32 }
fn jag(i: f32, s: f32) -> vec3f { return vec3f(hash2(vec2f(i, s)), hash2(vec2f(i + 31.0, s)), hash2(vec2f(i + 77.0, s))) - 0.5; }
@vertex fn vs(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f) -> V {
  let seg = vi / 6u; let k = array<vec2f, 6>(vec2f(0, -1), vec2f(1, -1), vec2f(0, 1), vec2f(0, 1), vec2f(1, -1), vec2f(1, 1))[vi % 6u];
  let n = 14.0; let kind = i32(b.w + 0.5); let len = distance(a.xyz, b.xyz); let flick = floor(F.eye.w * 24.0) + c.z * 100.0;
  let u0 = (f32(seg) + k.x) / n; var p = mix(a.xyz, b.xyz, u0);
  var off = jag(f32(seg) + k.x, flick); let env = sin(u0 * 3.1416);
  if (kind == 0) { p += off * env * min(len * 0.28, 3.4); } else if (kind == 2) { p += off * env * 0.3; p.y += env * 0.8; }
  let ax = normalize(b.xyz - a.xyz + vec3f(0.0001)); let sd = normalize(cross(ax, F.eye.xyz - p));
  p += sd * k.y * a.w * select(1.8, 1.0, kind == 1);
  var o: V; o.pos = F.vp * vec4f(p, 1.0); o.q = vec2f(u0, k.y); o.c = vec4f(F.tint[u32(c.x + 0.5)].rgb, c.y); o.k = f32(kind); return o;
}
@fragment fn fs(v: V) -> @location(0) vec4f {
  let y = abs(v.q.y); let core = exp(-y * y * 26.0); let halo = exp(-y * 3.6) - 0.027;
  var g = 1.0; if (v.k == 1.0) { g = smoothstep(1.0, 0.9, v.q.x) * (0.8 + 0.2 * vnoise(vec2f(v.q.x * 40.0 - F.eye.w * 60.0, v.q.y * 3.0))); }
  if (v.k == 1.0) { return vec4f((mix(v.c.rgb, vec3f(1.0), 0.55) * core * 1.1 + v.c.rgb * max(halo, 0.0) * 1.3) * v.c.a * g, clamp(halo, 0.0, 1.0) * 0.8 * v.c.a * g); }
  return vec4f((vec3f(1.0) * core * 2.4 + v.c.rgb * max(halo, 0.0) * 2.2) * v.c.a * g, 0.0);
}

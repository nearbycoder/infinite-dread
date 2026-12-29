// Lightning, beams, tethers and tails: ribbons that turn to face the lens.
struct V { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) c: vec4f, @location(2) @interpolate(flat) k: vec2f, @location(3) p: vec3f }
fn jag(i: f32, s: f32) -> vec3f { return vec3f(hash2(vec2f(i, s)), hash2(vec2f(i + 31.0, s)), hash2(vec2f(i + 77.0, s))) - 0.5; }
@vertex fn vs(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f) -> V {
  let seg = vi / 6u; let k = array<vec2f, 6>(vec2f(0, -1), vec2f(1, -1), vec2f(0, 1), vec2f(0, 1), vec2f(1, -1), vec2f(1, 1))[vi % 6u];
  let n = 14.0; let kind = i32(b.w + 0.5); let len = distance(a.xyz, b.xyz); let flick = floor(F.eye.w * 22.0) + c.z * 100.0;
  let u0 = (f32(seg) + k.x) / n; var p = mix(a.xyz, b.xyz, u0); var wide = 1.0;
  var off = jag(f32(seg) + k.x, flick); let env = sin(u0 * 3.1416);
  if (kind == 0) { p += (off + 0.6 * jag(floor((f32(seg) + k.x) * 0.34), flick + 9.0)) * env * min(len * 0.24, 2.8); wide = 0.75 + 1.1 * hash2(vec2f(f32(seg) + k.x, c.z)); } else if (kind == 2) { p += off * env * 0.3; p.y += env * 0.8; } else if (kind == 3) { wide = u0 * u0 * 0.95 + 0.02; }
  let ax = normalize(b.xyz - a.xyz + vec3f(0.0001)); let sd = normalize(cross(ax, F.eye.xyz - p));
  p += sd * k.y * a.w * wide * select(2.4, 1.0, kind == 1 || kind == 3);
  var o: V; o.pos = F.vp * vec4f(p, 1.0); o.q = vec2f(u0, k.y); o.c = vec4f(F.tint[u32(c.x + 0.5)].rgb, c.y); o.k = vec2f(f32(kind), select(1.0, F.tint[0].w, c.x < 7.5)); o.p = p; return o;
}
@fragment fn fs(v: V) -> @location(0) vec4f {
  let y = abs(v.q.y); let life = v.c.a; let quiet = v.k.y * exp(-distance(v.p, F.eye.xyz) * F.fog.w * 0.7);
  if (v.k.x == 1.0) {
    // A white wire, and two threads of colour winding about it.
    let t = F.eye.w; let s = v.q.x * 34.0 - t * 26.0; let flow = 0.7 + 0.3 * vnoise(vec2f(v.q.x * 44.0 - t * 70.0, v.q.y * 3.0)); let core = exp(-y * y * 170.0); let halo = max(exp(-y * 4.2) - 0.015, 0.0);
    let d1 = v.q.y - 0.42 * sin(s) * (0.7 + 0.3 * sin(s * 0.37)); let d2 = v.q.y + 0.42 * sin(s * 0.83 + 1.3); let edge = exp(-d1 * d1 * 260.0) + exp(-d2 * d2 * 260.0);
    let g = smoothstep(1.0, 0.9, v.q.x) * smoothstep(0.0, 0.03, v.q.x) * life * quiet; return vec4f((mix(v.c.rgb, vec3f(1.0), 0.6) * core * 1.7 * flow + v.c.rgb * halo * 0.42 + v.c.rgb * edge * 0.75) * g, 0.0);
  }
  if (v.k.x == 3.0) { let core = exp(-y * y * 20.0); return vec4f((mix(v.c.rgb, vec3f(1.0, 0.95, 0.85), core * v.q.x * 0.8) * core * 1.5 + v.c.rgb * exp(-y * 3.0) * 0.5) * v.q.x * quiet, 0.0); }
  // White only for the first instant, then the colour, then a thread.
  let core = exp(-y * y * mix(220.0, 70.0, life)); let halo = max(exp(-y * 5.5) - 0.02, 0.0);
  return vec4f((mix(v.c.rgb, vec3f(1.0), 0.35 + 0.6 * life) * core * 2.6 + v.c.rgb * halo * 0.75 * life) * smoothstep(0.0, 0.35, life) * quiet, 0.0);
}

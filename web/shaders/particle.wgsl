// Stateless sparks: position is a function of birth, velocity and the clock.
struct V { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) c: vec4f, @location(2) @interpolate(flat) k: vec3f, @location(3) p: vec3f }
@vertex fn vs(@builtin(vertex_index) i: u32, @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f) -> V {
  var o: V; o.pos = vec4f(0, 0, -2, 1); let t = F.eye.w - a.w; let life = b.w;
  if (t < 0.0 || t >= life) { return o; }
  let u = t / life; let kind = i32(c.y + 0.5); let seed = c.w; var p = a.xyz; var size = c.x; var vel = b.xyz;
  if (kind == 0) { p += b.xyz * (1.0 - exp(-3.0 * t)) / 3.0; size *= (1.0 - u) * (0.6 + u * 0.9) * 1.5; }
  else if (kind == 1) { let k = (1.0 - exp(-2.6 * t)) / 2.6; p += b.xyz * k + vec3f(0.0, -5.5 * t * t, 0.0); vel = b.xyz * exp(-2.6 * t) + vec3f(0.0, -11.0 * t, 0.0); size *= 1.0 - u; }
  else if (kind == 2) { p += b.xyz * (1.0 - exp(-2.0 * t)) / 2.0 + vec3f(F.misc.w * 0.5 * t, 0.5 * t, 0.0); size *= 0.55 + 1.25 * sqrt(u); }
  else if (kind == 3) { p += b.xyz * (1.0 - exp(-1.2 * t)) / 1.2 + vec3f(sin(t * 5.0 + seed * 40.0) * 0.5, t * t * 0.8, cos(t * 4.0 + seed * 60.0) * 0.5); size *= (1.0 - u) * 0.6; }
  else { p += b.xyz * t + vec3f(0.0, -11.0 * t * t, 0.0); size *= 1.0 - u * u; }
  if (kind != 2 && u > 0.1) { p.y = max(p.y, height(p.xz) + 0.06); }
  let q = array<vec2f, 6>(vec2f(-1, -1), vec2f(1, -1), vec2f(-1, 1), vec2f(-1, 1), vec2f(1, -1), vec2f(1, 1))[i];
  var w: vec3f;
  if (kind == 1) { let ax = normalize(vel + vec3f(0.0001)); let sd = normalize(cross(ax, F.eye.xyz - p) + vec3f(0.0001)); w = p + ax * q.x * size * (0.6 + length(vel) * 0.09) + sd * q.y * size * 0.42; }
  else { let an = seed * 6.28 + t * (seed - 0.5) * 3.0; let cs = cos(an); let sn = sin(an); let r = vec2f(q.x * cs - q.y * sn, q.x * sn + q.y * cs); w = p + (F.right.xyz * r.x + F.up.xyz * r.y) * size; }
  o.p = w; o.pos = F.vp * vec4f(w, 1.0); o.q = q; o.k = vec3f(f32(kind), u, size); o.c = vec4f(F.tint[u32(c.z + 0.5)].rgb, seed);
  return o;
}
@fragment fn fs(v: V) -> @location(0) vec4f {
  let r = length(v.q); let kind = i32(v.k.x + 0.5); let air = softly(v.pos, select(0.25, 1.4, kind == 2)); let u = v.k.y; let fogk = exp(-distance(v.p, F.eye.xyz) * F.fog.w * 0.8);
  if (kind == 2) {
    let n = fbm3(v.q * 1.5 + v.c.a * 40.0 + u * 0.7); let a = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.9) * (1.0 - u) * smoothstep(0.0, 0.08, u) * 0.42 * smoothstep(1.0, 14.0 + v.k.z, distance(v.p, F.eye.xyz)) / (1.0 + v.k.z * 0.16);
    let puff = normalize(F.right.xyz * v.q.x + F.up.xyz * v.q.y + (F.eye.xyz - v.p) / max(distance(F.eye.xyz, v.p), 0.01) * sqrt(max(1.0 - r * r, 0.05)) + (n - 0.5) * 0.6); let lit = F.amb.rgb * 1.1 + F.sunCol.rgb * (0.10 + 0.42 * max(dot(puff, F.sun.xyz), 0.0)) + glow(v.p) * 0.5; let uv = (v.p.xz - F.player.xz) / (2.0 * F.misc.x) + 0.5;
    return vec4f(fogged(v.c.rgb * lit, v.p) * a, a) * air;
  }
  if (kind == 4) { let a = step(max(abs(v.q.x), abs(v.q.y)), 0.55); return vec4f(v.c.rgb * a * (0.7 + 0.8 * v.c.a) * fogk, a); }
  if (kind == 1) { let g = exp(-v.q.y * v.q.y * 5.0) * smoothstep(1.0, 0.3, abs(v.q.x)); return vec4f(mix(v.c.rgb, vec3f(1.0), g * 0.4) * g * 2.6 * fogk * air, 0.0); }
  let g = exp(-r * r * 4.5) * smoothstep(1.0, 0.7, r); return vec4f(mix(v.c.rgb, vec3f(1.0), g * 0.35 * (1.0 - u)) * g * 1.9 * fogk * air, 0.0);
}

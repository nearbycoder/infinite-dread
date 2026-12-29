// Grass that is never stored: a wrapping lattice around the player, each clump placed by hash.
struct V { @builtin(position) pos: vec4f, @location(0) p: vec3f, @location(1) c: vec4f, @location(2) n: vec3f }
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  let cell = F.sea.w * 2.0 / 190.0; let side = u32(F.sea.w * 2.0 / cell);
  let g = vec2f(f32(ii % side), f32(ii / side));
  let base = floor(F.player.xz / cell) - f32(side) * 0.5;
  let id = base + g;
  let r = hash22(id); let r2 = hash22(id + 91.7);
  let at = (id + r) * cell;
  var o: V; o.pos = vec4f(0, 0, -2, 1);
  let d = distance(at, F.player.xz);
  let edge = 1.0 - smoothstep(F.sea.w * 0.7, F.sea.w * 0.98, d);
  let a = textureSampleLevel(a0t, rep, uvNear(at), 0.0);
  if (a.a * edge * F.misc.z < r2.x * 0.72 + 0.05) { return o; }
  let y = hNear(at);
  // Three blades, five vertices each, drawn as a strip of triangles.
  let blade = vi / 9u; let k = vi % 9u;
  var idx = array<u32, 9>(0u, 1u, 2u, 2u, 1u, 3u, 2u, 3u, 4u);
  let c = idx[k]; let lv = f32(c / 2u) * 0.5; let sx = select(f32(c & 1u) * 2.0 - 1.0, 0.0, c == 4u);
  let ang = r.x * 6.28 + f32(blade) * 2.2; let dir = vec2f(cos(ang), sin(ang));
  let tall = (0.32 + 0.62 * r2.y * a.a) * (0.75 + 0.25 * f32(blade)) * (0.6 + 0.4 * edge);
  let wide = 0.045 + 0.0011 * d;
  let gust = sin(F.eye.w * 1.6 + at.x * 0.13 + at.y * 0.09) * 0.5 + sin(F.eye.w * 3.7 + at.x * 0.6 + r.y * 6.0) * 0.22;
  var lean = dir * (0.12 + 0.2 * r.y) + vec2f(0.8, 0.5) * gust * 0.32 * F.misc.w;
  let away = at - F.player.xz; let push = smoothstep(1.5, 0.2, length(away)); lean += normalize(away + 0.001) * push * 0.9;
  let bend = lv * lv;
  var p = vec3f(at.x + dir.x * 0.09, y, at.y + dir.y * 0.09);
  p += vec3f(-dir.y, 0.0, dir.x) * sx * wide * (1.0 - lv * 0.55);
  p += vec3f(lean.x * bend * tall, lv * tall * (1.0 - push * 0.6), lean.y * bend * tall);
  let s = textureSampleLevel(s0t, rep, uvNear(at), 0.0); let nxz = s.xy * 2.0 - 1.0;
  o.p = p; o.pos = F.vp * vec4f(p, 1.0);
  o.n = normalize(vec3f(nxz.x, 1.0, nxz.y) + vec3f(-dir.y, 0.0, dir.x) * sx * 0.35);
  let dry = vnoise(at * 0.06);
  let col = a.rgb * a.rgb * mix(vec3f(0.80, 1.0, 0.82), vec3f(1.5, 1.12, 0.66), dry * dry) * (0.9 + 0.35 * r.y);
  o.c = vec4f(col * mix(0.62, 1.25, lv), lv);
  return o;
}
@fragment fn fs(v: V) -> @location(0) vec4f {
  // A blade is a sheet of green glass: lit from the front, glowing from behind, wet along its edge.
  let s = F.sun.xyz; let e = normalize(F.eye.xyz - v.p); let n = normalize(v.n); let lv = v.c.a; let sh = sunQuick(v.p + n * 0.15); let root = 0.30 + 0.70 * lv;
  let front = clamp(dot(n, s) * 0.6 + 0.4, 0.0, 1.0); let back = pow(max(dot(-e, s), 0.0), 3.0) * lv; let h = normalize(e + s);
  let near = glow(v.p); var c = v.c.rgb * (F.sunCol.rgb * sh * (front * 0.85 + back * 1.7 * vec3f(1.05, 1.1, 0.5)) + F.amb.rgb * 1.05 + near * 0.9) * root;
  c += F.sunCol.rgb * pow(max(dot(n, h), 0.0), 26.0) * 0.10 * lv * sh + skyColor(reflect(-e, n)) * 0.03 * lv;
  return vec4f(fogged(c, v.p), 1.0);
}

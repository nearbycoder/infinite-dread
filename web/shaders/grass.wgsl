// Grass that is never stored: each 4 m patch in view grows its blades from a hash. A blade's rank says how far away it
// still stands, so the field thins smoothly with distance while the blades that stay grow wider to cover the same ground.
struct V { @builtin(position) pos: vec4f, @location(0) c: vec3f }
@vertex fn vs(@builtin(vertex_index) vi: u32, @location(0) patch_: vec4f) -> V {
  var o: V; o.pos = vec4f(0, 0, -2, 1); let corners = u32(patch_.w + 0.5); let b = vi / corners; let k = vi % corners;
  let at0 = hash22(patch_.xy * 0.25 + 311.0); let i = f32(b); let r = hash22(vec2f(i * 1.37, at0.x * 91.0) + at0 * 57.0); let r2 = hash22(vec2f(i * 0.71 + 13.0, at0.y * 73.0) + at0.yx * 41.0);
  // A low-discrepancy walk, so any first few blades of a patch are already spread evenly over it.
  let at = patch_.xy + fract(at0 + i * vec2f(0.7548777, 0.5698403) + (r - 0.5) * 0.03) * 4.0;
  let d0 = distance(vec3f(at.x, F.player.y, at.y), F.eye.xyz); let reach = F.turf.z; let edge = 1.0 - smoothstep(reach * 0.72, reach * 0.98, d0); if (edge <= 0.0) { return o; }
  let rank = (i + 0.5) / F.turf.x; let want = min(1.0, pow(F.turf.y / max(d0, 1.0), 1.35)); let a = textureSampleLevel(a0t, rep, uvNear(at), 0.0); let s = textureSampleLevel(s0t, rep, uvNear(at), 0.0);
  let bare = vnoise(at * 0.23 + 40.0); let grown = a.a * (1.0 - smoothstep(0.03, 0.20, s.w)) * smoothstep(0.05, 0.40, a.a * 1.25 + bare * 0.5 - 0.25);
  let stand = smoothstep(rank * 0.96, rank * 1.45 + 0.004, want * clamp(grown * 1.5, 0.0, 1.0)) * edge; if (stand <= 0.02) { return o; }
  let W = landAt(at); let y = hNear(at);
  // Tufts: neighbours share a height and a lean.
  let cell = at * 1.05 + (vnoise(at * 0.9) - 0.5) * 1.3; let tuft = hash22(floor(cell) + 7.0); let heart = 1.0 - clamp(length(fract(cell) - 0.5) * 1.5, 0.0, 1.0);
  let bloom = r2.x > 0.991 - 0.012 * smoothstep(0.55, 0.75, vnoise(at * 0.13 + 77.0)) && corners == 7u && W.a.z + W.b.y < 0.5; let rough = vnoise(at * 0.05 + 21.0);
  var tall = (0.26 + 0.30 * tuft.x + 0.22 * r.x + 0.34 * heart * tuft.y + 0.30 * rough * rough) * (0.35 + 0.65 * a.a) * (0.45 + 0.55 * stand); tall *= 1.0 + 0.45 * W.b.y + 0.15 * W.a.y; if (bloom) { tall *= 1.22; }
  let wide = (0.017 + 0.013 * r2.y) * sqrt(1024.0 / max(F.turf.x, 1.0)) * inverseSqrt(clamp(want, 0.03, 1.0)) * (0.55 + 0.45 * stand) + d0 * 0.00016;
  // Shape: which corner of which joint this is.
  var c = 0u; var lv = 0.0; var end = 6u;
  if (corners == 7u) { c = k; lv = array<f32, 4>(0.0, 0.40, 0.74, 1.0)[c / 2u]; }
  else if (corners == 5u) { c = k; end = 4u; lv = array<f32, 3>(0.0, 0.55, 1.0)[c / 2u]; } else { c = k; end = 2u; lv = f32(k / 2u); }
  var sx = select(f32(c & 1u) * 2.0 - 1.0, 0.0, c == end); var girth = 1.0 - lv * lv * 0.75;
  if (bloom) { lv = array<f32, 4>(0.0, 0.86, 0.94, 1.0)[c / 2u]; girth = array<f32, 4>(0.5, 0.3, 1.5, 0.0)[c / 2u]; }
  // Wind: gusts roll over the field as long waves; every blade also trembles by itself.
  let wind = F.wind.xy; let g0 = textureSampleLevel(volT, rep, vec3f(at * 0.021 - wind * F.wind.z * 0.11, 0.37), 0.0).a; let gust = smoothstep(0.38, 0.78, g0); let shiver = sin(F.eye.w * (3.1 + r.y * 1.8) + r.x * 6.28 + at.x * 0.9) * (0.05 + 0.10 * gust);
  let ang = tuft.x * 6.283 + (r.y - 0.5) * 2.6; let dir = vec2f(cos(ang), sin(ang)); var lean = dir * (0.18 + 0.38 * r2.y) + wind * (0.10 + 0.62 * gust) * (0.4 + 0.6 * F.misc.w) + vec2f(dir.y, -dir.x) * shiver;
  // Feet part the grass, and it stays down a little way behind them.
  let away = at - F.player.xz; let gap = length(away); let push = smoothstep(1.35, 0.25, gap) * smoothstep(1.4, 0.2, abs(F.player.y - y)); lean = mix(lean, away / max(gap, 0.05) * 1.25, push); tall *= 1.0 - 0.45 * push;
  let face = normalize(vec2f(-dir.y, dir.x) + F.right.xz * sign(dot(vec2f(-dir.y, dir.x), F.right.xz) + 0.001) * 0.9); let bow = min(dot(lean, lean), 1.4);
  let p = vec3f(at.x + face.x * sx * wide * girth + lean.x * tall * lv * lv, y - 0.02 + tall * lv * (1.0 - 0.30 * bow * lv), at.y + face.y * sx * wide * girth + lean.y * tall * lv * lv);
  // Light, worked out here: a blade is too thin for anyone to see it change across its width.
  let nxz = s.xy * 2.0 - 1.0; let ground = vec3f(nxz.x, sqrt(max(0.05, 1.0 - dot(nxz, nxz))), nxz.y); let e = normalize(F.eye.xyz - p); let sun = F.sun.xyz;
  let up = normalize(vec3f(lean.x * 2.0 * lv, 1.0, lean.y * 2.0 * lv)); let sideways = vec3f(face.x, 0.0, face.y); var bn = normalize(cross(sideways, up)); bn = bn * sign(dot(bn, e) + 0.0001); let far = smoothstep(14.0, 46.0, d0);
  let n = normalize(mix(bn * 0.55 + sideways * sx * 0.45 + ground * 0.9, ground, far)); let sh = sunQuick(vec3f(at.x, y + 0.12 + tall * lv, at.y)); let dark = mix(0.30 + 0.78 * lv, 0.76, far * 0.75);
  let hue = meadow(at, a.rgb * a.rgb, W); var col = hue * (0.80 + 0.45 * r.y) * mix(vec3f(0.85, 0.95, 0.9), vec3f(1.22, 1.16, 0.88), lv) * (1.0 + 0.30 * gust * lv); var shine = 0.0;
  if (bloom && lv > 0.9) { let q = fract(r.y * 7.0); let petal = select(select(vec3f(0.80, 0.72, 0.55), vec3f(0.75, 0.42, 0.06), q > 0.4), vec3f(0.42, 0.10, 0.30), q > 0.75); col = mix(petal, vec3f(0.10, 0.65, 0.75), clamp(W.a.y + W.c.x, 0.0, 1.0)); col = mix(col, vec3f(0.55, 0.22, 0.95), W.b.w); shine = clamp(W.a.y * 0.35 + W.c.x + W.b.w, 0.0, 1.0) * 0.9; }
  shine += (W.c.x * 0.30 + W.b.w * 0.22) * smoothstep(0.75, 1.0, lv) * step(0.72, r2.x) * (1.0 - far); if (!bloom && shine > 0.0) { col = mix(col, mix(vec3f(0.05, 0.75, 0.65), vec3f(0.45, 0.20, 0.95), W.b.w), 0.8); }
  let front = clamp(dot(n, sun) * 0.72 + 0.28, 0.0, 1.0); let back = pow(max(dot(-e, sun), 0.0), 2.5) * lv * (1.0 - far * 0.6); let h = normalize(e + sun); let near = glow(p); let open = W.c.z;
  var lit = col * (F.sunCol.rgb * sh * (front * 1.02 + back * 1.35 * vec3f(1.05, 1.1, 0.45)) + F.amb.rgb * open * (0.75 + 0.40 * n.y) + near * 0.9) * dark;
  lit += F.sunCol.rgb * sh * pow(max(dot(normalize(bn + up * 0.6), h), 0.0), 22.0) * 0.055 * lv * lv * (1.0 - far) * (1.0 + gust) + col * shine;
  o.pos = F.vp * vec4f(p, 1.0); o.c = fogged(lit, p); return o;
}
@fragment fn fs(v: V) -> @location(0) vec4f { return vec4f(v.c, 1.0); }

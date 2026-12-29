// Stateless sparks: position is a function of birth, velocity and the clock.
// Kinds: 0 glow, 1 spark, 2 smoke, 3 ember, 4 chunk, 5 flame, 6 flare, 7 cut, 8 leaf, 9 mote, 10 inward streak,
// 11 pillar of light, 12 spike out of the ground, 13 droplet, 14 spore.
// Tints from 14 up are stuff rather than light: bone, flesh, bark, stone, chitin, slime, brass, ash, dirt, snow.
const STUFF = array<vec3f, 10>(vec3f(0.62, 0.55, 0.42), vec3f(0.36, 0.05, 0.04), vec3f(0.17, 0.11, 0.06), vec3f(0.30, 0.29, 0.28), vec3f(0.10, 0.07, 0.09), vec3f(0.24, 0.42, 0.10), vec3f(0.62, 0.40, 0.14), vec3f(0.07, 0.065, 0.065), vec3f(0.17, 0.12, 0.08), vec3f(0.80, 0.88, 0.95));
fn hue(id: i32) -> vec3f { if (id >= 14) { return STUFF[id - 14]; } return F.tint[id].rgb; }
struct V { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) c: vec4f, @location(2) @interpolate(flat) k: vec4f, @location(3) p: vec3f, @location(4) @interpolate(flat) n: vec3f }
@vertex fn vs(@builtin(vertex_index) i: u32, @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f) -> V {
  var o: V; o.pos = vec4f(0, 0, -2, 1); let t = F.eye.w - a.w; let life = b.w;
  if (t < 0.0 || t >= life) { return o; }
  let u = t / life; let kind = i32(c.y + 0.5); let seed = c.w; let id = i32(c.z + 0.5); var p = a.xyz; var size = c.x; var vel = b.xyz; var floor_ = true;
  let q = array<vec2f, 6>(vec2f(-1, -1), vec2f(1, -1), vec2f(-1, 1), vec2f(-1, 1), vec2f(1, -1), vec2f(1, 1))[i];
  // How far a thing gets against the air, and how fast it is still going.
  var drag = 3.0; var fall = 0.0;
  switch kind {
    case 1: { drag = 3.0; fall = -7.0; size *= 1.0 - u * u; }
    case 2: { drag = 2.6; fall = 0.35; size *= 0.5 + 1.3 * sqrt(u); floor_ = false; }
    case 3: { drag = 1.7; fall = 0.5; size *= (1.0 - u * u) * (0.75 + 0.25 * sin(t * 31.0 + seed * 90.0)); }
    case 4: { drag = 0.0; fall = -13.0; size *= smoothstep(1.0, 0.82, u); }
    case 5: { drag = 2.6; fall = 2.2; size *= smoothstep(0.0, 0.16, u) * (1.0 - 0.55 * u); }
    case 8: { drag = 1.9; fall = -1.1; size *= smoothstep(1.0, 0.8, u); }
    case 9: { drag = 1.7; fall = -0.25; size *= sin(3.1416 * sqrt(u)) * (0.7 + 0.3 * sin(t * 19.0 + seed * 70.0)); }
    case 10: { drag = 0.0; size *= sin(3.1416 * u); floor_ = false; }
    case 13: { drag = 0.3; fall = -14.0; size *= smoothstep(1.0, 0.7, u); }
    case 14: { drag = 2.4; fall = 0.12; size *= smoothstep(0.0, 0.2, u) * smoothstep(1.0, 0.75, u); }
    default: { size *= (1.0 - u) * (0.7 + u); }
  }
  let k = select((1.0 - exp(-drag * t)) / max(drag, 0.001), t, drag < 0.01);
  if (kind == 10) { p += b.xyz * t * (0.45 + 0.75 * u); }
  else if (kind == 4) { // two flights and a skid
    let g = height(p.xz + b.xz * min(t, 0.5)) + size * 0.4; let hit = (b.y + sqrt(max(b.y * b.y + 26.0 * max(p.y - g, 0.0), 0.0))) / 13.0;
    if (t < hit) { p += b.xyz * t + vec3f(0.0, -6.5 * t * t, 0.0); }
    else { let s = t - hit; let v2 = (13.0 * hit - b.y) * 0.34; p += vec3f(b.x, 0.0, b.z) * (hit + (1.0 - exp(-3.5 * s)) / 3.5 * 0.5); p.y = g + max(0.0, v2 * s - 6.5 * s * s); }
  }
  else if (kind != 6 && kind != 7 && kind != 11 && kind != 12) { p += b.xyz * k + vec3f(0.0, 0.5 * fall * t * t, 0.0); vel = b.xyz * exp(-drag * t) + vec3f(0.0, fall * t, 0.0); }
  let w1 = seed * 47.0; 
  if (kind == 2) { p += vec3f(F.misc.w * 0.4 * t, 0.0, 0.0); }
  if (kind == 3 || kind == 9 || kind == 14) { let am = select(0.42, 0.2, kind == 9) * min(t * 1.6, 1.4); let cu = vec3f(sin(t * 3.7 + w1 + p.y) + 0.5 * sin(t * 7.9 + w1 * 1.7), 0.6 * sin(t * 2.9 + w1 * 2.3), cos(t * 4.3 + w1 * 1.3 + p.y)) * am; vel += cu * 3.0; p += cu; }
  if (kind == 8) { p += vec3f(sin(t * 3.4 + w1), 0.25 * sin(t * 6.8 + w1), cos(t * 2.7 + w1)) * 0.32 * min(t * 2.0, 1.0); }
  if (floor_ && kind != 4 && kind != 12 && u > 0.08) { p.y = max(p.y, height(p.xz) + 0.05); }
  var w: vec3f; var n = vec3f(0, 1, 0);
  switch kind {
    case 1, 3, 10: { let sp = length(vel); let ax = normalize(vel + vec3f(0.0001)); let sd = normalize(cross(ax, F.eye.xyz - p) + vec3f(0.0001)); let L = select(0.6 + sp * select(0.085, 0.16, kind == 10), 0.9 + sp * 0.06, kind == 3); w = p + ax * q.x * size * L + sd * q.y * size * 0.42; }
    case 4, 8: { // a flake turning in the air, lit by the way it faces
      let spin = select(9.0, 4.0, kind == 8) * exp(-t * 0.9); let a1 = w1 + spin * t * (seed - 0.3) * 2.0; let a2 = w1 * 1.9 + spin * t; let A = vec3f(cos(a1) * cos(a2), sin(a2), sin(a1) * cos(a2)); let B = normalize(cross(A, vec3f(sin(w1), 0.4, cos(w1)))); n = cross(A, B); w = p + (A * q.x * select(0.8, 0.5, kind == 8) + B * q.y) * size; }
    case 7: { let f = normalize(vec3f(vel.x, 0.0, vel.z) + vec3f(0.0001)); let tilt = (seed - 0.5) * 2.2; let s0 = vec3f(-f.z, 0.0, f.x); let sd = normalize(s0 * cos(tilt) + vec3f(0.0, sin(tilt), 0.0)); w = p + (f * q.y + sd * q.x) * c.x; }
    case 11: { let h = 15.0 * smoothstep(0.0, 0.12, u); w = p + F.right.xyz * q.x * c.x * (1.0 - 0.75 * u) * 1.6 + vec3f(0.0, (q.y * 0.5 + 0.5) * h, 0.0); }
    case 12: { // straight up out of the earth, leaning away from the middle
      let grow = smoothstep(0.0, 0.10, u) * (1.0 + 0.12 * sin(u * 30.0) * exp(-u * 12.0)) * smoothstep(1.0, 0.72, u); let lean = normalize(vec3f(b.x + (seed - 0.5) * 0.9, 1.9, b.z + (fract(seed * 7.0) - 0.5) * 0.9)); p.y = height(p.xz) - 0.05;
      w = p + lean * (q.y * 0.5 + 0.5) * c.x * 2.3 * grow + F.right.xyz * q.x * c.x * 0.34; n = lean; }
    case 6: { let g = c.x * (0.35 + 0.65 * smoothstep(0.0, 0.3, u)); let an = seed * 1.2 - 0.6; let cs = cos(an); let sn = sin(an); w = p + (F.right.xyz * (q.x * cs - q.y * sn) + F.up.xyz * (q.x * sn + q.y * cs)) * g; }
    default: { let an = seed * 6.28 + t * (seed - 0.5) * 3.0; let cs = cos(an); let sn = sin(an); let r = select(vec2f(q.x * cs - q.y * sn, q.x * sn + q.y * cs), q, kind == 5); w = p + (F.right.xyz * r.x + F.up.xyz * r.y * select(1.0, 1.25, kind == 5)) * size; }
  }
  // Nothing of ours may sit between the lens and the hero.
  let ray = F.player.xyz + vec3f(0.0, 1.2, 0.0) - F.eye.xyz; let L2 = dot(ray, ray); let al = clamp(dot(p - F.eye.xyz, ray) / L2, 0.0, 1.0); let off = length(p - F.eye.xyz - ray * al);
  var clear = mix(1.0, smoothstep(0.4, 2.2 + size * 0.5, off), smoothstep(1.0, 0.86, al) * 0.85); clear *= smoothstep(1.5 + size, 6.0 + size * 5.0, distance(p, F.eye.xyz)); if (kind == 4 && distance(p, F.eye.xyz) < 4.0) { return o; }
  if (id < 8 && kind != 4 && kind != 12) { clear *= F.tint[0].w; }
  o.p = w; o.pos = F.vp * vec4f(w, 1.0); o.q = q; o.k = vec4f(f32(kind), u, size, clear); o.c = vec4f(hue(id), seed); o.n = n;
  return o;
}
/// Light on a small solid thing: sun, sky and nearby spells, no shadow map.
fn lit(c: vec3f, n: vec3f, p: vec3f) -> vec3f { return c * (F.sunCol.rgb * (0.12 + 0.88 * max(dot(n, F.sun.xyz), 0.0)) * 0.9 + F.amb.rgb * (0.75 + 0.35 * n.y) + glow(p) * 0.20); }
@fragment fn fs(v: V) -> @location(0) vec4f {
  let r = length(v.q); let kind = i32(v.k.x + 0.5); let u = v.k.y; let clear = v.k.w; let seed = v.c.a; let fogk = exp(-distance(v.p, F.eye.xyz) * F.fog.w * 0.8);
  let air = softly(v.pos, select(select(0.2, min(v.k.z * 0.55, 1.3), kind == 2), min(v.k.z * 0.5, 0.6), kind == 5));
  switch kind {
    case 2: {
      let n = fbm3(v.q * 1.5 + seed * 40.0 + u * 0.7); let a = smoothstep(1.0, 0.1, r + (n - 0.5) * 0.95) * (1.0 - u) * smoothstep(0.0, 0.06, u) * mix(0.72, 0.42, smoothstep(0.4, 1.6, v.k.z)) * clear / (1.0 + v.k.z * 0.10);
      let puff = normalize(F.right.xyz * v.q.x + F.up.xyz * v.q.y + (F.eye.xyz - v.p) / max(distance(F.eye.xyz, v.p), 0.01) * sqrt(max(1.0 - r * r, 0.05)) + (n - 0.5) * 0.6);
      // Dust is paler than its tint, shadow darker: it is smoke, not candy floss.
      // Spores are thin and olive, since you spend whole minutes standing in them.
      let spores = v.c.g > 0.9 && v.c.b < 0.3; let shade = select(select(select(1.0, 1.55, v.c.r > 0.3 && v.c.g < 0.6), 0.34, v.c.b > 0.95 && v.c.g < 0.3), 0.30, spores); let veil = a * select(1.0, 0.55, spores);
      return vec4f(fogged(lit(v.c.rgb * shade, puff, v.p), v.p) * veil, veil) * air;
    }
    case 4: { // a broken corner of something
      let e = max(abs(v.q.x + v.q.y * (seed - 0.5) * 0.7), abs(v.q.y - v.q.x * (fract(seed * 5.0) - 0.5) * 0.7)); let cut = v.q.x * cos(seed * 40.0) + v.q.y * sin(seed * 40.0); let a = step(e, 0.78) * step(cut, 0.62); if (a < 0.5) { discard; }
      let up = v.n * sign(dot(v.n, F.eye.xyz - v.p)); let c = v.c.rgb * (0.7 + 0.6 * fract(seed * 13.0)); let hot = max(max(v.c.r, v.c.g), v.c.b) * step(0.95, max(max(v.c.r, v.c.g), v.c.b));
      return vec4f(fogged(lit(c, up, v.p) + v.c.rgb * hot * 0.35 + F.sunCol.rgb * pow(max(dot(reflect(-normalize(F.eye.xyz - v.p), up), F.sun.xyz), 0.0), 18.0) * 0.4, v.p), 1.0);
    }
    case 5: { // tongue of fire: eaten from the outside in, white at the root, red at the tip, soot last
      let y = v.q.y * 0.5 + 0.5; let n = fbm3(vec2f(v.q.x * 1.6 + seed * 30.0, v.q.y * 1.1 - F.eye.w * 3.4 + seed * 50.0)); let shape = 1.0 - length(vec2f(v.q.x * (1.0 + y * 0.8), v.q.y * 0.9)); let h = shape * 1.5 + (n - 0.5) * 1.3 - u * 0.9;
      let a = smoothstep(0.0, 0.35, h) * clear * air; let heat = clamp(h * 1.2 - y * 0.35 - u * 0.35, 0.0, 1.0); let base = v.c.rgb;
      let c = mix(base * vec3f(0.55, 0.35, 0.3), mix(base * 1.7 + vec3f(0.12, 0.16, 0.02), vec3f(2.6, 1.75, 0.75), smoothstep(0.45, 1.0, heat)), smoothstep(0.08, 0.6, heat));
      return vec4f(c * a * fogk, a * 0.62);
    }
    case 6: { // a struck light: four points and a hot middle
      let q = abs(v.q); let ray = exp(-q.x * 26.0) * exp(-q.y * 3.2) + exp(-q.y * 26.0) * exp(-q.x * 3.2); let g = (ray * 1.6 + exp(-r * r * 26.0) * 1.6 + exp(-r * r * 5.0) * 0.22) * smoothstep(1.0, 0.75, r) * (1.0 - u) * (1.0 - u);
      return vec4f(mix(v.c.rgb, vec3f(1.0), clamp(g * 0.6, 0.0, 0.8)) * g * 2.2 * fogk * clear, 0.0);
    }
    case 7: { // the track of a blade
      let th = atan2(v.q.x, v.q.y); let arm = 0.86 - 0.3 * th * th * 0.4; let w = 0.20 * smoothstep(1.5, 0.0, abs(th)); let swept = smoothstep(0.0, 0.5, u * 4.2 - 1.6 - th + 0.9); let e = smoothstep(w, 0.0, abs(r - arm)) * smoothstep(1.0, 0.94, r) * step(abs(th), 1.5) * swept * (1.0 - u * u);
      return vec4f((v.c.rgb * e * 1.3 + vec3f(1.0) * pow(e, 5.0) * 1.2) * fogk * clear, e * 0.25);
    }
    case 8: { let a = step(abs(v.q.x), (1.0 - v.q.y * v.q.y) * 0.85); if (a < 0.5) { discard; } let up = v.n * sign(dot(v.n, F.eye.xyz - v.p)); let g = v.c.rgb * vec3f(0.34, 0.36, 0.25) * (0.55 + 0.8 * fract(seed * 9.0)) * (1.0 - 0.35 * step(abs(v.q.x), 0.08)); return vec4f(fogged(lit(g, up, v.p) + g * 0.25, v.p), 1.0); }
    case 9: { let g = exp(-r * r * 7.0) + exp(-r * r * 60.0) * 1.4; return vec4f(mix(v.c.rgb, vec3f(1.0), exp(-r * r * 40.0) * 0.6) * g * 1.7 * fogk * air * clear, 0.0); }
    case 11: { let y = v.q.y * 0.5 + 0.5; let flow = 0.55 + 0.45 * vnoise(vec2f(v.q.x * 5.0, y * 7.0 - F.eye.w * 9.0)); let e = (exp(-v.q.x * v.q.x * 9.0) * 0.5 * flow + exp(-v.q.x * v.q.x * 90.0) * 0.9) * pow(1.0 - y, 1.6) * smoothstep(1.0, 0.55, u) * smoothstep(1.0, 0.8, abs(v.q.x)) * smoothstep(0.02, 0.22, y); return vec4f((v.c.rgb + vec3f(0.12)) * e * 0.95 * fogk, 0.0); }
    case 12: { // a thorn of ice or root: two faces, one edge
      let y = v.q.y * 0.5 + 0.5; let wide = (1.0 - y) * (0.8 + 0.2 * sin(y * 17.0 + seed * 40.0)); if (abs(v.q.x) > wide) { discard; } let side = step(v.q.x, wide * (seed - 0.5) * 0.6); let n = normalize(F.right.xyz * select(0.8, -0.8, side > 0.5) + vec3f(0.0, 0.35, 0.0) - normalize(v.p - F.eye.xyz) * 0.5);
      let ice = step(0.9, v.c.b); let c = lit(mix(v.c.rgb, v.c.rgb * 0.55 + 0.25, ice), n, v.p) + v.c.rgb * ice * (0.10 + 0.5 * y * y) + F.sunCol.rgb * ice * pow(max(dot(reflect(normalize(v.p - F.eye.xyz), n), F.sun.xyz), 0.0), 10.0) * 0.8;
      return vec4f(fogged(c, v.p), 1.0);
    }
    case 13: { let a = smoothstep(1.0, 0.8, r); let n = normalize(F.right.xyz * v.q.x + F.up.xyz * v.q.y + normalize(F.eye.xyz - v.p) * sqrt(max(1.0 - r * r, 0.0))); return vec4f((lit(v.c.rgb, n, v.p) + F.sunCol.rgb * pow(max(dot(n, normalize(F.sun.xyz + normalize(F.eye.xyz - v.p))), 0.0), 40.0)) * a, a) * air; }
    case 14: { let g = smoothstep(1.0, 0.86, r) * (0.18 + 0.75 * smoothstep(0.45, 0.92, r)) + exp(-dot(v.q - vec2f(-0.35, 0.4), v.q - vec2f(-0.35, 0.4)) * 30.0) * 0.8; return vec4f(v.c.rgb * g * 0.85 * fogk * clear, g * 0.3) * air; }
    case 1, 10: { let g = exp(-v.q.y * v.q.y * 6.0) * smoothstep(1.0, 0.2, abs(v.q.x)) * smoothstep(0.0, 0.08, u + 0.05); return vec4f(mix(v.c.rgb, vec3f(1.0), g * g * 0.55 * (1.0 - u)) * g * 2.3 * fogk * air * clear, 0.0); }
    case 3: { let g = exp(-dot(v.q * vec2f(1.0, 1.6), v.q * vec2f(1.0, 1.6)) * 4.0); return vec4f(mix(v.c.rgb, vec3f(1.0, 0.9, 0.7), g * g * 0.6 * (1.0 - u)) * g * 2.4 * fogk * air * clear, 0.0); }
    default: { let g = exp(-r * r * 4.5) * smoothstep(1.0, 0.7, r); return vec4f(mix(v.c.rgb, vec3f(1.0), g * 0.3 * (1.0 - u)) * g * 1.5 * fogk * air * clear, 0.0); }
  }
}

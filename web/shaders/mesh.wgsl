struct In {
  @location(0) pos: vec3f, @location(1) nrm: vec4f, @location(2) col: vec4f, @location(3) rig: vec4f,
  @location(4) a: vec4f,  // xyz, yaw
  @location(5) b: vec4f,  // scale, phase, flash, rise
  @location(6) c: vec4f,  // tint id, tint amount, pitch, motion
}
struct V { @builtin(position) pos: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) col: vec4f, @location(3) @interpolate(flat) fx: vec4f }
fn rx(v: vec3f, a: f32) -> vec3f { let s = sin(a); let c = cos(a); return vec3f(v.x, v.y * c - v.z * s, v.y * s + v.z * c); }
fn ry(v: vec3f, a: f32) -> vec3f { let s = sin(a); let c = cos(a); return vec3f(v.x * c + v.z * s, v.y, v.z * c - v.x * s); }
fn rz(v: vec3f, a: f32) -> vec3f { let s = sin(a); let c = cos(a); return vec3f(v.x * c - v.y * s, v.x * s + v.y * c, v.z); }
struct Pose { p: vec3f, n: vec3f }
/// Skeleton-free animation: every vertex knows its limb and pivot; the phase does the rest.
fn animate(p0: vec3f, n0: vec3f, rig: vec4f, ph: f32, go: f32, at: vec3f) -> Pose {
  var p = p0; var n = n0; let q = rig.yzw; let s = sin(ph); let t = F.eye.w; let tag = i32(rig.x + 0.5);
  if ((tag >= 3 && tag <= 5) || tag == 16 || tag == 0) { p.y += abs(cos(ph)) * 0.055 * go; }
  switch tag {
    case 1: { p = rx(p - q, -s * 0.8 * go) + q; n = rx(n, -s * 0.8 * go); p.y += max(0.0, cos(ph)) * 0.09 * go; }
    case 2: { p = rx(p - q, s * 0.8 * go) + q; n = rx(n, s * 0.8 * go); p.y += max(0.0, -cos(ph)) * 0.09 * go; }
    case 3: { let a = s * 0.55 * go + sin(t * 1.7 + at.x) * 0.05; p = rx(p - q, a) + q; n = rx(n, a); }
    case 4: { let a = -s * 0.55 * go - sin(t * 1.7 + at.x) * 0.05; p = rx(p - q, a) + q; n = rx(n, a); }
    case 5: { let a = sin(ph * 2.0) * 0.06 * go; let b = sin(ph * 0.23 + t * 0.6 + at.z) * 0.16; p = ry(rx(p - q, a), b) + q; n = ry(rx(n, a), b); }
    case 6: { let a = -sin(ph) * 0.6 - 0.12; p = rz(p - q, a) + q; n = rz(n, a); }
    case 7: { let a = sin(ph) * 0.6 + 0.12; p = rz(p - q, a) + q; n = rz(n, a); }
    case 8: { let r = length(p - q); let a = sin(ph * 0.6 - r * 0.9 + t) * 0.3; p = ry(p - q, a) + q; n = ry(n, a); }
    case 9: { let a = s * 0.42 * go; p = ry(p - q, a) + q; n = ry(n, a); p.y += max(0.0, cos(ph)) * 0.16 * go * clamp(length(p - q), 0.0, 1.0); }
    case 10: { let a = -s * 0.42 * go; p = ry(p - q, a) + q; n = ry(n, a); p.y += max(0.0, -cos(ph)) * 0.16 * go * clamp(length(p - q), 0.0, 1.0); }
    case 11: { let z = p.z - q.z; p.x += sin(ph - z * 0.9) * (0.12 + 0.07 * abs(z)); p.y += max(0.0, sin(ph * 0.7 - z * 0.5)) * 0.03 * abs(z); }
    case 12: { p = ry(p - q, ph * 0.7) + q; n = ry(n, ph * 0.7); }
    case 13: { p.y += sin(ph * 0.6 + q.y * 3.0) * 0.12; }
    case 14: { let k = max(p.y, 0.0) * 0.012 * F.misc.w; let w = sin(t * 1.4 + at.x * 0.21 + at.z * 0.17) + 0.5 * sin(t * 3.1 + p.x * 1.7 + at.z); p.x += w * k * 1.6; p.z += w * k; p.y += sin(t * 2.3 + p.x * 2.0 + p.z * 1.7) * 0.012; }
    case 15: { let a = 0.12 + 0.22 * (0.5 + 0.5 * sin(ph * 1.3)); p = rx(p - q, a) + q; n = rx(n, a); }
    case 16: { let r = max(q.y - p.y, 0.0); let a = 0.10 + 0.42 * go + sin(ph * 1.2 - r * 3.0) * 0.09 * (0.3 + go); p = rx(p - q, a) + q; n = rx(n, a); }
    case 17: { p = ry(p - q, ph * 0.22 + q.y) + q; n = ry(n, ph * 0.22 + q.y); }
    default: {}
  }
  return Pose(p, n);
}
fn place(i: In) -> Pose {
  var m = animate(i.pos, normalize(i.nrm.xyz), i.rig, i.b.y, i.c.w, i.a.xyz);
  m.p = rx(m.p, i.c.z); m.n = rx(m.n, i.c.z);
  // Clawing out of the ground: rise counts up to zero.
  let up = i.b.w * 2.1 + select(0.0, sin(F.eye.w * 38.0 + i.a.x) * 0.05, i.b.w < 0.0);
  m.p = ry(m.p, i.a.w) * i.b.x + i.a.xyz + vec3f(0.0, up, 0.0);
  m.n = ry(m.n, i.a.w);
  return m;
}
@vertex fn vs(i: In) -> V {
  let m = place(i); var o: V;
  o.pos = F.vp * vec4f(m.p, 1.0); o.p = m.p; o.n = m.n; o.col = i.col; o.fx = vec4f(i.c.xy, i.b.z, i.a.x + i.a.z);
  return o;
}
@vertex fn vsShadow(i: In) -> @builtin(position) vec4f { return F.sp * vec4f(place(i).p, 1.0); }
@fragment fn fs(v: V, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  var n = normalize(v.n); if (!ff) { n = -n; }
  let tint = F.tint[u32(v.fx.x + 0.5)].rgb; let k = v.fx.y;
  let view = normalize(F.eye.xyz - v.p); let rim = 1.0 - max(dot(n, view), 0.0);
  if (k < -0.5) { // light goes in, nothing comes out
    return vec4f(vec3f(0.004, 0.002, 0.008) + F.tint[3].rgb * pow(rim, 2.4) * 5.0, 1.0);
  }
  // Anything between the lens and the hero dissolves instead of blocking the view.
  let ray = F.player.xyz + vec3f(0.0, 1.4, 0.0) - F.eye.xyz; let along = clamp(dot(v.p - F.eye.xyz, ray) / dot(ray, ray), 0.0, 1.0);
  let off = length(v.p - F.eye.xyz - ray * along); let open = min(smoothstep(0.16, 0.42, distance(v.p, F.eye.xyz) / length(ray)), max(smoothstep(0.7, 0.92, along), smoothstep(1.6, 3.6, off)));
  if (F.sunCol.w < 1.5 && open < 0.995 && open < fract(52.9829189 * fract(dot(floor(v.pos.xy), vec2f(0.06711056, 0.00583715)))) + 0.02) { discard; }
  if (k > 0.95 && k < 0.985) { // a funnel: torn ribbons of wind, mostly holes
    let s = dot(v.p, F.right.xyz); let h = v.p.y + s * 0.35; let sw = vnoise(vec2f(s * 0.55 - F.eye.w * 6.0, h * 1.9 - F.eye.w * 3.0)) * 0.6 + vnoise(vec2f(s * 1.3 - F.eye.w * 10.0, h * 4.6)) * 0.4;
    if (sw < 0.52 + 0.2 * fract(52.9829189 * fract(dot(floor(v.pos.xy), vec2f(0.06711056, 0.00583715))))) { discard; }
    return vec4f(fogged(tint * tint * (0.2 + smoothstep(0.58, 0.85, sw) * 1.2) + F.amb.rgb * 0.15, v.p), 1.0);
  }
  if (k > 0.95) { // pure magic: a dark, saturated body with bright veins running through it
    let q = v.p * 2.1; let t = F.eye.w; let a = vnoise(q.xy + vec2f(t * 1.7, -t * 2.3)) + vnoise(q.zy + vec2f(-t * 1.3, -t * 2.9)); let b = vnoise(q.xz * 2.7 - t * 2.0) + vnoise(q.yx * 2.9 + t * 1.4);
    let vein = 1.0 - abs(a * 0.65 + b * 0.35 - 1.0) * 2.6; let hot = clamp(vein, 0.0, 1.0); let calm = 1.15 / (0.75 + dot(tint, vec3f(0.2, 0.7, 0.1)) * 1.1); let body = pow(tint, vec3f(1.5));
    return vec4f(calm * calm * (body * (0.55 + rim * rim * 2.4) + tint * hot * 1.7 + (tint * 0.7 + vec3f(0.3)) * pow(hot, 6.0) * 1.3 + tint * dot(v.col.rgb, vec3f(0.3)) * 0.5), 1.0);
  }
  var alb = v.col.rgb;
  let grain = vnoise(v.p.xz * 3.1 + v.p.y * 2.3);
  alb *= 0.88 + 0.24 * grain;
  alb = mix(alb, tint * (0.25 + dot(alb, vec3f(0.5))), k * 0.75);
  var emis = v.col.rgb * v.col.a * 5.5 + tint * k * (0.16 + rim * rim * 1.5);
  emis += vec3f(1.5, 1.35, 1.2) * v.fx.z * v.fx.z * 0.75;
  return vec4f(fogged(shade(v.p, n, alb, emis, 0.0), v.p), 1.0);
}

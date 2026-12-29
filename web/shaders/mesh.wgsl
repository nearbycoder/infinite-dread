// A vertex is twenty bytes: place and pivot inside the mesh's own box, a folded normal, colour as square roots.
struct In {
  @location(0) at: vec4f,   // place in the box; w: limb and material, packed
  @location(1) oct: vec2f, @location(2) ink: vec4f, @location(3) piv: vec4f,
  @location(7) lo: vec4f, @location(8) size: vec4f, // the box, the same for every vertex of a draw
  @location(4) a: vec4f,  // xyz, yaw
  @location(5) b: vec4f,  // scale, phase, flash, rise
  @location(6) c: vec4f,  // tint id, tint amount, pitch, motion
}
struct V {
  @invariant @builtin(position) pos: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) col: vec4f, @location(3) @interpolate(flat) fx: vec4f,
  @location(4) rest: vec3f, @location(5) rn: vec3f, @location(6) ex: vec3f, @location(7) ey: vec3f, @location(8) @interpolate(flat) mat: u32,
  @location(9) @interpolate(flat) calm: f32, @location(10) @interpolate(flat) tall: vec2f, // height at rest, and how much finer than that `rest` runs
}
fn rx(v: vec3f, a: f32) -> vec3f { let s = sin(a); let c = cos(a); return vec3f(v.x, v.y * c - v.z * s, v.y * s + v.z * c); }
fn ry(v: vec3f, a: f32) -> vec3f { let s = sin(a); let c = cos(a); return vec3f(v.x * c + v.z * s, v.y, v.z * c - v.x * s); }
fn rz(v: vec3f, a: f32) -> vec3f { let s = sin(a); let c = cos(a); return vec3f(v.x * c - v.y * s, v.x * s + v.y * c, v.z); }
/// A moved point, and where its rest-pose X and Y axes went: enough to turn any rest-pose normal.
struct Pose { p: vec3f, x: vec3f, y: vec3f }
/// Skeleton-free animation: every vertex knows its limb and pivot; the phase does the rest.
fn animate(p0: vec3f, rig: vec4f, ph: f32, go: f32, at: vec3f) -> Pose {
  var p = p0; var x = vec3f(1, 0, 0); var y = vec3f(0, 1, 0); let q = rig.yzw; let s = sin(ph); let t = F.eye.w; let tag = i32(rig.x + 0.5);
  if ((tag >= 3 && tag <= 5) || tag == 16 || tag == 0) { p.y += abs(cos(ph)) * 0.055 * go; }
  switch tag {
    case 1: { { let ky = q.y * 0.52; let kn = max(0.0,  cos(ph)) * 1.05 * go + 0.10 * go; let kw = smoothstep(ky + q.y * 0.07, ky - q.y * 0.07, p.y); let a = kn * kw; let o = vec3f(q.x, ky, q.z + 0.03 * q.y); p = rx(p - o, a) + o; x = rx(x, a); y = rx(y, a); } p = rx(p - q, -s * 0.8 * go) + q; x = rx(x, -s * 0.8 * go); y = rx(y, -s * 0.8 * go); p.y += max(0.0, cos(ph)) * 0.09 * go; }
    case 2: { { let ky = q.y * 0.52; let kn = max(0.0, - cos(ph)) * 1.05 * go + 0.10 * go; let kw = smoothstep(ky + q.y * 0.07, ky - q.y * 0.07, p.y); let a = kn * kw; let o = vec3f(q.x, ky, q.z + 0.03 * q.y); p = rx(p - o, a) + o; x = rx(x, a); y = rx(y, a); } p = rx(p - q, s * 0.8 * go) + q; x = rx(x, s * 0.8 * go); y = rx(y, s * 0.8 * go); p.y += max(0.0, -cos(ph)) * 0.09 * go; }
    case 3: { let a = s * 0.55 * go + sin(t * 1.7 + at.x) * 0.05; p = rx(p - q, a) + q; x = rx(x, a); y = rx(y, a); }
    case 4: { let a = -s * 0.55 * go - sin(t * 1.7 + at.x) * 0.05; p = rx(p - q, a) + q; x = rx(x, a); y = rx(y, a); }
    case 5: { let a = sin(ph * 2.0) * 0.06 * go; let b = sin(ph * 0.23 + t * 0.6 + at.z) * 0.16; p = ry(rx(p - q, a), b) + q; x = ry(rx(x, a), b); y = ry(rx(y, a), b); }
    case 6: { let a = -sin(ph) * 0.6 - 0.12; p = rz(p - q, a) + q; x = rz(x, a); y = rz(y, a); }
    case 7: { let a = sin(ph) * 0.6 + 0.12; p = rz(p - q, a) + q; x = rz(x, a); y = rz(y, a); }
    case 8: { let r = length(p - q); let a = sin(ph * 0.6 - r * 0.9 + t) * 0.3; p = ry(p - q, a) + q; x = ry(x, a); y = ry(y, a); }
    case 9: { let a = s * 0.42 * go; p = ry(p - q, a) + q; x = ry(x, a); y = ry(y, a); p.y += max(0.0, cos(ph)) * 0.16 * go * clamp(length(p - q), 0.0, 1.0); }
    case 10: { let a = -s * 0.42 * go; p = ry(p - q, a) + q; x = ry(x, a); y = ry(y, a); p.y += max(0.0, -cos(ph)) * 0.16 * go * clamp(length(p - q), 0.0, 1.0); }
    case 11: { let z = p.z - q.z; p.x += sin(ph - z * 0.9) * (0.12 + 0.07 * abs(z)); p.y += max(0.0, sin(ph * 0.7 - z * 0.5)) * 0.03 * abs(z); }
    case 12: { p = ry(p - q, ph * 0.7) + q; x = ry(x, ph * 0.7); y = ry(y, ph * 0.7); }
    case 13: { p.y += sin(ph * 0.6 + q.y * 3.0) * 0.12; }
    case 14: { let k = max(p.y, 0.0) * 0.012 * F.misc.w; let w = sin(t * 1.4 + at.x * 0.21 + at.z * 0.17) + 0.5 * sin(t * 3.1 + p.x * 1.7 + at.z); p.x += w * k * 1.6; p.z += w * k; p.y += sin(t * 2.3 + p.x * 2.0 + p.z * 1.7) * 0.012; }
    case 15: { let a = 0.12 + 0.22 * (0.5 + 0.5 * sin(ph * 1.3)); p = rx(p - q, a) + q; x = rx(x, a); y = rx(y, a); }
    case 16: { let r = max(q.y - p.y, 0.0); let a = 0.10 + 0.42 * go + sin(ph * 1.2 - r * 3.0) * 0.09 * (0.3 + go); p = rx(p - q, a) + q; x = rx(x, a); y = rx(y, a); }
    case 17: { p = ry(p - q, ph * 0.22 + q.y) + q; x = ry(x, ph * 0.22 + q.y); y = ry(y, ph * 0.22 + q.y); }
    default: {}
  }
  return Pose(p, x, y);
}
fn marks(i: In) -> u32 { return u32(i.at.w * 65535.0 + 0.5); }
fn rest(i: In) -> vec3f { return i.lo.xyz + i.at.xyz * i.size.xyz; }
fn unfold(e: vec2f) -> vec3f { var n = vec3f(e, 1.0 - abs(e.x) - abs(e.y)); let t = max(-n.z, 0.0); n.x += select(t, -t, n.x >= 0.0); n.y += select(t, -t, n.y >= 0.0); return normalize(n); }
/// Flash and coming apart share a number. Up to one below zero: how far gone. Past that, a dying body that is also standing in
/// the way of the lens: how far gone in sixty-fourths, doubled, plus how squarely it is in the way.
fn gone(z: f32) -> f32 { return select(max(-z, 0.0), floor(-z * 0.5) / 64.0, z < -1.5); }
fn inWay(z: f32) -> f32 { return select(max(z, 0.0), -z - 2.0 * floor(-z * 0.5), z < -1.5); }
/// How long each patch of a dying body has been gone, in the order the patches go. Negative: still whole.
fn decay(r: vec3f, g: f32, tall: f32) -> f32 { let f = clamp(7.0 / max(tall, 0.6), 1.3, 5.0); return g * 1.35 - vnoise(r.xy * f + r.z * f * 0.7) * 0.56 - vnoise(r.zy * f * 2.3 + r.x * f) * 0.32; }
/// A dying body falls in on itself patch by patch and settles into a heap. Moving vertices keeps the solid shader free of holes.
fn wither(p: vec3f, r: vec3f, g: f32, tall: f32) -> vec3f {
  let w = smoothstep(0.02, 0.34, decay(r, g, tall)); let core = vec3f(p.x * 0.34, p.y * 0.40, p.z * 0.44);
  return mix(p, core, w) * vec3f(1.0, 1.0 - 0.82 * g * g, 1.0) * (1.0 - smoothstep(0.80, 0.98, g));
}
/// The hole borrows the orb and pulls it into a ball. So does anything thrown at you: danger has one shape, whatever else is in the air.
fn ball(i: In) -> bool { return i.c.y < -0.5 || (i.c.y > 0.95 && i.c.x > 7.5 && i.c.x < 8.5); }
fn place(i: In) -> Pose {
  // Colossi keep how far they were grown, in halves, above the limb's five bits. They move at the size they were
  // sculpted, take half the stride for their height, and lean their whole weight over each step.
  let limb = marks(i) >> 5u; let g = max(1.0, f32(limb >> 5u) * 0.5); let big = select(0.0, i.c.w, g > 1.5); let ph = i.b.y;
  let q = rest(i); var m = animate(select(q / g, normalize(q) * 0.5, ball(i)), vec4f(f32(limb & 31u), (i.lo.xyz + i.piv.xyz * i.size.xyz) / g), ph, i.c.w - 0.5 * big, i.a.xyz); m.p *= g;
  m.p += m.p.y * big * vec3f(0.035 * sin(ph), 0.014 * cos(ph * 2.0), 0.016 * cos(ph * 2.0 + 0.6));
  if (i.b.z < 0.0 && i.c.y < 0.95) { m.p = wither(m.p, q, gone(i.b.z), i.size.y); }
  // Squash (rise 0..1) and stretch (rise 2..3) come first, then the lean: pitch, with roll packed in tens above it.
  let sq = clamp(i.b.w, 0.0, 1.0) * step(i.b.w, 1.5); let st = clamp(i.b.w - 2.0, 0.0, 1.0); m.p *= vec3f(1.0 + 0.30 * sq - 0.12 * st, 1.0 - 0.52 * sq - 0.05 * st, (1.0 + 0.30 * sq) * (1.0 + 0.45 * st));
  let roll = round(i.c.z * 0.1); let tip = i.c.z - roll * 10.0; m.p = rx(rz(m.p, roll * 0.01), tip); m.x = rx(rz(m.x, roll * 0.01), tip); m.y = rx(rz(m.y, roll * 0.01), tip);
  // Your own magic never stands between you and the fight: whatever drifts up to the lens dwindles away.
  if (i.c.y > 0.965 && i.c.x < 7.5 && F.sunCol.w < 1.5) { m.p *= smoothstep(5.0, 12.5, distance(i.a.xyz, F.eye.xyz)); }
  // Clawing out of the ground: rise counts up to zero.
  let up = min(i.b.w, 0.0) * 2.1 + select(0.0, sin(F.eye.w * 38.0 + i.a.x) * 0.05, i.b.w < 0.0);
  m.p = ry(m.p, i.a.w) * i.b.x + i.a.xyz + vec3f(0.0, up, 0.0);
  m.x = ry(m.x, i.a.w); m.y = ry(m.y, i.a.w);
  return m;
}
fn turn(n: vec3f, x: vec3f, y: vec3f) -> vec3f { return x * n.x + y * n.y + cross(x, y) * n.z; }
@vertex fn vs(i: In) -> V {
  let m = place(i); var o: V; let q = rest(i); let n = normalize(select(unfold(i.oct), q, ball(i))); let mat = marks(i) & 31u;
  o.pos = F.vp * vec4f(m.p, 1.0); o.p = m.p; o.n = turn(n, m.x, m.y); o.col = i.ink * i.ink; o.fx = vec4f(i.c.xy, i.b.z, i.a.x + i.a.z);
  o.rest = q; o.rn = n; o.ex = m.x; o.ey = m.y; o.mat = mat & 15u; o.calm = 1.0; o.tall = vec2f(i.size.y, 1.0);
  // Materials 16 to 31 are the same sixteen at the scale of a person: finer thread and grain, and skin without scales.
  if (mat > 15u) { o.rest = q * 3.2; o.tall.y = 3.2; o.calm = select(select(0.8, 0.4, mat == 24u), 0.14, mat == 18u); }
  return o;
}
@vertex fn vsShadow(i: In) -> @builtin(position) vec4f { return F.sp * vec4f(place(i).p, 1.0); }
@vertex fn vsFar(i: In) -> @builtin(position) vec4f { return F.far * vec4f(place(i).p, 1.0); }
// What things are made of. x: metal, y: light that passes through, z: maps per metre, w: how deep the relief reads.
//                          cloth                    steel                    skin                     bone                     stone                    wood                     leaf                     ice
const MAT = array<vec4f, 16>(vec4f(0.0, 0.12, 1.3, 0.75), vec4f(0.9, 0.0, 1.1, 0.7), vec4f(0.0, 0.75, 1.5, 0.75), vec4f(0.0, 0.25, 1.6, 0.8), vec4f(0.0, 0.0, 0.42, 1.1), vec4f(0.0, 0.0, 0.62, 1.2), vec4f(0.0, 0.85, 0.42, 1.2), vec4f(0.0, 0.7, 0.8, 1.0),
//                          hide                     chitin                   masonry                  gold                     slime                    leather                  roof                     glass
                             vec4f(0.0, 0.25, 1.1, 1.3), vec4f(0.15, 0.1, 1.2, 1.0), vec4f(0.0, 0.0, 0.36, 1.1), vec4f(0.95, 0.0, 1.4, 0.7), vec4f(0.0, 0.8, 0.9, 0.7), vec4f(0.0, 0.05, 2.0, 0.7), vec4f(0.0, 0.0, 0.55, 1.2), vec4f(0.0, 0.5, 0.5, 0.2));
const LAYER = array<i32, 16>(0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 1, 2, 2, 10, 7);
/// Three projections of one map, blended by facing. xyz: how to tilt the rest normal; w: height. Roughness comes back separately.
struct Fine { tilt: vec3f, rough: f32, h: f32 }
fn fine(q: vec3f, n: vec3f, dx: vec3f, dy: vec3f, layer: i32) -> Fine {
  var w = pow(abs(n), vec3f(5.0)); w /= w.x + w.y + w.z; var o = Fine(vec3f(0), 0.0, 0.0);
  if (w.x > 0.04) { let t = textureSampleGrad(detT, ani, q.zy, layer, dx.zy, dy.zy); let b = t.xy * 2.0 - 1.0; o.tilt += vec3f(0.0, b.y, b.x) * w.x; o.rough += t.z * w.x; o.h += t.w * w.x; }
  if (w.y > 0.04) { let t = textureSampleGrad(detT, ani, q.xz, layer, dx.xz, dy.xz); let b = t.xy * 2.0 - 1.0; o.tilt += vec3f(b.x, 0.0, b.y) * w.y; o.rough += t.z * w.y; o.h += t.w * w.y; }
  if (w.z > 0.04) { let t = textureSampleGrad(detT, ani, q.xy, layer, dx.xy, dy.xy); let b = t.xy * 2.0 - 1.0; o.tilt += vec3f(b.x, b.y, 0.0) * w.z; o.rough += t.z * w.z; o.h += t.w * w.z; }
  return o;
}
/// How solid the last thing dressed was. Only `fsGhost` reads it: the solid pass must never discard, because a tile-based
/// GPU then shades every hidden creature behind the one in front.
var<private> BODY: f32 = 1.0;
fn dress(v: V, ff: bool) -> vec3f {
  let side = select(-1.0, 1.0, ff); var n = normalize(v.n) * side; let dx = dpdx(v.rest); let dy = dpdy(v.rest);
  let tint = F.tint[u32(v.fx.x + 0.5)].rgb; let k = v.fx.y;
  let view = normalize(F.eye.xyz - v.p); let rim = 1.0 - clamp(dot(n, view), 0.0, 1.0); // a hair past one would make pow() return nonsense, and glow spreads it
  if (k < -0.5) { // light goes in, nothing comes out
    return vec3f(0.004, 0.002, 0.008) + F.tint[3].rgb * pow(1.0 - abs(dot(n, view)), 2.4) * 5.0;
  }
  if (k > 0.955 && k < 0.965) { // where you were a moment ago: an outline, thinning
    BODY = (0.10 + 0.75 * rim * rim) * (1.0 + v.fx.z); return tint * (0.5 + 1.6 * rim);
  }
  if (k > 0.965 && k < 0.985) { // a funnel: torn ribbons of wind, mostly holes
    let s = dot(v.p, F.right.xyz); let h = v.p.y + s * 0.35; let sw = vnoise(vec2f(s * 0.55 - F.eye.w * 6.0, h * 1.9 - F.eye.w * 3.0)) * 0.6 + vnoise(vec2f(s * 1.3 - F.eye.w * 10.0, h * 4.6)) * 0.4;
    BODY = smoothstep(0.50, 0.66, sw) * 0.92;
    return fogged(tint * tint * (0.2 + smoothstep(0.58, 0.85, sw) * 1.2) + F.amb.rgb * 0.15, v.p);
  }
  if (k > 0.95 && v.fx.x > 7.5 && v.fx.x < 8.5) { // thrown at you: a black heart in a burning shell, like nothing you own
    let beat = 0.85 + 0.15 * sin(F.eye.w * 24.0); return vec3f(0.03, 0.0, 0.004) + tint * (0.25 + pow(rim, 1.3) * 6.0) * beat + vec3f(1.6, 0.9, 0.6) * pow(rim, 4.0) * 1.6;
  }
  if (k > 0.985 && k < 0.995) { // a blade of nothing: a bright leading edge, and behind it streaks thinning into the dark
    let a = atan2(v.rest.x, v.rest.z + 0.6); let inner = 1.0 - 0.45 * cos(a * 1.2); let e = clamp((length(vec2f(v.rest.x, v.rest.z + 0.6)) - inner) / max(1.0 - inner, 0.02), 0.0, 1.0);
    let s = vnoise(vec2f(a * 3.0 + F.eye.w * 5.0, e * 9.0 - F.eye.w * 7.0)); BODY = smoothstep(0.34, 0.84, e + s * 0.7);
    let dim = mix(0.5, 1.0, F.tint[0].w); return fogged((tint * tint * (0.10 + 1.3 * e * e * smoothstep(0.3, 0.75, s)) + tint * smoothstep(0.62, 1.0, e) * 1.3 + vec3f(1.0, 0.9, 1.2) * smoothstep(0.93, 1.0, e) * 1.1) * dim, v.p);
  }
  if (k > 0.95) { // pure magic: a dark, saturated body with bright veins running through it
    let q = v.p * 2.1; let t = F.eye.w; let a = vnoise(q.xy + vec2f(t * 1.7, -t * 2.3)) + vnoise(q.zy + vec2f(-t * 1.3, -t * 2.9)); let b = vnoise(q.xz * 2.7 - t * 2.0) + vnoise(q.yx * 2.9 + t * 1.4);
    let vein = 1.0 - abs(a * 0.65 + b * 0.35 - 1.0) * 2.6; let hot = clamp(vein, 0.0, 1.0); let calm = 1.15 / (0.75 + dot(tint, vec3f(0.2, 0.7, 0.1)) * 1.1) * select(1.0, mix(0.55, 1.0, F.tint[0].w), v.fx.x < 7.5) * select(1.0, 0.72, v.fx.x > 2.5 && v.fx.x < 3.5); let body = pow(tint, vec3f(1.5));
    let glint = pow(max(dot(reflect(-view, n), F.sun.xyz), 0.0), 40.0) + 0.25 * pow(rim, 3.0);
    // The model says how much light its shell gives back (paint) and where the heart shows through (glow).
    let shell = dot(v.col.rgb, vec3f(0.3333)); let heat = v.col.a * v.col.a; let facet = 0.16 + 0.62 * max(dot(n, F.sun.xyz), 0.0);
    return calm * calm * (shell * (body * (facet + rim * rim * 1.1) + tint * hot * 0.35 + (tint * 0.7 + vec3f(0.3)) * pow(hot, 6.0) * 0.4) + mix(tint, vec3f(1.0), heat * 0.36) * heat * 4.0 + tint * select(0.0, 0.55, v.fx.x > 8.5)) + F.sunCol.rgb * glint * 0.5 * shell; // what you can pick up outshines what you throw
  }
  // Dying: a bright seam runs ahead of each patch as it goes, and what it leaves is soot with a few embers in the cracks.
  let g = gone(v.fx.z); var lip = 0.0; var soot = 0.0;
  if (g > 0.0) {
    let r = v.rest / v.tall.y; let h = decay(r, g, v.tall.x); let f = clamp(9.0 / max(v.tall.x, 0.6), 2.2, 7.0); let crack = 1.0 - abs(vnoise(r.xy * f + r.z * f) + vnoise(r.zx * f * 1.3 + r.y * f) - 1.0) * 2.0;
    lip = smoothstep(-0.07, 0.0, h) * (1.0 - smoothstep(0.01, 0.10, h)); soot = smoothstep(0.0, 0.09, h); lip += soot * smoothstep(0.80, 0.98, crack) * (1.0 - smoothstep(0.55, 0.95, g)) * 0.7;
  }
  let M = MAT[v.mat]; let far = distance(v.p, F.eye.xyz); var S = surf(v.p, n, v.col.rgb); S.metal = M.x; S.sss = M.y;
  let near = v.calm * (1.0 - smoothstep(34.0, 70.0, far));
  S.g = n;
  if (near > 0.0 && F.opt.x > 0.5) {
    let f = fine(v.rest * M.z, normalize(v.rn), dx * M.z, dy * M.z, LAYER[v.mat]); let tilt = f.tilt * M.w * near;
    n = normalize(n + turn(tilt, normalize(v.ex), normalize(v.ey))); S.n = n;
    S.rough = mix(0.72, f.rough, near); if (v.mat == 12u) { S.rough *= 0.32; } if (v.mat == 13u) { S.rough = S.rough * 0.7 + 0.12; }
    S.ao = mix(1.0, 0.62 + 0.38 * smoothstep(0.12, 0.50, f.h), near); S.alb *= mix(1.0, 0.70 + 0.58 * f.h, near);
  } else { S.rough = select(0.75, 0.42, M.x > 0.5); }
  let grime = vnoise(v.rest.xz * 2.1 + v.rest.y * 1.7 + v.fx.w); S.alb *= 0.86 + 0.26 * grime; S.rough = clamp(S.rough + (grime - 0.5) * 0.18, 0.05, 1.0);
  S.alb = mix(S.alb, tint * (0.25 + dot(S.alb, vec3f(0.5))), k * select(0.75, 0.12, v.fx.x > 9.5 && v.fx.x < 10.5)); // white is light on the edge, not paint
  if (k > 0.7 && v.fx.x > 0.5 && v.fx.x < 1.5) { S.rough = 0.16; S.sss = 0.7; } // frozen solid
  // White light belongs to whoever carries it and takes their colour.
  let own = select(vec3f(1.0), tint * 0.5, k > 0.0 && min(v.col.r, min(v.col.g, v.col.b)) > 0.9);
  S.emis = v.col.rgb * v.col.a * 5.5 * own + tint * k * (0.16 + rim * rim * 1.5) * (1.0 - soot) + tint * lip * select(3.4, 1.0, v.fx.x > 9.5 && v.fx.x < 10.5);
  S.alb = mix(S.alb, S.alb * 0.10 + vec3f(0.006), soot * 0.94);
  // Struck: the edge flares, the body stays readable. Above one it is the hero who was struck, and that is red.
  if (v.fx.z > 1.0) { let z = v.fx.z - 1.0; S.emis += vec3f(2.4, 0.10, 0.06) * z * (0.35 + rim); S.alb = mix(S.alb, vec3f(0.6, 0.05, 0.04), z * 0.6); }
  else if (v.fx.z > 0.0) { S.emis += vec3f(1.5, 1.35, 1.2) * v.fx.z * v.fx.z * (0.14 + 0.95 * rim * rim) * F.tint[0].w; }
  if (v.mat == 14u) { S.sss = 0.0; }
  return fogged(lightUp(S), v.p);
}
@fragment fn fs(v: V, @builtin(front_facing) ff: bool) -> @location(0) vec4f { return vec4f(dress(v, ff), 1.0); }
/// The few things standing between the lens and the hero, drawn last and properly see-through: a clear window around the
/// line of sight, solid beyond it. fx.z says how squarely this one is in the way.
@fragment fn fsGhost(v: V, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let ray = F.player.xyz + vec3f(0.0, 1.3, 0.0) - F.eye.xyz; let len = length(ray); let along = clamp(dot(v.p - F.eye.xyz, ray) / (len * len), 0.0, 1.0); let off = length(v.p - F.eye.xyz - ray * along);
  let clear = smoothstep(1.5, 3.8, off) * smoothstep(0.10, 0.34, distance(v.p, F.eye.xyz) / len); let way = inWay(v.fx.z); var q = v; q.fx.z = -gone(v.fx.z);
  let edge = 1.0 - max(dot(normalize(v.n) * select(-1.0, 1.0, ff), normalize(F.eye.xyz - v.p)), 0.0); // outlines stay, so you still know what it is
  if (q.fx.z == 0.0) { q.fx.z = fract(v.fx.x) / 0.49; } // its flash rides on the tint number
  var c = dress(q, ff); if (F.opt.x > 0.5) { let h = mist(v.p, false, 8, 0.5); c = c * h.a + h.rgb; } // drawn after the haze, so it brings its own
  return vec4f(c, mix(1.0, max(clear, 0.13 + 0.30 * edge * edge * edge), way) * BODY);
}
/// Handing over from one level of detail to the next. A pixel holds four samples, so the coming model takes one, then two,
/// then three of them: a true blend, in order with everything around it, and no dots. The step rides on the tint number.
struct Part { @location(0) c: vec4f, @builtin(sample_mask) m: u32 }
fn part(v: V, ff: bool, coming: bool) -> Part { let code = u32(v.fx.x + 0.5); var q = v; q.fx.x = f32(code & 15u); let stay = 15u >> (code >> 4u); return Part(vec4f(dress(q, ff), 1.0), select(stay, 15u & ~stay, coming)); }
@fragment fn fsOut(v: V, @builtin(front_facing) ff: bool) -> Part { return part(v, ff, false); }
@fragment fn fsIn(v: V, @builtin(front_facing) ff: bool) -> Part { return part(v, ff, true); }
@fragment fn fsNone() -> @location(0) vec4f { return vec4f(0.0); }
@fragment fn fsPlain(v: V) -> @location(0) vec4f {
  if (v.p.y < 0.02) { discard; }
  var n = normalize(v.n); if (dot(n, F.eye.xyz - v.p) < 0.0) { n = -n; } let tint = F.tint[u32(v.fx.x + 0.5) & 15u].rgb; let k = max(v.fx.y, 0.0);
  let c = mix(v.col.rgb, tint * (0.25 + dot(v.col.rgb, vec3f(0.5))), k * 0.75); return vec4f(fogged(plain(v.p, n, c, v.col.rgb * v.col.a * 5.5 + tint * k * 0.6), v.p), 1.0);
}

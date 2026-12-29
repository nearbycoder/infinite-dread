@group(1) @binding(0) var splat: texture_2d<f32>;
@group(1) @binding(1) var shadow: texture_depth_2d;
@group(1) @binding(2) var shCmp: sampler_comparison;
const GOLD = 2.39996323;
/// One soft tap: for grass and mist, where noise hides everything anyway.
fn sunQuick(p: vec3f) -> f32 {
  let q = F.sp * vec4f(p, 1.0); let uv = q.xy * vec2f(0.5, -0.5) + 0.5;
  let edge = smoothstep(0.5, 0.42, max(abs(uv.x - 0.5), abs(uv.y - 0.5)));
  return mix(1.0, textureSampleCompareLevel(shadow, shCmp, uv, q.z - 0.0016), edge);
}
/// Percentage-closer soft shadows: find what stands in the way, then blur by how far away it is,
/// so a boot's shadow is sharp and a tower's is not.
fn sunlight(p: vec3f, n: vec3f) -> f32 {
  let q = F.sp * vec4f(p + n * 0.10, 1.0); let uv = q.xy * vec2f(0.5, -0.5) + 0.5;
  let edge = smoothstep(0.5, 0.42, max(abs(uv.x - 0.5), abs(uv.y - 0.5))); if (edge <= 0.0) { return 1.0; }
  let taps = i32(F.opt.y); let size = f32(textureDimensions(shadow).x); let perM = F.sp[0].x * 0.5 + 0.0; // uv per metre, close enough
  let m = max(length(vec3f(F.sp[0].x, F.sp[1].x, F.sp[2].x)) * 0.5, perM); let turn = IG * 0.9; let bias = 0.0011;
  if (taps < 6) { var s = 0.0; for (var i = 0; i < 4; i++) { let o = vec2f(f32(i & 1) - 0.5, f32(i >> 1) - 0.5) * (1.3 / size); s += textureSampleCompareLevel(shadow, shCmp, uv + o, q.z - bias); } return mix(1.0, s * 0.25, edge); }
  var z = 0.0; var hits = 0.0; let reach = 0.75 * m;
  for (var i = 0; i < 8; i++) { let r = sqrt((f32(i) + 0.5) / 8.0) * reach; let a = f32(i) * GOLD + turn; let c = vec2i((uv + vec2f(cos(a), sin(a)) * r) * size); let d = textureLoad(shadow, clamp(c, vec2i(0), vec2i(i32(size) - 1)), 0); if (d < q.z - bias * 1.5) { z += d; hits += 1.0; } }
  if (hits < 0.5) { return 1.0; }
  let gap = (q.z - z / hits) * 339.0; let blur = clamp(gap * 0.040, 0.035, 0.50) * m; var s = 0.0;
  for (var i = 0; i < taps; i++) { let r = sqrt((f32(i) + 0.5) / f32(taps)) * blur; let a = f32(i) * GOLD + turn; s += textureSampleCompareLevel(shadow, shCmp, uv + vec2f(cos(a), sin(a)) * r, q.z - bias - r * 0.02); }
  return mix(1.0, s / f32(taps), edge);
}
fn glow(p: vec3f) -> vec3f {
  let uv = (p.xz - F.player.xz) / (2.0 * F.misc.x) + 0.5;
  let e = smoothstep(0.5, 0.44, max(abs(uv.x - 0.5), abs(uv.y - 0.5)));
  let g = textureSampleLevel(splat, clp, uv, 0.0).rgb * e; return g / (1.0 + dot(g, vec3f(0.3, 0.42, 0.2))); // a hundred fires do not bleach the ground
}
/// Light through moving water: two sheets of a baked web, sliding; only where both agree is it bright.
fn caustics(p: vec3f) -> f32 {
  let q = p.xz + F.sun.xz / max(F.sun.y, 0.25) * p.y; let t = F.eye.w;
  let a = textureSampleLevel(detT, ani, q * 0.21 + vec2f(t * 0.021, t * 0.013), 15, 0.0).w; let b = textureSampleLevel(detT, ani, q.yx * 0.17 - vec2f(t * 0.017, t * 0.024), 15, 0.0).w;
  return min(a, b);
}
struct Surf { p: vec3f, n: vec3f, alb: vec3f, emis: vec3f, rough: f32, metal: f32, sss: f32, ao: f32, rim: f32 }
fn surf(p: vec3f, n: vec3f, alb: vec3f) -> Surf { return Surf(p, n, alb, vec3f(0), 0.85, 0.0, 0.0, 1.0, 1.0); }
fn lightUp(S: Surf) -> vec3f {
  let v = normalize(F.eye.xyz - S.p); let s = F.sun.xyz; let n = S.n; let nv = max(dot(n, v), 0.02); let l = dot(n, s);
  var sh = sunlight(S.p, n); let up = n.y * 0.5 + 0.5;
  if (S.p.y < 0.0) { let deep = clamp(-S.p.y * 0.8, 0.0, 1.0); sh *= mix(1.0, 0.45 + 3.2 * caustics(S.p), deep * exp(S.p.y * 0.14)); }
  // Light that enters flesh, wax and leaves comes out redder and further round the corner.
  let bleed = S.sss * vec3f(0.62, 0.26, 0.16) + 0.04; let soft = clamp((vec3f(l) + bleed) / (1.0 + bleed), vec3f(0), vec3f(1));
  let ramp = mix(soft, smoothstep(vec3f(0.0), vec3f(0.85), soft), 0.45) * sh;
  let through = pow(max(dot(v, -normalize(s + n * 0.35)), 0.0), 3.0) * S.sss * (0.35 + 0.65 * sh);
  let gl = glow(S.p); let near = gl * (0.62 + 0.38 * n.y);
  let bounce = F.sunCol.rgb * vec3f(0.060, 0.048, 0.036) * (1.0 - up) * (1.0 - F.sun.w);
  let fill = (mix(F.amb.rgb * vec3f(0.50, 0.44, 0.42), F.amb.rgb * 1.06, up) + bounce) * S.ao;
  let dif = S.alb * (1.0 - S.metal);
  var c = dif * (F.sunCol.rgb * ramp + fill + near) + dif * (0.35 + dif) * F.sunCol.rgb * through * 1.5;
  // Microfacets.
  let f0 = mix(vec3f(0.04), S.alb, S.metal); let a = max(S.rough * S.rough, 0.02); let h = normalize(v + s); let nh = max(dot(n, h), 0.0); let vh = max(dot(v, h), 0.0); let nl = max(l, 0.0);
  let dd = nh * nh * (a * a - 1.0) + 1.0; let D = a * a / (3.1416 * dd * dd); let k = a * 0.5; let G = 0.25 / ((nv * (1.0 - k) + k) * (nl * (1.0 - k) + k)); let fr = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0);
  c += min(D * G, 14.0) * fr * nl * sh * F.sunCol.rgb;
  // The sky and the fires, seen in it.
  let r = reflect(-v, n); let hor = smoothstep(-0.25, 0.2 + S.rough * 0.3, r.y); let sky = mix(F.amb.rgb * 0.30 + bounce, mix(skyColor(vec3f(r.x, abs(r.y), r.z)), F.amb.rgb * 1.2, S.rough * S.rough), hor);
  let e0 = vec4f(-1.0, -0.0275, -0.572, 0.022) * S.rough + vec4f(1.0, 0.0425, 1.04, -0.04); let e1 = min(e0.x * e0.x, exp2(-9.28 * nv)) * e0.x + e0.y; let env = f0 * (-1.04 * e1 + e0.z) + 1.04 * e1 + e0.w;
  c += (sky + gl * 0.8) * env * S.ao * mix(0.55, 1.0, S.metal);
  // Fresnel edge light belongs to upright shapes; on open ground it would only be haze.
  let rim = pow(1.0 - nv, 3.4) * S.rim * S.ao;
  c += rim * (F.skyLow.rgb * 0.30 + F.sunCol.rgb * 0.26 * sh * max(dot(-v, s) + 0.35, 0.0) + near * 0.35) * (0.35 + 0.65 * max(n.y + 0.4, 0.0));
  return c + S.emis;
}
fn shade(p: vec3f, n: vec3f, alb: vec3f, emis: vec3f, gloss: f32) -> vec3f { var S = surf(p, n, alb); S.emis = emis; S.rough = 0.9 - gloss; return lightUp(S); }
/// The mirror's view of the world: right colours, no fine print.
fn plain(p: vec3f, n: vec3f, alb: vec3f, emis: vec3f) -> vec3f {
  let up = n.y * 0.5 + 0.5; return alb * (F.sunCol.rgb * smoothstep(0.0, 0.85, dot(n, F.sun.xyz)) * sunQuick(p + n * 0.1) + mix(F.amb.rgb * 0.5, F.amb.rgb, up) + glow(p)) + emis;
}

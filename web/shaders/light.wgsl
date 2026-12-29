@group(1) @binding(0) var splat: texture_2d<f32>;
@group(1) @binding(1) var shadow: texture_depth_2d_array; // near, then far
@group(1) @binding(2) var shCmp: sampler_comparison;
@group(1) @binding(3) var shadowLo: texture_depth_2d;     // the near map averaged down 2, 4 and 8 times, on one sheet
@group(1) @binding(4) var shPt: sampler;
const GOLD = 2.39996323;
/// Clouds passing between the sun and the land.
fn cloudShade(p: vec3f) -> f32 {
  let q = p.xz + F.sun.xz / max(F.sun.y, 0.3) * p.y - F.wind.xy * F.wind.w; let n = textureSampleLevel(volT, rep, vec3f(q * 0.0031, dot(q, vec2f(0.00041, 0.00067))), 0.0).a;
  return 1.0 - F.sky.y * smoothstep(0.62 - F.sky.x * 0.35, 0.80 - F.sky.x * 0.35, n);
}
/// Shadow from the wide map, for everything the near one does not reach.
fn sunFar(p: vec3f, tilt: f32) -> f32 {
  if (F.maps.z <= 0.0) { return 1.0; }
  let q = F.far * vec4f(p, 1.0); let uv = q.xy * vec2f(0.5, -0.5) + 0.5; let edge = smoothstep(0.5, 0.40, max(abs(uv.x - 0.5), abs(uv.y - 0.5))); if (edge <= 0.0) { return 1.0; }
  let t = 0.8 / f32(textureDimensions(shadow).x); let z = q.z - (0.30 + 0.45 * tilt) * 0.001; var s = 0.0;
  for (var i = 0; i < 4; i++) { s += textureSampleCompareLevel(shadow, shCmp, uv + (vec2f(f32(i & 1), f32(i >> 1)) * 2.0 - 1.0) * t, 1, z); }
  return mix(1.0, s * 0.25, edge);
}
/// Everything large that dims the sun: far casters, hills, clouds. `near` is what the sharp map says, `edge` how far to trust it.
fn sunWide(p: vec3f, near: f32, edge: f32, tilt: f32) -> f32 {
  let hill = textureSampleLevel(landT, clp, uvFar(p.xz), 2, 0.0).w; var s = near;
  if (edge < 1.0) { s = mix(sunFar(p, tilt), near, edge); }
  return s * hill * cloudShade(p);
}
fn loTap(uv: vec2f, z: f32, lvl: i32) -> f32 {
  if (lvl == 0) { return textureSampleCompareLevel(shadow, shCmp, uv, 0, z); }
  if (lvl == 1) { return textureSampleCompareLevel(shadowLo, shCmp, uv * vec2f(0.6666667, 1.0), z); }
  return textureSampleCompareLevel(shadowLo, shCmp, vec2f(0.6666667, 0.0) + uv * vec2f(0.3333333, 0.5), z);
}
/// One smooth tap: for grass, mist and reflections.
fn sunQuick(p: vec3f) -> f32 {
  let q = F.sp * vec4f(p, 1.0); let uv = q.xy * vec2f(0.5, -0.5) + 0.5; let edge = smoothstep(0.5, 0.42, max(abs(uv.x - 0.5), abs(uv.y - 0.5)));
  var s = 1.0; if (edge > 0.0) { s = loTap(clamp(uv, vec2f(0.004), vec2f(0.996)), q.z - 0.12 / F.maps.w, 1); }
  return sunWide(p, s, edge, 0.5);
}
fn spline(f: f32) -> vec4f { let g = 1.0 - f; let f2 = f * f; let g2 = g * g; return vec4f(g2 * g, 4.0 - 6.0 * f2 + 3.0 * f2 * f, 4.0 - 6.0 * g2 + 3.0 * g2 * g, f2 * f) / 6.0; }
/// A fixed disc of soft taps. The disc is never more than a few texels across at the level it reads, so the taps overlap
/// and the result is smooth without turning the pattern from pixel to pixel.
fn disc(uv: vec2f, z: f32, lean: vec2f, r: f32, lvl: i32, n: i32) -> f32 {
  var s = 0.0; var d = vec2f(1.0, 0.0);
  for (var i = 0; i < n; i++) { let o = d * (sqrt((f32(i) + 0.5) / f32(n)) * r); s += loTap(uv + o, z + dot(o, lean), lvl); d = vec2f(d.x * -0.7373688 - d.y * 0.6754903, d.x * 0.6754903 + d.y * -0.7373688); }
  return s / f32(n);
}
/// Soft shadows with a true penumbra: look for what stands in the way in a blurred copy of the map, then blur by how far
/// away it is, reading a coarser copy the wider the blur. `g` is the surface's real facing, before any relief.
fn sunlight(p: vec3f, g: vec3f) -> f32 {
  let q = F.sp * vec4f(p + g * 0.05, 1.0); let uv = q.xy * vec2f(0.5, -0.5) + 0.5; let S = F.maps.x;
  let gx = dot(g, vec3f(F.sp[0].x, F.sp[1].x, F.sp[2].x)) * S; let gy = dot(g, vec3f(F.sp[0].y, F.sp[1].y, F.sp[2].y)) * S; let gz = max(dot(g, F.sun.xyz), 0.18); let tilt = min(sqrt(max(1.0 - gz * gz, 0.0)) / gz, 3.0);
  let edge = smoothstep(0.5, 0.42, max(abs(uv.x - 0.5), abs(uv.y - 0.5))); if (edge <= 0.0) { return sunWide(p, 1.0, 0.0, tilt); }
  let away = distance(p, F.eye.xyz); let plainly = max(smoothstep(34.0, 46.0, away), step(F.opt.y, 6.0)); var broad = 0.0;
  if (plainly > 0.0 || dot(g, F.sun.xyz) < -0.12) { // far off, facing away, or on low quality: one width everywhere
    var s = 0.0; let t = 0.6 / f32(textureDimensions(shadowLo).y); for (var i = 0; i < 4; i++) { s += loTap(clamp(uv + (vec2f(f32(i & 1), f32(i >> 1)) * 2.0 - 1.0) * t, vec2f(0.004), vec2f(0.996)), q.z - (0.06 + 0.10 * tilt) / F.maps.w, 1); }
    broad = s * 0.25; if (plainly >= 1.0 || dot(g, F.sun.xyz) < -0.12) { return sunWide(p, broad, edge, tilt); }
  }
  var taps = i32(F.opt.y); let lean = vec2f(gx, -gy) * (2.0 * S / gz / F.maps.w); // depth the surface itself gains across the map
  let size = f32(textureDimensions(shadowLo).y) * 0.25; let t = uv * size - 0.5; let b = floor(t); let f = t - b; let wx = spline(f.x); let wy = spline(f.y); var seen = 0.0; var deep = 0.0;
  for (var j = 0; j < 2; j++) { for (var i = 0; i < 2; i++) {
    let c = b + vec2f(f32(i), f32(j)) * 2.0; let at = clamp(c / size, vec2f(0.004), vec2f(0.996)); let d = textureGather(shadowLo, shPt, vec2f(0.6666667, 0.5) + at * vec2f(0.1666667, 0.25)); let o = (c - 0.5) / size - uv; let e = 1.0 / size;
    let z = q.z + vec4f(dot(o + vec2f(0.0, e), lean), dot(o + vec2f(e, e), lean), dot(o + vec2f(e, 0.0), lean), dot(o, lean)); let X = select(wx.zw, wx.xy, i == 0); let Y = select(wy.zw, wy.xy, j == 0);
    let w = vec4f(X.x * Y.y, X.y * Y.y, X.y * Y.x, X.x * Y.x) * clamp((z - d) * F.maps.w * 5.0 - 0.35, vec4f(0.0), vec4f(1.0)); seen += dot(w, vec4f(1.0)); deep += dot(w, d);
  } }
  let gap = select(0.0, (q.z - deep / max(seen, 0.0001)) * F.maps.w, seen > 0.001); let texel = F.maps.y; let r = clamp(gap * 0.042, 0.055, 0.62);
  let most = texel * 0.78 * sqrt(f32(taps)); let lv = max(log2(r / most), 0.0); let l0 = min(i32(lv), 2); let k = smoothstep(0.45, 1.0, lv - f32(l0)); let bias = (0.035 + texel * (0.5 + tilt) * 0.6) / F.maps.w; let ru = r / (2.0 * S); let at = clamp(uv, vec2f(0.004), vec2f(0.996));
  if (k > 0.0 && l0 < 2) { taps = (taps * 2) / 3; }
  var s = disc(at, q.z - bias * exp2(f32(l0) * 0.6), lean, ru, l0, taps); if (k > 0.0 && l0 < 2) { s = mix(s, disc(at, q.z - bias * exp2(f32(l0 + 1) * 0.6), lean, ru, l0 + 1, taps), k); }
  return sunWide(p, mix(s, broad, plainly), edge, tilt);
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
/// n: with relief, for shading; g: without, for shadows.
struct Surf { p: vec3f, n: vec3f, alb: vec3f, emis: vec3f, rough: f32, metal: f32, sss: f32, ao: f32, rim: f32, g: vec3f }
fn surf(p: vec3f, n: vec3f, alb: vec3f) -> Surf { return Surf(p, n, alb, vec3f(0), 0.85, 0.0, 0.0, 1.0, 1.0, n); }
fn lightUp(S: Surf) -> vec3f {
  let v = normalize(F.eye.xyz - S.p); let s = F.sun.xyz; let n = S.n; let nv = max(dot(n, v), 0.02); let l = dot(n, s);
  var sh = sunlight(S.p, S.g); let up = n.y * 0.5 + 0.5;
  if (S.p.y < 0.0) { let deep = clamp(-S.p.y * 0.8, 0.0, 1.0); sh *= mix(1.0, 0.42 + 5.2 * caustics(S.p), deep * exp(S.p.y * 0.14)); }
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
/// Haze between the lens and a point: walk there in `N` steps and ask at each whether the sun, or a fire, reaches it.
/// rgb: light it adds, a: how much of what lies behind comes through.
fn mist(p: vec3f, sky: bool, N: i32, jitter: f32) -> vec4f {
  let ray = p - F.eye.xyz; let len = min(length(ray), 140.0); let dir = ray / max(length(ray), 0.001); var T = 1.0; var L = vec3f(0);
  let mu = dot(dir, F.sun.xyz); let ph = 0.30 + 2.3 * pow(max(mu, 0.0), 9.0) + 0.65 * pow(max(mu, 0.0), 2.0); let thick = (F.fog.w * 0.50 + 0.0005) * select(1.0, 1.0 - 0.75 * smoothstep(0.04, 0.30, dir.y), sky); /* the open sky has its own haze; more would bleach the Hollow Sun */ var last = 0.0;
  for (var i = 0; i < N; i++) {
    let f = (f32(i) + jitter) / f32(N); let s = len * f * f; let ds = max(s - last, 0.0); last = s; let q = F.eye.xyz + dir * s; let y = q.y - F.player.y;
    // Mist lies low and drifts in banks.
    let bank = textureSampleLevel(volT, rep, vec3f(q.xz * 0.013 + F.wind.xy * F.eye.w * 0.016, q.y * 0.03 + F.eye.w * 0.004), 0.0); let wisp = 0.20 + 1.9 * smoothstep(0.30, 0.80, bank.a * 0.75 + bank.g * 0.25); let den = thick * (exp(-max(y, 0.0) * 0.15) * 1.9 * wisp + 0.40);
    let k = exp(-den * ds); let lit = F.sunCol.rgb * ph * 0.30 * sunQuick(q) * (1.0 - F.sun.w * 0.45) + F.fog.rgb * 0.26 + F.amb.rgb * 0.16 + glow(q) * 0.55 * exp(-max(y, 0.0) * 0.32); L += T * (1.0 - k) * lit; T *= k;
  }
  return vec4f(L, T);
}

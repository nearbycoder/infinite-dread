struct V { @builtin(position) pos: vec4f, @location(0) q: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> V { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0; var o: V; o.pos = vec4f(p, 1.0, 1.0); o.q = p; return o; }
// Clouds are a slab of noise with rounded bottoms and torn tops. Units are the slab's own height.
fn cloud(p: vec3f, fine: bool) -> f32 {
  let h = p.y; let q = vec3f(p.x, p.y * 0.8, p.z) * 0.115 + vec3f(F.wind.xy * F.wind.w * 0.00042, 0.0).xzy; let b = textureSampleLevel(volT, rep, q, 0.0);
  let big = textureSampleLevel(volT, rep, q * 0.23 + 0.4, 0.0).a; let shape = b.r * 0.62 + b.g * 0.22 + (big - 0.5) * 0.75 + 0.10; let prof = smoothstep(0.0, 0.10, h) * smoothstep(1.0, 0.30, h);
  var d = clamp((shape - (1.0 - F.sky.x * 0.86)) * 3.4, 0.0, 1.0) * prof;
  if (fine && d > 0.0) { let e = textureSampleLevel(volT, rep, q * 2.3 + vec3f(0.0, -F.eye.w * 0.004, 0.0), 0.0); d = clamp(d - (1.0 - d) * (e.b * 0.55 + e.g * 0.30) * 0.80, 0.0, 1.0); }
  return d;
}
@fragment fn fs(v: V) -> @location(0) vec4f {
  let w = F.ivp * vec4f(v.q, 0.5, 1.0); let d = normalize(w.xyz / w.w - F.eye.xyz); let t = F.eye.w; let dread = F.player.w; let night = F.sun.w; let sun = F.sun.xyz; let mu = dot(d, sun);
  var c = skyColor(d); let up = smoothstep(-0.01, 0.25, d.y);
  // Stars, two sizes, fading into the haze.
  if (night + F.sky.w > 0.02 && d.y > 0.0) {
    let away = smoothstep(0.02, 0.30, d.y) * max(night, F.sky.w); for (var k = 0; k < 2; k++) { let sp = d * (90.0 + 130.0 * f32(k)); let st = floor(sp); let h = fract(sin(dot(st, vec3f(12.99, 78.23, 37.72))) * 43758.5); let r = length(fract(sp) - 0.5); c += mix(vec3f(0.70, 0.82, 1.0), vec3f(1.0, 0.80, 0.62), fract(h * 91.0)) * step(0.986, h) * smoothstep(0.32, 0.02, r) * fract(h * 713.0) * (0.75 + 0.25 * sin(t * 1.6 + h * 900.0)) * away * (2.4 - 1.5 * f32(k)); }
  }
  if (F.sky.w > 0.02 && d.y > 0.0) { // a river of coloured gas over the Endless Night
    let u = vec3f(d.x, d.y, d.z) * 1.3; let a = textureSampleLevel(volT, rep, u * 0.42 + 0.2, 0.0); let b = textureSampleLevel(volT, rep, u * 1.1 + a.a * 0.25, 0.0); let band = exp(-pow((d.x * 0.62 + d.z * 0.45 - d.y * 0.35 + (a.a - 0.5) * 0.7) * 2.1, 2.0)); let dust = smoothstep(0.35, 0.75, b.g * 0.6 + b.a * 0.5);
    c += (vec3f(0.42, 0.10, 0.62) * band * b.a + vec3f(0.06, 0.26, 0.55) * band * band * a.r * 1.4 + vec3f(0.75, 0.30, 0.36) * pow(band * b.a, 3.0) * 2.2) * (1.0 - 0.72 * dust) * F.sky.w * up * 1.5;
  }
  if (F.sky.z > 0.02 && d.y > 0.02) { // curtains of light over the snow
    let u = d.xz / (d.y + 0.22); for (var k = 0; k < 3; k++) { let f = f32(k); let bend = textureSampleLevel(volT, rep, vec3f(u.x * 0.10 + f * 0.31, u.y * 0.05, t * 0.006 + f * 0.2), 0.0).a - 0.5; let x = u.y * 0.55 + bend * 3.4 - 0.7 + f * 0.75; let line = exp(-x * x * 26.0) + 0.35 * exp(-max(x, 0.0) * 3.2) * step(0.0, x); let ray = 0.45 + 0.75 * textureSampleLevel(volT, rep, vec3f(u.x * 1.6 + bend * 2.0, f * 0.4, t * 0.02), 0.0).a; c += mix(vec3f(0.06, 0.95, 0.48), vec3f(0.42, 0.20, 0.95), smoothstep(0.25, 0.75, d.y + bend * 0.5)) * line * ray * smoothstep(0.03, 0.22, d.y) * smoothstep(0.95, 0.45, d.y) * F.sky.z * 0.42; }
  }
  // The Hollow Sun: a cracked black disc wearing its own light. By night the same thing hangs there cold.
  let ang = acos(clamp(mu, -1.0, 1.0)); let R = 0.062 + 0.045 * dread + 0.02 * F.amb.w; let ux = normalize(cross(sun, vec3f(0, 1, 0))); let uy = cross(ux, sun); let q = vec2f(dot(d, ux), dot(d, uy)) / R; let r = ang / R;
  let warm = mix(vec3f(1.0, 0.72, 0.38), vec3f(1.0, 0.16, 0.07), max(dread * 0.8, F.amb.w)); let hot = mix(warm, vec3f(0.55, 0.74, 1.0), night * (1.0 - max(dread * 0.6, F.amb.w)));
  if (r < 9.0) {
    let th = atan2(q.y, q.x); let ray = fbm3(vec2f(cos(th), sin(th)) * 2.6 + vec2f(r * 0.35 - t * 0.09, 7.0)) * 0.8 + fbm3(vec2f(cos(th), sin(th)) * 7.0 + vec2f(3.0, r * 0.5 - t * 0.14)) * 0.55;
    c += hot * exp(-max(r - 1.0, 0.0) * mix(2.6, 1.6, dread)) * (0.25 + ray * ray * 1.5) * step(1.0, r) * mix(4.6, 2.6, night) + hot * exp(-r * 0.55) * 0.55 * step(1.0, r);
    let disc = 1.0 - smoothstep(0.985, 1.01, r);
    if (disc > 0.0) { let cr = abs(vnoise(q * 3.2 + 9.0) - 0.5) + abs(vnoise(q * 8.0) - 0.5) * 0.4; let crack = 1.0 - smoothstep(0.0, 0.05 + 0.05 * dread, cr); c = mix(c, vec3f(0.012, 0.008, 0.014) + hot * crack * (0.9 + 2.2 * dread) + hot * pow(r, 14.0) * 3.2, disc); }
  }
  // Clouds overhead, walked from below.
  let phase = 0.40 + 0.60 * pow(max(mu, 0.0), 5.0) + 1.9 * pow(max(mu, 0.0), 40.0); let base = mix(F.skyLow.rgb, F.skyTop.rgb, 0.55) * 0.62 + F.amb.rgb * 0.14; let low = select(0.05, 0.10, F.opt.w > 0.5);
  if (d.y > low) {
    let ray = vec3f(d.x, d.y + 0.10, d.z); let near = 1.4 / ray.y; let far = 2.4 / ray.y; let n = i32(select(F.turf.w, F.turf.w * 0.5, F.opt.w > 0.5)); let ds = (far - near) / f32(n); let opt = min(ds, 1.6) * 3.6; var T = 1.0; var L = vec3f(0.0); let toSun = normalize(vec3f(sun.x, max(sun.y, 0.16), sun.z));
    for (var i = 0; i < n; i++) {
      let p0 = ray * (near + (f32(i) + 0.5) * ds); let p = vec3f(p0.x, p0.y - 1.4, p0.z); let den = cloud(p, true); if (den <= 0.004) { continue; }
      let a = 1.0 - exp(-den * opt); let thick = cloud(p + toSun * 0.10, false) * 0.55 + cloud(p + toSun * 0.30, false) * 0.9 + cloud(p + toSun * 0.70, false) * 1.1; let beam = exp(-thick * 2.1) * 0.86 + exp(-thick * 0.55) * 0.20;
      L += T * a * (F.sunCol.rgb * beam * phase * 0.40 * (1.0 - 0.55 * exp(-den * 7.0)) + base * (0.45 + 0.75 * clamp(p.y, 0.0, 1.0))); T *= 1.0 - a; if (T < 0.02) { T = 0.0; break; }
    }
    let fade = smoothstep(low, low + 0.16, d.y); c = c * mix(1.0, T, fade) + L * fade;
  }
  // Banks along the horizon: seen from the side, so they are drawn as walls of cloud with lit crowns, in two ranks.
  if (d.y < 0.55 && d.y > -0.02) {
    let az = atan2(d.z, d.x) / 6.2831853; let saz = atan2(sun.z, sun.x) / 6.2831853; let lead = vec2f(sin((saz - az) * 6.2831853) * 0.159, max(sun.y, 0.1) * 0.35 - d.y * 0.2 + 0.05); let toward = lead / max(length(lead), 0.06); // comes round smoothly behind you: a plain angle would leave a seam there
    for (var k = 0; k < 2; k++) {
      let f = f32(k); let u = vec2f(az * (8.0 - f * 3.0) + F.wind.w * 0.00007 * (1.0 + f), d.y * (1.55 - f * 0.45) * 1.3); let z = 0.13 + f * 0.41; let puff = textureSampleLevel(volT, rep, vec3f(u, z), 0.0); let bits = textureSampleLevel(volT, rep, vec3f(u * 3.0 + 0.3, z + 0.2 + F.eye.w * 0.0015), 0.0); let tall = textureSampleLevel(volT, rep, vec3f(az * (3.0 - f), 0.7, z), 0.0).a;
      let roof = (0.03 + 0.34 * tall * tall * (0.45 + F.sky.x)) * (1.25 - 0.45 * f); let mass = puff.r * 0.75 + puff.g * 0.35 + bits.b * 0.16 - 0.52 + (roof - d.y) * 4.2; let body = smoothstep(0.0, 0.16, mass); if (body <= 0.003) { continue; }
      let q = u + toward * vec2f(0.055, 0.075); let ahead = textureSampleLevel(volT, rep, vec3f(q, z), 0.0); let lee = (ahead.r * 0.75 + ahead.g * 0.35) - (puff.r * 0.75 + puff.g * 0.35); let face = clamp(0.40 - lee * 2.3 + (d.y - roof * 0.5) * 1.6, 0.0, 1.0); let edge = 1.0 - smoothstep(0.0, 0.42, mass);
      let shadeC = base * (0.60 + 0.55 * smoothstep(-0.02, roof, d.y)); let lit = shadeC + F.sunCol.rgb * (face * face * 0.21 * (0.55 + phase * 0.55) + edge * pow(max(mu, 0.0), 5.0) * 0.34);
      let dist = 0.62 - 0.22 * (1.0 - f); c = mix(c, mix(lit, skyColor(d), dist * exp(-max(d.y, 0.0) * 9.0) + 0.10), body * smoothstep(-0.02, 0.035, d.y) * (0.92 - 0.12 * f));
    }
  }
  return vec4f(c, 1.0);
}

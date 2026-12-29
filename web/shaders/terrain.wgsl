// CDLOD tiles: a 32x32 quad patch, scaled, sliding its odd vertices onto even ones before it hands
// over to the next size up, so there are no cracks and nothing pops.
struct V { @builtin(position) pos: vec4f, @location(0) p: vec3f }
@vertex fn vs(@builtin(vertex_index) i: u32, @location(0) t: vec4f) -> V {
  var g = vec2f(f32(i % 33u), f32(i / 33u));
  let cell = t.z / 32.0;
  let w = t.xy + g * cell;
  let d = distance(vec3f(w.x, F.player.y, w.y), F.eye.xyz);
  let k = clamp((d / t.w - 0.72) / 0.24, 0.0, 1.0);
  g -= fract(g * 0.5) * 2.0 * k;
  let xz = t.xy + g * cell;
  var o: V; o.p = vec3f(xz.x, height(xz), xz.y); o.pos = F.vp * vec4f(o.p, 1.0); return o;
}
@fragment fn fs(v: V) -> @location(0) vec4f {
  let k = farness(v.p.xz);
  let a = mix(textureSample(a0t, rep, uvNear(v.p.xz)), textureSample(a1t, clp, uvFar(v.p.xz)), k);
  let s = mix(textureSample(s0t, rep, uvNear(v.p.xz)), textureSample(s1t, clp, uvFar(v.p.xz)), k);
  var alb = a.rgb * a.rgb;
  let nxz = s.xy * 2.0 - 1.0;
  var n = vec3f(nxz.x, sqrt(max(0.05, 1.0 - dot(nxz, nxz))), nxz.y);
  // Brushwork: broad dabs of value, then grain, both fading with distance.
  let d = distance(v.p, F.eye.xyz);
  let fine = 1.0 - smoothstep(30.0, 140.0, d);
  let dab = fbm3(v.p.xz * 0.32); let grain = vnoise(v.p.xz * 2.7); let grit = vnoise(v.p.xz * 9.0 + 4.0);
  alb *= 0.78 + 0.46 * dab;
  alb *= 1.0 + ((grain - 0.5) * 0.30 + (grit - 0.5) * 0.24) * fine;
  // Cobbles: cell edges sink, faces catch light one by one.
  var dip = 0.0;
  if (s.w > 0.08) {
    let q = v.p.xz * 1.15 + (dab - 0.5) * 0.5; let c0 = floor(q); var f1 = 9.0; var f2 = 9.0; var id = vec2f(0); var to = vec2f(0);
    for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let c = c0 + vec2f(f32(x), f32(y)); let o = c + 0.5 + (hash22(c) - 0.5) * 0.62 - q; let dd = max(abs(o.x) * 0.9 + abs(o.y) * 0.25, abs(o.y) * 0.9 + abs(o.x) * 0.25); if (dd < f1) { f2 = f1; f1 = dd; id = c; to = o; } else if (dd < f2) { f2 = dd; } } }
    let keep = smoothstep(0.25, 0.7, s.w + (hash2(id) - 0.5) * 0.7 + (dab - 0.5) * 0.5); let far = 1.0 - smoothstep(45.0, 110.0, d);
    let gap = smoothstep(0.02, 0.13, f2 - f1); let tone = 0.72 + 0.5 * hash2(id + 3.0);
    alb = mix(alb, mix(alb * 0.34, alb * tone * vec3f(0.92, 0.95, 1.04), gap), keep * far);
    let tilt = (hash22(id + 9.0) - 0.5) * 0.24 - to * 0.42 * (1.0 - smoothstep(0.1, 0.3, f2 - f1)); n = normalize(n + vec3f(tilt.x, 0.0, tilt.y) * keep * far); dip = keep * far;
  }
  let steep = 1.0 - n.y;
  let band = vnoise(vec2f(v.p.y * 0.9, dot(v.p.xz, vec2f(0.11, 0.07))));
  alb *= mix(1.0, 0.72 + 0.56 * band, smoothstep(0.18, 0.4, steep));
  let e = 0.35; let gx = vnoise((v.p.xz + vec2f(e, 0)) * 1.3) - vnoise((v.p.xz - vec2f(e, 0)) * 1.3); let gz = vnoise((v.p.xz + vec2f(0, e)) * 1.3) - vnoise((v.p.xz - vec2f(0, e)) * 1.3);
  n = normalize(n - vec3f(gx, 0.0, gz) * 0.3 * fine * (1.0 - dip * 0.6));
  // Under the grass the soil is darker, so blades read against it.
  alb *= 1.0 - a.a * 0.28 * fine;
  let pulse = 0.75 + 0.25 * sin(F.eye.w * 1.7 + v.p.x * 0.12 + v.p.z * 0.09);
  let emis = alb * s.z * s.z * 7.0 * pulse;
  if (v.p.y < 0.1) { alb *= mix(vec3f(0.35, 0.5, 0.5), vec3f(1.0), smoothstep(-3.0, 0.1, v.p.y)); }
  return vec4f(fogged(shade(v.p, n, alb, emis, dip * 0.10 + smoothstep(1.4, 0.2, v.p.y) * 0.4), v.p), 1.0);
}

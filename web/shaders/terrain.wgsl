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
fn tex(uv: vec2f, dx: vec2f, dy: vec2f, l: i32) -> vec4f { return textureSampleGrad(detT, ani, uv, l, dx, dy); }
/// The same map twice, at unrelated sizes and angles, so the eye never finds the repeat.
fn duo(p: vec2f, dx: vec2f, dy: vec2f, s: f32, l: i32, m: f32) -> vec4f {
  let a = tex(p * s, dx * s, dy * s, l); let r = mat2x2f(0.8, 0.6, -0.6, 0.8); let q = s * 0.27; let b = tex(r * p * q, r * dx * q, r * dy * q, l);
  let bn = transpose(r) * (b.xy * 2.0 - 1.0); return vec4f((a.xy * 2.0 - 1.0) * mix(1.0, 0.6, m) + bn * 0.8, mix(a.z, b.z, 0.4), mix(a.w, b.w, 0.45));
}
@fragment fn fs(v: V) -> @location(0) vec4f {
  IG = ign(v.pos.xy); let xz = v.p.xz; let dx = dpdx(v.p); let dy = dpdy(v.p);
  let k = farness(xz);
  let a = mix(textureSample(a0t, rep, uvNear(xz)), textureSample(a1t, clp, uvFar(xz)), k);
  let s = mix(textureSample(s0t, rep, uvNear(xz)), textureSample(s1t, clp, uvFar(xz)), k);
  var alb = a.rgb * a.rgb;
  let nxz = s.xy * 2.0 - 1.0; var n = vec3f(nxz.x, sqrt(max(0.05, 1.0 - dot(nxz, nxz))), nxz.y); let ng = n;
  let d = distance(v.p, F.eye.xyz); let near = 1.0 - smoothstep(30.0, 150.0, d);
  let dab = fbm3(xz * 0.32); let broad = fbm3(xz * 0.045 + 11.0);
  alb *= 0.80 + 0.30 * dab; alb *= mix(vec3f(0.80, 0.86, 0.92), vec3f(1.20, 1.12, 1.0), broad);
  var S = surf(v.p, n, alb); S.rim = 0.35; S.rough = 0.9;
  let steep = smoothstep(0.16, 0.40, 1.0 - ng.y + (dab - 0.5) * 0.12); var h = 0.5; var cob = 0.0;
  // Flat ground: soil, turf where things grow, ripples where it is pale and bare.
  let bright = smoothstep(0.16, 0.42, dot(alb, vec3f(0.3, 0.5, 0.2))) * (1.0 - smoothstep(0.1, 0.4, a.a));
  var g = duo(xz, dx.xz, dy.xz, 0.34, 11, 0.0);
  if (a.a > 0.04) { let q = duo(xz, dx.xz, dy.xz, 0.40, 12, 0.0); let w = smoothstep(-0.12, 0.12, a.a * 1.5 - 0.35 + (q.w - g.w) * 0.6); g = mix(g, q, w); }
  if (bright > 0.02) { let q = duo(xz, dx.xz, dy.xz, 0.17, 14, 0.4); g = mix(g, q, smoothstep(-0.1, 0.15, bright * 1.3 - 0.35 + (q.w - g.w) * 0.5)); }
  var tilt = vec3f(g.x, 0.0, g.y) * 0.95; h = g.w; S.rough = g.z;
  // Cliffs: strata, projected from the sides.
  if (steep > 0.01) {
    let q = 0.13; var w = vec2f(abs(ng.x), abs(ng.z)); w = w * w * w; w /= w.x + w.y + 0.0001;
    let u = tex(v.p.zy * q, dx.zy * q, dy.zy * q, 13); let o = tex(v.p.xy * q, dx.xy * q, dy.xy * q, 13); let u2 = tex(v.p.zy * 0.037, dx.zy * 0.037, dy.zy * 0.037, 13); let o2 = tex(v.p.xy * 0.037, dx.xy * 0.037, dy.xy * 0.037, 13);
    let un = (u.xy + u2.xy) * 2.0 - 2.0; let on = (o.xy + o2.xy) * 2.0 - 2.0; let rh = mix(o.w * 0.5 + o2.w * 0.5, u.w * 0.5 + u2.w * 0.5, w.x); let m = smoothstep(-0.1, 0.1, steep * 1.2 - 0.6 + (rh - h) * 0.7 + steep * 0.25);
    tilt = mix(tilt, vec3f(0.0, un.y, un.x) * w.x + vec3f(on.x, on.y, 0.0) * w.y, m); h = mix(h, rh, m); S.rough = mix(S.rough, 0.86, m);
    let tone = dot(alb, vec3f(0.33)); S.alb = mix(S.alb, mix(alb, vec3f(tone) * vec3f(1.02, 0.96, 0.92), 0.5) * (0.75 + 0.5 * vnoise(vec2f(v.p.y * 0.5, dot(xz, vec2f(0.05, 0.03))))), m);
  }
  // Cobbles: cell edges sink, faces catch light one by one, moss and rain settle between them.
  if (s.w > 0.08) {
    let q = xz * 1.15 + (dab - 0.5) * 0.5; let c0 = floor(q); var f1 = 9.0; var f2 = 9.0; var id = vec2f(0); var to = vec2f(0);
    for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let c = c0 + vec2f(f32(x), f32(y)); let o = c + 0.5 + (hash22(c) - 0.5) * 0.62 - q; let dd = max(abs(o.x) * 0.9 + abs(o.y) * 0.25, abs(o.y) * 0.9 + abs(o.x) * 0.25); if (dd < f1) { f2 = f1; f1 = dd; id = c; to = o; } else if (dd < f2) { f2 = dd; } } }
    let keep = smoothstep(0.25, 0.7, s.w + (hash2(id) - 0.5) * 0.7 + (dab - 0.5) * 0.5); let far = 1.0 - smoothstep(55.0, 130.0, d); cob = keep * far;
    let st = tex(xz * 0.62 + hash22(id) * 7.0, dx.xz * 0.62, dy.xz * 0.62, 4); let worn = f2 - f1 + (st.w - 0.5) * 0.05;
    let gap = smoothstep(0.015, 0.12, worn); let tone = 0.62 + 0.42 * hash2(id + 3.0); let moss = smoothstep(0.35, 0.62, broad + (1.0 - gap) * 0.3 - 0.1);
    let face = alb * tone * mix(vec3f(0.90, 0.94, 1.05), vec3f(1.05, 0.98, 0.9), hash2(id + 8.0)) * (0.62 + 0.62 * st.w); let joint = mix(alb * 0.26, vec3f(0.045, 0.065, 0.022), moss * (1.0 - F.sun.w * 0.5));
    S.alb = mix(S.alb, mix(joint, face, gap), cob); let sn = st.xy * 2.0 - 1.0; let lean = (hash22(id + 9.0) - 0.5) * 0.20 - to * 0.95 * (1.0 - smoothstep(0.05, 0.26, worn));
    tilt = mix(tilt, vec3f(lean.x + sn.x * 0.9, 0.0, lean.y + sn.y * 0.9), cob); h = mix(h, mix(0.05, 0.45 + st.w * 0.4, gap), cob); S.rough = mix(S.rough, mix(0.95, 0.62 + 0.25 * st.z * (1.0 - hash2(id + 4.0) * 0.5), gap), cob);
  }
  S.alb *= mix(1.0, 0.45 + 1.05 * h, 0.35 + 0.65 * near); S.ao = mix(1.0, 0.5 + 0.5 * smoothstep(0.05, 0.5, h), near);
  // Standing water: the low spots of flat ground hold a thin mirror.
  let flat = smoothstep(0.985, 0.998, ng.y); let wet = smoothstep(0.60, 0.70, fbm3(xz * 0.11 + 40.0) - h * 0.16 + 0.04) * flat * (0.35 + 0.65 * max(cob, 1.0 - a.a)) * step(0.5, F.opt.x) * (1.0 - bright);
  tilt *= mix(near * 0.95 + 0.05, 0.05, wet); n = normalize(ng + tilt); S.alb *= 1.0 - 0.45 * wet; S.rough = mix(S.rough, 0.07, wet); S.ao = mix(S.ao, 1.0, wet);
  // Shores stay dark and shiny above the waterline.
  let shore = smoothstep(1.1, 0.1, v.p.y + (dab - 0.5) * 0.6); S.alb *= 1.0 - 0.42 * shore; S.rough = mix(S.rough, 0.34, shore * 0.8);
  // Under the grass the soil is darker, so blades read against it.
  S.alb *= 1.0 - a.a * 0.34 * near; S.n = n;
  let pulse = 0.75 + 0.25 * sin(F.eye.w * 1.7 + v.p.x * 0.12 + v.p.z * 0.09);
  S.emis = a.rgb * a.rgb * s.z * s.z * 7.0 * pulse * (1.35 - 0.7 * h);
  return vec4f(fogged(lightUp(S), v.p), 1.0);
}
@fragment fn fsPlain(v: V) -> @location(0) vec4f {
  if (v.p.y < -0.05) { discard; } let k = farness(v.p.xz);
  let a = mix(textureSample(a0t, rep, uvNear(v.p.xz)), textureSample(a1t, clp, uvFar(v.p.xz)), k); let s = mix(textureSample(s0t, rep, uvNear(v.p.xz)), textureSample(s1t, clp, uvFar(v.p.xz)), k);
  let nxz = s.xy * 2.0 - 1.0; let n = vec3f(nxz.x, sqrt(max(0.05, 1.0 - dot(nxz, nxz))), nxz.y); let alb = a.rgb * a.rgb * (0.75 + 0.4 * fbm3(v.p.xz * 0.32));
  return vec4f(fogged(plain(v.p, n, alb, a.rgb * a.rgb * s.z * s.z * 5.0), v.p), 1.0);
}

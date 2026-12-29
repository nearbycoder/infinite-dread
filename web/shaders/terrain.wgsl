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
  if (F.opt.x < 0.5) { let t = tex(p * s, dx * s, dy * s, l); return vec4f(t.xy * 2.0 - 1.0, t.z, t.w); } // low: one look is enough
 
  let a = tex(p * s, dx * s, dy * s, l); let r = mat2x2f(0.8, 0.6, -0.6, 0.8); let q = s * 0.27; let b = tex(r * p * q, r * dx * q, r * dy * q, l);
  let bn = transpose(r) * (b.xy * 2.0 - 1.0); return vec4f((a.xy * 2.0 - 1.0) * mix(1.0, 0.6, m) + bn * 0.8, mix(a.z, b.z, 0.4), mix(a.w, b.w, 0.45));
}
/// Lay one surface over another where `w` says, letting the high parts of each poke through first.
struct Skin { tilt: vec2f, rough: f32, h: f32 }
fn lay(a: Skin, b: vec4f, w: f32) -> Skin { let m = smoothstep(-0.10, 0.10, w * 1.3 - 0.65 + (b.w - a.h) * 0.45); return Skin(mix(a.tilt, b.xy, m), mix(a.rough, b.z, m), mix(a.h, b.w, m)); }
fn cover(h0: f32, h1: f32, w: f32) -> f32 { return smoothstep(-0.10, 0.10, w * 1.3 - 0.65 + (h1 - h0) * 0.45); }
@fragment fn fs(v: V) -> @location(0) vec4f {
  let xz = v.p.xz; let dx = dpdx(v.p); let dy = dpdy(v.p); let k = farness(xz);
  let a = mix(textureSample(a0t, rep, uvNear(xz)), textureSample(a1t, clp, uvFar(xz)), k);
  let s = mix(textureSample(s0t, rep, uvNear(xz)), textureSample(s1t, clp, uvFar(xz)), k); let W = landAt(xz);
  let nxz = s.xy * 2.0 - 1.0; let ng = vec3f(nxz.x, sqrt(max(0.05, 1.0 - dot(nxz, nxz))), nxz.y);
  let d = distance(v.p, F.eye.xyz); let near = 1.0 - smoothstep(30.0, 150.0, d); let mid = 1.0 - smoothstep(120.0, 700.0, d);
  // Patches at every size, from a stride to a kilometre: this is what keeps distance from going flat.
  let dab = fbm3(xz * 0.32); let broad = fbm3(xz * 0.043 + 11.0); let vast = vnoise(xz * 0.0085 + 3.0) * 0.6 + vnoise(xz * 0.0031 + 17.0) * 0.4;
  let soil = a.rgb * a.rgb; let steepness = 1.0 - ng.y; let way = smoothstep(0.06, 0.34, s.w) * (1.0 - W.b.z); let veg = a.a * (1.0 - way * 0.8);
  var alb = soil * (0.72 + 0.34 * dab + 0.30 * vast) * mix(vec3f(0.78, 0.86, 0.96), vec3f(1.26, 1.13, 0.94), smoothstep(0.25, 0.75, broad * 0.6 + vast * 0.4));
  let field = meadow(xz, soil, W); let lawn = smoothstep(0.10, 0.55, a.a * 1.25 + vnoise(xz * 0.23 + 40.0) * 0.5 - 0.25) * (1.0 - smoothstep(0.03, 0.20, s.w));
  // Soil, or turf where things grow. Then whatever this land is known for.
  let g0 = duo(xz, dx.xz, dy.xz, 0.34, 11, 0.0); var G = Skin(g0.xy, g0.z, g0.w); var glint = 0.0; var gloom = vec3f(0.0);
  if (veg > 0.04) { G = lay(G, duo(xz, dx.xz, dy.xz, 0.40, 12, 0.0), clamp(veg * 1.6 - 0.1, 0.0, 1.0)); if (F.misc.z < 0.5) { G.tilt *= 1.0 - 0.6 * lawn; } }
  alb = mix(alb, field * select(0.86, 0.50 + 0.34 * dab, F.misc.z < 0.5), lawn);
  if (W.a.y > 0.02) { // the Hollowwood: years of leaves
    let q = duo(xz, dx.xz, dy.xz, 0.45, 18, 0.0); let w = W.a.y * smoothstep(0.35, 0.62, broad + (1.0 - lawn) * 0.12) * (1.0 - 0.80 * lawn); let m = cover(G.h, q.w, w); G = lay(G, q, w);
    let leaf = mix(vec3f(0.055, 0.030, 0.012), vec3f(0.125, 0.062, 0.018), hash2(floor(xz * 3.1))); alb = mix(alb, leaf * (0.5 + 1.1 * q.w), m * 0.8);
  }
  if (W.a.z > 0.02) { // the Wastes: dunes, and hard cracked flats between them
    let q = duo(xz, dx.xz, dy.xz, 0.15, 14, 0.4); G = lay(G, q, W.a.z); let flat = smoothstep(0.993, 0.999, ng.y) * smoothstep(0.50, 0.66, vast + (dab - 0.5) * 0.3) * W.a.z;
    if (flat > 0.02) { let c = duo(xz, dx.xz, dy.xz, 0.20, 17, 0.3); let m = cover(G.h, c.w, flat); G = lay(G, c, flat); alb = mix(alb, alb * vec3f(0.86, 0.80, 0.78) * (0.45 + 1.1 * c.w), m); }
    alb *= mix(vec3f(1.0), mix(vec3f(1.12, 0.92, 0.72), vec3f(1.02, 1.05, 1.06), smoothstep(0.3, 0.7, vast)), W.a.z); glint += W.a.z * 0.35;
  }
  if (W.a.w > 0.02) { // Ashfall: a crust over something still hot, pale ash where the wind drops it
    let q = duo(xz, dx.xz, dy.xz, 0.22, 17, 0.3); let m = cover(G.h, q.w, W.a.w); G = lay(G, q, W.a.w); alb = mix(alb, soil * vec3f(0.56, 0.52, 0.55) * (0.30 + 1.0 * q.w), m);
    let ash = smoothstep(0.54, 0.74, broad * 0.55 + vast * 0.5 + (ng.y - 0.9) * 1.2 + (q.w - 0.5) * 0.22) * W.a.w; alb = mix(alb, vec3f(0.098, 0.090, 0.090) * (0.75 + 0.4 * dab), ash * 0.85); G.tilt *= 1.0 - 0.6 * ash; G.h = mix(G.h, 0.55, ash * 0.7);
    gloom += vec3f(1.0, 0.20, 0.02) * pow(max(1.0 - q.w * 1.9, 0.0), 2.0) * smoothstep(0.58, 0.80, broad * 0.6 + (1.0 - vast) * 0.5) * W.a.w * (1.0 - ash) * 1.5;
  }
  if (W.b.x > 0.02) { // the Expanse: drifts, and old ice in the hollows
    let q = duo(xz, dx.xz, dy.xz, 0.13, 16, 0.5); G = lay(G, q, W.b.x); alb = mix(alb, vec3f(0.62, 0.70, 0.80) * (0.84 + 0.20 * broad), W.b.x * 0.75); glint += W.b.x * 0.8;
    let ice = smoothstep(0.985, 0.997, ng.y) * smoothstep(0.56, 0.64, vast + (dab - 0.5) * 0.18) * W.b.x; if (ice > 0.01) { let c = duo(xz, dx.xz, dy.xz, 0.10, 7, 0.4); G = lay(G, vec4f(c.xy * 0.35, 0.07 + c.z * 0.3, c.w), ice); alb = mix(alb, mix(vec3f(0.05, 0.16, 0.26), vec3f(0.20, 0.42, 0.52), smoothstep(0.35, 0.7, c.w)), ice * 0.9); }
  }
  if (W.b.y > 0.02) { let q = duo(xz, dx.xz, dy.xz, 0.19, 16, 0.0); let w = W.b.y * (1.0 - lawn) * smoothstep(0.30, 0.55, broad); let m = cover(G.h, q.w, w); G = lay(G, vec4f(q.xy * 0.6, 0.35 + q.z * 0.4, q.w), w); alb = mix(alb, vec3f(0.050, 0.047, 0.032) * (0.6 + 0.9 * q.w), m); } // the Drowned Kingdom: black mud
  if (W.b.w > 0.02) { // the Endless Night: ground like dark glass, with something moving far inside it
    let q = duo(xz, dx.xz, dy.xz, 0.12, 21, 0.3); let w = W.b.w * smoothstep(0.36, 0.60, broad * 0.6 + vast * 0.4 - lawn * 0.15); let m = cover(G.h, q.w, w); G = lay(G, vec4f(q.xy * 0.8, q.z, q.w), w); alb = mix(alb, vec3f(0.022, 0.014, 0.062) * (0.6 + 1.2 * q.w), m); let in_ = normalize(v.p - F.eye.xyz); let deep = xz + in_.xz / max(-in_.y, 0.25) * 1.6;
    let st = floor(deep * 2.2); let hs = hash22(st); let tw = smoothstep(0.10, 0.0, length(fract(deep * 2.2) - 0.25 - hs * 0.5)) * step(0.80, hash2(st + 5.0)); gloom += (vec3f(0.75, 0.62, 1.0) * tw * (0.6 + 0.4 * sin(F.eye.w * 1.7 + hs.x * 40.0)) * 0.9 * near + vec3f(0.20, 0.06, 0.42) * pow(vnoise(deep * 0.16 + F.eye.w * 0.03), 3.0) * 0.55) * m;
  }
  if (W.c.x > 0.02) { let q = duo(xz, dx.xz, dy.xz, 0.17, 20, 0.2); let m = cover(G.h, q.w, W.c.x); G = lay(G, q, W.c.x); let web = smoothstep(0.42, 0.72, q.w); alb = mix(alb, mix(alb * vec3f(0.8, 0.75, 1.15), vec3f(0.16, 0.20, 0.22), web), m * 0.8); gloom += vec3f(0.03, 0.42, 0.36) * web * smoothstep(0.52, 0.72, broad * 0.55 + vast * 0.5 + 0.06 * sin(F.eye.w * 0.7 + xz.x * 0.06)) * W.c.x * 0.8; } // the Fungal Deep: threads
  if (W.c.y > 0.02) {
    let q = duo(xz, dx.xz, dy.xz, 0.13, 19, 1.0); let grit = smoothstep(0.44, 0.60, broad * 0.62 + (dab - 0.5) * 0.55 + vast * 0.38); let w = W.c.y * grit; let m = cover(G.h, q.w, w); G = lay(G, q, w); let rust = smoothstep(0.42, 0.80, q.z + (dab - 0.5) * 0.7 + (vast - 0.5) * 0.3);
    alb = mix(alb * mix(vec3f(1.0), vec3f(0.72, 0.68, 0.66), W.c.y), mix(vec3f(0.070, 0.071, 0.076), vec3f(0.086, 0.045, 0.027), rust) * (0.40 + 0.95 * q.w), m); glint -= m * 0.2;
  } // the Iron Cathedral: plates under the dust
  alb *= mix(vec3f(1.0), vec3f(0.50, 0.56, 0.72), W.b.z); // the Bloodletting City: blue-black stone, so its red light has something to land on
  // Roads are trodden earth: smoother, darker, gravelly at the edges.
  alb *= 1.0 - 0.20 * way; G.tilt *= 1.0 - 0.35 * way;
  var tilt = vec3f(G.tilt.x, 0.0, G.tilt.y) * 0.95; var h = G.h; var rough = G.rough; var far = 0.05;
  // Rock, wherever the land is too steep to hold anything: strata, projected from the sides.
  let steep = smoothstep(0.045, 0.165, steepness + (dab - 0.5) * 0.050 + (broad - 0.5) * 0.045) * (1.0 - 0.55 * W.a.z) * (1.0 - s.w * 0.7); var rocky = 0.0;
  if (steep > 0.01) {
    let q = 0.13; var w = vec2f(abs(ng.x), abs(ng.z)); w = w * w * w; w /= w.x + w.y + 0.0001;
    let u = tex(v.p.zy * q, dx.zy * q, dy.zy * q, 13); let o = tex(v.p.xy * q, dx.xy * q, dy.xy * q, 13); let u2 = tex(v.p.zy * 0.031, dx.zy * 0.031, dy.zy * 0.031, 13); let o2 = tex(v.p.xy * 0.031, dx.xy * 0.031, dy.xy * 0.031, 13);
    let un = ((u.xy * 2.0 - 1.0) * near * 0.62 + (u2.xy * 2.0 - 1.0) * 0.85); let on = ((o.xy * 2.0 - 1.0) * near * 0.62 + (o2.xy * 2.0 - 1.0) * 0.85); let rh = mix(o.w * 0.45 + o2.w * 0.55, u.w * 0.45 + u2.w * 0.55, w.x); rocky = smoothstep(-0.1, 0.1, steep * 1.35 - 0.72 + (rh - h) * 0.6 * near);
    tilt = mix(tilt, vec3f(0.0, un.y, un.x) * w.x + vec3f(on.x, on.y, 0.0) * w.y, rocky); h = mix(h, rh, rocky); rough = mix(rough, 0.84, rocky); far = mix(far, 0.75, rocky * mid);
    let tone = dot(soil, vec3f(0.33)); let band = vnoise(vec2f(v.p.y * 0.42 + broad * 2.0, dot(xz, vec2f(0.03, 0.02)))); let cap = smoothstep(0.62, 0.90, ng.y + (rh - 0.5) * 0.35); // moss, snow or dust settles on the ledges
    let stone = mix(soil, vec3f(tone) * mix(vec3f(1.10, 1.0, 0.90), vec3f(0.86, 0.94, 1.08), band), 0.72) * (0.72 + 0.50 * band) * (1.0 - 0.52 * W.b.x) + 0.008; alb = mix(alb, mix(stone, mix(stone, alb, 0.75), cap * 0.75), rocky); gloom *= 1.0 - rocky * 0.8;
  }
  var S = surf(v.p, ng, alb); S.rim = 0.14; S.sss = W.b.x * 0.35 * (1.0 - rocky); var cob = 0.0;
  // Paving: whole at the heart of a square, breaking into single stones and then nothing towards its edge.
  let laid = s.w * (1.0 - 0.10 * (1.0 - W.b.z)) + (broad - 0.5) * (0.85 - 0.45 * W.b.z) + (vast - 0.5) * 0.35 * (1.0 - W.b.z) + (dab - 0.5) * 0.35;
  if (s.w > 0.12 && laid > 0.38 && d < 190.0) {
    let q = xz * 1.18 + (vec2f(vnoise(xz * 0.21), vnoise(xz * 0.21 + 31.0)) - 0.5) * 2.6; let c0 = floor(q); var f1 = 9.0; var f2 = 9.0; var id = vec2f(0); var to = vec2f(0);
    for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let c = c0 + vec2f(f32(x), f32(y)); let o = c + 0.5 + (hash22(c) - 0.5) * 0.78 - q; let e = hash2(c + 19.0) * 0.22; let dd = max(abs(o.x) * 0.92 + abs(o.y) * 0.22, abs(o.y) * 0.92 + abs(o.x) * 0.22) + e; if (dd < f1) { f2 = f1; f1 = dd; id = c; to = o; } else if (dd < f2) { f2 = dd; } } }
    let keep = smoothstep(0.84, 0.92, laid + (hash2(id) - 0.5) * 0.34 + W.b.z * 0.36); let off = 1.0 - smoothstep(70.0, 190.0, d); cob = keep * off;
    let st = tex(xz * 0.62 + hash22(id) * 7.0, dx.xz * 0.62, dy.xz * 0.62, 4); let worn = f2 - f1 + (st.w - 0.5) * 0.06;
    let blown = smoothstep(0.50, 0.74, dab * 0.75 + broad * 0.35) * (1.0 - W.b.z * 0.7); let gap = mix(smoothstep(0.015, 0.13, worn), 1.0, max(blown * 0.75, 0.45 * smoothstep(22.0, 80.0, d))); let tone = mix(0.70 + 0.30 * hash2(id + 3.0), 0.86, blown * 0.8); // earth blown over the stones hides their joints
     let moss = smoothstep(0.42, 0.66, broad + (1.0 - gap) * 0.22 - 0.06) * (1.0 - W.b.z) * (1.0 - W.a.w);
    let face = alb * tone * mix(vec3f(0.86, 0.93, 1.08), vec3f(1.10, 0.98, 0.86), hash2(id + 8.0)) * (0.58 + 0.70 * st.w); let joint = mix(alb * 0.30, vec3f(0.046, 0.066, 0.022), moss);
    S.alb = mix(S.alb, mix(joint, mix(face, face * vec3f(0.62, 0.86, 0.50), moss * smoothstep(0.40, 0.62, 1.0 - st.w) * 0.8), gap), cob); let sn = st.xy * 2.0 - 1.0; let lean = (hash22(id + 9.0) - 0.5) * 0.16 - to * 0.85 * (1.0 - smoothstep(0.05, 0.26, worn));
    tilt = mix(tilt, vec3f(lean.x + sn.x * 0.8, 0.0, lean.y + sn.y * 0.8) * (1.0 - 0.65 * blown), cob); h = mix(h, mix(0.05, 0.45 + st.w * 0.4, gap), cob); rough = mix(rough, mix(0.95, 0.58 + 0.25 * st.z * (1.0 - hash2(id + 4.0) * 0.5), gap), cob); gloom *= 1.0 - cob;
  }
  S.alb *= mix(1.0, 0.50 + 0.98 * h, 0.35 + 0.65 * near); S.ao = mix(1.0, 0.5 + 0.5 * smoothstep(0.05, 0.5, h), near) * W.c.z;
  // Standing water: the low spots of flat ground hold a thin mirror. More in the wet lands, none where it burns.
  let wetland = clamp(0.35 + W.b.y * 0.8 + W.b.z * 0.55 + W.a.y * 0.3 - W.a.z - W.a.w - W.b.x, 0.0, 1.2); let level = smoothstep(0.985, 0.998, ng.y);
  var wet = 0.0; if (F.opt.x > 0.5 && level * wetland > 0.0) { wet = smoothstep(0.60, 0.68, fbm3(xz * 0.11 + 40.0) - h * 0.16 + 0.02 + (wetland - 0.35) * 0.09) * level * min(wetland * 2.0, 1.0) * (0.35 + 0.65 * max(cob, 1.0 - a.a)); }
  tilt *= mix(near * (1.0 - far) + far, 0.04, wet); S.n = normalize(ng + tilt); S.alb *= 1.0 - 0.50 * wet; S.rough = mix(rough, 0.06, wet); S.ao = mix(S.ao, 1.0, wet);
  // Shores stay dark and shiny above the waterline.
  let shore = smoothstep(1.1, 0.1, v.p.y + (dab - 0.5) * 0.6); S.alb *= 1.0 - 0.42 * shore; S.rough = mix(S.rough, 0.34, shore * 0.8);
  // Under the blades the soil is dark; past the last blade the ground takes on their colour and brightness.
  let reach = max(F.turf.z, 1.0); let under = lawn * step(0.5, F.misc.z) * (1.0 - smoothstep(reach * 0.55, reach * 0.95, d)); S.alb *= 1.0 - 0.34 * under; S.g = ng;
  let pulse = 0.75 + 0.25 * sin(F.eye.w * 1.7 + v.p.x * 0.12 + v.p.z * 0.09);
  S.emis = soil * s.z * s.z * 7.0 * pulse * (1.35 - 0.7 * h) + gloom * (1.0 - wet);
  var c = lightUp(S);
  if (glint > 0.05 && d < 26.0) { // grains that face the sun just right
    let g = floor(xz * 34.0); let r = hash22(g); let e = normalize(normalize(F.eye.xyz - v.p) + F.sun.xyz); let f = normalize(vec3f(r.x - 0.5, 1.1, r.y - 0.5)); c += F.sunCol.rgb * smoothstep(0.988, 0.999, dot(f, e)) * glint * 0.55 * (1.0 - smoothstep(8.0, 26.0, d)) * smoothstep(0.5, 0.2, length(fract(xz * 34.0) - 0.5)) * step(0.3, sunQuick(v.p));
  }
  return vec4f(fogged(c, v.p), 1.0);
}
@fragment fn fsPlain(v: V) -> @location(0) vec4f {
  if (v.p.y < -0.05) { discard; } let k = farness(v.p.xz);
  let a = mix(textureSample(a0t, rep, uvNear(v.p.xz)), textureSample(a1t, clp, uvFar(v.p.xz)), k); let s = mix(textureSample(s0t, rep, uvNear(v.p.xz)), textureSample(s1t, clp, uvFar(v.p.xz)), k);
  let nxz = s.xy * 2.0 - 1.0; let n = vec3f(nxz.x, sqrt(max(0.05, 1.0 - dot(nxz, nxz))), nxz.y); let alb = a.rgb * a.rgb * (0.75 + 0.4 * fbm3(v.p.xz * 0.32));
  return vec4f(fogged(plain(v.p, n, alb, a.rgb * a.rgb * s.z * s.z * 5.0), v.p), 1.0);
}

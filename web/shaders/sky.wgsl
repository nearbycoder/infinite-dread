struct V { @builtin(position) pos: vec4f, @location(0) q: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> V { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0; var o: V; o.pos = vec4f(p, 1.0, 1.0); o.q = p; return o; }
@fragment fn fs(v: V) -> @location(0) vec4f {
  let w = F.ivp * vec4f(v.q, 0.5, 1.0); let d = normalize(w.xyz / w.w - F.eye.xyz);
  var c = skyColor(d); let t = F.eye.w; let dread = F.player.w;
  // Clouds: two sheets sliding over each other, thicker in the middle, burning along the edge that faces the sun.
  if (d.y > 0.015) {
    let u = d.xz / (d.y + 0.12); let su = normalize(F.sun.xz + 0.0001) * 0.16;
    let dens = fbm3(u * 1.1 + t * 0.006) * 0.55 + fbm3(u * 2.3 - t * 0.009 + 5.0) * 0.33 + fbm3(u * 6.1 + t * 0.011) * 0.12; let ahead = fbm3((u + su) * 1.1 + t * 0.006) * 0.6 + fbm3((u + su) * 2.3 - t * 0.009 + 5.0) * 0.4;
    let cl = smoothstep(0.43, 0.70, dens) * smoothstep(0.015, 0.2, d.y); let lit = max(dot(d, F.sun.xyz), 0.0); let open = clamp(0.5 + (dens - ahead) * 3.2, 0.0, 1.0); let rim = smoothstep(0.0, 0.35, cl) * (1.0 - smoothstep(0.35, 0.9, cl));
    let dark = F.skyTop.rgb * 0.70 + F.skyLow.rgb * 0.22; let cc = dark + (F.sunCol.rgb * 0.16 + F.skyLow.rgb * 0.45) * open * (0.35 + 0.65 * lit) + F.sunCol.rgb * rim * pow(lit, 5.0) * 0.55;
    c = mix(c, cc, cl * 0.72);
    let sp = d * 120.0; let st = floor(sp); let h = fract(sin(dot(st, vec3f(12.99, 78.23, 37.72))) * 43758.5);
    c += vec3f(0.8, 0.85, 1.0) * 1.6 * step(0.993, h) * smoothstep(0.30, 0.0, length(fract(sp) - 0.5)) * fract(h * 713.0) * (0.5 + 0.5 * sin(t * 2.0 + h * 900.0)) * F.sun.w * (1.0 - cl);
  }
  // The Hollow Sun: a cracked black disc wearing its own light.
  let ang = acos(clamp(dot(d, F.sun.xyz), -1.0, 1.0));
  let R = 0.075 + 0.05 * dread + 0.02 * F.amb.w;
  let ux = normalize(cross(F.sun.xyz, vec3f(0, 1, 0))); let uy = cross(ux, F.sun.xyz);
  let q = vec2f(dot(d, ux), dot(d, uy)) / R; let r = ang / R; let th = atan2(q.y, q.x);
  let ray = fbm3(vec2f(th * 3.0, r * 0.9 - t * 0.12)) * 0.7 + fbm3(vec2f(th * 9.0, r * 1.6 - t * 0.2)) * 0.5;
  let hot = mix(vec3f(1.0, 0.72, 0.38), vec3f(1.0, 0.16, 0.07), max(dread, F.amb.w));
  let cor = exp(-max(r - 1.0, 0.0) * mix(4.2, 2.0, dread)) * (0.2 + ray);
  c += hot * cor * step(1.0, r) * (1.5 + 2.4 * dread);
  c = mix(c, c * 0.72, smoothstep(2.6, 1.0, r) * 0.5);
  let disc = 1.0 - smoothstep(0.985, 1.01, r);
  if (disc > 0.0) {
    let cr = abs(vnoise(q * 3.2 + 9.0) - 0.5) + abs(vnoise(q * 8.0) - 0.5) * 0.4;
    let crack = 1.0 - smoothstep(0.0, 0.05 + 0.05 * dread, cr);
    c = mix(c, vec3f(0.012, 0.008, 0.014) + hot * crack * (0.7 + 2.0 * dread) + hot * pow(r, 14.0) * 1.8, disc);
  }
  return vec4f(c, 1.0);
}

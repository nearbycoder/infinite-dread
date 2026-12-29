struct V { @builtin(position) pos: vec4f, @location(0) p: vec3f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> V {
  let c = array<vec2f, 6>(vec2f(-1, -1), vec2f(1, -1), vec2f(-1, 1), vec2f(-1, 1), vec2f(1, -1), vec2f(1, 1))[i] * 2600.0;
  var o: V; o.p = vec3f(c.x, 0.0, c.y); o.pos = F.vp * vec4f(o.p, 1.0); return o;
}
@fragment fn fs(v: V) -> @location(0) vec4f {
  IG = ign(v.pos.xy); let depth = -height(v.p.xz); let t = F.eye.w; let d = distance(v.p, F.eye.xyz); let xz = v.p.xz; let ddx = dpdx(xz); let ddy = dpdy(xz);
  if (depth < -0.02) { discard; }
  // Four trains of ripples from one baked map.
  var w = vec2f(0); var foamN = 0.0;
  { let s = textureSampleGrad(detT, ani, xz * 0.031 + t * vec2f(0.006, 0.004), 15, ddx * 0.031, ddy * 0.031); w += (s.xy * 2.0 - 1.0) * 0.8; }
  { let s = textureSampleGrad(detT, ani, xz.yx * 0.083 - t * vec2f(0.011, 0.007), 15, ddx.yx * 0.083, ddy.yx * 0.083); w += (s.xy * 2.0 - 1.0).yx * 0.8; foamN = s.z; }
  { let s = textureSampleGrad(detT, ani, xz * 0.23 + t * vec2f(-0.021, 0.026), 15, ddx * 0.23, ddy * 0.23); w += (s.xy * 2.0 - 1.0) * 0.6; foamN = foamN * 0.5 + s.z * 0.5; }
  let n = normalize(vec3f(w.x * 0.22, 1.0, w.y * 0.22)); let view = normalize(v.p - F.eye.xyz); let nv = max(dot(-view, n), 0.0);
  let fr = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
  // Down: bend the scene behind, then drink the light by how much water it crossed.
  let uv = v.pos.xy * F.res.zw; let mine = metres(v.pos.z); let gap0 = max(behind(v.pos.xy) - mine, 0.0); var bent = uv + n.xz * vec2f(F.res.y / F.res.x, 1.0) * 0.11 * clamp(gap0 * 0.4, 0.0, 1.0) / (1.0 + d * 0.02);
  if (behind(bent * F.res.xy) < mine) { bent = uv; }
  let gap = max(behind(bent * F.res.xy) - mine, 0.0); let bed = textureSampleLevel(sceneT, clp, bent, 0.0).rgb; let sh = sunQuick(v.p);
  let clear = exp(-gap * (vec3f(0.42, 0.17, 0.13) + (vec3f(0.12) - min(F.sea.rgb, vec3f(0.12))) * 1.4)); let body = F.sea.rgb * (F.amb.rgb * 1.5 + F.sunCol.rgb * 0.42 * (0.4 + 0.6 * sh) + glow(v.p) * 1.4);
  let down = bed * clear + body * (1.0 - clear);
  // Up: the mirrored world where there is one, the sky everywhere else.
  let r = reflect(view, n); var up = skyColor(normalize(vec3f(r.x, abs(r.y) + 0.03, r.z)));
  if (F.opt.z > 0.5) { let m = clamp(uv + n.xz * vec2f(0.05, -0.09) * (0.35 + 0.65 * smoothstep(60.0, 5.0, d)), vec2f(0.002), vec2f(0.998)); up = textureSampleLevel(mirrorT, clp, m, 0.0).rgb; }
  var c = mix(down, up, fr);
  let g = pow(max(dot(r, F.sun.xyz), 0.0), 420.0) * 9.0 + pow(max(dot(r, F.sun.xyz), 0.0), 60.0) * 0.35; c += F.sunCol.rgb * g * sh + glow(v.p) * fr * 1.2;
  let lap = depth + 0.10 * sin(t * 1.1 + foamN * 9.0 + xz.x * 0.3); let foam = max(smoothstep(0.34, 0.02, lap), smoothstep(0.50, 0.42, lap) * smoothstep(0.34, 0.40, lap) * 0.7) * smoothstep(0.42, 0.62, foamN + 0.10);
  c = mix(c, (F.amb.rgb * 1.2 + F.sunCol.rgb * 0.55 * sh) * 0.8, foam * 0.75);
  return vec4f(hazed(fogged(c, v.p), v.pos.xy, 1.0), 1.0);
}

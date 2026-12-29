struct V { @builtin(position) pos: vec4f, @location(0) p: vec3f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> V {
  let c = array<vec2f, 6>(vec2f(-1, -1), vec2f(1, -1), vec2f(-1, 1), vec2f(-1, 1), vec2f(1, -1), vec2f(1, 1))[i] * 2600.0;
  var o: V; o.p = vec3f(c.x, 0.0, c.y); o.pos = F.vp * vec4f(o.p, 1.0); return o;
}
fn wave(p: vec2f, t: f32) -> f32 { return vnoise(p * 0.31 + vec2f(t * 0.35, t * 0.2)) + vnoise(p * 0.83 - vec2f(t * 0.5, -t * 0.3)) * 0.45 + vnoise(p * 2.3 + t * 0.7) * 0.16; }
@fragment fn fs(v: V) -> @location(0) vec4f {
  let depth = -height(v.p.xz); if (depth < -0.02) { discard; }
  let t = F.eye.w; let d = distance(v.p, F.eye.xyz); let e = 0.25 + d * 0.004;
  let h = wave(v.p.xz, t); let hx = wave(v.p.xz + vec2f(e, 0), t); let hz = wave(v.p.xz + vec2f(0, e), t);
  let n = normalize(vec3f((h - hx) / e * 0.22, 1.0, (h - hz) / e * 0.22));
  let view = normalize(v.p - F.eye.xyz); let r = reflect(view, n);
  let fr = 0.04 + 0.9 * pow(1.0 - max(dot(-view, n), 0.0), 4.0);
  let sh = sunlight(v.p, vec3f(0, 1, 0));
  let body = F.sea.rgb * (F.amb.rgb * 1.3 + F.sunCol.rgb * 0.35 * sh + glow(v.p) * 1.6);
  var c = mix(body, skyColor(normalize(vec3f(r.x, abs(r.y) + 0.03, r.z))), fr);
  c += F.sunCol.rgb * pow(max(dot(r, F.sun.xyz), 0.0), 220.0) * 3.0 * sh + glow(v.p) * fr * 0.8;
  let foam = smoothstep(0.55, 0.0, depth + 0.35 * sin(t * 1.3 + h * 7.0) * 0.35) * smoothstep(0.35, 0.75, vnoise(v.p.xz * 3.0 + t * 0.4) + 0.25);
  c = mix(c, (F.amb.rgb + F.sunCol.rgb * 0.6 * sh) * 0.85, foam * 0.7);
  let a = clamp(depth * 0.7 + fr * 0.7 + foam, 0.0, 0.94);
  return vec4f(fogged(c, v.p) * a, a);
}

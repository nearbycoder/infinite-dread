// Ground effects drape over the terrain: a grid sampled against the height field.
struct V { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) a: vec4f, @location(2) @interpolate(flat) b: vec4f, @location(3) p: vec3f }
@vertex fn vs(@builtin(vertex_index) i: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> V {
  let n = 28u; let cell = i / 6u; let k = array<vec2u, 6>(vec2u(0, 0), vec2u(1, 0), vec2u(0, 1), vec2u(0, 1), vec2u(1, 0), vec2u(1, 1))[i % 6u];
  var q = (vec2f(f32(cell % n + k.x), f32(cell / n + k.y)) / f32(n)) * 2.0 - 1.0;
  var o: V; var xz: vec2f; let kind = i32(a.w + 0.5);
  if (kind == 8) { let c = cos(b.z); let s = sin(b.z); let l = (q.x * 0.5 + 0.5) * b.w; let w = q.y * a.z * 2.4; xz = a.xy + vec2f(c * l - s * w, s * l + c * w); }
  else { q *= 1.12; xz = a.xy + q * a.z; }
  o.p = vec3f(xz.x, max(height(xz), 0.02) + 0.07 + a.z * 0.004, xz.y);
  o.q = q; o.a = a; o.b = b; o.pos = F.vp * vec4f(o.p, 1.0); 
  // Depth is taken a little nearer the lens, so ground effects never sink into a slope.
  let d = F.eye.xyz - o.p; let near = F.vp * vec4f(o.p + normalize(d) * min(0.25 + length(d) * 0.014 + a.z * 0.03, length(d) * 0.4), 1.0); o.pos.z = near.z / near.w * o.pos.w; return o;
}
fn band(x: f32, c: f32, w: f32) -> f32 { return smoothstep(w, 0.0, abs(x - c)); }
@fragment fn fs(v: V) -> @location(0) vec4f {
  let kind = i32(v.a.w + 0.5); let tint = F.tint[u32(v.b.x + 0.5)].rgb; let t = F.eye.w; let r = length(v.q); let th = atan2(v.q.y, v.q.x); let pr = v.b.y;
  let px = fwidth(r);
  var c = vec3f(0); var a = 0.0;
  switch kind {
    case 0: {
      let fade = 1.0 - pow(pr, 3.0); let nz = vnoise(vec2f(th * 7.0, r * 5.0 - t * 5.0));
      let e = band(r, 0.965, 0.05) * 2.6 + smoothstep(0.55, 0.97, r) * step(r, 0.975) * (0.25 + 0.75 * nz) * 0.9;
      c = (tint * e + vec3f(1.0) * band(r, 0.97, 0.018) * 1.3) * fade; a = 0.0;
    }
    case 1: {
      let k = v.b.w; let w = fbm3(v.p.xz * 0.8 + vec2f(t * 0.25, -t * 0.18)); let e = smoothstep(1.02, 0.72, r + (w - 0.5) * 0.4);
      let vein = 1.0 - smoothstep(0.0, 0.09, abs(w - 0.5)); c = tint * e * (0.12 + vein * 0.72) * k; a = e * 0.5 * k;
    }
    case 2: {
      let arm = 0.5 + 0.5 * sin(th * 3.0 + log(r + 0.05) * 5.0 + v.b.z * 2.0); let e = smoothstep(1.0, 0.25, r); let g = smoothstep(0.0, 0.08, pr) * smoothstep(1.0, 0.92, pr);
      c = tint * (pow(arm, 3.0) * e * 1.5 + exp(-r * 6.0) * 1.2) * g; a = e * 0.62 * g;
    }
    case 3: { let c1 = band(r, 1.0, px * 2.0 + 0.012) * 0.9 + band(r, 1.6 - pr * 0.75, 0.03) * 1.1 * step(r, 1.05); c = tint * (c1 + step(r, 1.0) * 0.08 * pr); }
    case 4: {
      let red = F.tint[8].rgb; let ins = step(r, 1.0); let fill = step(r, pr) * ins; let str = 0.5 + 0.5 * step(0.5, fract((v.p.x + v.p.z) * 0.35 - t * 0.7));
      c = red * (band(r, 0.985, px * 1.5 + 0.018) * 2.6 + fill * (0.28 + 0.2 * str) + ins * 0.1 + band(r, pr, 0.03) * ins * 1.1); a = ins * 0.3;
    }
    case 5: { let nz = fbm3(v.p.xz * 1.4); let e = smoothstep(1.0, 0.35, r + (nz - 0.5) * 0.5); let k = 1.0 - pr; a = e * 0.7 * k; c = tint * e * k * k * 1.5 * smoothstep(0.4, 0.7, nz); }
    case 6: {
      let sp = 0.5 + 0.5 * sin(th * 6.0 + r * 9.0 - v.b.z * 2.2); let e = smoothstep(1.0, 0.9, r);
      c = tint * (band(r, 0.97, 0.03) * 0.8 + band(r, pr, 0.07) * 0.35 * e + pow(sp, 6.0) * 0.16 * e * r + e * 0.05); a = e * 0.06;
    }
    case 7: {
      let on = step(fract(th / 6.2832 + 0.25), pr); let tick = step(0.55, fract((th + v.b.z) * 3.8197));
      let tri = abs(cos((th - v.b.z * 1.7) * 1.5)) * r;
      c = tint * (band(r, 0.98, 0.014) * 1.2 + band(r, 0.89, 0.03) * tick * 0.8 + band(tri, 0.42, 0.012) * step(r, 0.84) * 0.7 + band(r, 0.93, 0.05) * on * 3.0 + smoothstep(1.0, 0.0, r) * 0.1 + step(r, 1.0) * on * 0.12);
      a = step(r, 1.0) * 0.18;
    }
    case 8: { let y = abs(v.q.y); let g = smoothstep(0.0, 0.1, pr) * smoothstep(1.0, 0.9, pr); let fl = 0.75 + 0.25 * vnoise(vec2f(v.q.x * 30.0 - t * 40.0, y * 4.0)); let e = smoothstep(1.0, 0.92, v.q.x); let slim = min(1.0, 1.6 / (0.6 + v.a.z)); c = (pow(tint, vec3f(1.6)) * exp(-y * 3.0) * 0.5 + tint * exp(-y * 14.0) * (0.3 + 1.2 * slim)) * g * fl * e; a = exp(-y * 2.6) * 0.6 * g * e; }
    default: {}
  }
  let d = distance(v.p, F.eye.xyz); let f = exp(-d * F.fog.w * 0.8);
  return vec4f(c * f, a * f);
}

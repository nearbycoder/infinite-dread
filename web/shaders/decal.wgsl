// Ground effects, thrown like a slide projector onto whatever the depth buffer says is ground: they lie
// under boots and claws instead of over them. Each is drawn as a box; every pixel finds its own place inside.
struct V { @builtin(position) pos: vec4f, @location(0) @interpolate(flat) a: vec4f, @location(1) @interpolate(flat) b: vec4f }
const BOX = array<vec3f, 36>(
  vec3f(-1, -1, -1), vec3f(1, 1, -1), vec3f(1, -1, -1), vec3f(-1, -1, -1), vec3f(-1, 1, -1), vec3f(1, 1, -1), vec3f(-1, -1, 1), vec3f(1, -1, 1), vec3f(1, 1, 1), vec3f(-1, -1, 1), vec3f(1, 1, 1), vec3f(-1, 1, 1),
  vec3f(-1, -1, -1), vec3f(-1, -1, 1), vec3f(-1, 1, 1), vec3f(-1, -1, -1), vec3f(-1, 1, 1), vec3f(-1, 1, -1), vec3f(1, -1, -1), vec3f(1, 1, 1), vec3f(1, -1, 1), vec3f(1, -1, -1), vec3f(1, 1, -1), vec3f(1, 1, 1),
  vec3f(-1, 1, -1), vec3f(-1, 1, 1), vec3f(1, 1, 1), vec3f(-1, 1, -1), vec3f(1, 1, 1), vec3f(1, 1, -1), vec3f(-1, -1, -1), vec3f(1, -1, 1), vec3f(-1, -1, 1), vec3f(-1, -1, -1), vec3f(1, -1, -1), vec3f(1, -1, 1));
@vertex fn vs(@builtin(vertex_index) i: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> V {
  var o: V; o.a = a; o.b = b; let q = BOX[i]; let kind = i32(a.w + 0.5); var c = a.xy; var h = vec3f(a.z * 1.12, 0.0, a.z * 1.12); var x = vec2f(1.0, 0.0);
  if (kind == 8) { x = vec2f(cos(b.z), sin(b.z)); c += x * b.w * 0.5; h = vec3f(b.w * 0.5, 0.0, a.z * 2.4); }
  h.y = 2.5 + max(h.x, h.z) * 0.55; let xz = c + x * q.x * h.x + vec2f(-x.y, x.x) * q.z * h.z;
  // Only the far walls are kept, at no depth at all: they are there even with the lens inside the box.
  o.pos = F.vp * vec4f(xz.x, max(height(c), 0.0) + q.y * h.y, xz.y, 1.0); o.pos.z = o.pos.w * 0.0001; return o;
}
fn band(x: f32, c: f32, w: f32) -> f32 { return smoothstep(w, 0.0, abs(x - c)); }
/// Distance to the nearest and second nearest of a scatter of points: scales, bubbles, plates.
fn cells(p: vec2f) -> vec2f {
  let i = floor(p); let f = p - i; var d = vec2f(8.0);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let g = vec2f(f32(x), f32(y)); let r = g + hash22(i + g) - f; let e = dot(r, r); if (e < d.x) { d = vec2f(e, d.x); } else if (e < d.y) { d.y = e; } } }
  return sqrt(d);
}
/// Jagged spokes. `n` of them, thinning outward.
fn spokes(q: vec2f, r: f32, th: f32, n: f32, seed: f32, thin: f32) -> f32 {
  let s = th / 6.2832 * n + seed; let i = floor(s); let j = (hash2(vec2f(i - n * floor(i / n), seed)) - 0.5) * 0.5; let wob = (vnoise(vec2f(r * 7.0 + i * 9.0, seed)) - 0.5) * 0.55 + (vnoise(vec2f(r * 21.0, i)) - 0.5) * 0.18;
  let len = 0.55 + 0.45 * hash2(vec2f(i, seed + 3.0)); let d = abs(fract(s) - 0.5 + j + wob * smoothstep(0.0, 0.3, r)) * r * 6.2832 / n; return smoothstep(thin * (1.0 - r / len), 0.0, d) * step(r, len);
}
@fragment fn fs(v: V, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  if (ff) { discard; }
  let z = textureLoad(depthT, vec2i(v.pos.xy), 0); if (z >= 1.0) { discard; }
  let n4 = F.ivp * vec4f(v.pos.x * F.res.z * 2.0 - 1.0, 1.0 - v.pos.y * F.res.w * 2.0, z, 1.0); var p = n4.xyz / n4.w; let wet = p.y < 0.0;
  if (wet) { p = mix(F.eye.xyz, p, F.eye.y / max(F.eye.y - p.y, 0.001)); } // lies on the water, not under it
  let kind = i32(v.a.w + 0.5); let id = i32(v.b.x + 0.5); var q = (p.xz - v.a.xy) / v.a.z; if (kind == 8) { let e = p.xz - v.a.xy; q = vec2f(dot(e, vec2f(cos(v.b.z), sin(v.b.z))) / v.b.w, dot(e, vec2f(-sin(v.b.z), cos(v.b.z))) / (v.a.z * 2.4)); if (q.x < 0.0 || q.x > 1.0 || abs(q.y) > 1.0) { discard; } }
  let r = length(q); if (kind != 8 && r > 1.1) { discard; }
  let far = distance(p, F.eye.xyz); let mask = select(1.0 - smoothstep(0.22 + far * 0.004, 0.62 + far * 0.008, p.y - height(p.xz)), 1.0, wet); if (mask <= 0.0) { discard; }
  let tint = F.tint[u32(min(id, 13))].rgb; let t = F.eye.w; let th = atan2(q.y, q.x); let pr = v.b.y; let k = v.b.w; let px = far * 1.1 * F.res.w / v.a.z; let m = 1.0 / v.a.z; // one metre, in radii
  var c = vec3f(0); var a = 0.0;
  switch kind {
    case 0: { // the running edge of a wave
      let fade = (1.0 - pow(pr, 3.0)) * v.b.z; let back = (1.0 - r) / m; let w = p.xz;
      switch id {
        case 0: { let n = fbm3(vec2f(th * v.a.z * 0.9, back * 0.8 + t * 4.0)); let e = smoothstep(3.0, 0.0, back + n * 3.4 - 0.7) * step(0.0, back); c = tint * vec3f(0.9, 0.7, 0.6) * e * (0.35 + 1.1 * smoothstep(0.35, 0.62, n)) + vec3f(1.9, 0.95, 0.22) * exp(-back * back * 9.0) * step(0.0, back) * (0.5 + n); a = smoothstep(5.0, 0.0, back) * step(0.0, back) * 0.62; }
        case 1: { let g = cells(w * 1.1); let e = smoothstep(4.2, 0.0, back + g.x * 1.6) * step(0.0, back); let edge = smoothstep(0.12, 0.0, g.y - g.x); c = (tint * 0.35 + vec3f(0.25, 0.3, 0.33)) * e * (0.4 + edge) + vec3f(1.1, 1.3, 1.4) * band(back, 0.12, 0.2); a = e * 0.55; }
        case 2: { // two crooked threads that jump to a new shape eighteen times a second
          let hop = floor(t * 18.0) * 7.3; let u = q / max(r, 0.01) * sqrt(v.a.z); let jag = (vnoise(u * 1.7 + hop) - 0.5) * 1.7 + (vnoise(u * 5.5 - hop) - 0.5) * 0.9; let two = (vnoise(u * 2.6 + hop * 1.7) - 0.5) * 2.8; let wire = 0.05 + px / m;
          c = vec3f(1.5, 1.6, 2.0) * band(back + jag, 0.7, wire) * 1.5 + tint * band(back + jag, 0.7, 0.34) * 0.55 + tint * band(back + two, 1.3, wire * 1.3) * 1.1 + tint * smoothstep(3.6, 0.0, back) * step(0.0, back) * 0.12; a = smoothstep(3.0, 0.3, back) * step(0.0, back) * 0.22; }
        case 3: { let n = fbm3(vec2f(th * 4.0, back * 0.5 + t * 2.0)); let e = smoothstep(4.5, 0.0, back + (n - 0.5) * 3.0) * step(0.0, back); a = e * 0.85; c = tint * (band(back, 0.15, 0.22) * 1.6 + smoothstep(0.5, 0.75, n) * e * 0.35); }
        case 4: { let tooth = abs(fract(th * v.a.z * 0.42) - 0.5) * 1.5; let e = smoothstep(0.0, 0.12, back - tooth * 0.9 + 0.1) * smoothstep(2.6, 0.2, back); c = vec3f(0.05, 0.035, 0.015) * e + tint * band(back, tooth * 0.9, 0.16) * 0.9; a = e * 0.75; }
        case 6: { let tooth = step(0.5, fract(th * floor(v.a.z * 1.6 + 6.0) / 6.2832)) * 0.34; c = tint * band(back, 0.42 + tooth, 0.10 + px / m) * 2.2 + tint * band(back, 1.3, 0.35) * 0.35; a = smoothstep(1.6, 0.4, back) * step(0.2, back) * 0.25; }
        case 7: { let n = vnoise(vec2f(th * 6.0, back - t * 3.0)); let e = smoothstep(3.0, 0.0, back + n * 1.6) * step(0.0, back); c = tint * e * (0.25 + n * 0.8); a = e * 0.2; }
        default: { let spark = step(0.86, hash2(vec2f(floor(th * 22.0), floor(back * 2.0) + floor(t * 9.0)))); c = tint * band(back, 0.25, 0.16 + px / m) * 2.6 + vec3f(1.0) * band(back, 0.25, 0.06 + px / m) + tint * smoothstep(4.0, 0.0, back) * step(0.0, back) * (0.12 + spark * 1.2); }
      }
      c *= fade; a *= fade;
    }
    case 1: { // pools
      let n = fbm3(p.xz * 0.9 + vec2f(t * 0.12, -t * 0.1)); let e = smoothstep(1.0, 0.86, r + (n - 0.5) * 0.34); let rim = e * smoothstep(0.66, 0.92, r + (n - 0.5) * 0.34);
      if (id == 3) { let sw = fbm3(vec2f(th * 1.6 + r * 4.0 - t * 0.9, r * 5.0 + t * 0.6)); a = e * 0.86; c = vec3f(0.012, 0.004, 0.022) * e + tint * (rim * 0.55 + smoothstep(0.56, 0.72, sw) * 0.35 * e * r) + tint * step(0.985, hash2(floor(p.xz * 5.0) + floor(t * 3.0))) * e * 0.7; }
      else if (id == 4) { let g = cells(p.xz * 1.5 + vec2f(0.0, t * 0.15)); let bub = smoothstep(0.34, 0.26, g.x) * smoothstep(0.12, 0.24, g.x); let w = smoothstep(0.42, 0.68, n); a = e * 0.72; c = lit(mix(vec3f(0.035, 0.05, 0.02), vec3f(0.12, 0.17, 0.05), w)) * e + tint * vec3f(0.42, 0.34, 0.3) * (bub * 0.22 * k + rim * 0.38 + w * 0.10) * e; }
      else { let g = cells(p.xz * 0.9); let crack = smoothstep(0.16, 0.0, g.y - g.x); a = e * 0.6; c = tint * e * (crack * 1.1 + 0.06) + tint * rim * 0.35; }
      c *= k; a *= mix(0.6, 1.0, k) * min(k * 3.0, 1.0);
    }
    case 2: { // the drag of a vortex
      let g = smoothstep(0.0, 0.08, pr) * smoothstep(1.0, 0.9, pr); let sp = th * 2.0 + log(r + 0.04) * 6.0 + v.b.z * 2.6; let n = vnoise(vec2f(sp * 1.3, r * 9.0)); let arm = pow(0.5 + 0.5 * sin(sp), 4.0) * (0.45 + n * 0.8); let e = smoothstep(1.0, 0.55, r);
      if (id == 3) { a = (smoothstep(0.95, 0.15, r) * 0.9 + arm * e * 0.25) * g; c = tint * (arm * e * r * 1.1 + band(r, 0.34, 0.035) * 1.1 + band(r, 0.98, 0.02 + px) * 0.5) * g; }
      else { a = (arm * e * 0.4 + smoothstep(0.8, 0.0, r) * 0.35) * g; c = tint * (arm * e * 0.75 + band(r, 0.98, 0.02 + px) * 0.45) * g; }
      c *= k;
    }
    case 3: { // where your own blow will land: thin, quiet
      let c1 = band(r, 0.98, px * 1.5 + 0.03 * m) * 0.5 + band(r, 1.0 - pr * 0.92, px * 1.5 + 0.06 * m) * 0.9 * pr; c = tint * (c1 + step(r, 1.0) * 0.05 * pr) * k; a = step(r, 1.0) * 0.12;
    }
    case 4: { // someone else's blow. Dark ground, red fill, a bright toothed rim: like nothing of yours.
      let red = F.tint[8].rgb; let ins = step(r, 1.0); let fill = step(r, pr) * ins; let w = 0.5 + 0.5 * sin((p.x + p.z) * 2.6 - t * 5.0); let hatch = smoothstep(0.35, 0.65, w); let tooth = step(0.5, fract(th * max(floor(v.a.z * 3.0), 6.0) / 6.2832 + t * 0.12));
      let near = smoothstep(0.16, 0.0, k); let beat = 0.8 + 0.2 * sin(t * 16.0);
      c = red * (fill * (0.40 + 0.35 * hatch) + ins * 0.10 + band(r, pr, 0.05 * m + px) * ins * 1.6) + (red * 2.6 + vec3f(0.5, 0.12, 0.05)) * (band(r, 0.965, 0.09 * m + px * 1.5) + band(r, 0.965 - 0.17 * m, 0.10 * m + px) * tooth * 0.8) * beat + vec3f(1.5, 0.45, 0.22) * near * ins * 0.24;
      a = ins * mix(0.62, 0.45, fill) + band(r, 1.03, 0.08 * m + px * 2.0) * 0.7;
    }
    case 5: { // what is left on the ground
      let n = fbm3(p.xz * 1.3 + v.b.z); let e = smoothstep(1.0, 0.45, r + (n - 0.5) * 0.75); let out = 1.0 - pr; let f = out * smoothstep(0.0, 0.03, pr);
      switch id {
        case 0: { let g = cells(p.xz * 1.1 + v.b.z); let crack = smoothstep(0.13, 0.0, g.y - g.x); a = e * 0.82 * min(f * 2.0, 1.0); c = mix(tint, vec3f(2.0, 1.1, 0.3), out * out * 0.6) * crack * e * pow(out, 2.2) * 2.0; }
        case 1: { let g = cells(p.xz * 1.6 + v.b.z); a = e * 0.62 * min(f * 2.0, 1.0); c = lit(vec3f(0.62, 0.78, 0.9)) * e * min(f * 2.0, 1.0) * 0.62 * (0.75 + 0.35 * smoothstep(0.10, 0.0, g.y - g.x)); }
        case 2: { let s = spokes(q, r, th, 9.0, floor(v.b.z), 0.05); a = max(e * 0.45, s * 0.7) * min(f * 2.0, 1.0); c = (tint * 2.0 + vec3f(0.3)) * s * pow(out, 3.0); }
        case 3: { a = e * 0.8 * min(f * 1.6, 1.0); c = tint * smoothstep(0.52, 0.66, n) * e * out * 0.5; }
        case 4: { let s = spokes(q, r, th, 7.0, floor(v.b.z), 0.09); let moss = smoothstep(0.52, 0.64, n) * e; a = max(e * 0.6, s * 0.85) * min(f * 2.0, 1.0); c = (lit(vec3f(0.10, 0.065, 0.035)) * max(s, e * 0.55) + lit(vec3f(0.07, 0.13, 0.03)) * moss * 0.7) * min(f * 2.0, 1.0) + tint * vec3f(0.3, 0.5, 0.2) * s * pow(out, 4.0); }
        default: { a = e * 0.5 * f; c = tint * e * out * out * (0.12 + 0.55 * smoothstep(0.46, 0.62, n)); }
      }
      c *= mix(0.55, 1.0, k);
    }
    case 6: { // walking winter
      let n = vnoise(vec2f(th * 5.0 - v.b.z * 1.6 + r * 3.0, r * 9.0 - v.b.z * 0.4)); let streak = pow(n, 4.0) * smoothstep(0.1, 0.8, r) * smoothstep(1.0, 0.9, r); let g = cells(p.xz * 1.4); let frost = smoothstep(0.08, 0.0, g.y - g.x) * smoothstep(0.55, 0.98, r) * step(r, 1.0);
      c = (vec3f(0.6, 0.75, 0.85) * streak * 0.55 + tint * frost * 0.35 + (tint + 0.3) * band(r, 0.985, 0.05 * m + px) * 0.7) * k; a = smoothstep(0.3, 1.0, r) * step(r, 1.0) * 0.26 + streak * 0.25;
    }
    case 7: {
      // How far along: an arc that grows round the rim behind a bright head, and light rising from the middle. No wedge, so no straight edge.
      let turn = fract(th / 6.2832 + 0.25); let on = select(smoothstep(0.0, 0.012, turn) * (1.0 - smoothstep(pr - 0.012, pr, turn)), 1.0, pr > 0.995) * step(0.001, pr); let head = exp(-pow(abs(turn - pr) * 26.0, 2.0)) * step(0.001, pr) * step(pr, 0.995); let tick = step(0.55, fract((th + v.b.z) * 3.8197));
      let tri = abs(cos((th - v.b.z * 1.7) * 1.5)) * r;
      c = tint * (band(r, 0.98, 0.014) * 1.2 + band(r, 0.89, 0.03) * tick * 0.8 + band(tri, 0.42, 0.012) * step(r, 0.84) * 0.7 + band(r, 0.93, 0.05) * (on * 2.2 + head * 3.0) + smoothstep(1.0, 0.0, r) * (0.08 + 0.22 * pr) + smoothstep(pr + 0.05, pr - 0.25, r) * smoothstep(1.0, 0.8, r) * 0.05);
      a = step(r, 1.0) * 0.18;
    }
    case 8: { let y = abs(q.y); let g = smoothstep(0.0, 0.1, pr) * smoothstep(1.0, 0.9, pr); let fl = 0.7 + 0.3 * vnoise(vec2f(q.x * v.b.w * 1.4 - t * 30.0, y * 4.0)); let e = smoothstep(1.0, 0.92, q.x) * smoothstep(0.0, 0.04, q.x); c = tint * (exp(-y * 4.0) * 0.28 + exp(-y * y * 90.0) * 0.9) * g * fl * e * F.tint[0].w; a = exp(-y * 3.4) * 0.5 * g * e; }
    case 9: { // a shock running out through the dust
      let run = 1.0 - pow(1.0 - pr, 2.6); let w = (0.2 + 0.03 * v.a.z) * m * (1.0 - pr * 0.6) + px; let e = band(r, run * 0.97, w); let trail = smoothstep(run - 0.34, run, r) * step(r, run); let out = pow(1.0 - pr, 1.4);
      if (id == 13) { let n = vnoise(vec2f(th * 9.0, r * 6.0)); a = (e * 0.5 + trail * 0.3 * n) * out; c = lit(vec3f(0.26, 0.21, 0.16)) * a; }
      else { c = (tint * (e * 1.15 + trail * 0.2) + vec3f(1.0) * band(r, run * 0.97, w * 0.25) * 0.5) * out * k; a = trail * 0.22 * out; }
    }
    case 10: { // the sign of a level gained
      let grow = 1.0 - pow(1.0 - min(pr * 3.2, 1.0), 3.0); let s = r / max(grow, 0.01); let spin = v.b.z * 0.0 + t * 0.8 + (1.0 - grow) * 2.4; let a1 = th + spin; let a2 = th - spin * 0.6; let out = smoothstep(1.0, 0.55, pr);
      let tri = min(band(abs(cos(a1 * 1.5)) * s, 0.42, 0.018 + px), step(s, 0.86)) + min(band(abs(sin(a1 * 1.5)) * s, 0.42, 0.018 + px), step(s, 0.86)); let runes = step(0.42, fract(a2 * 5.7296)) * band(s, 0.905, 0.035);
      c = tint * (band(s, 0.985, 0.016 + px) * 2.4 + band(s, 0.83, 0.010 + px) * 1.6 + runes * 1.8 + tri * 1.5 + smoothstep(1.0, 0.0, s) * 0.35 * (1.0 - pr)) * out; a = step(s, 1.0) * 0.4 * out;
    }
    case 11: { // ground that gave way
      let s = max(spokes(q, r, th, 7.0, floor(v.b.z), 0.10), spokes(q, r, th + 0.4, 11.0, floor(v.b.z) + 5.0, 0.05)); let ring = band(r + (vnoise(vec2f(th * 5.0, v.b.z)) - 0.5) * 0.2, 0.45, 0.022) * step(0.35, vnoise(vec2f(th * 3.0, 2.0))); let d = max(s, ring); let out = smoothstep(1.0, 0.6, pr);
      a = (d * 0.92 + smoothstep(0.7, 0.0, r) * 0.35) * out; c = tint * d * pow(max(1.0 - pr * 1.8, 0.0), 2.0) * 1.7;
    }
    case 12: { let e = band(r, 0.86, 0.05 + px) + band(r, 0.86, 0.22) * 0.22; c = vec3f(1.0, 0.95, 0.82) * e * pr * 0.85; a = (smoothstep(1.05, 0.7, r) * 0.55 + e * 0.2) * pr; }
    default: {}
  }
  let f = exp(-far * F.fog.w * 0.8) * mask;
  return vec4f(c * f, a * f);
}
/// Paint, not light: how bright a flat patch of this would be here.
fn lit(c: vec3f) -> vec3f { return c * (F.sunCol.rgb * max(F.sun.y, 0.0) * 0.8 + F.amb.rgb); }

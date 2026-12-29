// Half-resolution passes that read the depth of the finished opaque picture: contact darkness and lit haze.
@group(2) @binding(0) var dT: texture_depth_2d;
@group(2) @binding(1) var inA: texture_2d<f32>;
@group(2) @binding(2) var inB: texture_2d<f32>;
@group(2) @binding(3) var inC: texture_2d<f32>;
const NEAR = 0.25; const FAR = 2600.0;
struct V { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> V { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); var o: V; o.pos = vec4f(p * vec2f(2, -2) + vec2f(-1, 1), 0, 1); o.uv = p; return o; }
fn metres(z: f32) -> f32 { return NEAR * FAR / (FAR - z * (FAR - NEAR)); }
fn rawAt(uv: vec2f) -> f32 { let s = vec2i(textureDimensions(dT)); return textureLoad(dT, clamp(vec2i(uv * vec2f(s)), vec2i(0), s - 1), 0); }
fn world(uv: vec2f, z: f32) -> vec3f { let q = F.ivp * vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, z, 1.0); return q.xyz / q.w; }
struct O { @location(0) ao: vec4f, @location(1) haze: vec4f }
@fragment fn look(v: V) -> O {
  IG = ign(v.pos.xy); let z = rawAt(v.uv); let lin = metres(z); let p = world(v.uv, z); let t = F.res.zw * 2.0; var ao = 1.0;
  if (z < 1.0 && lin < 260.0) {
    // The flatter neighbour on each side gives the true face, even at an edge.
    let zl = rawAt(v.uv - vec2f(t.x, 0)); let zr = rawAt(v.uv + vec2f(t.x, 0)); let zu = rawAt(v.uv - vec2f(0, t.y)); let zd = rawAt(v.uv + vec2f(0, t.y));
    let ax = select(world(v.uv + vec2f(t.x, 0), zr) - p, p - world(v.uv - vec2f(t.x, 0), zl), abs(zl - z) < abs(zr - z)); let ay = select(world(v.uv + vec2f(0, t.y), zd) - p, p - world(v.uv - vec2f(0, t.y), zu), abs(zu - z) < abs(zd - z));
    var n = normalize(cross(ay, ax)); if (dot(n, F.eye.xyz - p) < 0.0) { n = -n; }
    let R = 1.5 + lin * 0.012; let scale = length(vec3f(F.vp[0].y, F.vp[1].y, F.vp[2].y)) * 0.5 / lin; var o = 0.0; let q = p + n * (0.015 + lin * 0.0012);
    for (var i = 0; i < 14; i++) {
      let f = (f32(i) + 0.5) / 14.0; let r = R * f * f * scale + F.res.w * 1.5; let a = f32(i) * GOLD + IG * 6.2832; let u = v.uv + vec2f(cos(a) / F.right.w, sin(a)) * min(r, 0.22);
      let w = world(u, rawAt(u)) - q; let l2 = dot(w, w); o += max(dot(w, n) - 0.02 * lin * 0.06, 0.0) / (l2 + 0.05) * smoothstep(R * R * 1.4, 0.0, l2) * (0.5 + f);
    }
    ao = pow(clamp(1.0 - o * 0.23, 0.0, 1.0), 1.35); ao = mix(ao, 1.0, smoothstep(140.0, 260.0, lin));
  }
  // Haze: walk from the lens to the surface and ask at every step whether the sun, or a fire, reaches it.
  let ray = p - F.eye.xyz; let len = min(length(ray), 140.0); let dir = ray / max(length(ray), 0.001); let N = i32(F.opt.y * 0.4 + 6.0); var T = 1.0; var L = vec3f(0);
  let mu = dot(dir, F.sun.xyz); let ph = 0.30 + 2.3 * pow(max(mu, 0.0), 9.0) + 0.65 * pow(max(mu, 0.0), 2.0); let thick = (F.fog.w * 0.50 + 0.0005) * select(1.0, 1.0 - 0.75 * smoothstep(0.04, 0.30, dir.y), z >= 1.0); /* the open sky has its own haze; more would bleach the Hollow Sun */ var last = 0.0;
  for (var i = 0; i < N; i++) {
    let f = (f32(i) + IG) / f32(N); let s = len * f * f; let ds = max(s - last, 0.0); last = s; let q = F.eye.xyz + dir * s; let y = q.y - F.player.y;
    // Mist lies low and drifts in banks.
    let bank = textureSampleLevel(volT, rep, vec3f(q.xz * 0.013 + F.wind.xy * F.eye.w * 0.016, q.y * 0.03 + F.eye.w * 0.004), 0.0); let wisp = 0.20 + 1.9 * smoothstep(0.30, 0.80, bank.a * 0.75 + bank.g * 0.25); let den = thick * (exp(-max(y, 0.0) * 0.15) * 1.9 * wisp + 0.40);
    let k = exp(-den * ds); let lit = F.sunCol.rgb * ph * 0.30 * sunQuick(q) * (1.0 - F.sun.w * 0.45) + F.fog.rgb * 0.26 + F.amb.rgb * 0.16 + glow(q) * 0.55 * exp(-max(y, 0.0) * 0.32); L += T * (1.0 - k) * lit; T *= k;
  }
  return O(vec4f(ao, min(lin, 1000.0), 0.0, 1.0), vec4f(L, T));
}
fn sweep(v: V, dir: vec2f) -> O {
  let s = 1.0 / vec2f(textureDimensions(inA)); let c = textureSampleLevel(inA, clp, v.uv, 0.0).rg; var a = c.r; var h = textureSampleLevel(inB, clp, v.uv, 0.0); var wa = 1.0; var wh = 1.0; h *= 1.0;
  for (var i = -4; i <= 4; i++) { if (i == 0) { continue; } let u = v.uv + dir * s * f32(i); let q = textureSampleLevel(inA, clp, u, 0.0).rg; let g = exp(-f32(i * i) * 0.09); let w = g * exp(-abs(q.g - c.g) * 6.0 / (0.25 + c.g * 0.05)); a += q.r * w; wa += w; let w2 = g * exp(-abs(q.g - c.g) * 1.2 / (0.5 + c.g * 0.1)); h += textureSampleLevel(inB, clp, u, 0.0) * w2; wh += w2; }
  return O(vec4f(a / wa, c.g, 0.0, 1.0), h / wh);
}
@fragment fn across(v: V) -> O { return sweep(v, vec2f(1, 0)); }
@fragment fn along(v: V) -> O { return sweep(v, vec2f(0, 1)); }
/// Opaque picture + contact darkness + haze.
@fragment fn join(v: V) -> @location(0) vec4f {
  let c = textureLoad(inC, vec2i(v.pos.xy), 0).rgb; let lin = min(metres(rawAt(v.uv)), 1000.0); let s = 1.0 / vec2f(textureDimensions(inA)); var ao = 0.0; var h = vec4f(0); var w = 0.0001; var wh = 0.0001;
  for (var i = 0; i < 4; i++) { let u = v.uv + (vec2f(f32(i & 1), f32(i >> 1)) - 0.5) * s; let q = textureSampleLevel(inA, clp, u, 0.0).rg; let k = 1.0 / (0.02 + abs(q.g - lin) / (0.05 + lin * 0.02)); ao += q.r * k; h += textureSampleLevel(inB, clp, u, 0.0) * k; w += k; }
  ao /= w; h /= w; let l = dot(c, vec3f(0.3, 0.55, 0.15)); let shade = mix(ao, 1.0, clamp(l * 0.45, 0.0, 0.75)); let tone = mix(vec3f(shade), pow(vec3f(shade), vec3f(0.85, 1.0, 1.05)), 0.8);
  return vec4f(c * tone * h.a + h.rgb, 1.0);
}

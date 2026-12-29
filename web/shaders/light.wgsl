@group(1) @binding(0) var splat: texture_2d<f32>;
@group(1) @binding(1) var shadow: texture_depth_2d;
@group(1) @binding(2) var shCmp: sampler_comparison;
fn sunlight(p: vec3f, n: vec3f) -> f32 {
  let q = F.sp * vec4f(p + n * 0.09, 1.0);
  let uv = q.xy * vec2f(0.5, -0.5) + 0.5;
  let edge = smoothstep(0.5, 0.42, max(abs(uv.x - 0.5), abs(uv.y - 0.5)));
  var s = 0.0;
  for (var i = 0; i < 4; i++) { let o = vec2f(f32(i & 1) - 0.5, f32(i >> 1) - 0.5) * (1.3 / 2048.0); s += textureSampleCompareLevel(shadow, shCmp, uv + o, q.z - 0.0012); }
  return mix(1.0, s * 0.25, edge);
}
fn glow(p: vec3f) -> vec3f {
  let uv = (p.xz - F.player.xz) / (2.0 * F.misc.x) + 0.5;
  let e = smoothstep(0.5, 0.44, max(abs(uv.x - 0.5), abs(uv.y - 0.5)));
  let g = textureSampleLevel(splat, clp, uv, 0.0).rgb * e; return g / (1.0 + dot(g, vec3f(0.3, 0.42, 0.2))); // a hundred fires do not bleach the ground
}
/// Painterly: a soft two-step ramp for the sun, cool fill from the sky, additive light from fire.
fn shade(p: vec3f, n: vec3f, alb: vec3f, emis: vec3f, gloss: f32) -> vec3f {
  let v = normalize(F.eye.xyz - p);
  let l = dot(n, F.sun.xyz);
  let sh = sunlight(p, n);
  let ramp = (smoothstep(-0.05, 0.35, l) * 0.62 + smoothstep(0.35, 0.95, l) * 0.38) * sh;
  let fill = mix(F.amb.rgb * vec3f(0.52, 0.46, 0.44), F.amb.rgb, n.y * 0.5 + 0.5);
  let near = glow(p) * (0.62 + 0.38 * n.y);
  var c = alb * (F.sunCol.rgb * ramp + fill + near);
  let rim = pow(1.0 - max(dot(n, v), 0.0), 3.2);
  // Edge light belongs to upright shapes; on open ground it would only be haze.
  c += rim * mix(vec3f(1.0), alb * 2.2, smoothstep(0.45, 0.85, n.y)) * (F.skyLow.rgb * 0.22 + F.sunCol.rgb * 0.18 * sh * max(dot(-v, F.sun.xyz) + 0.3, 0.0) + near * 0.3) * (0.35 + 0.65 * max(n.y + 0.4, 0.0));
  if (gloss > 0.01) { let h = normalize(v + F.sun.xyz); c += gloss * F.sunCol.rgb * sh * pow(max(dot(n, h), 0.0), 60.0) * 1.4; }
  return c + emis;
}

// Ten thousand lights for the price of a small texture: draw them from above, look them up later.
struct V { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) c: vec3f }
@vertex fn vs(@builtin(vertex_index) i: u32, @location(0) a: vec4f, @location(1) b: vec2f) -> V {
  let q = array<vec2f, 6>(vec2f(-1, -1), vec2f(1, -1), vec2f(-1, 1), vec2f(-1, 1), vec2f(1, -1), vec2f(1, 1))[i];
  let p = (a.xy + q * a.z - F.player.xz) / F.misc.x; var o: V; o.pos = vec4f(p.x, -p.y, 0.0, 1.0); o.q = q; o.c = F.tint[u32(b.x + 0.5)].rgb * a.w; return o;
}
@fragment fn fs(v: V) -> @location(0) vec4f { let d = max(0.0, 1.0 - dot(v.q, v.q)); return vec4f(v.c * d * d, 1.0); }

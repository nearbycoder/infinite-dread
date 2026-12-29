// What the see-through passes may look at: the finished opaque picture, its depth, the mirror, the haze.
@group(2) @binding(0) var sceneT: texture_2d<f32>;
@group(2) @binding(1) var depthT: texture_depth_2d;
@group(2) @binding(2) var mirrorT: texture_2d<f32>;
@group(2) @binding(3) var hazeT: texture_2d<f32>;
const NEAR = 0.25; const FAR = 2600.0;
fn metres(z: f32) -> f32 { return NEAR * FAR / (FAR - z * (FAR - NEAR)); }
fn behind(px: vec2f) -> f32 { return metres(textureLoad(depthT, clamp(vec2i(px), vec2i(0), vec2i(textureDimensions(depthT)) - 1), 0)); }
/// 0 where a sprite touches what is behind it, 1 once there is `w` metres of air: no more hard cuts.
fn softly(pos: vec4f, w: f32) -> f32 { return clamp((behind(pos.xy) - metres(pos.z)) / w, 0.0, 1.0); }
fn hazed(c: vec3f, px: vec2f, a: f32) -> vec3f { let h = textureSampleLevel(hazeT, clp, px * F.res.zw, 0.0); return c * h.a + h.rgb * a; }

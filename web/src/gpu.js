// Every pass of a frame. The simulation hands over sorted instance bins; nothing here loops over foes.
import { fill } from './fx.js'
import { mul, perspective, ortho, look, invert, planes, norm, clamp } from './math.js'
export const TINTS = [[1.0, 0.20, 0.025], [0.30, 0.72, 1.0], [0.55, 0.62, 1.0], [0.56, 0.18, 1.0], [0.38, 0.95, 0.16], [1.0, 0.82, 0.42], [1.0, 0.60, 0.22], [0.22, 0.95, 0.80], [1.0, 0.07, 0.05], [1.0, 0.68, 0.14], [1.0, 0.96, 0.90], [0.35, 1.0, 0.45], [0.30, 0.95, 0.62], [0.42, 0.38, 0.35]]
const HDR = 'rgba16float', U = GPUBufferUsage, T = GPUTextureUsage, PARTS = 49152, SPLAT = 72, FAR = 2600, BINS = 294, PROPS = 59 * 3, FRAME = 192, DEPTH = 'depth16unorm', FADES = 1500, SWITCH = [9, 26]
// Colossi: the first mesh, and how far each body reaches from its middle (r in sim/content/creatures.blood). The model spreads wider.
const GIANT = 26, BODY = [13, 11, 8, 8, 11, 13, 8, 11]
// scale: of the screen's pixels, px: but never more than this many, so 4K and Retina cost what the level promises. lod: how far
// detail reaches, near: triangles to spend on creatures closer than the coarsest detail. grass: how far blades reach, blades: per 4 m patch up close. shadow, far: half width in metres of the two sun maps. clouds: steps through them.
export const QUALITY = {
  low: { scale: 0.7, px: 1.05e6, msaa: 1, lod: 0.6, near: 0.8e6, crowd: 0.25, grass: 0, blades: 0, shadow: 45, far: 0, share: 0.4, map: 1536, taps: 4, air: 0, mirror: 0, detail: 0, clouds: 5 },
  medium: { scale: 0.85, px: 2e6, msaa: 1, lod: 0.85, near: 1.2e6, crowd: 0.5, grass: 38, blades: 560, shadow: 60, far: 220, share: 0.7, map: 2048, taps: 8, air: 1, mirror: 0, detail: 1, clouds: 8 },
  high: { scale: 1, px: 3.7e6, msaa: 4, lod: 1.1, near: 1.8e6, crowd: 0.8, grass: 62, blades: 1024, shadow: 75, far: 300, share: 1, map: 3072, taps: 12, air: 1, mirror: 0.5, detail: 1, clouds: 14 },
  ultra: { scale: 1, px: 8.3e6, msaa: 4, lod: 1.6, near: 3.5e6, crowd: 1, grass: 84, blades: 1536, shadow: 90, far: 360, share: 1, map: 4096, taps: 16, air: 1, mirror: 0.75, detail: 1, clouds: 24 },
}
export async function createGpu() {
  if (!navigator.gpu) throw new Error('no-webgpu')
  const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); if (!ad) throw new Error('no-webgpu')
  const feats = ['timestamp-query'].filter((f) => ad.features.has(f))
  const dev = await ad.requestDevice({ requiredFeatures: feats, requiredLimits: { maxBufferSize: Math.min(ad.limits.maxBufferSize, 512 << 20) } })
  return { dev, ad, timing: feats.length > 0 }
}
export class Renderer {
  constructor(g, canvas, shaders, meshes, quality = 'high') {
    this.g = g; this.dev = g.dev; this.canvas = canvas; this.src = shaders
    this.ctx = canvas.getContext('webgpu'); this.fmt = navigator.gpu.getPreferredCanvasFormat(); this.ctx.configure({ device: this.dev, format: this.fmt, alphaMode: 'opaque' })
    const d = this.dev; this.errors = []; d.addEventListener('uncapturederror', (e) => { if (this.errors.length < 20) { this.errors.push(e.error.message); console.error(e.error.message) } })
    const up = (data, usage) => { const b = d.createBuffer({ size: (data.byteLength + 3) & ~3, usage: usage | U.COPY_DST }); d.queue.writeBuffer(b, 0, data); return b }
    this.vb = up(meshes.verts, U.VERTEX); this.ib = up(meshes.idx, U.INDEX); this.table = meshes.table
    const ti = []; for (let z = 0; z < 32; z++) for (let x = 0; x < 32; x++) { const a = z * 33 + x; ti.push(a, a + 33, a + 1, a + 1, a + 33, a + 34) }
    this.tib = up(new Uint16Array(ti), U.INDEX)
    // Blades of seven, five and three corners, sharing them between triangles so each is only worked out once.
    { const most = Math.max(...Object.values(QUALITY).map((q) => q.blades)), g = []; this.bladeAt = {}; for (const [n, tri] of [[7, [0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6]], [5, [0, 1, 2, 2, 1, 3, 2, 3, 4]], [3, [0, 1, 2]]]) { this.bladeAt[n] = [g.length, tri.length]; for (let b = 0; b < most; b++) for (const c of tri) g.push(b * n + c) } this.gib = up(new Uint16Array(g), U.INDEX) }
    this.airy = ['funnel', 'crescent'].map((k) => Math.floor((meshes.names ?? []).findIndex((n) => n.startsWith(k)) / 3)).filter((m) => m >= 0).concat([34, 35, 36, 37, 38, 39, 40, 41])
    const vbuf = (n) => d.createBuffer({ size: n, usage: U.VERTEX | U.COPY_DST })
    this.inst = vbuf(60000 * 48); this.ghostB = vbuf(400 * 48); this.fadeB = vbuf(FADES * 48); this.lawnB = vbuf(4096 * 16); this.tiles = vbuf(16 * 2048); this.dec = vbuf(480 * 32); this.arcB = vbuf(4000 * 48); this.lightB = vbuf(2000 * 24); this.part = vbuf(PARTS * 48); this.digB = vbuf(4096 * 32)
    this.partCpu = new Float32Array(PARTS * 12).fill(-1e9); d.queue.writeBuffer(this.part, 0, this.partCpu); this.partAt = 0; this.partLast = 0; this.dirty = []
    this.ub = d.createBuffer({ size: FRAME * 4, usage: U.UNIFORM | U.COPY_DST }); this.F = new Float32Array(FRAME); TINTS.forEach((t, i) => this.F.set([...t, 1], 100 + i * 4))
    const tex = (f, u = T.TEXTURE_BINDING | T.COPY_DST) => d.createTexture({ size: [512, 512], format: f, usage: u })
    this.h0 = tex('r32float'); this.h1 = tex('r32float'); this.a0 = tex('rgba8unorm'); this.a1 = tex('rgba8unorm'); this.s0 = tex('rgba8unorm'); this.s1 = tex('rgba8unorm')
    this.rep = d.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' }); this.clp = d.createSampler({ magFilter: 'linear', minFilter: 'linear' })
    this.splat = d.createTexture({ size: [256, 256], format: HDR, usage: T.TEXTURE_BINDING | T.RENDER_ATTACHMENT })
    this.bake()
    this.vub = d.createBuffer({ size: FRAME * 4, usage: U.UNIFORM | U.COPY_DST }); this.F2 = new Float32Array(FRAME)
    const vis = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, tx = (b, s = 'float') => ({ binding: b, visibility: vis, texture: { sampleType: s } })
    this.l0 = d.createBindGroupLayout({ entries: [{ binding: 0, visibility: vis, buffer: {} }, tx(1, 'unfilterable-float'), tx(2, 'unfilterable-float'), tx(3), tx(4), tx(5), tx(6), { binding: 7, visibility: vis, sampler: {} }, { binding: 8, visibility: vis, sampler: {} }, { binding: 9, visibility: vis, texture: { viewDimension: '2d-array' } }, { binding: 10, visibility: vis, sampler: {} }, { binding: 11, visibility: vis, texture: { viewDimension: '2d-array' } }, { binding: 12, visibility: vis, texture: { viewDimension: '3d' } }] })
    this.l1 = d.createBindGroupLayout({ entries: [tx(0), { binding: 1, visibility: vis, texture: { sampleType: 'depth', viewDimension: '2d-array' } }, { binding: 2, visibility: vis, sampler: { type: 'comparison' } }, tx(3, 'depth'), { binding: 4, visibility: vis, sampler: { type: 'non-filtering' } }] })
    const world = (ub) => d.createBindGroup({ layout: this.l0, entries: [{ buffer: ub }, ...[this.h0, this.h1, this.a0, this.a1, this.s0, this.s1].map((t) => t.createView()), this.rep, this.clp, this.detail.createView({ dimension: '2d-array' }), this.ani, this.land.createView({ dimension: '2d-array' }), this.vol.createView()].map((resource, binding) => ({ binding, resource })) })
    this.b0 = world(this.ub); this.b0m = world(this.vub)
    this.l2 = d.createBindGroupLayout({ entries: [tx(0), tx(1, 'depth'), tx(2), tx(3)] }); this.lAir = d.createBindGroupLayout({ entries: [tx(0, 'depth'), tx(1), tx(2), tx(3)] })
    const px = (c) => { const t = d.createTexture({ size: [1, 1], format: 'rgba8unorm', usage: T.TEXTURE_BINDING | T.COPY_DST }); d.queue.writeTexture({ texture: t }, new Uint8Array(c), {}, [1, 1]); return t.createView() }
    this.white = px([255, 255, 255, 255]); this.clear = px([0, 0, 0, 255])
    this.pu = d.createBuffer({ size: 64, usage: U.UNIFORM | U.COPY_DST })
    this.makeDigits()
    if (g.timing) { this.qs = d.createQuerySet({ type: 'timestamp', count: 14 }); this.qr = d.createBuffer({ size: 128, usage: U.QUERY_RESOLVE | U.COPY_SRC }); this.qb = d.createBuffer({ size: 128, usage: U.MAP_READ | U.COPY_DST }); this.gpuMs = {} }
    this.arcs = []; this.nums = []; this.cam = { eye: [0, 30, 30], at: [0, 0, 0], fov: 0.9 }
    this.setQuality(quality)
  }
  /** Mesh rows as packMeshes makes them. Every draw also needs the box its vertices are measured in. */
  set table(t) {
    this.rows = t; const b = new Float32Array(t.length * 8); t.forEach((m, i) => { b.set(m.box.slice(0, 3), i * 8); b.set(m.box.slice(3), i * 8 + 4) })
    this.boxB?.destroy(); this.boxB = this.dev.createBuffer({ size: b.byteLength, usage: U.VERTEX | U.COPY_DST }); this.dev.queue.writeBuffer(this.boxB, 0, b)
  }
  get table() { return this.rows }
  /** Can this level be switched to without stopping to compile? */
  ready(q) { return !!this.kept[QUALITY[q].msaa] }
  warm(q) { return this.ready(q) ? null : this.pipelines(QUALITY[q].msaa, true).catch((e) => console.error(e)) }
  setQuality(q) { this.q = { ...(typeof q === 'string' ? QUALITY[q] : q) }; this.guard(() => { this.shadows(); this.pipelines(); this.w = 0; this.resize(true) }) }
  /** Too little memory for the pictures a level needs is worth a level less, not a black screen. */
  guard(make) { const d = this.dev; d.pushErrorScope('out-of-memory'); make(); d.popErrorScope().then((e) => { if (e) this.onShort?.() }, () => {}) }
  /** Grow the tiling surface maps, shrink each into its mip chain, then the block of 3D noise. */
  bake() {
    const d = this.dev, N = 512, L = 22, M = 10, format = 'rgba8unorm'; this.detail = d.createTexture({ size: [N, N, L], format, mipLevelCount: M, usage: T.TEXTURE_BINDING | T.RENDER_ATTACHMENT })
    this.ani = d.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', maxAnisotropy: 8 })
    const m = this.mod('bake'), mk = (entryPoint) => d.createRenderPipeline({ layout: 'auto', vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint, targets: [{ format }] } }), grow = mk('fs'), shrink = mk('shrink')
    const e = d.createCommandEncoder(), view = (l, k) => this.detail.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1, baseMipLevel: k, mipLevelCount: 1 })
    for (let l = 0; l < L; l++) for (let k = 0; k < M; k++) { const p = e.beginRenderPass({ colorAttachments: [{ view: view(l, k), loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(k ? shrink : grow); if (k) p.setBindGroup(0, d.createBindGroup({ layout: shrink.getBindGroupLayout(0), entries: [{ binding: 0, resource: view(l, k - 1) }, { binding: 1, resource: this.clp }] })); p.draw(3, 1, 0, l); p.end() }
    this.vol = d.createTexture({ size: [64, 64, 64], dimension: '3d', format, usage: T.TEXTURE_BINDING | T.RENDER_ATTACHMENT }); const cloud = mk('vol')
    for (let z = 0; z < 64; z++) { const p = e.beginRenderPass({ colorAttachments: [{ view: this.vol.createView(), depthSlice: z, loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(cloud); p.draw(3, 1, 0, z); p.end() }
    d.queue.submit([e.finish()])
    this.land = d.createTexture({ size: [512, 512, 3], format, usage: T.TEXTURE_BINDING | T.RENDER_ATTACHMENT }); this.landP = mk('land'); this.landU = d.createBuffer({ size: 192, usage: U.UNIFORM | U.COPY_DST })
    this.landG = d.createBindGroup({ layout: this.landP.getBindGroupLayout(0), entries: [{ binding: 2, resource: { buffer: this.landU } }, { binding: 3, resource: this.h1.createView() }] })
    const halo = d.createBindGroupLayout({ entries: [{ binding: 4, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } }, { binding: 5, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'non-filtering' } }] })
    this.haloP = d.createRenderPipeline({ layout: d.createPipelineLayout({ bindGroupLayouts: [halo] }), vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'halve', targets: [] }, depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'always' } })
  }
  /** Which land is where never changes; layer 2 also holds the hills' shadows, so it follows the sun: one strip of sixteen rows
   *  a frame, the whole map twice a second. All of it at once was a hitch. Only a sun that leaps gets a new map at once. */
  survey(e, sun) {
    const o = this.sunAt, first = !this.surveyed, whole = first || o[0] * sun[0] + o[1] * sun[1] + o[2] * sun[2] < 0.9999, row = this.surveyed++ % 32 * 16
    this.sunAt = sun; this.dev.queue.writeBuffer(this.landU, 160, new Float32Array([...sun, 0]))
    for (const l of first ? [0, 1, 2] : [2]) { const p = e.beginRenderPass({ colorAttachments: [{ view: this.land.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1 }), loadOp: 'load', storeOp: 'store' }] }); if (!whole) p.setScissorRect(0, row, 512, 16); p.setPipeline(this.landP); p.setBindGroup(0, this.landG); p.draw(3, 1, 0, l); p.end() }
  }
  shadows() {
    if (this.shadow?.width === this.q.map) return; const d = this.dev, m = this.q.map, usage = T.TEXTURE_BINDING | T.RENDER_ATTACHMENT, one = (t, l) => t.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1 })
    this.shadow?.destroy(); this.shadowLo?.destroy(); this.shadow = d.createTexture({ size: [m, m, 2], format: DEPTH, usage }); this.shadowLo = d.createTexture({ size: [m * 0.75, m * 0.5], format: DEPTH, usage }); this.farAt = null
    this.shNear = one(this.shadow, 0); this.shFar = one(this.shadow, 1); this.haloG = d.createBindGroup({ layout: this.haloP.getBindGroupLayout(0), entries: [{ binding: 4, resource: this.shNear }, { binding: 5, resource: this.near ??= d.createSampler({}) }] })
    this.b1 = d.createBindGroup({ layout: this.l1, entries: [this.splat.createView(), this.shadow.createView({ dimension: '2d-array' }), this.cmp ??= d.createSampler({ compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' }), this.shadowLo.createView(), this.near ??= d.createSampler({})].map((resource, binding) => ({ binding, resource })) })
  }
  mod(...n) { return (this.mods ??= {})[n.join()] ??= this.dev.createShaderModule({ code: n.map((x) => this.src[x]).join('\n'), label: n.at(-1) }) }
  /** What draws the world, for one sample a pixel or four. Each set is kept once made, so changing quality later is free;
   *  `warm` makes a set in the background before anyone needs it. */
  pipelines(count = this.q.msaa, soon) {
    const d = this.dev, ms = { count }, L = d.createPipelineLayout({ bindGroupLayouts: [this.l0, this.l1] }), L0 = d.createPipelineLayout({ bindGroupLayouts: [this.l0] }), LT = d.createPipelineLayout({ bindGroupLayouts: [this.l0, this.l1, this.l2] })
    const ds = (w = true, c = 'less', x = {}) => ({ format: 'depth32float', depthWriteEnabled: w, depthCompare: c, ...x })
    const pre = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } }, add = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } }
    const v4 = (n, s, at = 0) => ({ arrayStride: s, stepMode: 'instance', attributes: [...Array(n)].map((_, i) => ({ shaderLocation: at + i, offset: i * 16, format: 'float32x4' })) })
    const plan = (m, buffers, { blend, depth = ds(), cull = 'none', topo = 'triangle-list', layout = L, fs = 'fs', many = ms, writeMask = 15 } = {}) => ({ layout, vertex: { module: m, entryPoint: 'vs', buffers }, fragment: { module: m, entryPoint: fs, targets: [{ format: HDR, blend, writeMask }] }, primitive: { topology: topo, cullMode: cull }, depthStencil: depth, multisample: many }), mk = (...a) => d.createRenderPipeline(plan(...a))
    const one = { count: 1 }, over = { depth: ds(false), layout: LT, many: one }, deep = (n) => this.mod('common', 'light', 'deep', n)
    const geo = [{ arrayStride: 20, attributes: ['unorm16x4', 'snorm16x2', 'unorm8x4', 'unorm10-10-10-2'].map((format, i) => ({ shaderLocation: i, offset: [0, 8, 12, 16][i], format })) }, v4(3, 48, 4), { ...v4(2, 0, 7), arrayStride: 0 }] // a stride of nothing: one box for the whole draw
    const mm = this.mod('common', 'light', 'mesh')
    const tm = this.mod('common', 'light', 'terrain'), sm = this.mod('common', 'light', 'sky')
    const kept = this.kept ??= {}, set = kept[count] ? {} : {
      terrain: plan(tm, [v4(1, 16)], { cull: 'back' }), mesh: plan(mm, geo), grass: plan(this.mod('common', 'light', 'grass'), [v4(1, 16)]), sky: plan(sm, [], { depth: ds(false, 'less-equal') }), ...(count > 1 ? { out: plan(mm, geo, { fs: 'fsOut' }), in: plan(mm, geo, { fs: 'fsIn' }) } : {}),
    }
    if (soon) return Promise.all(Object.entries(set).map(async ([k, v]) => [k, await d.createRenderPipelineAsync(v)])).then((a) => { kept[count] ??= Object.fromEntries(a) })
    kept[count] ??= Object.fromEntries(Object.entries(set).map(([k, v]) => [k, d.createRenderPipeline(v)]))
    this.PW ??= { water: mk(deep('water'), [], over), decal: mk(deep('decal'), [v4(2, 32)], { ...over, blend: pre }), part: mk(deep('particle'), [v4(3, 48)], { ...over, blend: pre }), arc: mk(deep('arc'), [v4(3, 48)], { ...over, blend: add }) }
    this.P = { ...kept[count], ...this.PW }
    const see = { layout: L, many: one }, ghost = { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } }
    this.PG ??= { front: mk(mm, geo, { ...see, fs: 'fsNone', writeMask: 0 }), skin: mk(mm, geo, { ...see, fs: 'fsGhost', blend: ghost, depth: ds(false, 'equal') }), wind: mk(mm, geo, { ...see, fs: 'fsGhost', blend: ghost, depth: ds(false, 'less-equal') }) }
    if (this.q.mirror) this.PM ??= { mesh: mk(mm, geo, { fs: 'fsPlain', many: one }), terrain: mk(tm, [v4(1, 16)], { fs: 'fsPlain', cull: 'front', many: one }), sky: mk(sm, [], { depth: ds(false, 'less-equal'), many: one }) }
    if (this.P1) return
    this.P1 = {
      ...Object.fromEntries([['shadow', 'vsShadow'], ['farShadow', 'vsFar']].map(([k, entryPoint]) => [k, d.createRenderPipeline({ layout: L0, vertex: { module: mm, entryPoint, buffers: geo }, depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'less', depthBias: 1, depthBiasSlopeScale: 1.2 } })])),
      splat: d.createRenderPipeline({ layout: L0, vertex: { module: this.mod('common', 'splat'), entryPoint: 'vs', buffers: [{ arrayStride: 24, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }, { shaderLocation: 1, offset: 16, format: 'float32x2' }] }] }, fragment: { module: this.mod('common', 'splat'), entryPoint: 'fs', targets: [{ format: HDR, blend: add }] } }),
    }
    const am = this.mod('common', 'light', 'air'), LA = d.createPipelineLayout({ bindGroupLayouts: [this.l0, this.l1, this.lAir] }), air = (e, ...f) => d.createRenderPipeline({ layout: LA, vertex: { module: am, entryPoint: 'vs' }, fragment: { module: am, entryPoint: e, targets: f.map((format) => ({ format })) } })
    this.PA = { look: air('look', 'rg16float', HDR), across: air('across', 'rg16float', HDR), along: air('along', 'rg16float', HDR), join: air('join', HDR) }
    { const m = this.mod('flat'); this.PF = d.createRenderPipeline({ layout: 'auto', vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [] }, depthStencil: ds(true, 'always') }) }
    const pm = this.mod('post'), vs = GPUShaderStage.FRAGMENT
    this.pl = d.createBindGroupLayout({ entries: [{ binding: 0, visibility: vs, texture: {} }, { binding: 1, visibility: vs, sampler: {} }, { binding: 2, visibility: vs, texture: {} }, { binding: 3, visibility: vs, buffer: {} }, { binding: 4, visibility: vs, texture: {} }] })
    const post = (e, format, blend) => d.createRenderPipeline({ layout: d.createPipelineLayout({ bindGroupLayouts: [this.pl] }), vertex: { module: pm, entryPoint: 'vs' }, fragment: { module: pm, entryPoint: e, targets: [{ format, blend }] } })
    this.P2 = { first: post('first', HDR), down: post('down', HDR), up: post('upf', HDR, add), meter: post('meter', HDR), comp: post('composite', this.fmt), tidy: post('tidy', this.fmt) }
    this.eyes = [0, 1].map(() => d.createTexture({ size: [1, 1], format: HDR, usage: T.TEXTURE_BINDING | T.RENDER_ATTACHMENT }))
    const dm = this.mod('digits')
    this.P3 = d.createRenderPipeline({ layout: 'auto', vertex: { module: dm, entryPoint: 'vs', buffers: [v4(2, 32)] }, fragment: { module: dm, entryPoint: 'fs', targets: [{ format: this.fmt, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one' } } }] } })
    this.rb = d.createBuffer({ size: 16, usage: U.UNIFORM | U.COPY_DST })
    this.digBG = d.createBindGroup({ layout: this.P3.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: this.rb } }, { binding: 1, resource: this.digT.createView() }, { binding: 2, resource: this.clp }] })
  }
  makeDigits() {
    const c = new OffscreenCanvas(1024, 85), x = c.getContext('2d'); x.font = '700 78px "Grenze Gotisch", Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'
    ;[...'0123456789.KMBT+'].forEach((ch, i) => { x.lineWidth = 12; x.strokeStyle = '#0f0'; x.strokeText(ch, i * 64 + 32, 45); x.fillStyle = '#ff0'; x.fillText(ch, i * 64 + 32, 45) })
    this.digT = this.dev.createTexture({ size: [1024, 85], format: 'rgba8unorm', usage: T.TEXTURE_BINDING | T.COPY_DST | T.RENDER_ATTACHMENT }); this.dev.queue.copyExternalImageToTexture({ source: c }, { texture: this.digT }, [1024, 85])
  }
  resize(watched) {
    const cw = this.canvas.clientWidth, ch = this.canvas.clientHeight, r = Math.min(Math.min(devicePixelRatio || 1, 2) * this.q.scale, Math.sqrt((this.q.px ?? 1e9) / Math.max(1, cw * ch))), w = Math.max(2, Math.round(cw * r)), h = Math.max(2, Math.round(ch * r))
    if (w === this.w && h === this.h) return; if (!watched) return this.guard(() => this.resize(true))
    this.w = w; this.h = h; this.canvas.width = w; this.canvas.height = h; const d = this.dev; this.old?.forEach((t) => t.destroy())
    const t = (format, sampleCount, usage, s = [w, h]) => d.createTexture({ size: s, format, sampleCount, usage })
    this.hdr = t(HDR, 1, T.RENDER_ATTACHMENT | T.TEXTURE_BINDING | T.COPY_SRC); this.dep = t('depth32float', this.q.msaa, T.RENDER_ATTACHMENT | T.TEXTURE_BINDING); this.full = t(HDR, 1, T.RENDER_ATTACHMENT | T.TEXTURE_BINDING | T.COPY_DST); this.dep1 = this.q.msaa > 1 ? t('depth32float', 1, T.RENDER_ATTACHMENT | T.TEXTURE_BINDING) : this.dep; this.ms = this.q.msaa > 1 ? t(HDR, this.q.msaa, T.RENDER_ATTACHMENT) : null
    this.mips = []; for (let i = 1; i < 7; i++) this.mips.push(t(HDR, 1, T.RENDER_ATTACHMENT | T.TEXTURE_BINDING, [Math.max(2, w >> i), Math.max(2, h >> i)]))
    const hs = [Math.max(2, w >> 1), Math.max(2, h >> 1)], RT = T.RENDER_ATTACHMENT | T.TEXTURE_BINDING, pair = () => [t('rg16float', 1, RT, hs), t(HDR, 1, RT, hs)]; this.airA = this.q.air ? pair() : null; this.airB = this.q.air ? pair() : null
    const mr = [Math.max(2, Math.round(w * this.q.mirror)), Math.max(2, Math.round(h * this.q.mirror))]; this.mir = this.q.mirror ? t(HDR, 1, RT, mr) : null; this.mirD = this.q.mirror ? t('depth32float', 1, T.RENDER_ATTACHMENT, mr) : null
    this.old = [...new Set([this.hdr, this.full, this.dep, this.dep1, this.ms, ...(this.airA ?? []), ...(this.airB ?? []), this.mir, this.mirD, ...this.mips])].filter(Boolean)
    const grp = (layout, ...r) => d.createBindGroup({ layout, entries: r.map((resource, binding) => ({ binding, resource })) }), vw = (x) => x.createView(), dv = vw(this.dep1)
    this.gDeep = grp(this.l2, vw(this.hdr), dv, this.mir ? vw(this.mir) : this.clear, this.airA ? vw(this.airA[1]) : this.clear)
    this.gFlat = this.q.msaa > 1 ? grp(this.PF.getBindGroupLayout(0), vw(this.dep)) : null
    this.gLook = grp(this.lAir, dv, this.white, this.clear, this.white); if (this.airA) { this.gAcross = grp(this.lAir, dv, vw(this.airA[0]), vw(this.airA[1]), this.white); this.gAlong = grp(this.lAir, dv, vw(this.airB[0]), vw(this.airB[1]), this.white) }
    this.gJoin = grp(this.lAir, dv, this.airA ? vw(this.airA[0]) : this.white, this.airA ? vw(this.airA[1]) : this.clear, vw(this.hdr))
    const bg = (a, b, eye = 0) => d.createBindGroup({ layout: this.pl, entries: [{ binding: 0, resource: a.createView() }, { binding: 1, resource: this.clp }, { binding: 2, resource: b.createView() }, { binding: 3, resource: { buffer: this.pu } }, { binding: 4, resource: this.eyes[eye].createView() }] })
    this.ldr = this.q.msaa > 1 ? null : t(this.fmt, 1, T.RENDER_ATTACHMENT | T.TEXTURE_BINDING); if (this.ldr) this.old.push(this.ldr)
    const spare = this.dummy ??= t(HDR, 1, T.TEXTURE_BINDING, [1, 1])
    this.dn = [this.full, ...this.mips.slice(0, -1)].map((s) => bg(s, spare)); this.ub2 = this.mips.slice(1).map((s) => bg(s, spare)); this.cb = [0, 1].map((i) => bg(this.full, this.mips[0], i)); this.mb = [0, 1].map((i) => bg(this.mips.at(-1), spare, 1 - i)); this.tb = this.ldr && bg(this.ldr, spare)
    d.queue.writeBuffer(this.rb, 0, new Float32Array([w, h, 1 / w, 1 / h]))
  }
  uploadTile(sim, slot) {
    const q = this.dev.queue, o = [(slot % 16) * 32, (slot >> 4) * 32]; [this.h0, this.a0, this.s0].forEach((texture, i) => q.writeTexture({ texture, origin: o }, sim.u32(sim.tile[i]), { bytesPerRow: 128 }, [32, 32]))
    // Remember, for each 4 m patch, whether anything grows there and how high it lies: grass patches are chosen from this.
    const h = sim.f32(sim.tile[0]), a = sim.u32(sim.tile[1]), M = this.lawn ??= new Float32Array(128 * 128 * 3)
    for (let v = 0; v < 8; v++) for (let u = 0; u < 8; u++) { let g = 0, lo = 1e9, hi = -1e9; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const k = (v * 4 + y) * 32 + u * 4 + x; g = Math.max(g, a[k] >>> 24); lo = Math.min(lo, h[k]); hi = Math.max(hi, h[k]) } const m = (((o[1] >> 2) + v) * 128 + (o[0] >> 2) + u) * 3; M[m] = g; M[m + 1] = lo; M[m + 2] = hi }
  }
  uploadFar(sim) {
    [this.h1, this.a1, this.s1].forEach((texture, i) => this.dev.queue.writeTexture({ texture }, sim.u32(sim.far[i]), { bytesPerRow: 2048 }, [512, 512]))
    const u = new ArrayBuffer(192), f = new Float32Array(u); sim.catalog().regions.forEach((r, i) => f.set([r.x, r.z], i * 4)); new Uint32Array(u)[44] = sim.seed; this.dev.queue.writeBuffer(this.landU, 0, u); this.surveyed = 0; this.farAt = null
  }
  /** Patches of grass in view, nearest detail first: [x, z, blades, corners per blade]. Fewer blades the farther away. */
  selectLawn(pl, eye) {
    const R = this.q.grass, N = this.q.blades, D0 = 9, out = [[], [], [], [], [], [], []], n = Math.ceil(R / 4), cx = Math.floor(eye[0] / 4), cz = Math.floor(eye[2] / 4); if (!R || !this.lawn) return { data: new Float32Array(0), runs: [] }
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const m = (((cz + j) & 127) * 128 + ((cx + i) & 127)) * 3, lo = this.lawn[m + 1], hi = this.lawn[m + 2] + 1; if (this.lawn[m] < 6) continue
      const x = (cx + i) * 4, z = (cz + j) * 4, dx = Math.max(x - eye[0], 0, eye[0] - x - 4), dy = Math.max(lo - eye[1], 0, eye[1] - hi), dz = Math.max(z - eye[2], 0, eye[2] - z - 4), d = Math.hypot(dx, dy, dz); if (d > R) continue
      let s = true; for (let k = 0; k < 4 && s; k++) { const o = k * 4; s = pl[o] * (pl[o] > 0 ? x + 4.6 : x - .6) + pl[o + 1] * (pl[o + 1] > 0 ? hi : lo) + pl[o + 2] * (pl[o + 2] > 0 ? z + 4.6 : z - .6) + pl[o + 3] > 0 } if (!s) continue
      const want = Math.min(1, (D0 / Math.max(d, 1)) ** 1.35); let c = 0; while (c < 6 && want <= 0.62 ** (c + 1)) c++; if (out[c].length < 2400) out[c].push(x, z, Math.ceil(N * 0.62 ** c), c < 2 ? 7 : c < 4 ? 5 : 3)
    }
    const data = new Float32Array(out.reduce((a, o) => a + o.length, 0)), runs = []; let at = 0; for (const o of out) if (o.length) { data.set(o, at); runs.push([o[2] * this.bladeAt[o[3]][1], o.length / 4, at / 4, this.bladeAt[o[3]][0]]); at += o.length } return { data, runs }
  }
  /** Take whatever stands between the lens and the hero out of the solid lists; `fsGhost` draws it see-through. Only scenery,
   *  colossi and creatures near the lens can be in the way, so this looks at a few thousand rows at most, never at the far horde. */
  selectGhosts(I, bins, eye, p) {
    const G = this.ghostC ??= new Float32Array(400 * 12), r = [p[0] - eye[0], p[1] + 1.3 - eye[1], p[2] - eye[2]], h2 = r[0] * r[0] + r[2] * r[2] || 1, L = Math.hypot(...r), runs = []; let at = 0
    const scan = (b, slack) => {
      const first = bins[b * 2], n = bins[b * 2 + 1], t = this.rows[b], start = at, body = BODY[(b / 3 | 0) - GIANT]
      for (let k = 0; k < n && at < 400; k++) {
        const o = (first + k) * 12, dx = I[o] - eye[0], dz = I[o + 2] - eye[2], s = I[o + 4], w = (body ?? t.wide) * s, f = (dx * r[0] + dz * r[2]) / h2, u = clamp(f, 0, 0.93); if (I[o + 9] < -0.5 || (body && f > 1)) continue
        const off = Math.hypot(dx - r[0] * u, dz - r[2] * u); if (off > w + slack) continue
        const y = eye[1] + r[1] * u, top = I[o + 1] + t.tall * s; if (y - 0.4 > top || Math.hypot(dx, dz) > L + w) continue; I[o + 8] = Math.round(I[o + 8]) + 0.49 * clamp(I[o + 6], 0, 1)
        const way = clamp((w + slack - off) / slack, 0, 1) * clamp((top + 0.4 - y) / 0.8, 0, 1); if (way < 0.02) continue
        const z = I[o + 6], see = way * way * (3 - 2 * way); G.set(I.subarray(o, o + 12), at * 12); G[at * 12 + 6] = z < 0 ? -2 * Math.max(1, Math.round(-z * 64)) - see : see; I[o + 4] = 0; at++
      }
      if (at > start) runs.push([b, start, at - start, true]) // true: a solid thing, with a shadow and a reflection
    }
    for (let b = PROPS; b < BINS; b++) if (b % 3 < 2) scan(b, 1.6); for (let b = 26 * 3; b < 34 * 3; b++) scan(b, 1.6); for (const l of [0, 1]) for (let b = l; b < 26 * 3; b += 3) scan(b, 0.5)
    // Tornadoes and thrown crescents are mostly holes, so they are always drawn see-through.
    // So are the echoes a dash leaves: hero rows with a negative flash.
    for (const m of this.airy) for (let b = m * 3; b < m * 3 + 3; b++) {
      const first = bins[b * 2], n = bins[b * 2 + 1], start = at, hero = m < 42
      for (let k = 0; k < n && at < 400; k++) { const o = (first + k) * 12; if (hero && I[o + 6] >= 0) continue; G.set(I.subarray(o, o + 12), at * 12); I[o + 4] = 0; at++ }
      if (at > start) runs.push([b, start, at - start])
    }
    return { data: G, n: at, runs }
  }
  /** A packed horde puts thousands inside the distance that suits a sparse one, so detail closes in until it fits `near`.
   *  Triangles go with the square of the distance. It never closes further than the front rank. */
  spend(bins, dt) {
    let near = 1; for (let i = 0; i < 26 * 3; i++) if (i % 3 < 2) near += bins[i * 2 + 1] * this.rows[i].count / 3
    this.trim += (clamp(this.trim * Math.sqrt(this.q.near / near), 0.45, 1) - this.trim) * (1 - Math.exp(-dt * 2.5))
  }
  /** Whatever is about to change its level of detail leaves the solid lists and is drawn as both models at once, sharing each
   *  pixel's samples. The simulation switches at a fixed distance per metre of height; the height it goes by is learnt from
   *  the nearest thing seen past a switch. Distant bins, where most of the horde is, are only looked at now and then. */
  selectFades(I, bins, eye, k, trim) {
    const G = this.fadeC ??= new Float32Array(FADES * 12), tall = this.tallC ??= new Float32Array(BINS / 3).fill(1e9), runs = []; let at = 0
    for (let m = 0; m < BINS / 3; m++) { if (m >= 34 && m < 59) continue
      for (let l = 0; l < 3; l++) {
        if (l === 2 && this.fc % 16) continue
        const b = m * 3 + l, first = bins[b * 2], n = bins[b * 2 + 1], start = at
        for (let j = 0; j < n; j++) {
          const o = (first + j) * 12, s = I[o + 4]; if (!s) continue
          const dx = I[o] - eye[0], dy = I[o + 1] - eye[1], dz = I[o + 2] - eye[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) / (s * (m < 26 ? k * trim : k)); if (l && d < tall[m] * SWITCH[l - 1]) tall[m] = d / SWITCH[l - 1]
          if (l === 2) continue; const u = (d / (tall[m] * SWITCH[l]) - 0.86) / 0.14; if (u <= 0 || at >= FADES) continue
          for (let c = 0, g = at * 12; c < 12; c++) G[g + c] = I[o + c]; G[at * 12 + 8] = Math.round(I[o + 8]) + 16 * Math.min(3, 1 + Math.floor(u * 3)); I[o + 4] = 0; at++
        }
        if (at > start) runs.push([b, start, at - start, true])
      }
    }
    return { data: G, n: at, runs }
  }
  /** Turn burst records from the simulation into particles. */
  spawn(b, clock, share = this.q.share) {
    const P = this.partCpu, start = this.partAt, n = fill(P, start, PARTS, b, clock, share); if (!n) return; this.partAt = (start + n) % PARTS
    const q = this.dev.queue
    if (n >= PARTS) q.writeBuffer(this.part, 0, P); else if (start + n <= PARTS) q.writeBuffer(this.part, start * 48, P, start * 12, n * 12); else { q.writeBuffer(this.part, start * 48, P, start * 12, (PARTS - start) * 12); q.writeBuffer(this.part, 0, P, 0, this.partAt * 12) }
  }
  addArcs(a) { for (let i = 0; i < a.length && this.arcs.length < 3600; i += 12) this.arcs.push({ d: a.slice(i, i + 12), t: 0 }) }
  addNumbers(n) { for (let i = 0; i < n.length; i += 6) this.nums.push({ x: n[i] + Math.random() * 0.8 - 0.4, y: n[i + 1], z: n[i + 2], v: n[i + 3], tint: n[i + 4], crit: n[i + 5], t: 0, vx: Math.random() * 1.6 - 0.8 }); if (this.nums.length > 340) this.nums.splice(0, this.nums.length - 340) }
  selectTiles(pl, eye, py) {
    const out = [], R = 92, see = (x, z, s) => { for (let i = 0; i < 4; i++) { const o = i * 4, a = pl[o], b = pl[o + 1], c = pl[o + 2]; if (a * (a > 0 ? x + s : x) + b * (b > 0 ? 260 : -14) + c * (c > 0 ? z + s : z) + pl[o + 3] < 0) return false } return true }
    const rec = (x, z, l) => { const s = 32 * 2 ** l; if (!see(x, z, s)) return; const dx = Math.max(x - eye[0], 0, eye[0] - x - s), dz = Math.max(z - eye[2], 0, eye[2] - z - s), d = Math.hypot(dx, eye[1] - py, dz); if (l === 0 || d > R * 2 ** (l - 1)) { if (out.length < 8000) out.push(x, z, s, R * 2 ** l) } else { const h = s / 2; rec(x, z, l - 1); rec(x + h, z, l - 1); rec(x, z + h, l - 1); rec(x + h, z + h, l - 1) } }
    rec(-2048, -2048, 7); return new Float32Array(out)
  }
  /** Is there open water in front of the lens? Asked a few times a second, against the coarse height map. */
  waterSeen(sim, pl, p, clock, eye = this.lens) {
    if (clock - (this.wetAt ?? -1) < 0.15 && clock >= this.wetAt) return this.wet; this.wetAt = clock; const a = sim.f32(sim.far[0]), ci = Math.round((p[0] + 2048) / 8), cj = Math.round((p[2] + 2048) / 8)
    for (let j = Math.max(0, cj - 40); j < Math.min(512, cj + 41); j++) for (let i = Math.max(0, ci - 40); i < Math.min(512, ci + 41); i++) { if (a[j * 512 + i] > -0.15) continue; const x = i * 8 - 2048, z = j * 8 - 2048; let s = true; for (let k = 0; k < 5 && s; k++) s = pl[k * 4] * x + pl[k * 4 + 2] * z + pl[k * 4 + 3] > -8
      for (let k = 1; k < 13 && s; k++) { const t = k / 13; s = a[(((eye[2] + (z - eye[2]) * t + 2048) / 8) | 0) * 512 + (((eye[0] + (x - eye[0]) * t + 2048) / 8) | 0)] < eye[1] * (1 - t) + 1.5 } // a hill in between
      if (s) return (this.wet = true)
    }
    return (this.wet = false)
  }
  /** view: { eye, at, fov }, env: light and mood, player: [x, y, z] */
  frame(sim, view, env, player, clock, dt) {
    this.resize(); this.lens = view.eye; const d = this.dev, q = d.queue, F = this.F, asp = this.w / this.h
    const cam = look(view.eye, view.at), pr = perspective(view.fov, asp, 0.25, FAR), vp = mul(pr, cam.m), pl = planes(vp)
    const S = this.q.shadow, W = this.q.far, m = this.q.map, sd = norm(env.sun), sunView = (c, s, back) => { const v = look(c.map((x, i) => x + sd[i] * back), c), t = 2 * s / m; v.m[12] = Math.round(v.m[12] / t) * t; v.m[13] = Math.round(v.m[13] / t) * t; return mul(ortho(s, s, 1, back * 2.12), v.m) }
    // The wide sun map looks ahead of the lens and holds scenery, so a few frames old is as good as new.
    const fresh = W && (!this.farAt || this.fc % 3 === 0 || Math.hypot(player[0] - this.farAt[0], player[2] - this.farAt[1]) > 12); if (fresh) { const f = norm([view.at[0] - view.eye[0], 0, view.at[2] - view.eye[2]]); this.farAt = [player[0], player[2]]; this.farM = sunView([player[0] + f[0] * W * 0.62, player[1], player[2] + f[2] * W * 0.62], W, 472) }
    F.set(vp, 0); F.set(invert(vp), 16); F.set(sunView(player, S, 160), 32); if (W) F.set(this.farM, 160)
    F.set([...view.eye, clock], 48); F.set([...player, env.dread], 52); F.set([...sd, env.night], 56); F.set([...env.sunCol, env.solid ? 2 : 1], 60); F.set([...env.top, 1], 64); F.set([...env.low, 1], 68); F.set([...env.fog, env.fogD], 72); F.set([...env.amb, env.eclipse], 76)
    F.set([...cam.x, asp], 80); F.set([...cam.y, env.hurt], 84); F.set([SPLAT, env.exposure, this.q.grass ? 1 : 0, env.wind], 88); F.set([this.w, this.h, 1 / this.w, 1 / this.h], 92); F.set([...env.sea, this.q.grass || 1], 96)
    this.gust = (this.gust ?? 0) + dt * (0.7 + env.wind * 0.8); F.set([S, 2 * S / m, W, 338.2], 176); F.set([0.83, 0.56, this.gust, clock * 5.5], 180); F.set([env.cover ?? 0.5, env.shade ?? 0.4, env.aurora ?? 0, env.nebula ?? 0], 184); F.set([this.q.blades, 9, this.q.grass, this.q.clouds], 188)
    const mirror = this.q.mirror && view.eye[1] > 0.3 && this.waterSeen(sim, pl, player, clock)
    F[103] = (sim.calm ?? 1) * (1 - .3 * env.night); F.set([this.q.detail, this.q.taps, mirror ? 1 : 0, 0], 156); q.writeBuffer(this.ub, 0, F)
    if (mirror) { // the same world through a lens under the water
      const M = this.F2; M.set(F); for (let c = 0; c < 4; c++) M[4 + c] = -F[4 + c]; for (let c = 0; c < 4; c++) M[16 + c * 4 + 1] = -F[16 + c * 4 + 1]; M[49] = -F[49]; M[159] = 1; q.writeBuffer(this.vub, 0, M)
    }
    q.writeBuffer(this.pu, 0, new Float32Array([env.exposure, env.bloom ?? 0.11, env.dread, env.hurt, ...env.grade, env.sat, clock, asp, env.eclipse, env.low_hp, ...this.pupil(player, dt), 0, 0]))
    const cull = [...pl]; cull[20] = W ? -sd[0] / sd[1] : 0; cull[22] = W ? -sd[2] / sd[1] : 0 // nobody reads the far plane: its place says how shadows lie
    const trim = cull[21] = this.trim ??= 1
    const n = sim.draw([...cull, ...view.eye, this.q.lod * (0.9 / view.fov), S, player[0], player[2], this.q.crowd]); const I = sim.f32(sim.inst), bins = sim.u32(sim.bins).slice(), gh = env.solid ? { n: 0, runs: [] } : this.selectGhosts(I, bins, view.eye, player); const fd = this.q.msaa > 1 && !env.solid ? this.selectFades(I, bins, view.eye, this.q.lod * (0.9 / view.fov), trim) : { n: 0, runs: [] }; this.spend(bins, dt); if (fd.n) q.writeBuffer(this.fadeB, 0, fd.data, 0, fd.n * 12); q.writeBuffer(this.inst, 0, I, 0, n * 12); if (gh.n) q.writeBuffer(this.ghostB, 0, gh.data, 0, gh.n * 12)
    const lawn = this.selectLawn(pl, view.eye); if (lawn.data.length) q.writeBuffer(this.lawnB, 0, lawn.data)
    const tl = this.selectTiles(pl, view.eye, player[1]); q.writeBuffer(this.tiles, 0, tl)
    const dec = sim.decals().slice(); q.writeBuffer(this.dec, 0, dec)
    const lights = sim.drain(2).slice(); q.writeBuffer(this.lightB, 0, lights)
    // Arcs live a few frames; beams get a body from their decal.
    const A = []; this.arcs = this.arcs.filter((a) => (a.t += dt) < a.d[9]); for (const a of this.arcs) { const k = 1 - a.t / a.d[9]; A.push(a.d[0], a.d[1], a.d[2], a.d[3], a.d[4], a.d[5], a.d[6], a.d[7], a.d[8], k, a.d[10], 0) }
    let beams = 0; for (let i = 3; i < dec.length; i += 8) beams += dec[i] === 8; const each = Math.min(1, 3.5 / beams)
    for (let i = 0; i < dec.length; i += 8) if (dec[i + 3] === 8) { const L = dec[i + 7], c = Math.cos(dec[i + 6]), s = Math.sin(dec[i + 6]), y = player[1] + 1.3, k = clamp(dec[i + 5] * 12, 0, 1) * clamp((1 - dec[i + 5]) * 12, 0, 1); A.push(dec[i], y, dec[i + 1], dec[i + 2] * 1.5, dec[i] + c * L, y + 0.4, dec[i + 1] + s * L, 1, dec[i + 4], k * each, 0.5, 0) }
    const an = Math.min(A.length / 12, 4000); if (an) q.writeBuffer(this.arcB, 0, new Float32Array(A), 0, an * 12)
    const ts = (a, b) => (this.qs ? { timestampWrites: { querySet: this.qs, beginningOfPassWriteIndex: a, endOfPassWriteIndex: b } } : {})
    const e = d.createCommandEncoder(); let draws = 0, tris = 0
    const put = (p, k, c, first) => { const t = this.rows[k]; p.setVertexBuffer(2, this.boxB, k * 32); p.drawIndexed(t.count, c, t.first, t.base, first); draws++; tris += c * t.count / 3 }
    // A colossus casts its shadow from its finest model: from any other, its own sunny side would fall into it.
    // Every model's nearest level first, then every second one, so near things hide far ones on GPUs that shade in the order given.
    const meshes = (p, at, coarser = 0, from = 0, far = true) => { p.setVertexBuffer(0, this.vb); p.setVertexBuffer(1, this.inst); p.setIndexBuffer(this.ib, 'uint16'); for (let l = 0; l < 3; l++) for (let i = from + l, k = Math.min(2, l + coarser) - l; i < BINS; i += 3) { const c = far || l < 2 || i >= PROPS ? bins[(at + i) * 2 + 1] : 0; if (c) put(p, i + (at && l === 1 && BODY[(i / 3 | 0) - GIANT] ? -1 : k), c, bins[(at + i) * 2]) } }
    // Things changing detail or made see-through have left those lists, but still have a shadow and a reflection.
    const lifted = (p, coarser, from = 0) => { for (const [buf, runs] of [[this.fadeB, fd.runs], [this.ghostB, gh.runs]]) { p.setVertexBuffer(1, buf); for (const [b, at, c, solid] of runs) if (solid && b >= from) put(p, b - b % 3 + Math.min(2, b % 3 + coarser), c, at) } }
    if (this.surveyed != null) this.survey(e, sd)
    const sunPass = (view, pipe, x, from) => { const p = e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' }, ...x }); p.setPipeline(pipe); p.setBindGroup(0, this.b0); if (from) { meshes(p, 0, 2, from); lifted(p, 2, from) } else { meshes(p, BINS); } p.end() }
    sunPass(this.shNear, this.P1.shadow, ts(0, 1)); if (fresh) sunPass(this.shFar, this.P1.farShadow, {}, PROPS)
    { const p = e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: this.shadowLo.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } }); p.setPipeline(this.haloP); p.setBindGroup(0, this.haloG); if (this.q.taps <= 6) p.setScissorRect(0, 0, m / 2, m / 2); p.draw(3); p.end() } // few taps never look past the first half
    { const p = e.beginRenderPass({ colorAttachments: [{ view: this.splat.createView(), loadOp: 'clear', clearValue: [0, 0, 0, 1], storeOp: 'store' }] }); if (lights.length) { p.setPipeline(this.P1.splat); p.setBindGroup(0, this.b0); p.setVertexBuffer(0, this.lightB); p.draw(6, Math.min(2000, lights.length / 6)) } p.end() }
    if (mirror) {
      const p = e.beginRenderPass({ colorAttachments: [{ view: this.mir.createView(), loadOp: 'clear', clearValue: [0, 0, 0, 1], storeOp: 'store' }], depthStencilAttachment: { view: this.mirD.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' }, ...ts(8, 9) })
      p.setBindGroup(0, this.b0m); p.setBindGroup(1, this.b1); p.setPipeline(this.PM.mesh); meshes(p, 0, 1, 0, false); lifted(p, 1) // the far crowd leaves no mark on moving water
      p.setPipeline(this.PM.terrain); p.setVertexBuffer(0, this.tiles); p.setIndexBuffer(this.tib, 'uint16'); p.drawIndexed(6144, tl.length / 4); tris += tl.length / 4 * 2048; p.setPipeline(this.PM.sky); p.draw(3); p.end()
    }
    {
      const p = e.beginRenderPass({ colorAttachments: [{ view: (this.ms ?? this.hdr).createView(), resolveTarget: this.ms ? this.hdr.createView() : undefined, loadOp: 'clear', clearValue: [0, 0, 0, 1], storeOp: this.ms ? 'discard' : 'store' }], depthStencilAttachment: { view: this.dep.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' }, ...ts(2, 3) })
      p.setBindGroup(0, this.b0); p.setBindGroup(1, this.b1)
      p.setPipeline(this.P.mesh); meshes(p, 0)
      if (fd.n) { p.setVertexBuffer(1, this.fadeB); for (const [pipe, on] of [[this.P.out, 0], [this.P.in, 1]]) { p.setPipeline(pipe); for (const [b, at, c] of fd.runs) put(p, b + on, c, at) } }
      if (lawn.runs.length) { p.setPipeline(this.P.grass); p.setVertexBuffer(0, this.lawnB); p.setIndexBuffer(this.gib, 'uint16'); for (const [v, c, at, from] of lawn.runs) { p.drawIndexed(v, c, from, 0, at); draws++; tris += v * c / 3 } }
      p.setPipeline(this.P.terrain); p.setVertexBuffer(0, this.tiles); p.setIndexBuffer(this.tib, 'uint16'); p.drawIndexed(6144, tl.length / 4); tris += tl.length / 4 * 2048
      p.setPipeline(this.P.sky); p.draw(3)
      p.end()
    }
    if (this.gFlat) { const p = e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: this.dep1.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } }); p.setPipeline(this.PF); p.setBindGroup(0, this.gFlat); p.draw(3); p.end() }
    const air = (to, pipe, bg, x = {}) => { const p = e.beginRenderPass({ colorAttachments: to.map((t) => ({ view: t.createView(), loadOp: 'clear', storeOp: 'store' })), ...x }); p.setPipeline(pipe); p.setBindGroup(0, this.b0); p.setBindGroup(1, this.b1); p.setBindGroup(2, bg); p.draw(3); p.end() }
    if (this.airA) { air(this.airA, this.PA.look, this.gLook, ts(10, 11)); air(this.airB, this.PA.across, this.gAcross); air(this.airA, this.PA.along, this.gAlong) }
    if (this.airA) air([this.full], this.PA.join, this.gJoin); else e.copyTextureToTexture({ texture: this.hdr }, { texture: this.full }, [this.w, this.h])
    {
      const p = e.beginRenderPass({ colorAttachments: [{ view: this.full.createView(), loadOp: 'load', storeOp: 'store' }], depthStencilAttachment: { view: this.dep1.createView(), depthReadOnly: true }, ...ts(12, 13) })
      p.setBindGroup(0, this.b0); p.setBindGroup(1, this.b1); p.setBindGroup(2, this.gDeep)
      p.setPipeline(this.P.water); p.draw(6)
      if (dec.length) { p.setPipeline(this.P.decal); p.setVertexBuffer(0, this.dec); p.draw(36, dec.length / 8) }
      p.setPipeline(this.P.part); p.setVertexBuffer(0, this.part); p.draw(6, PARTS)
      if (an) { p.setPipeline(this.P.arc); p.setVertexBuffer(0, this.arcB); p.draw(84, an) }
      p.end()
    }
    if (gh.n) {
      const p = e.beginRenderPass({ colorAttachments: [{ view: this.full.createView(), loadOp: 'load', storeOp: 'store' }], depthStencilAttachment: { view: this.dep1.createView(), depthLoadOp: 'load', depthStoreOp: 'store' } })
      p.setBindGroup(0, this.b0); p.setBindGroup(1, this.b1); p.setVertexBuffer(0, this.vb); p.setVertexBuffer(1, this.ghostB); p.setIndexBuffer(this.ib, 'uint16')
      const line = [], G = gh.data, eye = view.eye; for (const [b, at, c, solid] of gh.runs) for (let k = at; k < at + c; k++) line.push([Math.hypot(G[k * 12] - eye[0], G[k * 12 + 1] - eye[1], G[k * 12 + 2] - eye[2]), b, k, solid])
      // Far to near, each finished before the next: done all at once, a near one would cut its shape out of those behind it.
      line.sort((a, b) => b[0] - a[0]); for (const [, b, k, solid] of line) for (const pipe of solid ? [this.PG.front, this.PG.skin] : [this.PG.wind]) { p.setPipeline(pipe); put(p, b, 1, k) } p.end()
    }
    const pass = (view, pipe, bg, load = 'clear', x = {}) => { const p = e.beginRenderPass({ colorAttachments: [{ view, loadOp: load, clearValue: [0, 0, 0, 1], storeOp: 'store' }], ...x }); p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); return p }
    this.mips.forEach((m, i) => pass(m.createView(), i ? this.P2.down : this.P2.first, this.dn[i], 'clear', i ? {} : ts(4, 5)).end())
    this.lid = 1 - (this.lid ?? 0); pass(this.eyes[this.lid].createView(), this.P2.meter, this.mb[this.lid]).end()
    for (let i = this.mips.length - 2; i >= 0; i--) pass(this.mips[i].createView(), this.P2.up, this.ub2[i], 'load').end()
    const out = this.ctx.getCurrentTexture().createView(); if (this.ldr) pass(this.ldr.createView(), this.P2.comp, this.cb[this.lid]).end()
    const last = this.ldr ? pass(out, this.P2.tidy, this.tb, 'clear', ts(6, 7)) : pass(out, this.P2.comp, this.cb[this.lid], 'clear', ts(6, 7))
    const dn = this.layoutNumbers(vp, dt); if (dn) { last.setPipeline(this.P3); last.setBindGroup(0, this.digBG); last.setVertexBuffer(0, this.digB); last.draw(6, dn) }
    last.end()
    this.fc = (this.fc ?? 0) + 1; const time = this.qs && !this.busy && this.fc % 20 === 0; if (time) { e.resolveQuerySet(this.qs, 0, 14, this.qr, 0); e.copyBufferToBuffer(this.qr, 0, this.qb, 0, 128) }
    q.submit([e.finish()])
    if (time) { this.busy = true; this.qb.mapAsync(GPUMapMode.READ).then(() => { const t = new BigUint64Array(this.qb.getMappedRange()), ms = (a, b) => Math.max(0, Number(t[b] - t[a]) / 1e6); this.gpuMs = { shadow: ms(0, 1), mirror: mirror ? ms(8, 9) : 0, main: ms(2, 3), air: this.airA ? ms(10, 11) : 0, clear: ms(12, 13), post: ms(4, 7), total: ms(0, 7) }; this.qb.unmap(); this.busy = false }).catch(() => {}) }
    this.stats = { instances: n, draws, tris, tiles: tl.length / 4, arcs: an, lights: lights.length / 6 }; this.vp = vp
  }
  /** How fast the eye may adjust this frame, and to what. Somewhere new, at once; otherwise over a second or two. */
  pupil(p, dt) { const o = this.stood, jump = !o || Math.hypot(p[0] - o[0], p[2] - o[1]) > 40; this.stood = [p[0], p[2]]; this.wake = jump ? 6 : Math.max(0, (this.wake ?? 0) - 1); return [this.wake ? 1 : 1 - Math.exp(-dt * 1.4), 0.115] }
  layoutNumbers(vp, dt) {
    const o = []; const unit = this.h / 900
    this.nums = this.nums.filter((n) => (n.t += dt) < (n.crit ? 0.9 : 0.62))
    for (const n of this.nums) {
      const L = n.crit ? 0.9 : 0.62, u = n.t / L, x = n.x + n.vx * u, y = n.y + 1.7 * Math.sqrt(u), z = n.z, w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15]; if (w < 0.5 || w > 130) continue
      const sx = ((vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / w * 0.5 + 0.5) * this.w, sy = (0.5 - (vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / w * 0.5) * this.h
      const s = fmt(n.v), big = Math.min(1.7, 0.85 + Math.log10(Math.max(1, n.v)) * 0.16), size = (n.crit ? 38 : 23) * big * unit * (u < 0.12 ? 0.6 + u * 5 : 1.2 - 0.2 * Math.min(1, u * 3)) * clamp(26 / w, 0.45, 1.25), a = 1 - Math.max(0, u - 0.55) / 0.45
      const t = TINTS[Math.round(n.tint)] ?? TINTS[10], c = n.crit ? [1, 0.86, 0.36] : [t[0] * 0.45 + 0.55, t[1] * 0.45 + 0.55, t[2] * 0.45 + 0.55], step = size * 0.44; let px = sx - s.length * step / 2 - size * 0.16
      for (const ch of s) { o.push(px, sy - size / 2, size, GLYPH[ch] ?? 10, ...c, a); px += step }
    }
    const n = Math.min(o.length / 8, 4096); if (n) this.dev.queue.writeBuffer(this.digB, 0, new Float32Array(o), 0, n * 8); return n
  }
}
const GLYPH = Object.fromEntries([...'0123456789.KMBT+'].map((c, i) => [c, i]))
export const fmt = (v) => { v = Math.round(v); if (v < 10000) return String(v); const u = ['K', 'M', 'B', 'T']; let i = -1; while (v >= 1000 && i < 3) { v /= 1000; i++ } return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : v.toFixed(0)) + u[i] }

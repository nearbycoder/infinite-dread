// Every pass of a frame. The simulation hands over sorted instance bins; nothing here loops over foes.
import { mul, perspective, ortho, look, invert, planes, norm, clamp } from './math.js'
export const TINTS = [[1.0, 0.20, 0.025], [0.30, 0.72, 1.0], [0.55, 0.62, 1.0], [0.56, 0.18, 1.0], [0.38, 0.95, 0.16], [1.0, 0.82, 0.42], [1.0, 0.60, 0.22], [0.22, 0.95, 0.80], [1.0, 0.07, 0.05], [1.0, 0.68, 0.14], [1.0, 0.96, 0.90], [0.35, 1.0, 0.45], [0.30, 0.95, 0.62], [0.42, 0.38, 0.35]]
const HDR = 'rgba16float', U = GPUBufferUsage, T = GPUTextureUsage, PARTS = 49152, SPLAT = 72, FAR = 2600
export const QUALITY = {
  low: { scale: 0.7, msaa: 1, lod: 0.55, crowd: 0.25, grass: 0, shadow: 45, share: 0.4, map: 1536, taps: 4, air: 0, mirror: 0, detail: 0 },
  medium: { scale: 0.85, msaa: 1, lod: 0.8, crowd: 0.5, grass: 24, shadow: 60, share: 0.7, map: 2048, taps: 8, air: 1, mirror: 0, detail: 1 },
  high: { scale: 1, msaa: 4, lod: 1, crowd: 0.8, grass: 40, shadow: 75, share: 1, map: 3072, taps: 14, air: 1, mirror: 0.5, detail: 1 },
  ultra: { scale: 1, msaa: 4, lod: 1.5, crowd: 1, grass: 52, shadow: 90, share: 1, map: 4096, taps: 22, air: 1, mirror: 0.75, detail: 1 },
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
    this.g = g; this.dev = g.dev; this.canvas = canvas; this.src = shaders; this.table = meshes.table
    this.ctx = canvas.getContext('webgpu'); this.fmt = navigator.gpu.getPreferredCanvasFormat(); this.ctx.configure({ device: this.dev, format: this.fmt, alphaMode: 'opaque' })
    const d = this.dev; this.errors = []; d.addEventListener('uncapturederror', (e) => { if (this.errors.length < 20) { this.errors.push(e.error.message); console.error(e.error.message) } })
    const up = (data, usage) => { const b = d.createBuffer({ size: (data.byteLength + 3) & ~3, usage: usage | U.COPY_DST }); d.queue.writeBuffer(b, 0, data); return b }
    this.vb = up(meshes.verts, U.VERTEX); this.ib = up(meshes.idx, U.INDEX)
    const ti = []; for (let z = 0; z < 32; z++) for (let x = 0; x < 32; x++) { const a = z * 33 + x; ti.push(a, a + 33, a + 1, a + 1, a + 33, a + 34) }
    this.tib = up(new Uint16Array(ti), U.INDEX)
    const vbuf = (n) => d.createBuffer({ size: n, usage: U.VERTEX | U.COPY_DST })
    this.inst = vbuf(60000 * 48); this.tiles = vbuf(16 * 2048); this.dec = vbuf(480 * 32); this.arcB = vbuf(4000 * 48); this.lightB = vbuf(2000 * 24); this.part = vbuf(PARTS * 48); this.digB = vbuf(4096 * 32)
    this.partCpu = new Float32Array(PARTS * 12).fill(-1e9); d.queue.writeBuffer(this.part, 0, this.partCpu); this.partAt = 0; this.partLast = 0; this.dirty = []
    this.ub = d.createBuffer({ size: 640, usage: U.UNIFORM | U.COPY_DST }); this.F = new Float32Array(160); TINTS.forEach((t, i) => this.F.set([...t, 1], 100 + i * 4))
    const tex = (f, u = T.TEXTURE_BINDING | T.COPY_DST) => d.createTexture({ size: [512, 512], format: f, usage: u })
    this.h0 = tex('r32float'); this.h1 = tex('r32float'); this.a0 = tex('rgba8unorm'); this.a1 = tex('rgba8unorm'); this.s0 = tex('rgba8unorm'); this.s1 = tex('rgba8unorm')
    this.rep = d.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' }); this.clp = d.createSampler({ magFilter: 'linear', minFilter: 'linear' })
    this.splat = d.createTexture({ size: [256, 256], format: HDR, usage: T.TEXTURE_BINDING | T.RENDER_ATTACHMENT })
    this.bake()
    this.vub = d.createBuffer({ size: 640, usage: U.UNIFORM | U.COPY_DST }); this.F2 = new Float32Array(160)
    const vis = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, tx = (b, s = 'float') => ({ binding: b, visibility: vis, texture: { sampleType: s } })
    this.l0 = d.createBindGroupLayout({ entries: [{ binding: 0, visibility: vis, buffer: {} }, tx(1, 'unfilterable-float'), tx(2, 'unfilterable-float'), tx(3), tx(4), tx(5), tx(6), { binding: 7, visibility: vis, sampler: {} }, { binding: 8, visibility: vis, sampler: {} }, { binding: 9, visibility: vis, texture: { viewDimension: '2d-array' } }, { binding: 10, visibility: vis, sampler: {} }] })
    this.l1 = d.createBindGroupLayout({ entries: [tx(0), tx(1, 'depth'), { binding: 2, visibility: vis, sampler: { type: 'comparison' } }] })
    const world = (ub) => d.createBindGroup({ layout: this.l0, entries: [{ buffer: ub }, ...[this.h0, this.h1, this.a0, this.a1, this.s0, this.s1].map((t) => t.createView()), this.rep, this.clp, this.detail.createView({ dimension: '2d-array' }), this.ani].map((resource, binding) => ({ binding, resource })) })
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
  setQuality(q) { this.q = { ...(typeof q === 'string' ? QUALITY[q] : q) }; this.shadows(); this.pipelines(); this.w = 0; this.resize() }
  /** Grow the sixteen tiling surface maps, then shrink each into its mip chain. */
  bake() {
    const d = this.dev, N = 512, L = 16, M = 10, format = 'rgba8unorm'; this.detail = d.createTexture({ size: [N, N, L], format, mipLevelCount: M, usage: T.TEXTURE_BINDING | T.RENDER_ATTACHMENT })
    this.ani = d.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', maxAnisotropy: 8 })
    const m = this.mod('bake'), mk = (entryPoint) => d.createRenderPipeline({ layout: 'auto', vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint, targets: [{ format }] } }), grow = mk('fs'), shrink = mk('shrink')
    const e = d.createCommandEncoder(), view = (l, k) => this.detail.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1, baseMipLevel: k, mipLevelCount: 1 })
    for (let l = 0; l < L; l++) for (let k = 0; k < M; k++) { const p = e.beginRenderPass({ colorAttachments: [{ view: view(l, k), loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(k ? shrink : grow); if (k) p.setBindGroup(0, d.createBindGroup({ layout: shrink.getBindGroupLayout(0), entries: [{ binding: 0, resource: view(l, k - 1) }, { binding: 1, resource: this.clp }] })); p.draw(3, 1, 0, l); p.end() }
    d.queue.submit([e.finish()])
  }
  shadows() {
    if (this.shadow?.width === this.q.map) return; const d = this.dev; this.shadow?.destroy(); this.shadow = d.createTexture({ size: [this.q.map, this.q.map], format: 'depth32float', usage: T.TEXTURE_BINDING | T.RENDER_ATTACHMENT })
    this.b1 = d.createBindGroup({ layout: this.l1, entries: [{ binding: 0, resource: this.splat.createView() }, { binding: 1, resource: this.shadow.createView() }, { binding: 2, resource: this.cmp ??= d.createSampler({ compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' }) }] })
  }
  mod(...n) { return this.dev.createShaderModule({ code: n.map((x) => this.src[x]).join('\n'), label: n.at(-1) }) }
  pipelines() {
    const d = this.dev, ms = { count: this.q.msaa }, L = d.createPipelineLayout({ bindGroupLayouts: [this.l0, this.l1] }), L0 = d.createPipelineLayout({ bindGroupLayouts: [this.l0] }), LT = d.createPipelineLayout({ bindGroupLayouts: [this.l0, this.l1, this.l2] })
    const ds = (w = true, c = 'less', x = {}) => ({ format: 'depth32float', depthWriteEnabled: w, depthCompare: c, ...x })
    const pre = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } }, add = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } }
    const v4 = (n, s, at = 0) => ({ arrayStride: s, stepMode: 'instance', attributes: [...Array(n)].map((_, i) => ({ shaderLocation: at + i, offset: i * 16, format: 'float32x4' })) })
    const mk = (m, buffers, { blend, depth = ds(), cull = 'none', topo = 'triangle-list', layout = L, fs = 'fs', many = ms } = {}) => d.createRenderPipeline({ layout, vertex: { module: m, entryPoint: 'vs', buffers }, fragment: { module: m, entryPoint: fs, targets: [{ format: HDR, blend }] }, primitive: { topology: topo, cullMode: cull }, depthStencil: depth, multisample: many })
    const one = { count: 1 }, over = { depth: ds(false), layout: LT, many: one }, deep = (n) => this.mod('common', 'light', 'deep', n)
    const geo = [{ arrayStride: 40, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'snorm8x4' }, { shaderLocation: 2, offset: 16, format: 'unorm16x4' }, { shaderLocation: 3, offset: 24, format: 'float32x4' }] }, v4(3, 48, 4)]
    const mm = this.mod('common', 'light', 'mesh')
    const tm = this.mod('common', 'light', 'terrain'), sm = this.mod('common', 'light', 'sky')
    this.P = {
      terrain: mk(tm, [v4(1, 16)], { cull: 'back' }), mesh: mk(mm, geo), grass: mk(this.mod('common', 'light', 'grass'), []), sky: mk(sm, [], { depth: ds(false, 'less-equal') }),
      water: mk(deep('water'), [], over), decal: mk(deep('decal'), [v4(2, 32)], { ...over, blend: pre }), part: mk(deep('particle'), [v4(3, 48)], { ...over, blend: pre }), arc: mk(deep('arc'), [v4(3, 48)], { ...over, blend: add }),
    }
    if (this.q.mirror) this.PM ??= { mesh: mk(mm, geo, { fs: 'fsPlain', many: one }), terrain: mk(tm, [v4(1, 16)], { fs: 'fsPlain', cull: 'front', many: one }), sky: mk(sm, [], { depth: ds(false, 'less-equal'), many: one }) }
    if (this.P1) return
    this.P1 = {
      shadow: d.createRenderPipeline({ layout: L0, vertex: { module: this.mod('common', 'light', 'mesh'), entryPoint: 'vsShadow', buffers: geo }, primitive: { cullMode: 'none' }, depthStencil: ds(true, 'less', { depthBias: 2, depthBiasSlopeScale: 2 }) }),
      splat: d.createRenderPipeline({ layout: L0, vertex: { module: this.mod('common', 'splat'), entryPoint: 'vs', buffers: [{ arrayStride: 24, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }, { shaderLocation: 1, offset: 16, format: 'float32x2' }] }] }, fragment: { module: this.mod('common', 'splat'), entryPoint: 'fs', targets: [{ format: HDR, blend: add }] } }),
    }
    const am = this.mod('common', 'light', 'air'), LA = d.createPipelineLayout({ bindGroupLayouts: [this.l0, this.l1, this.lAir] }), air = (e, ...f) => d.createRenderPipeline({ layout: LA, vertex: { module: am, entryPoint: 'vs' }, fragment: { module: am, entryPoint: e, targets: f.map((format) => ({ format })) } })
    this.PA = { look: air('look', 'rg16float', HDR), across: air('across', 'rg16float', HDR), along: air('along', 'rg16float', HDR), join: air('join', HDR) }
    { const m = this.mod('flat'); this.PF = d.createRenderPipeline({ layout: 'auto', vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [] }, depthStencil: ds(true, 'always') }) }
    const pm = this.mod('post'), vs = GPUShaderStage.FRAGMENT
    this.pl = d.createBindGroupLayout({ entries: [{ binding: 0, visibility: vs, texture: {} }, { binding: 1, visibility: vs, sampler: {} }, { binding: 2, visibility: vs, texture: {} }, { binding: 3, visibility: vs, buffer: {} }] })
    const post = (e, format, blend) => d.createRenderPipeline({ layout: d.createPipelineLayout({ bindGroupLayouts: [this.pl] }), vertex: { module: pm, entryPoint: 'vs' }, fragment: { module: pm, entryPoint: e, targets: [{ format, blend }] } })
    this.P2 = { first: post('first', HDR), down: post('down', HDR), up: post('upf', HDR, add), comp: post('composite', this.fmt) }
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
  resize() {
    const r = Math.min(devicePixelRatio || 1, 2) * this.q.scale, w = Math.max(2, Math.round(this.canvas.clientWidth * r)), h = Math.max(2, Math.round(this.canvas.clientHeight * r))
    if (w === this.w && h === this.h) return
    this.w = w; this.h = h; this.canvas.width = w; this.canvas.height = h; const d = this.dev; this.old?.forEach((t) => t.destroy())
    const t = (format, sampleCount, usage, s = [w, h]) => d.createTexture({ size: s, format, sampleCount, usage })
    this.hdr = t(HDR, 1, T.RENDER_ATTACHMENT | T.TEXTURE_BINDING); this.dep = t('depth32float', this.q.msaa, T.RENDER_ATTACHMENT | T.TEXTURE_BINDING); this.full = t(HDR, 1, T.RENDER_ATTACHMENT | T.TEXTURE_BINDING); this.dep1 = this.q.msaa > 1 ? t('depth32float', 1, T.RENDER_ATTACHMENT | T.TEXTURE_BINDING) : this.dep; this.ms = this.q.msaa > 1 ? t(HDR, this.q.msaa, T.RENDER_ATTACHMENT) : null
    this.mips = []; for (let i = 1; i < 7; i++) this.mips.push(t(HDR, 1, T.RENDER_ATTACHMENT | T.TEXTURE_BINDING, [Math.max(2, w >> i), Math.max(2, h >> i)]))
    const hs = [Math.max(2, w >> 1), Math.max(2, h >> 1)], RT = T.RENDER_ATTACHMENT | T.TEXTURE_BINDING, pair = () => [t('rg16float', 1, RT, hs), t(HDR, 1, RT, hs)]; this.airA = this.q.air ? pair() : null; this.airB = this.q.air ? pair() : null
    const mr = [Math.max(2, Math.round(w * this.q.mirror)), Math.max(2, Math.round(h * this.q.mirror))]; this.mir = this.q.mirror ? t(HDR, 1, RT, mr) : null; this.mirD = this.q.mirror ? t('depth32float', 1, T.RENDER_ATTACHMENT, mr) : null
    this.old = [...new Set([this.hdr, this.full, this.dep, this.dep1, this.ms, ...(this.airA ?? []), ...(this.airB ?? []), this.mir, this.mirD, ...this.mips])].filter(Boolean)
    const grp = (layout, ...r) => d.createBindGroup({ layout, entries: r.map((resource, binding) => ({ binding, resource })) }), vw = (x) => x.createView(), dv = vw(this.dep1)
    this.gDeep = grp(this.l2, vw(this.hdr), dv, this.mir ? vw(this.mir) : this.clear, this.airA ? vw(this.airA[1]) : this.clear)
    this.gFlat = this.q.msaa > 1 ? grp(this.PF.getBindGroupLayout(0), vw(this.dep)) : null
    this.gLook = grp(this.lAir, dv, this.white, this.clear, this.white); if (this.airA) { this.gAcross = grp(this.lAir, dv, vw(this.airA[0]), vw(this.airA[1]), this.white); this.gAlong = grp(this.lAir, dv, vw(this.airB[0]), vw(this.airB[1]), this.white) }
    this.gJoin = grp(this.lAir, dv, this.airA ? vw(this.airA[0]) : this.white, this.airA ? vw(this.airA[1]) : this.clear, vw(this.hdr))
    const bg = (a, b) => d.createBindGroup({ layout: this.pl, entries: [{ binding: 0, resource: a.createView() }, { binding: 1, resource: this.clp }, { binding: 2, resource: b.createView() }, { binding: 3, resource: { buffer: this.pu } }] })
    const spare = this.dummy ??= t(HDR, 1, T.TEXTURE_BINDING, [1, 1])
    this.dn = [this.full, ...this.mips.slice(0, -1)].map((s) => bg(s, spare)); this.ub2 = this.mips.slice(1).map((s) => bg(s, spare)); this.cb = bg(this.full, this.mips[0])
    d.queue.writeBuffer(this.rb, 0, new Float32Array([w, h, 1 / w, 1 / h]))
  }
  uploadTile(sim, slot) { const q = this.dev.queue, o = [(slot % 16) * 32, (slot >> 4) * 32]; [this.h0, this.a0, this.s0].forEach((texture, i) => q.writeTexture({ texture, origin: o }, sim.u32(sim.tile[i]), { bytesPerRow: 128 }, [32, 32])) }
  uploadFar(sim) { [this.h1, this.a1, this.s1].forEach((texture, i) => this.dev.queue.writeTexture({ texture }, sim.u32(sim.far[i]), { bytesPerRow: 2048 }, [512, 512])) }
  /** Turn burst records from the simulation into particles. */
  spawn(b, clock, share = this.q.share) {
    const P = this.partCpu, start = this.partAt; let n = 0
    for (let i = 0; i < b.length; i += 12) {
      const c = Math.min(400, Math.max(1, Math.round(b[i + 3] * share))), kind = b[i + 4], sp = b[i + 6], up = b[i + 9]
      for (let k = 0; k < c; k++) {
        const o = this.partAt * 12, a = Math.random() * 6.283, y = Math.random() * 1.6 - 0.6, r = Math.sqrt(Math.max(0, 1 - y * y)), v = sp * (0.25 + 0.75 * Math.random())
        P[o] = b[i] + Math.cos(a) * r * 0.2; P[o + 1] = b[i + 1]; P[o + 2] = b[i + 2] + Math.sin(a) * r * 0.2; P[o + 3] = clock
        P[o + 4] = Math.cos(a) * r * v; P[o + 5] = y * v * 0.7 + up * (0.5 + Math.random()); P[o + 6] = Math.sin(a) * r * v; P[o + 7] = b[i + 8] * (0.6 + 0.8 * Math.random())
        P[o + 8] = b[i + 7] * (0.6 + 0.8 * Math.random()); P[o + 9] = kind; P[o + 10] = b[i + 5]; P[o + 11] = Math.random()
        if (++this.partAt === PARTS) this.partAt = 0; n++
      }
    }
    if (!n) return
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
  waterSeen(sim, pl, p, clock) {
    if (clock - (this.wetAt ?? -1) < 0.15 && clock >= this.wetAt) return this.wet; this.wetAt = clock; const a = sim.f32(sim.far[0]), ci = Math.round((p[0] + 2048) / 8), cj = Math.round((p[2] + 2048) / 8)
    for (let j = Math.max(0, cj - 40); j < Math.min(512, cj + 41); j++) for (let i = Math.max(0, ci - 40); i < Math.min(512, ci + 41); i++) { if (a[j * 512 + i] > -0.15) continue; const x = i * 8 - 2048, z = j * 8 - 2048; let s = true; for (let k = 0; k < 5 && s; k++) s = pl[k * 4] * x + pl[k * 4 + 2] * z + pl[k * 4 + 3] > -8; if (s) return (this.wet = true) }
    return (this.wet = false)
  }
  /** view: { eye, at, fov }, env: light and mood, player: [x, y, z] */
  frame(sim, view, env, player, clock, dt) {
    this.resize(); const d = this.dev, q = d.queue, F = this.F, asp = this.w / this.h
    const cam = look(view.eye, view.at), pr = perspective(view.fov, asp, 0.25, FAR), vp = mul(pr, cam.m), pl = planes(vp)
    const S = this.q.shadow, sd = norm(env.sun), sv = look([0, 0, 0].map((_, i) => player[i] + sd[i] * 160), player); const snap = 2 * S / this.q.map; sv.m[12] = Math.round(sv.m[12] / snap) * snap; sv.m[13] = Math.round(sv.m[13] / snap) * snap
    F.set(vp, 0); F.set(invert(vp), 16); F.set(mul(ortho(S, S, 1, 340), sv.m), 32)
    F.set([...view.eye, clock], 48); F.set([...player, env.dread], 52); F.set([...sd, env.night], 56); F.set([...env.sunCol, env.solid ? 2 : 1], 60); F.set([...env.top, 1], 64); F.set([...env.low, 1], 68); F.set([...env.fog, env.fogD], 72); F.set([...env.amb, env.eclipse], 76)
    F.set([...cam.x, asp], 80); F.set([...cam.y, env.hurt], 84); F.set([SPLAT, env.exposure, this.q.grass ? 1 : 0, env.wind], 88); F.set([this.w, this.h, 1 / this.w, 1 / this.h], 92); F.set([...env.sea, this.q.grass || 1], 96)
    const mirror = this.q.mirror && view.eye[1] > 0.3 && this.waterSeen(sim, pl, player, clock)
    F.set([this.q.detail, this.q.taps, mirror ? 1 : 0, 0], 156); q.writeBuffer(this.ub, 0, F)
    if (mirror) { // the same world through a lens under the water
      const M = this.F2; M.set(F); for (let c = 0; c < 4; c++) M[4 + c] = -F[4 + c]; for (let c = 0; c < 4; c++) M[16 + c * 4 + 1] = -F[16 + c * 4 + 1]; M[49] = -F[49]; M[159] = 1; q.writeBuffer(this.vub, 0, M)
    }
    q.writeBuffer(this.pu, 0, new Float32Array([env.exposure, env.bloom ?? 0.11, env.dread, env.hurt, ...env.grade, env.sat, clock, asp, env.eclipse, env.low_hp]))
    const n = sim.draw([...pl, ...view.eye, this.q.lod * (0.9 / view.fov), S, player[0], player[2], this.q.crowd]); q.writeBuffer(this.inst, 0, sim.f32(sim.inst), 0, n * 12)
    const bins = sim.u32(sim.bins).slice(), tl = this.selectTiles(pl, view.eye, player[1]); q.writeBuffer(this.tiles, 0, tl)
    const dec = sim.decals().slice(); q.writeBuffer(this.dec, 0, dec)
    const lights = sim.drain(2).slice(); q.writeBuffer(this.lightB, 0, lights)
    // Arcs live a few frames; beams get a body from their decal.
    const A = []; this.arcs = this.arcs.filter((a) => (a.t += dt) < a.d[9]); for (const a of this.arcs) { const k = 1 - a.t / a.d[9]; A.push(a.d[0], a.d[1], a.d[2], a.d[3], a.d[4], a.d[5], a.d[6], a.d[7], a.d[8], k, a.d[10], 0) }
    let beams = 0; for (let i = 3; i < dec.length; i += 8) beams += dec[i] === 8; const each = Math.min(1, 3.5 / beams)
    for (let i = 0; i < dec.length; i += 8) if (dec[i + 3] === 8) { const L = dec[i + 7], c = Math.cos(dec[i + 6]), s = Math.sin(dec[i + 6]), y = player[1] + 1.3, k = clamp(dec[i + 5] * 12, 0, 1) * clamp((1 - dec[i + 5]) * 12, 0, 1); A.push(dec[i], y, dec[i + 1], dec[i + 2] * 1.5, dec[i] + c * L, y + 0.4, dec[i + 1] + s * L, 1, dec[i + 4], k * each, 0.5, 0) }
    const an = Math.min(A.length / 12, 4000); if (an) q.writeBuffer(this.arcB, 0, new Float32Array(A), 0, an * 12)
    const ts = (a, b) => (this.qs ? { timestampWrites: { querySet: this.qs, beginningOfPassWriteIndex: a, endOfPassWriteIndex: b } } : {})
    const e = d.createCommandEncoder(); let draws = 0, tris = 0
    const meshes = (p, at, coarser = 0) => { p.setVertexBuffer(0, this.vb); p.setVertexBuffer(1, this.inst); p.setIndexBuffer(this.ib, 'uint32'); for (let i = 0; i < 294; i++) { const c = bins[(at + i) * 2 + 1]; if (c) { const t = this.table[coarser ? i - i % 3 + Math.min(2, i % 3 + coarser) : i]; p.drawIndexed(t.count, c, t.first, t.base, bins[(at + i) * 2]); draws++; tris += c * t.count / 3 } } }
    { const p = e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: this.shadow.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' }, ...ts(0, 1) }); p.setPipeline(this.P1.shadow); p.setBindGroup(0, this.b0); meshes(p, 294); p.end() }
    { const p = e.beginRenderPass({ colorAttachments: [{ view: this.splat.createView(), loadOp: 'clear', clearValue: [0, 0, 0, 1], storeOp: 'store' }] }); if (lights.length) { p.setPipeline(this.P1.splat); p.setBindGroup(0, this.b0); p.setVertexBuffer(0, this.lightB); p.draw(6, Math.min(2000, lights.length / 6)) } p.end() }
    if (mirror) {
      const p = e.beginRenderPass({ colorAttachments: [{ view: this.mir.createView(), loadOp: 'clear', clearValue: [0, 0, 0, 1], storeOp: 'store' }], depthStencilAttachment: { view: this.mirD.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' }, ...ts(8, 9) })
      p.setBindGroup(0, this.b0m); p.setBindGroup(1, this.b1); p.setPipeline(this.PM.mesh); meshes(p, 0, 1)
      p.setPipeline(this.PM.terrain); p.setVertexBuffer(0, this.tiles); p.setIndexBuffer(this.tib, 'uint16'); p.drawIndexed(6144, tl.length / 4); tris += tl.length / 4 * 2048; p.setPipeline(this.PM.sky); p.draw(3); p.end()
    }
    {
      const p = e.beginRenderPass({ colorAttachments: [{ view: (this.ms ?? this.hdr).createView(), resolveTarget: this.ms ? this.hdr.createView() : undefined, loadOp: 'clear', clearValue: [0, 0, 0, 1], storeOp: this.ms ? 'discard' : 'store' }], depthStencilAttachment: { view: this.dep.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' }, ...ts(2, 3) })
      p.setBindGroup(0, this.b0); p.setBindGroup(1, this.b1)
      p.setPipeline(this.P.mesh); meshes(p, 0)
      p.setPipeline(this.P.terrain); p.setVertexBuffer(0, this.tiles); p.setIndexBuffer(this.tib, 'uint16'); p.drawIndexed(6144, tl.length / 4); tris += tl.length / 4 * 2048
      if (this.q.grass) { p.setPipeline(this.P.grass); p.draw(27, 190 * 190); tris += 190 * 190 * 9 }
      p.setPipeline(this.P.sky); p.draw(3)
      p.end()
    }
    if (this.gFlat) { const p = e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: this.dep1.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } }); p.setPipeline(this.PF); p.setBindGroup(0, this.gFlat); p.draw(3); p.end() }
    const air = (to, pipe, bg, x = {}) => { const p = e.beginRenderPass({ colorAttachments: to.map((t) => ({ view: t.createView(), loadOp: 'clear', storeOp: 'store' })), ...x }); p.setPipeline(pipe); p.setBindGroup(0, this.b0); p.setBindGroup(1, this.b1); p.setBindGroup(2, bg); p.draw(3); p.end() }
    if (this.airA) { air(this.airA, this.PA.look, this.gLook, ts(10, 11)); air(this.airB, this.PA.across, this.gAcross); air(this.airA, this.PA.along, this.gAlong) }
    air([this.full], this.PA.join, this.gJoin)
    {
      const p = e.beginRenderPass({ colorAttachments: [{ view: this.full.createView(), loadOp: 'load', storeOp: 'store' }], depthStencilAttachment: { view: this.dep1.createView(), depthReadOnly: true }, ...ts(12, 13) })
      p.setBindGroup(0, this.b0); p.setBindGroup(1, this.b1); p.setBindGroup(2, this.gDeep)
      p.setPipeline(this.P.water); p.draw(6)
      if (dec.length) { p.setPipeline(this.P.decal); p.setVertexBuffer(0, this.dec); p.draw(28 * 28 * 6, dec.length / 8) }
      p.setPipeline(this.P.part); p.setVertexBuffer(0, this.part); p.draw(6, PARTS)
      if (an) { p.setPipeline(this.P.arc); p.setVertexBuffer(0, this.arcB); p.draw(84, an) }
      p.end()
    }
    const pass = (view, pipe, bg, load = 'clear', x = {}) => { const p = e.beginRenderPass({ colorAttachments: [{ view, loadOp: load, clearValue: [0, 0, 0, 1], storeOp: 'store' }], ...x }); p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); return p }
    this.mips.forEach((m, i) => pass(m.createView(), i ? this.P2.down : this.P2.first, this.dn[i], 'clear', i ? {} : ts(4, 5)).end())
    for (let i = this.mips.length - 2; i >= 0; i--) pass(this.mips[i].createView(), this.P2.up, this.ub2[i], 'load').end()
    const last = pass(this.ctx.getCurrentTexture().createView(), this.P2.comp, this.cb, 'clear', ts(6, 7))
    const dn = this.layoutNumbers(vp, dt); if (dn) { last.setPipeline(this.P3); last.setBindGroup(0, this.digBG); last.setVertexBuffer(0, this.digB); last.draw(6, dn) }
    last.end()
    const time = this.qs && !this.busy && (this.fc = (this.fc ?? 0) + 1) % 20 === 0; if (time) { e.resolveQuerySet(this.qs, 0, 14, this.qr, 0); e.copyBufferToBuffer(this.qr, 0, this.qb, 0, 128) }
    q.submit([e.finish()])
    if (time) { this.busy = true; this.qb.mapAsync(GPUMapMode.READ).then(() => { const t = new BigUint64Array(this.qb.getMappedRange()), ms = (a, b) => Math.max(0, Number(t[b] - t[a]) / 1e6); this.gpuMs = { shadow: ms(0, 1), mirror: mirror ? ms(8, 9) : 0, main: ms(2, 3), air: this.airA ? ms(10, 11) : 0, clear: ms(12, 13), post: ms(4, 7), total: ms(0, 7) }; this.qb.unmap(); this.busy = false }).catch(() => {}) }
    this.stats = { instances: n, draws, tris, tiles: tl.length / 4, arcs: an, lights: lights.length / 6 }; this.vp = vp
  }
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

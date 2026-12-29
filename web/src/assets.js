// Loads the forged mesh packs into one shared vertex and index buffer.
export const HERO_MESH = 34, PROP_MESH = 59
export async function fetchBytes(url, onBytes = () => {}) {
  const r = await fetch(url); if (!r.ok) throw new Error(`Could not load ${url} (${r.status})`)
  const total = +r.headers.get('content-length') || 0, parts = []; let got = 0
  for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onBytes(value.length, total) }
  const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length } return out
}
export const STRIDE = 20
/** Order matters: the table index is the mesh id the simulation uses. Each row also carries the mesh's box, which its
 *  vertices are measured in, and its reach: how tall it stands and how far it spreads. */
export function packMeshes(files) {
  const packs = files.map((u8) => { const dv = new DataView(u8.buffer, u8.byteOffset), n = dv.getUint32(12, true); return unpack(JSON.parse(new TextDecoder().decode(u8.subarray(20, 20 + n))), u8.subarray(28 + n)) })
  const verts = new Uint8Array(packs.reduce((a, p) => a + p.verts.length, 0)), idx = new Uint8Array((packs.reduce((a, p) => a + p.idx.length, 0) + 3) & ~3), table = [], names = []; let vo = 0, io = 0
  for (const p of packs) {
    verts.set(p.verts, vo); idx.set(p.idx, io)
    for (const m of p.meshes) { const [x, y, z, w, h, d] = m.box; table.push({ base: vo / STRIDE + m.base, first: io / 2 + m.first, count: m.count, box: m.box, tall: y + h, wide: Math.max(-x, x + w, -z, z + d) }); names.push(m.name) }
    vo += p.verts.length; io += p.idx.length
  }
  return { verts, idx, table, names }
}
function unpack(j, bin) {
  const [v, i] = j.bufferViews, part = (b) => bin.subarray(b.byteOffset ?? 0, (b.byteOffset ?? 0) + b.byteLength), old = v.byteStride !== STRIDE
  const meshes = j.meshes.map((m) => { const p = m.primitives[0], a = j.accessors[p.attributes.POSITION], b = j.accessors[p.indices]; return { name: m.name, base: a.byteOffset / v.byteStride, n: a.count, first: b.byteOffset / (old ? 4 : 2), count: b.count, box: m.extras?.box } })
  return old ? squeeze(part(v), part(i), meshes) : { verts: part(v), idx: part(i), meshes }
}
/** Packs forged before vertices shrank hold 40 bytes each. Same rounding as forge/glb.blood, done on arrival. */
function squeeze(v, i, meshes) {
  const n = v.length / 40, src = new DataView(v.buffer, v.byteOffset, v.byteLength), out = new DataView(new ArrayBuffer(n * STRIDE)), ix = new DataView(i.buffer, i.byteOffset, i.byteLength), idx = new Uint16Array(i.length / 4), f = (k, o) => src.getFloat32(k * 40 + o, true)
  for (let k = 0; k < idx.length; k++) idx[k] = ix.getUint32(k * 4, true)
  for (const m of meshes) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let k = m.base; k < m.base + m.n; k++) for (let c = 0; c < 3; c++) for (const x of [f(k, c * 4), f(k, 28 + c * 4)]) { lo[c] = Math.min(lo[c], x); hi[c] = Math.max(hi[c], x) }
    const size = hi.map((h, c) => Math.max(h - lo[c], 1e-4)), unit = (x, c, top) => Math.round(Math.min(1, Math.max(0, (x - lo[c]) / size[c])) * top); m.box = [...lo, ...size]
    for (let k = m.base; k < m.base + m.n; k++) {
      const o = k * STRIDE; for (let c = 0; c < 3; c++) out.setUint16(o + c * 2, unit(f(k, c * 4), c, 65535), true); out.setUint16(o + 6, Math.round(f(k, 24)) << 4 | src.getUint8(k * 40 + 15), true)
      const [e, g] = fold(...[12, 13, 14].map((b) => src.getInt8(k * 40 + b))); out.setInt16(o + 8, Math.round(e * 32767), true); out.setInt16(o + 10, Math.round(g * 32767), true)
      for (let c = 0; c < 4; c++) out.setUint8(o + 12 + c, Math.round(Math.sqrt(src.getUint16(k * 40 + 16 + c * 2, true) / 65535) * 255)); out.setUint32(o + 16, unit(f(k, 28), 0, 1023) | unit(f(k, 32), 1, 1023) << 10 | unit(f(k, 36), 2, 1023) << 20, true)
    }
  }
  return { verts: new Uint8Array(out.buffer), idx: new Uint8Array(idx.buffer), meshes }
}
/** A direction as a point on an unfolded octahedron. */
function fold(x, y, z) { const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l; return z >= 0 ? [x, y] : [(1 - Math.abs(y)) * (x >= 0 ? 1 : -1), (1 - Math.abs(x)) * (y >= 0 ? 1 : -1)] }

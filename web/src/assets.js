// Loads the forged mesh packs into one shared vertex and index buffer.
export const HERO_MESH = 34, PROP_MESH = 59
export async function fetchBytes(url, onBytes = () => {}) {
  const r = await fetch(url); if (!r.ok) throw new Error(`Could not load ${url} (${r.status})`)
  const total = +r.headers.get('content-length') || 0, parts = []; let got = 0
  for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onBytes(value.length, total) }
  const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length } return out
}
/** Order matters: the table index is the mesh id the simulation uses. */
export function packMeshes(files) {
  const packs = files.map((u8) => { const dv = new DataView(u8.buffer, u8.byteOffset), n = dv.getUint32(12, true); return { j: JSON.parse(new TextDecoder().decode(u8.subarray(20, 20 + n))), bin: u8.subarray(28 + n) } })
  const vb = packs.reduce((a, p) => a + p.j.bufferViews[0].byteLength, 0), ib = packs.reduce((a, p) => a + p.j.bufferViews[1].byteLength, 0)
  const verts = new Uint8Array(vb), idx = new Uint8Array(ib), table = [], names = []; let vo = 0, io = 0
  for (const { j, bin } of packs) {
    const [v, i] = j.bufferViews
    verts.set(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength), vo); idx.set(bin.subarray(i.byteOffset, i.byteOffset + i.byteLength), io)
    for (const m of j.meshes) { const p = m.primitives[0], a = j.accessors[p.attributes.POSITION], b = j.accessors[p.indices]; table.push({ base: (vo + a.byteOffset) / 40, first: (io + b.byteOffset) / 4, count: b.count, box: a.min && [...a.min, ...a.max] }); names.push(m.name) }
    vo += v.byteLength; io += i.byteLength
  }
  return { verts, idx, table, names }
}

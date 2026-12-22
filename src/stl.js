/**
 * Binary STL of several meshes. A mesh is either a flat list of coordinates
 * (9 numbers per triangle) or { vertices (xyz…), triangles (abc…) }.
 */
export function writeSTL(head, meshes) {
  const parts = meshes.map((m) => {
    if (!m.triangles) return { count: m.length / 9, at: (t, c) => 9 * t + 3 * c, v: m };
    return { count: m.triangles.length / 3, at: (t, c) => 3 * m.triangles[3 * t + c], v: m.vertices };
  });
  const n = parts.reduce((a, p) => a + p.count, 0);
  const buf = new ArrayBuffer(84 + 50 * n);
  const dv = new DataView(buf);
  for (let i = 0; i < 80; i++) dv.setUint8(i, i < head.length ? head.charCodeAt(i) & 0x7f : 32);
  dv.setUint32(80, n, true);
  let o = 84;
  const put = (x) => { dv.setFloat32(o, x, true); o += 4; };
  for (const { count, at, v } of parts) {
    for (let t = 0; t < count; t++) {
      const a = at(t, 0), b = at(t, 1), c = at(t, 2);
      const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2];
      const wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const l = Math.hypot(nx, ny, nz) || 1;
      put(nx / l); put(ny / l); put(nz / l);
      for (const i of [a, b, c]) { put(v[i]); put(v[i + 1]); put(v[i + 2]); }
      dv.setUint16(o, 0, true);
      o += 2;
    }
  }
  return buf;
}

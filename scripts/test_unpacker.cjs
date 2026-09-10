const fs = require('fs');

const data = JSON.parse(fs.readFileSync('scripts/phoenix_geometry.json', 'utf-8'));

function b64ToUint8Array(b64) {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const bin = atob(b64), len = bin.length, u8 = new Uint8Array(len);
  for (let i = 0; i < len; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}

const u16 = (u8, off) => u8[off] | (u8[off + 1] << 8);

function unpackMesh(data, paintRgb, wheelTier = 0) {
  const vU8 = b64ToUint8Array(data.body_verts_b64);
  const tU8 = b64ToUint8Array(data.body_tris_b64);
  const [minX, maxX, minY, maxY, minZ, maxZ] = data.body_bounds;
  const spanX = maxX - minX, spanY = maxY - minY, spanZ = maxZ - minZ;
  const vcount = data.body_vcount, tcount = data.body_tcount;

  const vx = new Float32Array(vcount);
  const vy = new Float32Array(vcount);
  const vz = new Float32Array(vcount);
  for (let i = 0; i < vcount; i++) {
    const off = i * 6;
    vx[i] = minX + (u16(vU8, off) / 65535) * spanX;
    vy[i] = minY + (u16(vU8, off + 2) / 65535) * spanY;
    vz[i] = minZ + (u16(vU8, off + 4) / 65535) * spanZ;
  }

  const PALETTE = [
    paintRgb,                 // 0: PAINT
    [0.11, 0.20, 0.24],       // 1: GLASS
    [0.76, 0.80, 0.82],       // 2: CHROME
    [0.98, 0.95, 0.82],       // 3: HEADLIGHTS
    [0.78, 0.14, 0.12],       // 4: TAILLIGHTS
    [0.88, 0.52, 0.08],       // 5: BLINKERS
    [0.15, 0.17, 0.20],       // 6: INTERIOR
    [0.09, 0.11, 0.13]        // 7: DARK
  ];

  const body = [];
  for (let i = 0; i < tcount; i++) {
    const off = i * 7;
    const i0 = u16(tU8, off);
    const i1 = u16(tU8, off + 2);
    const i2 = u16(tU8, off + 4);
    const cid = tU8[off + 6];

    const p0x = vx[i0], p0y = vy[i0], p0z = vz[i0];
    const p1x = vx[i1], p1y = vy[i1], p1z = vz[i1];
    const p2x = vx[i2], p2y = vy[i2], p2z = vz[i2];

    const ux = p1x - p0x, uy = p1y - p0y, uz = p1z - p0z;
    const vx_ = p2x - p0x, vy_ = p2y - p0y, vz_ = p2z - p0z;
    let nx = uy * vz_ - uz * vy_;
    let ny = uz * vx_ - ux * vz_;
    let nz = ux * vy_ - uy * vx_;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    const c = PALETTE[cid] || [0.5, 0.5, 0.5];
    body.push(
      p0x, p0y, p0z, nx, ny, nz, c[0], c[1], c[2],
      p1x, p1y, p1z, nx, ny, nz, c[0], c[1], c[2],
      p2x, p2y, p2z, nx, ny, nz, c[0], c[1], c[2]
    );
  }

  // Wheel
  const wvU8 = b64ToUint8Array(data.wheel_verts_b64);
  const wtU8 = b64ToUint8Array(data.wheel_tris_b64);
  const [wminX, wmaxX, wminY, wmaxY, wminZ, wmaxZ] = data.wheel_bounds;
  const wspanX = wmaxX - wminX, wspanY = wmaxY - wminY, wspanZ = wmaxZ - wminZ;
  const wvcount = data.wheel_vcount, wtcount = data.wheel_tcount;

  const wvx = new Float32Array(wvcount);
  const wvy = new Float32Array(wvcount);
  const wvz = new Float32Array(wvcount);
  for (let i = 0; i < wvcount; i++) {
    const off = i * 6;
    wvx[i] = wminX + (u16(wvU8, off) / 65535) * wspanX;
    wvy[i] = wminY + (u16(wvU8, off + 2) / 65535) * wspanY;
    wvz[i] = wminZ + (u16(wvU8, off + 4) / 65535) * wspanZ;
  }

  const rimColor = wheelTier === 2 ? [0.83, 0.69, 0.22] : wheelTier === 3 ? [0.12, 0.14, 0.16] : [0.72, 0.78, 0.81];
  const tireColor = [0.10, 0.12, 0.14];

  const wheel = [];
  for (let i = 0; i < wtcount; i++) {
    const off = i * 7;
    const i0 = u16(wtU8, off);
    const i1 = u16(wtU8, off + 2);
    const i2 = u16(wtU8, off + 4);
    const isRim = wtU8[off + 6] === 1;

    const p0x = wvx[i0], p0y = wvy[i0], p0z = wvz[i0];
    const p1x = wvx[i1], p1y = wvy[i1], p1z = wvz[i1];
    const p2x = wvx[i2], p2y = wvy[i2], p2z = wvz[i2];

    const ux = p1x - p0x, uy = p1y - p0y, uz = p1z - p0z;
    const vx_ = p2x - p0x, vy_ = p2y - p0y, vz_ = p2z - p0z;
    let nx = uy * vz_ - uz * vy_;
    let ny = uz * vx_ - ux * vz_;
    let nz = ux * vy_ - uy * vx_;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    const c = isRim ? rimColor : tireColor;
    wheel.push(
      p0x, p0y, p0z, nx, ny, nz, c[0], c[1], c[2],
      p1x, p1y, p1z, nx, ny, nz, c[0], c[1], c[2],
      p2x, p2y, p2z, nx, ny, nz, c[0], c[1], c[2]
    );
  }

  return { body, wheel };
}

const res = unpackMesh(data, [0.94, 0.47, 0.28], 0);
console.log(`Unpack successful! Body length: ${res.body.length}, Wheel length: ${res.wheel.length}`);
console.log(`Body triangles: ${res.body.length / 27}, Wheel triangles: ${res.wheel.length / 27}`);

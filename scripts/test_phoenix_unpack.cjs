const fs = require('fs');
const assert = require('assert');

const data = JSON.parse(fs.readFileSync('./scripts/phoenix_direct_packed.json', 'utf8'));
console.log('Body bounds:', data.body_bounds);
console.log('Wheel bounds:', data.wheel_bounds);
console.log('Body vcount:', data.body_vcount, 'tcount:', data.body_tcount);
console.log('Wheel vcount:', data.wheel_vcount, 'tcount:', data.wheel_tcount);

// Test unpacking
function b64ToU8(b64){
  return new Uint8Array(Buffer.from(b64, 'base64'));
}
const rdU16 = (u8, off) => u8[off] | (u8[off+1] << 8);

const [minX, maxX, minY, maxY, minZ, maxZ] = data.body_bounds;
const sx = maxX - minX, sy = maxY - minY, sz = maxZ - minZ;
const vU8 = b64ToU8(data.body_verts);
const vx = new Float32Array(data.body_vcount);
const vy = new Float32Array(data.body_vcount);
const vz = new Float32Array(data.body_vcount);

for (let i = 0; i < data.body_vcount; i++) {
  const off = i * 6;
  vx[i] = minX + (rdU16(vU8, off) / 65535) * sx;
  vy[i] = minY + (rdU16(vU8, off+2) / 65535) * sy;
  vz[i] = minZ + (rdU16(vU8, off+4) / 65535) * sz;
}

console.log('Sample body vertex 0:', [vx[0], vy[0], vz[0]]);

// Accumulate smooth vertex normals
const vnx = new Float32Array(data.body_vcount);
const vny = new Float32Array(data.body_vcount);
const vnz = new Float32Array(data.body_vcount);

const tU8 = b64ToU8(data.body_tris);
const cidCounts = {};

for (let i = 0; i < data.body_tcount; i++) {
  const off = i * 7;
  const i0 = rdU16(tU8, off), i1 = rdU16(tU8, off+2), i2 = rdU16(tU8, off+4), cid = tU8[off+6];
  cidCounts[cid] = (cidCounts[cid] || 0) + 1;
  const u = [vx[i1] - vx[i0], vy[i1] - vy[i0], vz[i1] - vz[i0]];
  const v = [vx[i2] - vx[i0], vy[i2] - vy[i0], vz[i2] - vz[i0]];
  const nx = u[1] * v[2] - u[2] * v[1];
  const ny = u[2] * v[0] - u[0] * v[2];
  const nz = u[0] * v[1] - u[1] * v[0];
  vnx[i0] += nx; vny[i0] += ny; vnz[i0] += nz;
  vnx[i1] += nx; vny[i1] += ny; vnz[i1] += nz;
  vnx[i2] += nx; vny[i2] += ny; vnz[i2] += nz;
}

for (let i = 0; i < data.body_vcount; i++) {
  const l = Math.hypot(vnx[i], vny[i], vnz[i]) || 1;
  vnx[i] /= l; vny[i] /= l; vnz[i] /= l;
}

console.log('Triangle counts per material ID:', cidCounts);
console.log('Sample smooth vertex normal 0:', [vnx[0], vny[0], vnz[0]]);
console.log('Body length in KIYI coords: Front (minZ) =', minZ, 'Rear (maxZ) =', maxZ);
console.log('Body width in KIYI coords: Left (minX) =', minX, 'Right (maxX) =', maxX);
console.log('Body height in KIYI coords: Bottom (minY) =', minY, 'Roof (maxY) =', maxY);

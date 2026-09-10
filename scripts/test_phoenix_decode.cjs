const fs = require('fs');

const data = JSON.parse(fs.readFileSync('scripts/phoenix_geometry.json', 'utf-8'));

function decodePacked(b64Verts, b64Tris, bounds, vcount, tcount, colorResolver) {
  const vBuf = Buffer.from(b64Verts, 'base64');
  const tBuf = Buffer.from(b64Tris, 'base64');
  
  const [minX, maxX, minY, maxY, minZ, maxZ] = bounds;
  const spanX = maxX - minX, spanY = maxY - minY, spanZ = maxZ - minZ;
  
  // Unpack vertices
  const vx = new Float32Array(vcount);
  const vy = new Float32Array(vcount);
  const vz = new Float32Array(vcount);
  for (let i = 0; i < vcount; i++) {
    const qx = vBuf.readUInt16LE(i * 6);
    const qy = vBuf.readUInt16LE(i * 6 + 2);
    const qz = vBuf.readUInt16LE(i * 6 + 4);
    vx[i] = minX + (qx / 65535) * spanX;
    vy[i] = minY + (qy / 65535) * spanY;
    vz[i] = minZ + (qz / 65535) * spanZ;
  }
  
  // Unpack triangles into flat 9-float layout
  const out = [];
  for (let i = 0; i < tcount; i++) {
    const off = i * 7;
    const i0 = tBuf.readUInt16LE(off);
    const i1 = tBuf.readUInt16LE(off + 2);
    const i2 = tBuf.readUInt16LE(off + 4);
    const cid = tBuf.readUInt8(off + 6);
    
    const p0 = [vx[i0], vy[i0], vz[i0]];
    const p1 = [vx[i1], vy[i1], vz[i1]];
    const p2 = [vx[i2], vy[i2], vz[i2]];
    
    // Normal calculation
    const u = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
    const v = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
    let nx = u[1] * v[2] - u[2] * v[1];
    let ny = u[2] * v[0] - u[0] * v[2];
    let nz = u[0] * v[1] - u[1] * v[0];
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    
    const col = colorResolver(cid);
    
    out.push(
      p0[0], p0[1], p0[2], nx, ny, nz, col[0], col[1], col[2],
      p1[0], p1[1], p1[2], nx, ny, nz, col[0], col[1], col[2],
      p2[0], p2[1], p2[2], nx, ny, nz, col[0], col[1], col[2]
    );
  }
  return new Float32Array(out);
}

const PALETTE = [
  [0.94, 0.47, 0.28], // 0: PAINT (Orange)
  [0.12, 0.22, 0.26], // 1: GLASS
  [0.75, 0.80, 0.82], // 2: CHROME
  [0.98, 0.95, 0.82], // 3: HEADLIGHTS
  [0.78, 0.14, 0.12], // 4: TAILLIGHTS
  [0.88, 0.52, 0.08], // 5: BLINKERS
  [0.15, 0.17, 0.20], // 6: INTERIOR
  [0.09, 0.11, 0.13]  // 7: DARK
];

const t0 = Date.now();
const bodyMesh = decodePacked(
  data.body_verts_b64, data.body_tris_b64,
  data.body_bounds, data.body_vcount, data.body_tcount,
  cid => PALETTE[cid] || [0.5, 0.5, 0.5]
);
const dt = Date.now() - t0;

console.log(`Body decoded in ${dt} ms! Total floats: ${bodyMesh.length}, Vertices: ${bodyMesh.length / 9}, Triangles: ${bodyMesh.length / 27}`);

const wheelMesh = decodePacked(
  data.wheel_verts_b64, data.wheel_tris_b64,
  data.wheel_bounds, data.wheel_vcount, data.wheel_tcount,
  part => part === 1 ? [0.75, 0.80, 0.82] : [0.12, 0.14, 0.16]
);
console.log(`Wheel decoded! Total floats: ${wheelMesh.length}, Vertices: ${wheelMesh.length / 9}, Triangles: ${wheelMesh.length / 27}`);

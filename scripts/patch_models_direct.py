import json, re, os

# Read packed json
with open('./scripts/phoenix_direct_packed.json', 'r') as f:
    phx = json.load(f)

# Read models.js
with open('./models.js', 'r', encoding='utf-8') as f:
    code = f.read()

# Generate new PHOENIX_455 object literal
phx_code = f"""// Authenticated 1971 Phoenix 455 (Trans Am Muscle) Direct Asset
const PHOENIX_455 = {{
  body_bounds: {json.dumps(phx['body_bounds'])},
  body_vcount: {phx['body_vcount']},
  body_tcount: {phx['body_tcount']},
  body_verts: "{phx['body_verts']}",
  body_tris: "{phx['body_tris']}",
  wheel_bounds: {json.dumps(phx['wheel_bounds'])},
  wheel_vcount: {phx['wheel_vcount']},
  wheel_tcount: {phx['wheel_tcount']},
  wheel_verts: "{phx['wheel_verts']}",
  wheel_tris: "{phx['wheel_tris']}"
}};

function b64ToU8(b64){{
  if(typeof Buffer!=='undefined'&&Buffer.from){{
    return new Uint8Array(Buffer.from(b64,'base64'));
  }}
  const bin=atob(b64),len=bin.length,u8=new Uint8Array(len);
  for(let i=0;i<len;i++)u8[i]=bin.charCodeAt(i);
  return u8;
}}
const rdU16=(u8,off)=>u8[off]|(u8[off+1]<<8);

let PHOENIX_CACHE=null;
function getPhoenixGeometry(){{
  if(PHOENIX_CACHE)return PHOENIX_CACHE;
  const P=PHOENIX_455;
  const vU8=b64ToU8(P.body_verts),tU8=b64ToU8(P.body_tris);
  const [minX,maxX,minY,maxY,minZ,maxZ]=P.body_bounds;
  const sx=maxX-minX,sy=maxY-minY,sz=maxZ-minZ;
  const vc=P.body_vcount,tc=P.body_tcount;
  const vx=new Float32Array(vc),vy=new Float32Array(vc),vz=new Float32Array(vc);
  for(let i=0;i<vc;i++){{
    const off=i*6;
    vx[i]=minX+(rdU16(vU8,off)/65535)*sx;
    vy[i]=minY+(rdU16(vU8,off+2)/65535)*sy;
    vz[i]=minZ+(rdU16(vU8,off+4)/65535)*sz;
  }}
  // Compute smooth vertex normals
  const vnx=new Float32Array(vc),vny=new Float32Array(vc),vnz=new Float32Array(vc);
  for(let i=0;i<tc;i++){{
    const off=i*7;
    const i0=rdU16(tU8,off),i1=rdU16(tU8,off+2),i2=rdU16(tU8,off+4);
    const u=[vx[i1]-vx[i0],vy[i1]-vy[i0],vz[i1]-vz[i0]],v=[vx[i2]-vx[i0],vy[i2]-vy[i0],vz[i2]-vz[i0]];
    const nx=u[1]*v[2]-u[2]*v[1],ny=u[2]*v[0]-u[0]*v[2],nz=u[0]*v[1]-u[1]*v[0];
    vnx[i0]+=nx;vny[i0]+=ny;vnz[i0]+=nz;
    vnx[i1]+=nx;vny[i1]+=ny;vnz[i1]+=nz;
    vnx[i2]+=nx;vny[i2]+=ny;vnz[i2]+=nz;
  }}
  for(let i=0;i<vc;i++){{
    const l=Math.hypot(vnx[i],vny[i],vnz[i])||1;
    vnx[i]/=l;vny[i]/=l;vnz[i]/=l;
  }}
  const tris=[];
  for(let i=0;i<tc;i++){{
    const off=i*7;
    const i0=rdU16(tU8,off),i1=rdU16(tU8,off+2),i2=rdU16(tU8,off+4),cid=tU8[off+6];
    tris.push([
      [vx[i0],vy[i0],vz[i0]], [vnx[i0],vny[i0],vnz[i0]],
      [vx[i1],vy[i1],vz[i1]], [vnx[i1],vny[i1],vnz[i1]],
      [vx[i2],vy[i2],vz[i2]], [vnx[i2],vny[i2],vnz[i2]],
      cid
    ]);
  }}
  // Wheel
  const wvU8=b64ToU8(P.wheel_verts),wtU8=b64ToU8(P.wheel_tris);
  const [wminX,wmaxX,wminY,wmaxY,wminZ,wmaxZ]=P.wheel_bounds;
  const wsx=wmaxX-wminX,wsy=wmaxY-wminY,wsz=wmaxZ-wminZ;
  const wvc=P.wheel_vcount,wtc=P.wheel_tcount;
  const wvx=new Float32Array(wvc),wvy=new Float32Array(wvc),wvz=new Float32Array(wvc);
  for(let i=0;i<wvc;i++){{
    const off=i*6;
    wvx[i]=wminX+(rdU16(wvU8,off)/65535)*wsx;
    wvy[i]=wminY+(rdU16(wvU8,off+2)/65535)*wsy;
    wvz[i]=wminZ+(rdU16(wvU8,off+4)/65535)*wsz;
  }}
  const wvnx=new Float32Array(wvc),wvny=new Float32Array(wvc),wvnz=new Float32Array(wvc);
  for(let i=0;i<wtc;i++){{
    const off=i*7;
    const i0=rdU16(wtU8,off),i1=rdU16(wtU8,off+2),i2=rdU16(wtU8,off+4);
    const u=[wvx[i1]-wvx[i0],wvy[i1]-wvy[i0],wvz[i1]-wvz[i0]],v=[wvx[i2]-wvx[i0],wvy[i2]-wvy[i0],wvz[i2]-wvz[i0]];
    const nx=u[1]*v[2]-u[2]*v[1],ny=u[2]*v[0]-u[0]*v[2],nz=u[0]*v[1]-u[1]*v[0];
    wvnx[i0]+=nx;wvny[i0]+=ny;wvnz[i0]+=nz;
    wvnx[i1]+=nx;wvny[i1]+=ny;wvnz[i1]+=nz;
    wvnx[i2]+=nx;wvny[i2]+=ny;wvnz[i2]+=nz;
  }}
  for(let i=0;i<wvc;i++){{
    const l=Math.hypot(wvnx[i],wvny[i],wvnz[i])||1;
    wvnx[i]/=l;wvny[i]/=l;wvnz[i]/=l;
  }}
  const wtris=[];
  for(let i=0;i<wtc;i++){{
    const off=i*7;
    const i0=rdU16(wtU8,off),i1=rdU16(wtU8,off+2),i2=rdU16(wtU8,off+4),pid=wtU8[off+6];
    wtris.push([
      [wvx[i0],wvy[i0],wvz[i0]], [wvnx[i0],wvny[i0],wvnz[i0]],
      [wvx[i1],wvy[i1],wvz[i1]], [wvnx[i1],wvny[i1],wvnz[i1]],
      [wvx[i2],wvy[i2],wvz[i2]], [wvnx[i2],wvny[i2],wvnz[i2]],
      pid
    ]);
  }}
  PHOENIX_CACHE={{tris,wtris}};
  return PHOENIX_CACHE;
}}

function createPhoenix455(paint,wheelTier=0){{
  const geo=getPhoenixGeometry();
  const pc=col(paint);
  const PALETTE=[
    pc,                  // 0: PAINT (Body, Hood, Trunk)
    [0.08,0.14,0.18],    // 1: GLASS (deep tinted transparent glass)
    [0.92,0.94,0.96],    // 2: CHROME (bumpers, badges, window trim)
    [0.98,0.95,0.85],    // 3: HEADLIGHTS (warm glowing beam)
    [0.85,0.12,0.10],    // 4: TAILLIGHTS (crimson red lenses)
    [0.95,0.55,0.05],    // 5: BLINKERS (amber marker lights)
    [0.13,0.14,0.16],    // 6: INTERIOR (dark leather cockpit)
    [0.95,0.95,0.95],    // 7: REVERSE (white reverse lights)
    [0.15,0.16,0.18],    // 8: UNDERCARRIAGE (chassis steel)
    [0.90,0.88,0.78]     // 9: PLATES (vintage license plate)
  ];
  const body=[];
  for(const [p0,n0,p1,n1,p2,n2,cid] of geo.tris){{
    const c=PALETTE[cid]||pc;
    body.push(...p0,...n0,...c,...p1,...n1,...c,...p2,...n2,...c);
  }}
  const spokeColor=wheelTier===2?[0.82,0.68,0.22]:wheelTier===3?[0.10,0.11,0.13]:[0.18,0.20,0.22];
  const lipColor=[0.90,0.93,0.96];
  const tireColor=[0.11,0.12,0.14];
  const caliperColor=[0.72,0.74,0.76];
  const wheel=[];
  for(const [p0,n0,p1,n1,p2,n2,pid] of geo.wtris){{
    const c=pid===0?tireColor:pid===1?spokeColor:pid===2?caliperColor:lipColor;
    wheel.push(...p0,...n0,...c,...p1,...n1,...c,...p2,...n2,...c);
  }}
  return {{body,wheel}};
}}
"""

# Replace in models.js from "// Authenticated 1971 Phoenix 455" up to "function create(spec,paint,upgrades=null)"
idx_start = code.find("// Authenticated 1971 Phoenix 455")
idx_end = code.find("function create(spec,paint,upgrades=null)")

if idx_start == -1 or idx_end == -1:
    print("ERROR: could not find insertion bounds in models.js!")
    sys.exit(1)

new_code = code[:idx_start] + phx_code + "\n" + code[idx_end:]

# Update SPECS[0] if needed
new_code = new_code.replace(
    "const SPECS=[{length:4.82,width:1.02,roof:1.33,radius:.35,track:1.76,front:-1.35,rear:1.34}",
    "const SPECS=[{length:4.82,width:1.02,roof:1.33,radius:.326,track:1.80,front:-1.50,rear:1.24}"
)

with open('./models.js', 'w', encoding='utf-8') as f:
    f.write(new_code)

print('models.js successfully updated with direct Phoenix 455 asset! Size:', len(new_code), 'bytes')

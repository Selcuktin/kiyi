import json

with open('scripts/phoenix_geometry.json', 'r', encoding='utf-8') as f:
    geo = json.load(f)

# Create the JS snippet for PHOENIX_455_DATA
phoenix_js = f"""// Authenticated 1971 Phoenix 455 (Trans Am Muscle) Packed 3D Asset
const PHOENIX_455 = {{
  body_bounds: {json.dumps(geo['body_bounds'])},
  body_vcount: {geo['body_vcount']},
  body_tcount: {geo['body_tcount']},
  body_verts: "{geo['body_verts_b64']}",
  body_tris: "{geo['body_tris_b64']}",
  wheel_bounds: {json.dumps(geo['wheel_bounds'])},
  wheel_vcount: {geo['wheel_vcount']},
  wheel_tcount: {geo['wheel_tcount']},
  wheel_verts: "{geo['wheel_verts_b64']}",
  wheel_tris: "{geo['wheel_tris_b64']}"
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
  const tris=[];
  for(let i=0;i<tc;i++){{
    const off=i*7;
    const i0=rdU16(tU8,off),i1=rdU16(tU8,off+2),i2=rdU16(tU8,off+4),cid=tU8[off+6];
    const p0=[vx[i0],vy[i0],vz[i0]],p1=[vx[i1],vy[i1],vz[i1]],p2=[vx[i2],vy[i2],vz[i2]];
    const u=[p1[0]-p0[0],p1[1]-p0[1],p1[2]-p0[2]],v=[p2[0]-p0[0],p2[1]-p0[1],p2[2]-p0[2]];
    let nx=u[1]*v[2]-u[2]*v[1],ny=u[2]*v[0]-u[0]*v[2],nz=u[0]*v[1]-u[1]*v[0];
    const l=Math.hypot(nx,ny,nz)||1;
    tris.push([p0,p1,p2,[nx/l,ny/l,nz/l],cid]);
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
  const wtris=[];
  for(let i=0;i<wtc;i++){{
    const off=i*7;
    const i0=rdU16(wtU8,off),i1=rdU16(wtU8,off+2),i2=rdU16(wtU8,off+4),isRim=wtU8[off+6]===1;
    const p0=[wvx[i0],wvy[i0],wvz[i0]],p1=[wvx[i1],wvy[i1],wvz[i1]],p2=[wvx[i2],wvy[i2],wvz[i2]];
    const u=[p1[0]-p0[0],p1[1]-p0[1],p1[2]-p0[2]],v=[p2[0]-p0[0],p2[1]-p0[1],p2[2]-p0[2]];
    let nx=u[1]*v[2]-u[2]*v[1],ny=u[2]*v[0]-u[0]*v[2],nz=u[0]*v[1]-u[1]*v[0];
    const l=Math.hypot(nx,ny,nz)||1;
    wtris.push([p0,p1,p2,[nx/l,ny/l,nz/l],isRim]);
  }}
  PHOENIX_CACHE={{tris,wtris}};
  return PHOENIX_CACHE;
}}

function createPhoenix455(paint,wheelTier=0){{
  const geo=getPhoenixGeometry();
  const pc=col(paint);
  const PALETTE=[
    pc,                  // 0: PAINT
    [0.11,0.20,0.24],    // 1: GLASS
    [0.76,0.80,0.82],    // 2: CHROME
    [0.98,0.95,0.82],    // 3: HEADLIGHTS
    [0.78,0.14,0.12],    // 4: TAILLIGHTS
    [0.88,0.52,0.08],    // 5: BLINKERS
    [0.15,0.17,0.20],    // 6: INTERIOR
    [0.09,0.11,0.13]     // 7: DARK
  ];
  const body=[];
  for(const [p0,p1,p2,n,cid] of geo.tris){{
    const c=PALETTE[cid]||pc;
    body.push(...p0,...n,...c,...p1,...n,...c,...p2,...n,...c);
  }}
  const rimColor=wheelTier===2?[0.83,0.69,0.22]:wheelTier===3?[0.12,0.14,0.16]:[0.72,0.78,0.81];
  const tireColor=[0.10,0.12,0.14];
  const wheel=[];
  for(const [p0,p1,p2,n,isRim] of geo.wtris){{
    const c=isRim?rimColor:tireColor;
    wheel.push(...p0,...n,...c,...p1,...n,...c,...p2,...n,...c);
  }}
  return {{body,wheel}};
}}
"""

with open('scripts/phoenix_snippet.js', 'w', encoding='utf-8') as f:
    f.write(phoenix_js)

print("Generated scripts/phoenix_snippet.js successfully!")

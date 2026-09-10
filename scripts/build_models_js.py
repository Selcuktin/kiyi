import json, os

with open("scripts/phoenix_direct_packed.json") as f:
    phx = json.load(f)

with open("scripts/ford_gt_direct_packed.json") as f:
    fgt = json.load(f)

with open("scripts/audi_etron_direct_packed.json") as f:
    aet = json.load(f)

print(f"Loaded Phx: {phx['body_tcount']} tris, Ford GT: {fgt['body_tcount']} tris, Audi: {aet['body_tcount']} tris")

models_js_content = f"""/* KIYI 2 High-Fidelity Vehicle Models. MIT. */
(function(root){{'use strict';
const col=h=>Array.isArray(h)?h:[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255),normal=(a,b,c)=>{{let u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;return n.map(x=>x/l)}};function tri(o,a,b,c,h,n){{n=n||normal(a,b,c);h=col(h);for(const p of[a,b,c])o.push(...p,...n,...h)}}function quad(o,a,b,c,d,h,n){{n=n||normal(a,b,c);tri(o,a,b,c,h,n);tri(o,a,c,d,h,n)}}function box(o,x,y,z,w,h,d,c){{const a=x-w/2,b=x+w/2,l=y-h/2,t=y+h/2,f=z-d/2,k=z+d/2;quad(o,[a,l,f],[b,l,f],[b,t,f],[a,t,f],c,[0,0,-1]);quad(o,[b,l,k],[a,l,k],[a,t,k],[b,t,k],c,[0,0,1]);quad(o,[a,l,f],[a,l,k],[a,t,k],[a,t,f],c,[-1,0,0]);quad(o,[b,l,k],[b,l,f],[b,t,f],[b,t,k],c,[1,0,0]);quad(o,[a,t,f],[b,t,f],[b,t,k],[a,t,k],c,[0,1,0]);}}

const SPECS=[
  {{length:4.82,width:1.02,roof:1.33,radius:.326,track:1.80,front:-1.50,rear:1.24}},
  {{length:4.76,width:1.10,roof:1.12,radius:.340,track:1.85,front:-1.40,rear:1.40}},
  {{length:5.05,width:1.09,roof:1.18,radius:.360,track:1.84,front:-1.38,rear:1.37}}
];

function unpackInt16Base64(b64){{
  const bin=typeof atob==='function'?atob(b64):(typeof Buffer!=='undefined'?Buffer.from(b64,'base64').toString('binary'):'');
  const n=bin.length/2;
  const arr=new Int16Array(n);
  for(let i=0;i<n;i++){{
    const lo=bin.charCodeAt(i*2);
    const hi=bin.charCodeAt(i*2+1);
    let val=(hi<<8)|lo;
    if(val>=32768)val-=65536;
    arr[i]=val;
  }}
  return arr;
}}

function unpackTrisBase64(b64){{
  const bin=typeof atob==='function'?atob(b64):(typeof Buffer!=='undefined'?Buffer.from(b64,'base64').toString('binary'):'');
  const n=bin.length/7;
  const out=[];
  for(let i=0;i<n;i++){{
    const o=i*7;
    const i0=bin.charCodeAt(o)|(bin.charCodeAt(o+1)<<8);
    const i1=bin.charCodeAt(o+2)|(bin.charCodeAt(o+3)<<8);
    const i2=bin.charCodeAt(o+4)|(bin.charCodeAt(o+5)<<8);
    const cid=bin.charCodeAt(o+6);
    out.push([i0,i1,i2,cid]);
  }}
  return out;
}}

function buildSmoothGeometry(packed){{
  const rawVerts=unpackInt16Base64(packed.body_verts);
  const rawTris=unpackTrisBase64(packed.body_tris);
  const vcount=packed.body_vcount;
  const positions=new Float32Array(vcount*3);
  for(let i=0;i<vcount;i++){{
    positions[i*3]=rawVerts[i*3]/1000.0;
    positions[i*3+1]=rawVerts[i*3+1]/1000.0;
    positions[i*3+2]=rawVerts[i*3+2]/1000.0;
  }}
  const normals=new Float32Array(vcount*3);
  for(let t=0;t<rawTris.length;t++){{
    const [i0,i1,i2]=rawTris[t];
    const ax=positions[i1*3]-positions[i0*3],ay=positions[i1*3+1]-positions[i0*3+1],az=positions[i1*3+2]-positions[i0*3+2];
    const bx=positions[i2*3]-positions[i0*3],by=positions[i2*3+1]-positions[i0*3+1],bz=positions[i2*3+2]-positions[i0*3+2];
    const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
    normals[i0*3]+=nx;normals[i0*3+1]+=ny;normals[i0*3+2]+=nz;
    normals[i1*3]+=nx;normals[i1*3+1]+=ny;normals[i1*3+2]+=nz;
    normals[i2*3]+=nx;normals[i2*3+1]+=ny;normals[i2*3+2]+=nz;
  }}
  for(let i=0;i<vcount;i++){{
    const nx=normals[i*3],ny=normals[i*3+1],nz=normals[i*3+2];
    const len=Math.hypot(nx,ny,nz)||1.0;
    normals[i*3]=nx/len;normals[i*3+1]=ny/len;normals[i*3+2]=nz/len;
  }}
  const tris=[];
  for(let t=0;t<rawTris.length;t++){{
    const [i0,i1,i2,cid]=rawTris[t];
    tris.push([
      [positions[i0*3],positions[i0*3+1],positions[i0*3+2]],
      [normals[i0*3],normals[i0*3+1],normals[i0*3+2]],
      [positions[i1*3],positions[i1*3+1],positions[i1*3+2]],
      [normals[i1*3],normals[i1*3+1],normals[i1*3+2]],
      [positions[i2*3],positions[i2*3+1],positions[i2*3+2]],
      [normals[i2*3],normals[i2*3+1],normals[i2*3+2]],
      cid
    ]);
  }}
  const rawWVerts=unpackInt16Base64(packed.wheel_verts);
  const rawWTris=unpackTrisBase64(packed.wheel_tris);
  const wvcount=packed.wheel_vcount;
  const wpositions=new Float32Array(wvcount*3);
  for(let i=0;i<wvcount;i++){{
    wpositions[i*3]=rawWVerts[i*3]/1000.0;
    wpositions[i*3+1]=rawWVerts[i*3+1]/1000.0;
    wpositions[i*3+2]=rawWVerts[i*3+2]/1000.0;
  }}
  const wnormals=new Float32Array(wvcount*3);
  for(let t=0;t<rawWTris.length;t++){{
    const [i0,i1,i2]=rawWTris[t];
    const ax=wpositions[i1*3]-wpositions[i0*3],ay=wpositions[i1*3+1]-wpositions[i0*3+1],az=wpositions[i1*3+2]-wpositions[i0*3+2];
    const bx=wpositions[i2*3]-wpositions[i0*3],by=wpositions[i2*3+1]-wpositions[i0*3+1],bz=wpositions[i2*3+2]-wpositions[i0*3+2];
    const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
    wnormals[i0*3]+=nx;wnormals[i0*3+1]+=ny;wnormals[i0*3+2]+=nz;
    wnormals[i1*3]+=nx;wnormals[i1*3+1]+=ny;wnormals[i1*3+2]+=nz;
    wnormals[i2*3]+=nx;wnormals[i2*3+1]+=ny;wnormals[i2*3+2]+=nz;
  }}
  for(let i=0;i<wvcount;i++){{
    const nx=wnormals[i*3],ny=wnormals[i*3+1],nz=wnormals[i*3+2];
    const len=Math.hypot(nx,ny,nz)||1.0;
    wnormals[i*3]=nx/len;wnormals[i*3+1]=ny/len;wnormals[i*3+2]=nz/len;
  }}
  const wtris=[];
  for(let t=0;t<rawWTris.length;t++){{
    const [i0,i1,i2,pid]=rawWTris[t];
    wtris.push([
      [wpositions[i0*3],wpositions[i0*3+1],wpositions[i0*3+2]],
      [wnormals[i0*3],wnormals[i0*3+1],wnormals[i0*3+2]],
      [wpositions[i1*3],wpositions[i1*3+1],wpositions[i1*3+2]],
      [wnormals[i1*3],wnormals[i1*3+1],wnormals[i1*3+2]],
      [wpositions[i2*3],wpositions[i2*3+1],wpositions[i2*3+2]],
      [wnormals[i2*3],wnormals[i2*3+1],wnormals[i2*3+2]],
      pid
    ]);
  }}
  return {{tris,wtris}};
}}

// 1. PHOENIX 455 '71 (Kývýlcým - Coupe)
const PHOENIX_455 = {json.dumps(phx)};
let _phoenixGeo=null;
function getPhoenixGeometry(){{
  if(!_phoenixGeo)_phoenixGeo=buildSmoothGeometry(PHOENIX_455);
  return _phoenixGeo;
}}
function createPhoenix455(paint,wheelTier=0){{
  const geo=getPhoenixGeometry();
  const pc=col(paint);
  const PALETTE=[
    pc,
    [0.08,0.14,0.18],
    [0.92,0.94,0.96],
    [0.98,0.95,0.85],
    [0.85,0.12,0.10],
    [0.95,0.55,0.05],
    [0.13,0.14,0.16],
    [0.95,0.95,0.95],
    [0.15,0.16,0.18],
    [0.90,0.88,0.78]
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

// 2. 2019 FORD GT HERITAGE EDITION (Akým GT - Muscle / GT)
const FORD_GT = {json.dumps(fgt)};
let _fordGtGeo=null;
function getFordGtGeometry(){{
  if(!_fordGtGeo)_fordGtGeo=buildSmoothGeometry(FORD_GT);
  return _fordGtGeo;
}}
function createFordGT(paint,wheelTier=0){{
  const geo=getFordGtGeometry();
  const pc=col(paint);
  const PALETTE=[
    pc,
    [0.88,0.22,0.02], // 1: Competition Orange Heritage Stripes
    [0.10,0.11,0.13], // 2: Gloss Carbon Fiber aero
    [0.08,0.14,0.18], // 3: Tinted Glass
    [0.96,0.97,0.98], // 4: LED Headlights
    [0.95,0.06,0.04], // 5: Crimson Red Taillights
    [0.78,0.80,0.82], // 6: Dual Exhaust Aluminum
    [0.12,0.13,0.15], // 7: Alcantara Interior Cockpit
    [0.16,0.17,0.19], // 8: Undercarriage Base Steel
    [0.95,0.95,0.95]  // 9: Heritage Roundel Badge #9
  ];
  const body=[];
  for(const [p0,n0,p1,n1,p2,n2,cid] of geo.tris){{
    const c=PALETTE[cid]||pc;
    body.push(...p0,...n0,...c,...p1,...n1,...c,...p2,...n2,...c);
  }}
  const spokeColor=wheelTier===2?[0.82,0.68,0.22]:wheelTier===3?[0.10,0.11,0.13]:[0.22,0.24,0.26];
  const lipColor=[0.75,0.78,0.82];
  const tireColor=[0.11,0.12,0.14];
  const caliperColor=[0.88,0.22,0.02];
  const wheel=[];
  for(const [p0,n0,p1,n1,p2,n2,pid] of geo.wtris){{
    const c=pid===0?tireColor:pid===1?spokeColor:pid===2?caliperColor:lipColor;
    wheel.push(...p0,...n0,...c,...p1,...n1,...c,...p2,...n2,...c);
  }}
  return {{body,wheel}};
}}

// 3. 2018 AUDI E-TRON VISION GRAN TURISMO (Yanký Hyper - Rally / Hyper)
const AUDI_ETRON = {json.dumps(aet)};
let _audiEtronGeo=null;
function getAudiEtronGeometry(){{
  if(!_audiEtronGeo)_audiEtronGeo=buildSmoothGeometry(AUDI_ETRON);
  return _audiEtronGeo;
}}
function createAudiEtron(paint,wheelTier=0){{
  const geo=getAudiEtronGeometry();
  const pc=col(paint);
  const PALETTE=[
    pc,
    [0.85,0.08,0.05], // 1: Audi Sport Racing Red
    [0.12,0.13,0.15], // 2: Dark Carbon Aero Splitter / Diffuser
    [0.86,0.95,0.12], // 3: Neon Electric Yellow/Green e-tron Accents
    [0.88,0.90,0.92], // 4: Silver Emblems & Aluminum Trim
    [0.08,0.14,0.18], // 5: Tinted Glass
    [0.98,0.98,0.98], // 6: Matrix LED Headlights
    [0.95,0.05,0.05], // 7: Crimson LED Taillight Bar
    [0.12,0.14,0.16], // 8: Bucket Seats & Roll Cage Interior
    [0.18,0.19,0.20]  // 9: Undercarriage Chassis Steel
  ];
  const body=[];
  for(const [p0,n0,p1,n1,p2,n2,cid] of geo.tris){{
    const c=PALETTE[cid]||pc;
    body.push(...p0,...n0,...c,...p1,...n1,...c,...p2,...n2,...c);
  }}
  const spokeColor=wheelTier===2?[0.82,0.68,0.22]:wheelTier===3?[0.10,0.11,0.13]:[0.90,0.92,0.94];
  const lipColor=[0.85,0.08,0.05]; // Audi Sport Red Rim Accent
  const tireColor=[0.11,0.12,0.14];
  const caliperColor=[0.85,0.08,0.05];
  const wheel=[];
  for(const [p0,n0,p1,n1,p2,n2,pid] of geo.wtris){{
    const c=pid===0?tireColor:pid===1?spokeColor:pid===2?caliperColor:lipColor;
    wheel.push(...p0,...n0,...c,...p1,...n1,...c,...p2,...n2,...c);
  }}
  return {{body,wheel}};
}}

function create(spec,paint,upgrades=null){{
  const shape=spec.shape||0,s=SPECS[shape]||SPECS[0];
  const tuning=typeof upgrades==='object'&&upgrades!==null?upgrades:(typeof upgrades==='number'&&upgrades>0?{{spoiler:upgrades,bumper:upgrades,wheels:upgrades}}:null);
  const wheelTier=tuning?.wheels||0;
  
  let carModel;
  let lamps=[];
  if(shape===0){{
    carModel=createPhoenix455(paint,wheelTier);
    for(const side of[-1,1])box(lamps,side*0.54,0.69,2.40,0.38,0.08,0.04,'#ff3311');
  }}else if(shape===1){{
    carModel=createFordGT(paint,wheelTier);
    for(const side of[-1,1])box(lamps,side*0.48,0.72,2.32,0.24,0.12,0.04,'#ff2200');
  }}else{{
    carModel=createAudiEtron(paint,wheelTier);
    box(lamps,0,0.68,2.52,1.60,0.05,0.04,'#ff1100');
  }}
  
  const o=carModel.body.slice();
  if(tuning){{
    const sp=tuning.spoiler||0,bp=tuning.bumper||0,w=s.width,L=s.length,f=-L/2,k=L/2,dark='#122730';
    if(sp===1){{box(o,0,(s.roof+.95)*.48,k-.04,w*1.62,.08,.18,dark);}}
    else if(sp===2){{for(const side of[-1,1])box(o,side*.46,(s.roof+.95)*.52,k-.14,.05,.28,.12,dark);box(o,0,(s.roof+.95)*.52+.16,k-.14,w*1.85,.04,.32,dark);for(const side of[-1,1])box(o,side*w*.94,(s.roof+.95)*.52+.16,k-.14,.03,.16,.36,paint);}}
    else if(sp===3){{for(const side of[-1,1])box(o,side*.52,(s.roof+.95)*.55,k+.04,.06,.46,.15,'#1e293b');box(o,0,(s.roof+.95)*.55+.24,k+.04,w*2.05,.05,.42,'#0f172a');box(o,0,(s.roof+.95)*.55+.27,k+.22,w*2.05,.03,.08,paint);for(const side of[-1,1])box(o,side*w*1.05,(s.roof+.95)*.55+.24,k+.04,.04,.26,.48,paint);}}
    if(bp===1){{box(o,0,.28,f-.08,w*1.95,.04,.35,dark);box(o,0,.30,k+.08,w*1.85,.06,.25,dark);}}
    else if(bp===2){{box(o,0,.26,f-.12,w*2.05,.05,.42,dark);for(const side of[-1,1])box(o,side*w*1.02,.45,f+.12,.08,.14,.22,paint);box(o,0,.28,k+.12,w*1.95,.08,.32,dark);}}
    else if(bp===3){{box(o,0,.24,f-.18,w*2.15,.05,.52,'#0f172a');for(const side of[-1,1])box(o,side*.42,.38,f-.08,.02,.22,.02,'#94a3b8');for(const side of[-1,1]){{box(o,side*w*1.04,.42,f+.08,.12,.04,.24,paint);box(o,side*w*1.06,.55,f+.18,.10,.04,.20,paint);}}box(o,0,.26,k+.16,w*2.08,.12,.38,'#0f172a');}}
  }}
  return {{body:o,wheel:carModel.wheel,lamps,spec:s}};
}}

/* Localized low-poly body deformation. Run only when condition changes, never per frame.
   Topology/vertex count preserved; flat triangle normals recalculated after displacement. */
function deform(body,zones){{const out=body.slice();const f=Math.min(1,(zones.FRONT||0)/100),rear=Math.min(1,(zones.REAR||0)/100),left=Math.min(1,(zones.LEFT||0)/100),right=Math.min(1,(zones.RIGHT||0)/100);
for(let i=0;i<out.length;i+=9){{const x=body[i],y=body[i+1],z=body[i+2],front=Math.max(0,Math.min(1,(-z-.7)/1.5)),back=Math.max(0,Math.min(1,(z-.7)/1.5)),side=Math.min(1,Math.abs(x)),low=y<1.1?1:.25;
out[i]=x-(x>0?right:-left)*.24*side*low;out[i+1]=y-(f*front+rear*back)*.10*low;out[i+2]=z+(f*front-rear*back)*.35*low;
const tint=1-.22*Math.max(f*front,rear*back,(x<0?left:right)*side);out[i+6]*=tint;out[i+7]*=tint;out[i+8]*=tint;}}
for(let i=0;i<out.length;i+=27){{if(Math.hypot(body[i+3],body[i+4],body[i+5])<.1)continue;const ax=out[i+9]-out[i],ay=out[i+10]-out[i+1],az=out[i+11]-out[i+2],bx=out[i+18]-out[i],by=out[i+19]-out[i+1],bz=out[i+20]-out[i+2];let nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx,len=Math.hypot(nx,ny,nz);if(len<1e-8)continue;nx/=len;ny/=len;nz/=len;const sign=nx*body[i+3]+ny*body[i+4]+nz*body[i+5]<0?-1:1;for(let j=0;j<27;j+=9){{out[i+j+3]=nx*sign;out[i+j+4]=ny*sign;out[i+j+5]=nz*sign;}}}}
return out;}}

let previewGL=null;
function preview(canvas,spec,paint,angle=0){{
 if(!previewGL){{const surface=document.createElement('canvas'),g=surface.getContext('webgl',{{alpha:true,antialias:true,preserveDrawingBuffer:true}});if(!g)return;const program=g.createProgram(),vs='attribute vec3 P,N,C;uniform mat4 VP;uniform vec2 rotation;varying vec3 color;varying vec3 normal;void main(){{vec3 p=vec3(rotation.x*P.x-rotation.y*P.z,P.y,rotation.y*P.x+rotation.x*P.z);normal=vec3(rotation.x*N.x-rotation.y*N.z,N.y,rotation.y*N.x+rotation.x*N.z);color=C;gl_Position=VP*vec4(p,1.);}}',fs='precision mediump float;varying vec3 color;varying vec3 normal;void main(){{vec3 n=normalize(normal+vec3(0.,.00001,0.));vec3 L=normalize(vec3(-.5,.83,.32));float l=.55+.45*max(dot(n,L),0.);vec3 V=normalize(vec3(5.8,3.9,7.));vec3 H=normalize(L+V);float spec=pow(max(dot(n,H),0.),28.);float isChrome=step(.85,color.r)*step(.85,color.g)*step(.85,color.b);vec3 col=color*l+vec3(.92,.96,1.)*spec*mix(.42,.95,isChrome);gl_FragColor=vec4(col,1.);}}';for(const [type,code]of[[g.VERTEX_SHADER,vs],[g.FRAGMENT_SHADER,fs]]){{const sh=g.createShader(type);g.shaderSource(sh,code);g.compileShader(sh);if(!g.getShaderParameter(sh,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(sh));g.attachShader(program,sh);g.deleteShader(sh);}}g.linkProgram(program);previewGL={{surface,g,program,att:['P','N','C'].map(n=>g.getAttribLocation(program,n)),vp:g.getUniformLocation(program,'VP'),rot:g.getUniformLocation(program,'rotation'),cache:new Map()}};}}
 const q=previewGL,g=q.g,key=spec.id+'|'+paint;if(!q.cache.has(key)){{const m=create(spec,paint),all=m.body.slice(),s=m.spec;for(const side of[-1,1])for(const z of[s.front,s.rear])for(let i=0;i<m.wheel.length;i+=9)all.push(m.wheel[i]+side*s.track/2,m.wheel[i+1]+s.radius+.02,m.wheel[i+2]+z,...m.wheel.slice(i+3,i+9));const buffer=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,buffer);g.bufferData(g.ARRAY_BUFFER,new Float32Array(all),g.STATIC_DRAW);q.cache.set(key,{{buffer,count:all.length/9}});}}
 const W=canvas.width,H=canvas.height;if(q.surface.width!==W)q.surface.width=W;if(q.surface.height!==H)q.surface.height=H;g.viewport(0,0,W,H);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.enable(g.DEPTH_TEST);g.disable(g.BLEND);g.useProgram(q.program);
 const norm=v=>{{const l=Math.hypot(...v);return v.map(x=>x/l)}},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),eye=[5.8,3.9,7],target=[0,.7,0],z=norm(eye.map((x,i)=>x-target[i])),x=norm(cross([0,1,0],z)),y=cross(z,x),view=[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1],f=Math.min(5.1,3.1*W/H),pers=[f/(W/H),0,0,0,0,f,0,0,0,0,-1.004,-1,0,0,-.2004,0],vp=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)vp[c*4+r]+=pers[k*4+r]*view[c*4+k];g.uniformMatrix4fv(q.vp,false,vp);g.uniform2f(q.rot,Math.cos(angle),Math.sin(angle));const mesh=q.cache.get(key);g.bindBuffer(g.ARRAY_BUFFER,mesh.buffer);q.att.forEach((a,i)=>{{g.enableVertexAttribArray(a);g.vertexAttribPointer(a,3,g.FLOAT,false,36,i*12)}});g.drawArrays(g.TRIANGLES,0,mesh.count);const ctx=canvas.getContext('2d');ctx.clearRect(0,0,W,H);ctx.fillStyle='#09263266';ctx.beginPath();ctx.ellipse(W*.5,H*.72,W*.32,H*.12,0,0,Math.PI*2);ctx.fill();ctx.drawImage(q.surface,0,0);
}}

/* GLB / glTF 2.0 Binary Parser for KIYI Modular Asset Kit */
function parseGLB(buffer){{
  const view=new DataView(buffer);
  const magic=view.getUint32(0,true);
  if(magic!==0x46546C67)throw Error('Geçersiz GLB formatý: sihirli bayt uyuþmuyor.');
  const version=view.getUint32(4,true);
  let offset=12,jsonChunk=null,binChunk=null;
  while(offset<buffer.byteLength){{
    const chunkLength=view.getUint32(offset,true);
    const chunkType=view.getUint32(offset+4,true);
    offset+=8;
    if(chunkType===0x4E4F534A){{
      const jsonBytes=new Uint8Array(buffer,offset,chunkLength);
      const jsonStr=new TextDecoder().decode(jsonBytes);
      jsonChunk=JSON.parse(jsonStr);
    }}else if(chunkType===0x004E4942){{
      binChunk=buffer.slice(offset,offset+chunkLength);
    }}
    offset+=chunkLength;
  }}
  if(!jsonChunk||!binChunk)throw Error('GLB gövdesi eksik: JSON veya BIN chunk bulunamadý.');
  const gltf=jsonChunk;
  const assets={{}};
  const COMPONENT_TYPES={{5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}};
  const TYPE_COMPS={{SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}};
  function getAccessor(accIndex){{
    const acc=gltf.accessors[accIndex];
    const bv=gltf.bufferViews[acc.bufferView];
    const byteOffset=(bv.byteOffset||0)+(acc.byteOffset||0);
    const numComps=TYPE_COMPS[acc.type];
    const compType=acc.componentType;
    let typedArray=null;
    if(compType===5126)typedArray=new Float32Array(binChunk,byteOffset,acc.count*numComps);
    else if(compType===5123)typedArray=new Uint16Array(binChunk,byteOffset,acc.count*numComps);
    else if(compType===5125)typedArray=new Uint32Array(binChunk,byteOffset,acc.count*numComps);
    else if(compType===5121)typedArray=new Uint8Array(binChunk,byteOffset,acc.count*numComps);
    return{{data:typedArray,count:acc.count,numComps,componentType:compType,normalized:!!acc.normalized}};
  }}
  const nodeMap={{}};
  if(gltf.nodes){{
    gltf.nodes.forEach(node=>{{
      if(node.mesh!==undefined&&node.name)nodeMap[node.mesh]=node.name;
    }});
  }}
  gltf.meshes.forEach((mesh,mIdx)=>{{
    const rawName=nodeMap[mIdx]||mesh.name||('mesh_'+mIdx);
    const cleanName=rawName.replace(/\\.\\d+$/,'');
    const out=[];
    mesh.primitives.forEach(prim=>{{
      const posAcc=getAccessor(prim.attributes.POSITION);
      const normAcc=prim.attributes.NORMAL!==undefined?getAccessor(prim.attributes.NORMAL):null;
      const colAcc=prim.attributes.COLOR_0!==undefined?getAccessor(prim.attributes.COLOR_0):null;
      const indAcc=prim.indices!==undefined?getAccessor(prim.indices):null;
      const count=indAcc?indAcc.count:posAcc.count;
      for(let i=0;i<count;i++){{
        const vIdx=indAcc?indAcc.data[i]:i;
        const px=posAcc.data[vIdx*3];
        const py=posAcc.data[vIdx*3+1];
        const pz=posAcc.data[vIdx*3+2];
        let nx=0,ny=1,nz=0;
        if(normAcc){{
          nx=normAcc.data[vIdx*3];
          ny=normAcc.data[vIdx*3+1];
          nz=normAcc.data[vIdx*3+2];
        }}
        let cr=0.8,cg=0.8,cb=0.8;
        if(colAcc){{
          const cIdx=vIdx*colAcc.numComps;
          if(colAcc.normalized){{
            cr=colAcc.data[cIdx]/255;
            cg=colAcc.data[cIdx+1]/255;
            cb=colAcc.data[cIdx+2]/255;
          }}else{{
            cr=colAcc.data[cIdx];
            cg=colAcc.data[cIdx+1];
            cb=colAcc.data[cIdx+2];
          }}
        }}
        out.push(px,py,pz,nx,ny,nz,cr,cg,cb);
      }}
    }});
    assets[cleanName]=new Float32Array(out);
  }});
  return{{gltf,assets}};
}}

class CityChunkManager{{
  constructor(options={{}}){{
    this.districts=[
      {{id:'KIZIL_LIMAN',minX:-220,maxX:0,minZ:0,maxZ:220,name:'Kýzýl Liman'}},
      {{id:'BAKIR_HAT',minX:-220,maxX:0,minZ:-220,maxZ:0,name:'Bakýr Hat'}},
      {{id:'CAM_SIRTI',minX:0,maxX:220,minZ:0,maxZ:220,name:'Çam Sýrtý'}},
      {{id:'TERSANE_KOYU',minX:0,maxX:220,minZ:-220,maxZ:0,name:'Tersane Koyu'}}
    ];
    this.assets=null;
    this.manifest=null;
  }}
  loadKit(glbBuffer,manifest){{
    const {{assets,gltf}}=parseGLB(glbBuffer);
    this.assets=assets;
    this.manifest=manifest||null;
    return this.assets;
  }}
  getDistrict(x,z){{
    for(const d of this.districts){{
      if(x>=d.minX&&x<d.maxX&&z>=d.minZ&&z<d.maxZ)return d;
    }}
    return this.districts[0];
  }}
  buildChunks(world,kitAssets){{
    const assets=kitAssets||this.assets;
    const chunkData=new Map();
    for(const d of this.districts){{
      chunkData.set(d.id,{{id:d.id,district:d,verts:[],bounds:[d.minX,-5,d.minZ,d.maxX,80,d.maxZ]}});
    }}
    const stamp=(assetKey,posX,posY,posZ,yaw=0,scaleX=1,scaleY=1,scaleZ=1)=>{{
      const asset=assets&&assets[assetKey];
      if(!asset)return;
      const d=this.getDistrict(posX,posZ);
      const target=chunkData.get(d.id).verts;
      const cos=Math.cos(yaw),sin=Math.sin(yaw);
      for(let i=0;i<asset.length;i+=9){{
        const lx=asset[i]*scaleX;
        const ly=asset[i+1]*scaleY;
        const lz=asset[i+2]*scaleZ;
        const wx=posX+lx*cos+lz*sin;
        const wy=posY+ly;
        const wz=posZ-lx*sin+lz*cos;
        const lnx=asset[i+3];
        const lny=asset[i+4];
        const lnz=asset[i+5];
        const wnx=lnx*cos+lnz*sin;
        const wny=lny;
        const wnz=-lnx*sin+lnz*cos;
        target.push(wx,wy,wz,wnx,wny,wnz,asset[i+6],asset[i+7],asset[i+8]);
      }}
    }};
    if(assets){{
      for(const b of(world.buildings||[])){{
        let assetKey='SM_Bldg_Residential_Mid';
        if(b.type===0||b.h>35)assetKey='SM_Bldg_Commercial_High';
        else if(b.type===1)assetKey='SM_Bldg_Residential_Mid';
        else if(b.type===2)assetKey='SM_Bldg_Industrial_Warehouse';
        else assetKey='SM_Bldg_Commercial_High';
        const scaleX=b.w/20;
        const scaleY=b.h/(assetKey==='SM_Bldg_Commercial_High'?55:(assetKey==='SM_Bldg_Industrial_Warehouse'?12:24));
        const scaleZ=b.d/20;
        stamp(assetKey,b.x,0,b.z,0,scaleX,scaleY,scaleZ);
      }}
      for(const v of(world.roads||[-160,-80,0,80,160])){{
        for(let z=-180;z<=180;z+=40){{
          stamp('SM_Prop_StreetLight',v+13.5,0,z,0);
          stamp('SM_Prop_ConcreteBarrier',v-13.5,0,z,0);
        }}
      }}
      for(let z=-180;z<=180;z+=8){{
        stamp('SM_Prop_HarborRailing',-202,0.3,z,0);
      }}
      stamp('SM_Road_Ramp',-80,0,32.5,0);
    }}
    const result=[];
    for(const [id,c]of chunkData.entries()){{
      result.push({{
        id,
        district:c.district,
        bounds:c.bounds,
        center:[(c.bounds[0]+c.bounds[3])/2,0,(c.bounds[2]+c.bounds[5])/2],
        vertices:new Float32Array(c.verts),
        count:c.verts.length/9,
        triangles:c.verts.length/27,
        isVisible(eye,maxDist=380){{
          const dx=this.center[0]-eye[0];
          const dz=this.center[2]-eye[2];
          return(dx*dx+dz*dz)<=maxDist*maxDist;
        }}
      }});
    }}
    return result;
  }}
}}

root.KiyiModels={{create,deform,preview,SPECS,parseGLB,CityChunkManager}};
if(typeof module!=='undefined')module.exports=root.KiyiModels;
}})(globalThis);
"""

with open("models.js", "w", encoding="utf-8") as f:
    f.write(models_js_content)

print(f"Successfully generated models.js: size={os.path.getsize('models.js')} bytes")

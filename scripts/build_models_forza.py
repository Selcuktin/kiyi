"""KIYI 2.1 — Build models.js with Blender 5.2 Remastered Vehicles, Forza Night City Kit,
PBR Material Codes, Baked 3D AO, Split Normals, and Forzavista Showroom Garage Preview.
"""

import base64
import gzip
import json
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent


def b64_file(path, do_gzip=False):
    raw = Path(path).read_bytes()
    if do_gzip:
        raw = gzip.compress(raw, compresslevel=9)
    return base64.b64encode(raw).decode('ascii')


def main():
    veh = json.loads((REPO / 'scripts' / 'remastered_vehicles.json').read_text(encoding='utf-8'))
    city_manifest = (REPO / 'dist' / 'assets' / 'city' / 'city_manifest.json').read_text(encoding='utf-8').strip()
    city_kit_b64 = b64_file(REPO / 'dist' / 'assets' / 'city' / 'city_kit.glb', do_gzip=False)
    forza_city_gz_b64 = b64_file(REPO / 'dist' / 'assets' / 'city' / 'forza_city_kit.glb', do_gzip=True)
    pro_circuit_path = REPO / 'dist' / 'assets' / 'city' / 'forza_parkour_gp.glb'
    if not pro_circuit_path.exists():
        pro_circuit_path = REPO / 'dist' / 'assets' / 'city' / 'pro_circuit.glb'
    if not pro_circuit_path.exists():
        pro_circuit_path = REPO / 'pro_circuit.glb'
    pro_circuit_gz_b64 = b64_file(pro_circuit_path, do_gzip=True)

    specs = [veh['phoenix']['spec'], veh['ford_gt']['spec'], veh['audi_etron']['spec']]
    phoenix_json = json.dumps(veh['phoenix'], separators=(',', ':'))
    ford_json = json.dumps(veh['ford_gt'], separators=(',', ':'))
    audi_json = json.dumps(veh['audi_etron'], separators=(',', ':'))

    js = f'''/* KIYI 2.1 Forza-Grade Blender 5.2 Vehicles, City Kit & Forzavista Showroom. MIT. */
(function(root){{'use strict';
const col=h=>Array.isArray(h)?h:[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const normal=(a,b,c)=>{{let u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;return n.map(x=>x/l)}};
function tri(o,a,b,c,h,n,mOut,mCode){{n=n||normal(a,b,c);h=col(h);for(const p of[a,b,c]){{o.push(...p,...n,...h);if(mOut)mOut.push(mCode||0.05);}}}}
function quad(o,a,b,c,d,h,n,mOut,mCode){{n=n||normal(a,b,c);tri(o,a,b,c,h,n,mOut,mCode);tri(o,a,c,d,h,n,mOut,mCode);}}
function box(o,x,y,z,w,h,d,c,mOut,mCode){{const a=x-w/2,b=x+w/2,l=y-h/2,t=y+h/2,f=z-d/2,k=z+d/2;quad(o,[a,l,f],[b,l,f],[b,t,f],[a,t,f],c,[0,0,-1],mOut,mCode);quad(o,[b,l,k],[a,l,k],[a,t,k],[b,t,k],c,[0,0,1],mOut,mCode);quad(o,[a,l,f],[a,l,k],[a,t,k],[a,t,f],c,[-1,0,0],mOut,mCode);quad(o,[b,l,k],[b,l,f],[b,t,f],[b,t,k],c,[1,0,0],mOut,mCode);quad(o,[a,t,f],[b,t,f],[b,t,k],[a,t,k],c,[0,1,0],mOut,mCode);}}

// Unified PBR Material Codes (shared with renderer.js shader)
const MAT={{
  CONCRETE:0.05,
  PAINT:0.12,
  GLASS_FACADE:0.20,
  RESI_FACADE:0.32,
  IND_FACADE:0.44,
  CARBON:0.50,
  METAL:0.56,
  CHROME:0.62,
  GLASS:0.68,
  FOLIAGE:0.78,
  RUBBER:0.82,
  SIGN_EMISSIVE:0.88,
  HEADLIGHT:0.93,
  TAILLIGHT:0.96,
  EMISSIVE:0.98
}};

// Map Blender vehicle matId (0..15) -> Shader PBR Material Code
const VEH_MAT_CODE=[
  MAT.PAINT,      // 0: Primary clearcoat paint
  MAT.PAINT,      // 1: Secondary clearcoat livery stripe
  MAT.GLASS,      // 2: Tinted automotive glass
  MAT.CHROME,     // 3: Mirror chrome / exhaust / badges
  MAT.CARBON,     // 4: Woven satin clearcoat carbon fiber
  MAT.HEADLIGHT,  // 5: HDR Xenon/LED Headlight
  MAT.TAILLIGHT,  // 6: HDR Crimson LED Taillight
  MAT.EMISSIVE,   // 7: HDR Amber DRL / Blinker
  MAT.RUBBER,     // 8: Tire rubber / chassis
  MAT.METAL,      // 9: Forged alloy wheel spokes
  MAT.CHROME,     // 10: Polished stepped rim barrel lip
  MAT.PAINT,      // 11: Anodized Brembo brake caliper (glossy)
  MAT.METAL,      // 12: Drilled steel brake rotor
  MAT.RUBBER,     // 13: Dark Alcantara cabin interior
  MAT.HEADLIGHT,  // 14: Reverse light
  MAT.METAL       // 15: License plate
];

const SPECS={json.dumps(specs, separators=(',', ':'))};

function decodeBase64Bytes(b64){{
  if(typeof Buffer!=='undefined')return Buffer.from(b64,'base64');
  const bin=atob(b64),n=bin.length,u8=new Uint8Array(n);
  for(let i=0;i<n;i++)u8[i]=bin.charCodeAt(i);
  return u8;
}}

function unpackInt16(b64){{
  const u8=decodeBase64Bytes(b64),n=u8.length>>1,arr=new Int16Array(n);
  for(let i=0;i<n;i++){{let v=u8[i*2]|(u8[i*2+1]<<8);if(v>=32768)v-=65536;arr[i]=v;}}
  return arr;
}}

function unpackInt8(b64){{
  const u8=decodeBase64Bytes(b64),n=u8.length,arr=new Int8Array(n);
  for(let i=0;i<n;i++)arr[i]=u8[i]>=128?u8[i]-256:u8[i];
  return arr;
}}

function unpackTris(b64){{
  const u8=decodeBase64Bytes(b64),n=(u8.length/7)|0;
  const idx=new Uint16Array(n*3),mat=new Uint8Array(n);
  for(let i=0;i<n;i++){{
    const o=i*7;
    idx[i*3]=u8[o]|(u8[o+1]<<8);
    idx[i*3+1]=u8[o+2]|(u8[o+3]<<8);
    idx[i*3+2]=u8[o+4]|(u8[o+5]<<8);
    mat[i]=u8[o+6];
  }}
  return {{idx,mat,count:n}};
}}

function unpackVehiclePart(part){{
  const rv=unpackInt16(part.verts);
  const rn=unpackInt8(part.norms);
  const ra=decodeBase64Bytes(part.ao);
  const rt=unpackTris(part.tris);
  const vc=part.vcount;
  const pos=new Float32Array(vc*3);
  const nrm=new Float32Array(vc*3);
  const ao=new Float32Array(vc);
  for(let i=0;i<vc;i++){{
    pos[i*3]=rv[i*3]*0.001;pos[i*3+1]=rv[i*3+1]*0.001;pos[i*3+2]=rv[i*3+2]*0.001;
    let nx=rn[i*3],ny=rn[i*3+1],nz=rn[i*3+2],l=Math.hypot(nx,ny,nz)||1;
    nrm[i*3]=nx/l;nrm[i*3+1]=ny/l;nrm[i*3+2]=nz/l;
    ao[i]=ra[i]/255.0;
  }}
  return {{pos,nrm,ao,idx:rt.idx,mat:rt.mat,tcount:rt.count}};
}}

function upgradePaintColor(hex){{
  const c=col(hex);
  // Elevate pitch-black starter paint to sleek Metallic Obsidian Graphite so clearcoat reflections sing!
  if(c[0]<0.08&&c[1]<0.09&&c[2]<0.11)return [0.16,0.195,0.25];
  return c;
}}

function buildColoredStream(geo,palette){{
  const tc=geo.tcount,verts=new Array(tc*27),mats=new Array(tc*3);
  const pos=geo.pos,nrm=geo.nrm,ao=geo.ao,idx=geo.idx,mat=geo.mat;
  let vp=0,mp=0;
  for(let t=0;t<tc;t++){{
    const mid=mat[t],c=palette[mid]||palette[0],mc=VEH_MAT_CODE[mid]||MAT.PAINT;
    const isEmissive=(mid===5||mid===6||mid===7||mid===14);
    for(let k=0;k<3;k++){{
      const vi=idx[t*3+k],a=isEmissive?1.0:ao[vi];
      verts[vp++]=pos[vi*3];verts[vp++]=pos[vi*3+1];verts[vp++]=pos[vi*3+2];
      verts[vp++]=nrm[vi*3];verts[vp++]=nrm[vi*3+1];verts[vp++]=nrm[vi*3+2];
      verts[vp++]=Math.min(1,c[0]*a);verts[vp++]=Math.min(1,c[1]*a);verts[vp++]=Math.min(1,c[2]*a);
      mats[mp++]=mc;
    }}
  }}
  return {{verts,mats}};
}}

function makePalette(shape,paint,wheelTier){{
  const pc=upgradePaintColor(paint);
  // Contrasting Forza livery stripe colors per car & base paint
  const lum=pc[0]*0.3+pc[1]*0.59+pc[2]*0.11;
  let stripe=[0.95,0.28,0.06];
  if(shape===0)stripe=lum<0.25?[0.88,0.72,0.34]:[0.10,0.12,0.15];
  else if(shape===1)stripe=[0.96,0.30,0.04]; // Iconic Gulf Heritage Orange
  else stripe=[0.92,0.10,0.14];             // Iconic Audi Sport Crimson

  const spokeColor=wheelTier===2?[0.86,0.68,0.26]:(wheelTier===3?[0.16,0.18,0.22]:(wheelTier===1?[0.82,0.86,0.90]:(shape===2?[0.86,0.88,0.92]:[0.64,0.68,0.74])));
  const lipColor=wheelTier===3?[0.92,0.16,0.16]:[0.92,0.95,0.98];
  const caliperColor=shape===1?[0.98,0.34,0.04]:(shape===2?[0.96,0.10,0.14]:[0.92,0.14,0.14]);
  return [
    pc,                    // 0: PAINT
    stripe,                // 1: STRIPE
    [0.06,0.10,0.15],      // 2: GLASS (deep reflective obsidian)
    [0.90,0.93,0.97],      // 3: CHROME
    [0.13,0.145,0.165],    // 4: CARBON
    [0.96,0.98,1.00],      // 5: HEADLIGHT LED
    [1.00,0.12,0.08],      // 6: TAILLIGHT LED
    [1.00,0.62,0.06],      // 7: BLINKER / DRL
    [0.10,0.11,0.13],      // 8: RUBBER
    spokeColor,            // 9: ALLOY RIM
    lipColor,              // 10: RIM LIP
    caliperColor,          // 11: BREMBO CALIPER
    [0.62,0.65,0.69],      // 12: BRAKE ROTOR
    [0.12,0.13,0.15],      // 13: INTERIOR
    [0.96,0.98,1.00],      // 14: REVERSE
    [0.88,0.90,0.92]       // 15: PLATE
  ];
}}

const VEHICLE_PACKS=[
  {phoenix_json},
  {ford_json},
  {audi_json}
];
const _vehCache=[null,null,null];
function getVehicleGeo(shape){{
  const i=shape===1?1:(shape===2?2:0);
  if(!_vehCache[i])_vehCache[i]={{body:unpackVehiclePart(VEHICLE_PACKS[i].body),wheel:unpackVehiclePart(VEHICLE_PACKS[i].wheel)}};
  return _vehCache[i];
}}

function create(spec,paint,upgrades=null){{
  const shape=spec.shape||0,s=SPECS[shape]||SPECS[0];
  const tuning=typeof upgrades==='object'&&upgrades!==null?upgrades:(typeof upgrades==='number'&&upgrades>0?{{spoiler:upgrades,bumper:upgrades,wheels:upgrades}}:null);
  const wheelTier=tuning?.wheels||0;
  const geo=getVehicleGeo(shape);
  const pal=makePalette(shape,paint,wheelTier);
  const bStream=buildColoredStream(geo.body,pal);
  const wStream=buildColoredStream(geo.wheel,pal);
  const o=bStream.verts,oMat=bStream.mats;

  // High-intensity glowing brake lamp overlay (drawn when braking!)
  const lamps=[],lampsMat=[];
  if(shape===0){{
    for(const side of[-1,1])box(lamps,side*0.54,0.69,2.41,0.42,0.09,0.04,'#ff2211',lampsMat,MAT.TAILLIGHT);
  }}else if(shape===1){{
    for(const side of[-1,1])box(lamps,side*0.54,0.66,2.34,0.24,0.16,0.05,'#ff1808',lampsMat,MAT.TAILLIGHT);
  }}else{{
    box(lamps,0,0.66,2.56,1.62,0.06,0.05,'#ff1008',lampsMat,MAT.TAILLIGHT);
  }}

  if(tuning){{
    const sp=tuning.spoiler||0,bp=tuning.bumper||0,w=s.width,L=s.length,f=-L/2,k=L/2;
    const carb='#1a1e24',strut='#94a3b8';
    if(sp===1){{
      box(o,0,(s.roof+.95)*.48,k-.06,w*1.66,.07,.20,carb,oMat,MAT.CARBON);
    }}else if(sp===2){{
      for(const side of[-1,1])box(o,side*.46,(s.roof+.95)*.52,k-.14,.04,.30,.12,strut,oMat,MAT.METAL);
      box(o,0,(s.roof+.95)*.52+.17,k-.14,w*1.88,.045,.34,carb,oMat,MAT.CARBON);
      for(const side of[-1,1])box(o,side*w*.95,(s.roof+.95)*.52+.17,k-.14,.03,.18,.38,paint,oMat,MAT.PAINT);
    }}else if(sp===3){{
      for(const side of[-1,1])box(o,side*.54,(s.roof+.95)*.56,k+.04,.045,.48,.14,strut,oMat,MAT.METAL);
      box(o,0,(s.roof+.95)*.56+.25,k+.04,w*2.06,.05,.44,carb,oMat,MAT.CARBON);
      box(o,0,(s.roof+.95)*.56+.29,k+.22,w*2.06,.035,.06,paint,oMat,MAT.PAINT);
      for(const side of[-1,1])box(o,side*w*1.04,(s.roof+.95)*.56+.24,k+.04,.035,.28,.50,carb,oMat,MAT.CARBON);
    }}
    if(bp===1){{
      box(o,0,.22,f-.08,w*1.94,.04,.32,carb,oMat,MAT.CARBON);
      box(o,0,.24,k+.08,w*1.84,.06,.24,carb,oMat,MAT.CARBON);
    }}else if(bp===2){{
      box(o,0,.20,f-.12,w*2.04,.05,.40,carb,oMat,MAT.CARBON);
      for(const side of[-1,1])box(o,side*w*1.02,.40,f+.12,.08,.12,.22,carb,oMat,MAT.CARBON);
      box(o,0,.24,k+.12,w*1.94,.08,.30,carb,oMat,MAT.CARBON);
    }}else if(bp===3){{
      box(o,0,.18,f-.18,w*2.14,.05,.48,carb,oMat,MAT.CARBON);
      for(const side of[-1,1]){{
        box(o,side*.42,.34,f-.08,.02,.22,.02,strut,oMat,MAT.CHROME);
        box(o,side*w*1.04,.40,f+.08,.10,.16,.28,carb,oMat,MAT.CARBON);
      }}
      box(o,0,.24,k+.14,w*2.02,.10,.36,carb,oMat,MAT.CARBON);
      for(const fx of[-.58,-.20,.20,.58])box(o,fx,.20,k+.22,.03,.16,.24,carb,oMat,MAT.CARBON);
    }}
  }}
  return {{body:o,wheel:wStream.verts,lamps,bodyMat:new Float32Array(oMat),wheelMat:new Float32Array(wStream.mats),lampsMat:new Float32Array(lampsMat),spec:s}};
}}

/* Localized body deformation preserving topology & recalculating damaged face normals. */
function deform(body,zones){{
  const out=body.slice();
  const f=Math.min(1,(zones.FRONT||0)/100),rear=Math.min(1,(zones.REAR||0)/100),left=Math.min(1,(zones.LEFT||0)/100),right=Math.min(1,(zones.RIGHT||0)/100);
  for(let i=0;i<out.length;i+=9){{
    const x=body[i],y=body[i+1],z=body[i+2];
    const front=Math.max(0,Math.min(1,(-z-.7)/1.5)),back=Math.max(0,Math.min(1,(z-.7)/1.5)),side=Math.min(1,Math.abs(x)/.9),low=Math.max(.35,Math.min(1,(1.5-y)/1.1));
    out[i]=x-(x>0?right:-left)*.24*side*low;
    out[i+1]=y-(f*front+rear*back)*.10*low;
    out[i+2]=z+(f*front-rear*back)*.35*low;
    const tint=1-.22*Math.max(f*front,rear*back,(x<0?left:right)*side);
    out[i+6]*=tint;out[i+7]*=tint;out[i+8]*=tint;
  }}
  for(let i=0;i<out.length;i+=27){{
    if(Math.hypot(body[i+3],body[i+4],body[i+5])<.1)continue;
    const ax=out[i+9]-out[i],ay=out[i+10]-out[i+1],az=out[i+11]-out[i+2];
    const bx=out[i+18]-out[i],by=out[i+19]-out[i+1],bz=out[i+20]-out[i+2];
    const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx,l=Math.hypot(nx,ny,nz)||1;
    // Blend towards deformed normal only where actual vertex displacement occurred
    const d0=Math.hypot(out[i]-body[i],out[i+1]-body[i+1],out[i+2]-body[i+2]);
    if(d0>0.015){{
      for(let k=0;k<27;k+=9){{out[i+k+3]=nx/l;out[i+k+4]=ny/l;out[i+k+5]=nz/l;}}
    }}
  }}
  return out;
}}

/* Forzavista Showroom PBR Garage Preview */
let previewGL=null;
function preview(canvas,spec,paint,angle=0){{
  if(!previewGL){{
    const surface=document.createElement('canvas');
    const g=surface.getContext('webgl',{{alpha:true,antialias:true,preserveDrawingBuffer:true}});
    if(!g)return;
    const vs=`attribute vec3 P,N,C;attribute float M;uniform mat4 MVP,MOD;varying vec3 c,n,w;varying float mc;
      void main(){{vec4 wp=MOD*vec4(P,1.0);w=wp.xyz;n=mat3(MOD)*N;c=C;mc=M;gl_Position=MVP*vec4(P,1.0);}}`;
    const fs=`precision mediump float;uniform vec3 eye;varying vec3 c,n,w;varying float mc;
      vec3 studioEnv(vec3 r){{
        float y=clamp(r.y*0.5+0.5,0.0,1.0);
        vec3 base=mix(vec3(0.03,0.05,0.08),vec3(0.08,0.13,0.20),y);
        // Overhead twin Forza showroom softbox light strips
        float strip1=smoothstep(0.55,0.92,r.y)*smoothstep(0.45,0.12,abs(r.x-0.35))*1.8;
        float strip2=smoothstep(0.50,0.88,r.y)*smoothstep(0.45,0.12,abs(r.x+0.40))*1.4;
        // Cool cyan & warm amber horizon accent panels
        float horiz=exp(-abs(r.y)*6.5);
        vec3 sideGlow=mix(vec3(0.18,0.68,0.95),vec3(1.0,0.58,0.24),smoothstep(-0.6,0.6,r.x))*horiz*0.85;
        return base+vec3(0.92,0.96,1.0)*(strip1+strip2)+sideGlow;
      }}
      void main(){{
        vec3 N=normalize(n+vec3(0.0,0.0001,0.0));
        vec3 V=normalize(eye-w);
        vec3 R=reflect(-V,N);
        float ndv=max(dot(N,V),0.0);
        float fres=pow(1.0-ndv,4.0);
        // Emissive headlights, taillights, showroom floor glow ring
        if(mc>0.91){{
          vec3 em=(mc>0.94&&mc<0.97)?vec3(1.5,0.14,0.08):c*1.45;
          gl_FragColor=vec4(em/(em+vec3(0.55)),1.0);return;
        }}
        vec3 L1=normalize(vec3(0.55,0.82,0.45));
        vec3 L2=normalize(vec3(-0.75,0.45,-0.55));
        float d1=max(dot(N,L1),0.0),d2=max(dot(N,L2),0.0);
        vec3 H1=normalize(L1+V),H2=normalize(L2+V);
        vec3 env=studioEnv(R);
        vec3 colOut=c*(0.24+0.68*d1+0.25*d2);
        if(mc>0.09&&mc<0.16){{
          // Automotive metallic clearcoat lacquer
          float spec1=pow(max(dot(N,H1),0.0),72.0)*0.95;
          float spec2=pow(max(dot(N,H2),0.0),42.0)*0.45;
          float coat=0.08+0.78*fres;
          colOut=c*(0.26+0.74*d1+0.28*d2)+env*coat*0.72+vec3(0.95,0.98,1.0)*(spec1+spec2);
        }}else if(mc>0.65&&mc<0.72){{
          // Tinted reflective glass
          colOut=mix(c*0.28,env*1.15,0.22+0.72*fres)+vec3(1.0)*pow(max(dot(N,H1),0.0),110.0)*1.1;
        }}else if(mc>0.59&&mc<0.65){{
          // Chrome
          colOut=mix(c*0.22,env*1.25,0.78)+vec3(1.0)*pow(max(dot(N,H1),0.0),96.0)*1.2;
        }}else if(mc>0.47&&mc<0.58){{
          // Carbon / Brushed Alloy
          float isCarb=(mc<0.53)?1.0:0.0;
          float weave=isCarb*(0.88+0.12*sin(w.x*140.0)*cos(w.z*140.0));
          colOut=c*weave*(0.28+0.65*d1)+env*(isCarb>0.5?0.24:0.46)*(0.3+0.7*fres)+vec3(0.9,0.95,1.0)*pow(max(dot(N,H1),0.0),48.0)*0.6;
        }}else{{
          // Tire rubber / floor matte
          colOut=c*(0.26+0.62*d1+0.18*d2)+vec3(0.3,0.4,0.5)*fres*0.08;
        }}
        // ACES-like filmic tone mapping
        colOut=(colOut*(2.51*colOut+0.03))/(colOut*(2.43*colOut+0.59)+0.14);
        gl_FragColor=vec4(clamp(colOut,0.0,1.0),1.0);
      }}`;
    const p=g.createProgram();
    for(const[t,s]of[[g.VERTEX_SHADER,vs],[g.FRAGMENT_SHADER,fs]]){{
      const sh=g.createShader(t);g.shaderSource(sh,s);g.compileShader(sh);g.attachShader(p,sh);g.deleteShader(sh);
    }}
    g.linkProgram(p);
    g.enable(g.DEPTH_TEST);
    previewGL={{
      surface,g,p,
      att:['P','N','C','M'].map(n=>g.getAttribLocation(p,n)),
      uMVP:g.getUniformLocation(p,'MVP'),
      uMOD:g.getUniformLocation(p,'MOD'),
      uEye:g.getUniformLocation(p,'eye'),
      cache:new Map()
    }};
  }}
  const q=previewGL,g=q.g,key=spec.id+'|'+paint;
  if(!q.cache.has(key)){{
    const m=create(spec,paint),s=m.spec;
    // Interleave 10 floats (P3,N3,C3,M1) for showroom render
    const packed=[];
    const pushPart=(arr,matArr,ox,oy,oz,flipX)=>{{
      const vc=arr.length/9;
      for(let i=0;i<vc;i++){{
        const b=i*9;
        const px=flipX?-arr[b]:arr[b],py=arr[b+1],pz=flipX?-arr[b+2]:arr[b+2];
        const nx=flipX?-arr[b+3]:arr[b+3],ny=arr[b+4],nz=flipX?-arr[b+5]:arr[b+5];
        packed.push(px+ox,py+oy,pz+oz,nx,ny,nz,arr[b+6],arr[b+7],arr[b+8],matArr?matArr[i]:MAT.PAINT);
      }}
    }};
    pushPart(m.body,m.bodyMat,0,0,0,false);
    for(const side of[-1,1])for(const z of[s.front,s.rear])pushPart(m.wheel,m.wheelMat,side*s.track/2,s.radius+.02,z,side===1);
    // Sleek dark obsidian showroom turntable disc + glowing cyan accent ring
    const segs=32,R=3.15;
    for(let i=0;i<segs;i++){{
      const a0=i*Math.PI*2/segs,a1=(i+1)*Math.PI*2/segs;
      const c0=Math.cos(a0),s0=Math.sin(a0),c1=Math.cos(a1),s1=Math.sin(a1);
      // Inner shadow core -> glossy dark floor
      packed.push(0,.005,0,0,1,0,.02,.03,.04,MAT.RUBBER, c0*1.75,.005,s0*2.65,0,1,0,.04,.06,.09,MAT.GLASS, c1*1.75,.005,s1*2.65,0,1,0,.04,.06,.09,MAT.GLASS);
      // Outer turntable apron
      packed.push(c0*1.75,.004,s0*2.65,0,1,0,.05,.08,.11,MAT.GLASS, c0*R,.004,s0*R,0,1,0,.06,.10,.14,MAT.GLASS, c1*R,.004,s1*R,0,1,0,.06,.10,.14,MAT.GLASS);
      packed.push(c0*1.75,.004,s0*2.65,0,1,0,.05,.08,.11,MAT.GLASS, c1*R,.004,s1*R,0,1,0,.06,.10,.14,MAT.GLASS, c1*1.75,.004,s1*2.65,0,1,0,.05,.08,.11,MAT.GLASS);
      // Glowing rim accent ring
      packed.push(c0*(R-.05),.012,s0*(R-.05),0,1,0,.22,.82,.96,MAT.EMISSIVE, c0*R,.012,s0*R,0,1,0,.22,.82,.96,MAT.EMISSIVE, c1*R,.012,s1*R,0,1,0,.22,.82,.96,MAT.EMISSIVE);
    }}
    const buf=g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER,buf);
    g.bufferData(g.ARRAY_BUFFER,new Float32Array(packed),g.STATIC_DRAW);
    q.cache.set(key,{{buf,count:packed.length/10}});
  }}
  const W=canvas.width,H=canvas.height;
  if(q.surface.width!==W)q.surface.width=W;
  if(q.surface.height!==H)q.surface.height=H;
  g.viewport(0,0,W,H);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
  const norm=v=>{{const l=Math.hypot(...v)||1;return v.map(x=>x/l)}},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  const eye=[Math.sin(angle+.72)*5.35,1.68,Math.cos(angle+.72)*5.35],target=[0,.58,0];
  const z=norm(eye.map((v,i)=>v-target[i])),x=norm(cross([0,1,0],z)),y=cross(z,x);
  const V=[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1];
  const f=1/Math.tan(.33),a=W/H,n=.2,d=30,k=1/(n-d),P=[f/a,0,0,0,0,f,0,0,0,0,(d+n)*k,-1,0,0,2*d*n*k,0];
  const MVP=new Float32Array(16),ID=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
  for(let c=0;c<4;c++)for(let r=0;r<4;r++)MVP[c*4+r]=P[r]*V[c*4]+P[4+r]*V[c*4+1]+P[8+r]*V[c*4+2]+P[12+r]*V[c*4+3];
  g.useProgram(q.p);
  const item=q.cache.get(key);
  g.bindBuffer(g.ARRAY_BUFFER,item.buf);
  for(let i=0;i<3;i++){{g.enableVertexAttribArray(q.att[i]);g.vertexAttribPointer(q.att[i],3,g.FLOAT,false,40,i*12);}}
  if(q.att[3]>=0){{g.enableVertexAttribArray(q.att[3]);g.vertexAttribPointer(q.att[3],1,g.FLOAT,false,40,36);}}
  g.uniformMatrix4fv(q.uMVP,false,MVP);
  g.uniformMatrix4fv(q.uMOD,false,ID);
  g.uniform3fv(q.uEye,eye);
  g.drawArrays(g.TRIANGLES,0,item.count);
  const ctx=canvas.getContext('2d');
  if(ctx){{
    ctx.clearRect(0,0,W,H);
    const bg=ctx.createRadialGradient(W*0.5,H*0.25,10,W*0.5,H*0.65,W*0.7);
    bg.addColorStop(0,'#173142');bg.addColorStop(0.6,'#0a1822');bg.addColorStop(1,'#050c12');
    ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
    ctx.drawImage(q.surface,0,0);
  }}
}}

/* GLB / glTF 2.0 Binary Parser (9-float legacy compatibility for city_kit.glb & pro_circuit.glb) */
function _unpackGLBChunks(rawBuffer){{
  let buffer;
  if(rawBuffer instanceof ArrayBuffer)buffer=rawBuffer;
  else if(rawBuffer&&rawBuffer.buffer instanceof ArrayBuffer)buffer=rawBuffer.buffer.slice(rawBuffer.byteOffset,rawBuffer.byteOffset+rawBuffer.byteLength);
  else buffer=rawBuffer;
  const view=new DataView(buffer);
  const magic=view.getUint32(0,true);
  if(magic!==0x46546C67)throw Error('Gecersiz GLB formati: sihirli bayt uyusmuyor.');
  let offset=12,jsonChunk=null,binChunk=null;
  while(offset<buffer.byteLength){{
    const chunkLength=view.getUint32(offset,true);
    const chunkType=view.getUint32(offset+4,true);
    offset+=8;
    if(chunkType===0x4E4F534A)jsonChunk=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,offset,chunkLength)));
    else if(chunkType===0x004E4942)binChunk=buffer.slice(offset,offset+chunkLength);
    offset+=chunkLength;
  }}
  if(!jsonChunk||!binChunk)throw Error('GLB govdesi eksik: JSON veya BIN chunk bulunamadi.');
  const TYPE_COMPS={{SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}};
  function getAccessor(accIndex){{
    const acc=jsonChunk.accessors[accIndex],bv=jsonChunk.bufferViews[acc.bufferView];
    const byteOffset=(bv.byteOffset||0)+(acc.byteOffset||0);
    const numComps=TYPE_COMPS[acc.type],compType=acc.componentType;
    let data=null;
    if(compType===5126)data=new Float32Array(binChunk,byteOffset,acc.count*numComps);
    else if(compType===5123)data=new Uint16Array(binChunk,byteOffset,acc.count*numComps);
    else if(compType===5125)data=new Uint32Array(binChunk,byteOffset,acc.count*numComps);
    else if(compType===5121)data=new Uint8Array(binChunk,byteOffset,acc.count*numComps);
    return {{data,count:acc.count,numComps,componentType:compType,normalized:!!acc.normalized}};
  }}
  const nodeMap={{}};
  if(jsonChunk.nodes)jsonChunk.nodes.forEach(node=>{{if(node.mesh!==undefined&&node.name)nodeMap[node.mesh]=node.name;}});
  return {{gltf:jsonChunk,getAccessor,nodeMap}};
}}

function parseGLB(rawBuffer){{
  const {{gltf,getAccessor,nodeMap}}=_unpackGLBChunks(rawBuffer);
  const assets={{}};
  gltf.meshes.forEach((mesh,mIdx)=>{{
    const cleanName=(nodeMap[mIdx]||mesh.name||('mesh_'+mIdx)).replace(/\\.\\d+$/,'');
    const out=[];
    mesh.primitives.forEach(prim=>{{
      const posAcc=getAccessor(prim.attributes.POSITION);
      const normAcc=prim.attributes.NORMAL!==undefined?getAccessor(prim.attributes.NORMAL):null;
      const colAcc=prim.attributes.COLOR_1!==undefined?getAccessor(prim.attributes.COLOR_1):(prim.attributes.COLOR_0!==undefined?getAccessor(prim.attributes.COLOR_0):null);
      const indAcc=prim.indices!==undefined?getAccessor(prim.indices):null;
      const count=indAcc?indAcc.count:posAcc.count;
      for(let i=0;i<count;i++){{
        const vIdx=indAcc?indAcc.data[i]:i;
        const px=posAcc.data[vIdx*3],py=posAcc.data[vIdx*3+1],pz=posAcc.data[vIdx*3+2];
        let nx=0,ny=1,nz=0;
        if(normAcc){{nx=normAcc.data[vIdx*3];ny=normAcc.data[vIdx*3+1];nz=normAcc.data[vIdx*3+2];}}
        let cr=0.8,cg=0.8,cb=0.8;
        if(colAcc){{
          const cIdx=vIdx*colAcc.numComps;
          if(colAcc.normalized){{
            const maxVal=colAcc.componentType===5123?65535:255;
            cr=Math.min(1,Math.pow(colAcc.data[cIdx]/maxVal,0.4545));
            cg=Math.min(1,Math.pow(colAcc.data[cIdx+1]/maxVal,0.4545));
            cb=Math.min(1,Math.pow(colAcc.data[cIdx+2]/maxVal,0.4545));
          }}else{{cr=colAcc.data[cIdx];cg=colAcc.data[cIdx+1];cb=colAcc.data[cIdx+2];}}
        }}
        out.push(px,py,pz,nx,ny,nz,cr,cg,cb);
      }}
    }});
    assets[cleanName]=new Float32Array(out);
  }});
  return {{gltf,assets}};
}}

/* Forza PBR GLB Parser (12-float interleaved: P3, N3, C3*AO, UV2, MatCode1) */
function parseForzaGLB(rawBuffer){{
  const {{gltf,getAccessor,nodeMap}}=_unpackGLBChunks(rawBuffer);
  const assets={{}};
  gltf.meshes.forEach((mesh,mIdx)=>{{
    const cleanName=(nodeMap[mIdx]||mesh.name||('mesh_'+mIdx)).replace(/\\.\\d+$/,'');
    const out=[];
    mesh.primitives.forEach(prim=>{{
      const posAcc=getAccessor(prim.attributes.POSITION);
      const normAcc=prim.attributes.NORMAL!==undefined?getAccessor(prim.attributes.NORMAL):null;
      const uvAcc=prim.attributes.TEXCOORD_0!==undefined?getAccessor(prim.attributes.TEXCOORD_0):null;
      const colAcc=prim.attributes.COLOR_0!==undefined?getAccessor(prim.attributes.COLOR_0):null;
      const indAcc=prim.indices!==undefined?getAccessor(prim.indices):null;
      const count=indAcc?indAcc.count:posAcc.count;
      for(let i=0;i<count;i++){{
        const vIdx=indAcc?indAcc.data[i]:i;
        const px=posAcc.data[vIdx*3],py=posAcc.data[vIdx*3+1],pz=posAcc.data[vIdx*3+2];
        let nx=0,ny=1,nz=0;
        if(normAcc){{nx=normAcc.data[vIdx*3];ny=normAcc.data[vIdx*3+1];nz=normAcc.data[vIdx*3+2];}}
        let u=0,v=0;
        if(uvAcc){{u=uvAcc.data[vIdx*2];v=uvAcc.data[vIdx*2+1];}}
        let cr=0.8,cg=0.8,cb=0.8,mc=0.05;
        if(colAcc){{
          const cIdx=vIdx*colAcc.numComps;
          const maxVal=colAcc.normalized?(colAcc.componentType===5123?65535:255):1;
          cr=Math.min(1,Math.pow(colAcc.data[cIdx]/maxVal,0.4545));
          cg=Math.min(1,Math.pow(colAcc.data[cIdx+1]/maxVal,0.4545));
          cb=Math.min(1,Math.pow(colAcc.data[cIdx+2]/maxVal,0.4545));
          if(colAcc.numComps>=4)mc=colAcc.data[cIdx+3]/maxVal;
        }}
        out.push(px,py,pz,nx,ny,nz,cr,cg,cb,u,v,mc);
      }}
    }});
    assets[cleanName]=new Float32Array(out);
  }});
  return {{gltf,assets}};
}}

class CityChunkManager{{
  constructor(options={{}}){{
    this.districts=[
      {{id:'KIZIL_LIMAN',minX:-220,maxX:0,minZ:0,maxZ:220,name:'Kizil Liman'}},
      {{id:'BAKIR_HAT',minX:-220,maxX:0,minZ:-220,maxZ:0,name:'Bakir Hat'}},
      {{id:'CAM_SIRTI',minX:0,maxX:220,minZ:0,maxZ:220,name:'Cam Sirti'}},
      {{id:'TERSANE_KOYU',minX:0,maxX:220,minZ:-220,maxZ:0,name:'Tersane Koyu'}}
    ];
    this.assets=null;this.manifest=null;
  }}
  loadKit(glbBuffer,manifest){{
    const {{assets}}=parseGLB(glbBuffer);
    this.assets=assets;this.manifest=manifest||null;
    return this.assets;
  }}
  getDistrict(x,z){{
    for(const d of this.districts)if(x>=d.minX&&x<d.maxX&&z>=d.minZ&&z<d.maxZ)return d;
    return this.districts[0];
  }}
  buildChunks(world,kitAssets){{
    const assets=kitAssets||this.assets;
    const chunkData=new Map();
    for(const d of this.districts)chunkData.set(d.id,{{id:d.id,district:d,verts:[],bounds:[d.minX,-5,d.minZ,d.maxX,80,d.maxZ]}});
    const stamp=(assetKey,posX,posY,posZ,yaw=0,scaleX=1,scaleY=1,scaleZ=1)=>{{
      const asset=assets&&assets[assetKey];if(!asset)return;
      const d=this.getDistrict(posX,posZ),target=chunkData.get(d.id).verts;
      const cos=Math.cos(yaw),sin=Math.sin(yaw);
      for(let i=0;i<asset.length;i+=9){{
        const lx=asset[i]*scaleX,ly=asset[i+1]*scaleY,lz=asset[i+2]*scaleZ;
        const lnx=asset[i+3],lny=asset[i+4],lnz=asset[i+5];
        target.push(posX+lx*cos+lz*sin,posY+ly,posZ-lx*sin+lz*cos,lnx*cos+lnz*sin,lny,-lnx*sin+lnz*cos,asset[i+6],asset[i+7],asset[i+8]);
      }}
    }};
    if(assets){{
      for(const b of(world.buildings||[])){{
        let assetKey='SM_Bldg_Residential_Mid';
        if(b.type===0||b.h>35)assetKey='SM_Bldg_Commercial_High';
        else if(b.type===1)assetKey='SM_Bldg_Residential_Mid';
        else if(b.type===2)assetKey='SM_Bldg_Industrial_Warehouse';
        else assetKey='SM_Bldg_Commercial_High';
        const scaleX=b.w/20,scaleY=b.h/(assetKey==='SM_Bldg_Commercial_High'?55:(assetKey==='SM_Bldg_Industrial_Warehouse'?12:24)),scaleZ=b.d/20;
        stamp(assetKey,b.x,0,b.z,0,scaleX,scaleY,scaleZ);
      }}
      for(const v of(world.roads||[-160,-80,0,80,160]))for(let z=-180;z<=180;z+=40){{
        stamp('SM_Prop_StreetLight',v+13.5,0,z,0);
        stamp('SM_Prop_ConcreteBarrier',v-13.5,0,z,0);
      }}
      for(let z=-180;z<=180;z+=8)stamp('SM_Prop_HarborRailing',-202,0.3,z,0);
      stamp('SM_Road_Ramp',-80,0,32.5,0);
    }}
    const result=[];
    for(const[id,c]of chunkData.entries()){{
      result.push({{
        id,district:c.district,bounds:c.bounds,
        center:[(c.bounds[0]+c.bounds[3])/2,0,(c.bounds[2]+c.bounds[5])/2],
        vertices:new Float32Array(c.verts),count:c.verts.length/9,triangles:c.verts.length/27,
        isVisible(eye,maxDist=380){{const dx=this.center[0]-eye[0],dz=this.center[2]-eye[2];return(dx*dx+dz*dz)<=maxDist*maxDist;}}
      }});
    }}
    return result;
  }}
}}

/* Forza Night City Spatial Builder (12-float PBR + UV + AO chunks, <=4 draw calls total!) */
class ForzaCityBuilder{{
  constructor(){{
    this.districts=[
      {{id:'KIZIL_LIMAN',minX:-250,maxX:0,minZ:0,maxZ:250,name:'Kizil Liman'}},
      {{id:'BAKIR_HAT',minX:-250,maxX:0,minZ:-250,maxZ:0,name:'Bakir Hat'}},
      {{id:'CAM_SIRTI',minX:0,maxX:250,minZ:0,maxZ:250,name:'Cam Sirti'}},
      {{id:'TERSANE_KOYU',minX:0,maxX:250,minZ:-250,maxZ:0,name:'Tersane Koyu'}}
    ];
  }}
  getDistrict(x,z){{
    for(const d of this.districts)if(x>=d.minX&&x<d.maxX&&z>=d.minZ&&z<d.maxZ)return d;
    return this.districts[0];
  }}
  buildChunks(world,glbBuffer,groundAtFn){{
    const {{assets}}=parseForzaGLB(glbBuffer);
    const chunkData=new Map();
    for(const d of this.districts)chunkData.set(d.id,{{id:d.id,district:d,verts:[],bounds:[d.minX,-5,d.minZ,d.maxX,110,d.maxZ]}});
    const rawGAt=groundAtFn||(()=>0);
    // Keep urban sidewalks/buildings grounded at y=0 outside the real Çam Sırtı hillside terrain
    const gAt=(x,z)=>(x>52&&z>52)?rawGAt(x,z):0;

    const stamp=(assetKey,posX,posY,posZ,yaw=0,sx=1,sy=1,sz=1,tint=null)=>{{
      const asset=assets&&assets[assetKey];if(!asset)return;
      const d=this.getDistrict(posX,posZ),target=chunkData.get(d.id).verts;
      const cos=Math.cos(yaw),sin=Math.sin(yaw);
      const tr=tint?tint[0]:1,tg=tint?tint[1]:1,tb=tint?tint[2]:1;
      for(let i=0;i<asset.length;i+=12){{
        const lx=asset[i]*sx,ly=asset[i+1]*sy,lz=asset[i+2]*sz;
        const lnx=asset[i+3],lny=asset[i+4],lnz=asset[i+5];
        const mc=asset[i+11];
        const applyTint=(tint&&mc<0.85);
        target.push(
          posX+lx*cos+lz*sin, posY+ly, posZ-lx*sin+lz*cos,
          lnx*cos+lnz*sin, lny, -lnx*sin+lnz*cos,
          applyTint?Math.min(1,asset[i+6]*tr):asset[i+6],
          applyTint?Math.min(1,asset[i+7]*tg):asset[i+7],
          applyTint?Math.min(1,asset[i+8]*tb):asset[i+8],
          asset[i+9], asset[i+10], mc
        );
      }}
    }};

    const ROADS=world.roads||[-160,-80,0,80,160];

    // 1. Stamp all 62 world buildings with district-specific Forza architectural variety
    const bldgs=world.buildings||[];
    for(let bi=0;bi<bldgs.length;bi++){{
      const b=bldgs[bi];
      const d=this.getDistrict(b.x,b.z).id;
      const yaw=((bi*3+b.accent)%4)*(Math.PI*0.5);
      let key='FZ_Bldg_CoastalArtDeco',baseH=26.0,baseW=18.0;
      if(d==='BAKIR_HAT'){{
        if(b.h>30){{key=(bi%2===0)?'FZ_Tower_GlassApex':'FZ_Tower_MetroPlaza';baseH=key==='FZ_Tower_GlassApex'?56.0:50.0;baseW=20.0;}}
        else if(bi%4===0){{key='FZ_Bldg_ParkingDeck';baseH=16.0;baseW=20.0;}}
        else{{key='FZ_Tower_MetroPlaza';baseH=50.0;baseW=20.0;}}
      }}else if(d==='KIZIL_LIMAN'){{
        if(b.x<-110||b.type===2){{key='FZ_Bldg_HarborTerminal';baseH=12.5;baseW=24.0;}}
        else if(bi%3===0){{key='FZ_Bldg_ParkingDeck';baseH=16.0;baseW=20.0;}}
        else{{key='FZ_Bldg_CoastalArtDeco';baseH=26.0;baseW=18.0;}}
      }}else if(d==='TERSANE_KOYU'){{
        if(b.h>28){{key=(bi%2===0)?'FZ_Tower_GlassApex':'FZ_Tower_MetroPlaza';baseH=key==='FZ_Tower_GlassApex'?56.0:50.0;baseW=20.0;}}
        else{{key='FZ_Bldg_ModernLoft';baseH=24.0;baseW=18.0;}}
      }}else{{
        // CAM_SIRTI coastal & hillside modern towers/lofts
        if(b.h>32){{key='FZ_Tower_GlassApex';baseH=56.0;baseW=20.0;}}
        else if(bi%2===0){{key='FZ_Bldg_ModernLoft';baseH=24.0;baseW=18.0;}}
        else{{key='FZ_Bldg_CoastalArtDeco';baseH=26.0;baseW=18.0;}}
      }}
      const rot90=((bi*3+b.accent)%2)===1;
      const sx=((rot90?b.d:b.w)/baseW)*0.98,sz=((rot90?b.w:b.d)/baseW)*0.98;
      // Keep skyscrapers genuinely tall & dramatic!
      const sy=Math.max(0.65,Math.min(1.65,(b.h*1.12)/baseH));
      const gy=Math.max(0,gAt(b.x,b.z)-0.15);
      stamp(key,b.x,gy,b.z,yaw,sx,sy,sz);
    }}

    // 2. Curved Cobra-Head Streetlamps lining every boulevard (both sides, matching shader light pools!)
    for(const v of ROADS){{
      for(let z=-182;z<=186;z+=38){{
        if(ROADS.some(r=>Math.abs(z-r)<15))continue;
        const gyR=gAt(v+13.2,z),gyL=gAt(v-13.2,z);
        // Right side pole at v+13.2, arm points -X (over road) -> yaw=0
        stamp('FZ_Prop_CobraLamp',v+13.2,gyR,z,0);
        // Left side pole at v-13.2, arm points +X (over road) -> yaw=PI
        stamp('FZ_Prop_CobraLamp',v-13.2,gyL,z,Math.PI);
      }}
    }}
    // Cross-avenue cobra lamps (arm pointing inward over road)
    for(const v of ROADS){{
      for(let x=-182;x<=186;x+=38){{
        if(ROADS.some(r=>Math.abs(x-r)<15))continue;
        const gy1=gAt(x,v+13.2),gy2=gAt(x,v-13.2);
        stamp('FZ_Prop_CobraLamp',x,gy1,v+13.2,-Math.PI*0.5);
        stamp('FZ_Prop_CobraLamp',x,gy2,v-13.2,Math.PI*0.5);
      }}
    }}

    // 3. Cantilevered Traffic Signal Gantries at prime downtown/coastal intersections
    for(const ix of[-80,0,80])for(const iz of[-80,0,80]){{
      const gy=gAt(ix+13.4,iz+13.4);
      stamp('FZ_Prop_TrafficSignal',ix+13.4,gy,iz+13.4,0);
      stamp('FZ_Prop_TrafficSignal',ix-13.4,gAt(ix-13.4,iz-13.4),iz-13.4,Math.PI);
    }}

    // 4. Sculpted Steel-Truss Highway Directional Gantries (legs outside road at +/-13.4m!)
    for(const[gx,gz,yaw]of[[0,112,0],[0,-40,0],[-80,-42,0],[-80,-122,0],[80,-55,0],[80,-135,0],[160,-40,0],[-160,-115,0]]){{
      stamp('FZ_Prop_HighwayGantry',gx,gAt(gx,gz),gz,yaw);
    }}

    // 5. Glowing Urban Forza Sponsor Billboards on major boulevard corners
    for(const[bx,bz,yaw]of[[-18,95,0.22],[18,45,-0.22],[-98,-20,0.35],[-62,-98,-0.28],[98,-20,-0.32],[62,-100,0.28],[-142,20,0.25],[142,60,-0.25]]){{
      stamp('FZ_Prop_NeonBillboard',bx,gAt(bx,bz),bz,yaw,1.0,1.0,1.0);
    }}

    // 6. Modern Illuminated Glass Bus Shelters along major avenues (open toward road)
    for(const[sx,sz,yaw]of[[15.2,60,-Math.PI*0.5],[-15.2,-22,Math.PI*0.5],[-64.8,-60,-Math.PI*0.5],[95.2,-102,-Math.PI*0.5],[15.2,-102,-Math.PI*0.5],[-95.2,100,Math.PI*0.5]]){{
      stamp('FZ_Prop_BusShelter',sx,gAt(sx,sz),sz,yaw);
    }}

    // 7. Boulevard Trees in Parks & Coastal Avenues + Multi-Tier Pines on Çam Sırtı Touge
    for(const[cx,cz]of[[-120,40],[40,40]]){{
      for(const[dx,dz]of[[-18,-18],[18,-18],[-18,18],[18,18],[-17,0],[17,0],[0,-17],[0,17]]){{
        stamp('FZ_Prop_TreeBoulevard',cx+dx,gAt(cx+dx,cz+dz),cz+dz,(dx+dz)*0.4,1.05,1.15,1.05);
      }}
    }}
    // Avenue boulevard trees between streetlamps along central corridor & downtown
    for(const z of[-134,-54,24,48,132]){{
      stamp('FZ_Prop_TreeBoulevard',15.4,gAt(15.4,z),z,z*0.1,0.92,0.98,0.92);
      stamp('FZ_Prop_TreeBoulevard',-15.4,gAt(-15.4,z),z,-z*0.1,0.92,0.98,0.92);
    }}
    for(const z of[-138,-58,-22,22,128]){{
      stamp('FZ_Prop_TreeBoulevard',-64.6,gAt(-64.6,z),z,z*0.17,0.88,0.96,0.88);
      stamp('FZ_Prop_TreeBoulevard',-95.4,gAt(-95.4,z),z,-z*0.13,0.88,0.96,0.88);
    }}
    // Lush mountain touge pine forest on Çam Sırtı
    const pineLocs=[[55,75],[75,55],[60,110],[110,60],[95,95],[130,70],[70,130],[112,112],[140,120],[120,140],[165,85],[85,165],[155,155],[175,135],[135,175],[175,175],[100,145],[145,100],[62,148],[148,62]];
    for(let pi=0;pi<pineLocs.length;pi++){{
      const[px,pz]=pineLocs[pi],sc=0.95+(pi%4)*0.16;
      stamp('FZ_Prop_TreePine',px,gAt(px,pz),pz,pi*0.7,sc,sc*1.12,sc);
    }}

    // 8. Mountain Touge Corrugated W-Beam Guardrails (Çam Sırtı, skipping intersections!) & Highway Jersey Barriers
    for(let t=44;t<=176;t+=8){{
      if(ROADS.some(r=>Math.abs(t-r)<16))continue;
      stamp('FZ_Prop_Guardrail',67.5,gAt(67.5,t),t,0);
      stamp('FZ_Prop_Guardrail',t,gAt(t,67.5),67.5,Math.PI*0.5);
    }}
    for(let z=-178;z<=-18;z+=8){{
      if(ROADS.some(r=>Math.abs(z-r)<16))continue;
      stamp('FZ_Prop_JerseyBarrier',173.5,0,z,0);
    }}

    // 9. Kızıl Liman Waterfront Promenade Railings, Corrugated Shipping Containers & Monumental STS Cranes
    for(let z=-196;z<=196;z+=8)stamp('FZ_Prop_HarborRailing',-209.0,0.6,z,0);
    const cTints=[[0.86,0.14,0.18],[0.08,0.52,0.82],[0.92,0.50,0.08],[0.12,0.56,0.48],[0.78,0.22,0.26]];
    const contPos=[[-225,34,3],[-231,34,2],[-225,58,3],[-231,58,3],[-225,114,3],[-231,114,2],[-225,168,3],[-231,168,2],[-148,46,2],[-148,106,3],[-148,162,2]];
    for(let ci=0;ci<contPos.length;ci++){{
      const[cx,cz,levels]=contPos[ci];
      for(let lv=0;lv<levels;lv++){{
        stamp('FZ_Prop_Container',cx,0.05+lv*2.66,cz,0,1.0,1.0,1.0,cTints[(ci*3+lv*2)%cTints.length]);
      }}
    }}
    // 2 Iconic Monumental STS Harbor Gantry Cranes towering over Kızıl Liman!
    stamp('FZ_Prop_HarborCrane',-225,0.05,85,0);
    stamp('FZ_Prop_HarborCrane',-225,0.05,142,0);

    // 10. Sculpted Coastal Stunt Jump Ramp (low at z=45, peak 3.4m at z=20 matching core.js!)
    stamp('FZ_Prop_JumpRamp',-80,0,32.5,0);

    const result=[];
    for(const[id,c]of chunkData.entries()){{
      result.push({{
        id,district:c.district,bounds:c.bounds,
        center:[(c.bounds[0]+c.bounds[3])/2,0,(c.bounds[2]+c.bounds[5])/2],
        vertices:new Float32Array(c.verts),count:c.verts.length/12,triangles:c.verts.length/36,
        isVisible(eye,maxDist=440){{const dx=this.center[0]-eye[0],dz=this.center[2]-eye[2];return(dx*dx+dz*dz)<=maxDist*maxDist;}}
      }});
    }}
    return result;
  }}
}}

async function _gunzipB64(b64){{
  if(typeof DecompressionStream!=='undefined'){{
    try{{
      const u8=decodeBase64Bytes(b64);
      const ds=new DecompressionStream('gzip');
      const writer=ds.writable.getWriter();
      writer.write(u8);writer.close();
      const reader=ds.readable.getReader(),chunks=[];
      while(true){{const{{done,value}}=await reader.read();if(done)break;chunks.push(value);}}
      const total=chunks.reduce((s,c)=>s+c.length,0),res=new Uint8Array(total);
      let off=0;for(const c of chunks){{res.set(c,off);off+=c.length;}}
      return res.buffer;
    }}catch(err){{console.warn('DecompressionStream error:',err);}}
  }}
  if(typeof require!=='undefined'){{
    try{{
      const zlib=require('zlib');
      const uncompressed=zlib.gunzipSync(Buffer.from(b64,'base64'));
      return uncompressed.buffer.slice(uncompressed.byteOffset,uncompressed.byteOffset+uncompressed.byteLength);
    }}catch(_){{}}
  }}
  return null;
}}

const CITY_MANIFEST = {city_manifest};
const CITY_KIT_B64 = "{city_kit_b64}";
function getCityKitBuffer(){{
  if(typeof Buffer!=='undefined')return Buffer.from(CITY_KIT_B64,'base64');
  const u8=decodeBase64Bytes(CITY_KIT_B64);
  return u8.buffer;
}}

const FORZA_CITY_GZ_B64 = "{forza_city_gz_b64}";
function getForzaCityBuffer(){{return _gunzipB64(FORZA_CITY_GZ_B64);}}

const PRO_CIRCUIT_GZ_B64 = "{pro_circuit_gz_b64}";
function getProCircuitBuffer(){{return _gunzipB64(PRO_CIRCUIT_GZ_B64);}}

root.KiyiModels={{
  create,deform,preview,SPECS,MAT,
  parseGLB,parseForzaGLB,CityChunkManager,ForzaCityBuilder,
  CITY_MANIFEST,getCityKitBuffer,getForzaCityBuffer,getProCircuitBuffer
}};
if(typeof module!=='undefined')module.exports=root.KiyiModels;
}})(globalThis);
'''
    out_path = REPO / 'models.js'
    out_path.write_text(js, encoding='utf-8')
    print(f'SUCCESS: Wrote {out_path} ({len(js.encode("utf-8")) / 1024:.1f} KB)')


if __name__ == '__main__':
    main()

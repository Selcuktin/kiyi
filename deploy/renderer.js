/* KIYI 2.1 Forza-Grade WebGL PBR + Wet Asphalt + IBL + Analytical Streetlights + HDR Bloom Renderer. MIT. */
(function(root){'use strict';
const C=root.KiyiCore||(typeof require!=='undefined'?require('./core.js'):null);
const col=h=>Array.isArray(h)?h:[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const norm=v=>{let n=Math.hypot(...v)||1;return v.map(x=>x/n)};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];

// Material codes matching models.js & blender_forza_city.py
const MC={
  ASPHALT:0.02,
  CONCRETE:0.05,
  PAINT:0.12,
  GLASS_FACADE:0.20,
  RESI_FACADE:0.32,
  IND_FACADE:0.44,
  CARBON:0.50,
  METAL:0.56,
  CHROME:0.62,
  GLASS:0.68,
  WATER:0.73,
  FOLIAGE:0.78,
  RUBBER:0.82,
  SIGN_EMISSIVE:0.88,
  HEADLIGHT:0.93,
  TAILLIGHT:0.96,
  EMISSIVE:0.98
};

// 9-float legacy geometry helpers (for Pro GP, gates, gems, mockGL fallback)
function quad(o,a,b,c,d,h,n){n=n||norm(cross(b.map((v,i)=>v-a[i]),c.map((v,i)=>v-a[i])));h=col(h);for(const p of[a,b,c,a,c,d])o.push(...p,...n,...h)}
function tri(o,a,b,c,h,n){n=n||norm(cross(b.map((v,i)=>v-a[i]),c.map((v,i)=>v-a[i])));h=col(h);for(const p of[a,b,c])o.push(...p,...n,...h)}
function box(o,x,y,z,w,h,d,c){const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z-d/2,k=z+d/2;quad(o,[l,b,f],[r,b,f],[r,t,f],[l,t,f],c,[0,0,-1]);quad(o,[r,b,k],[l,b,k],[l,t,k],[r,t,k],c,[0,0,1]);quad(o,[r,b,f],[r,b,k],[r,t,k],[r,t,f],c,[1,0,0]);quad(o,[l,b,k],[l,b,f],[l,t,f],[l,t,k],c,[-1,0,0]);quad(o,[l,t,f],[r,t,f],[r,t,k],[l,t,k],c,[0,1,0]);}
function plane(o,x,y,z,w,d,c){quad(o,[x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2],c,[0,1,0]);}

// 12-float Forza PBR geometry helpers (P3, N3, C3, UV2, MatCode1)
function tri12(o,a,b,c,h,mc,n,uvs){
  n=n||norm(cross(b.map((v,i)=>v-a[i]),c.map((v,i)=>v-a[i])));
  h=col(h);
  const uv=uvs||[[0,0],[1,0],[0.5,1]];
  o.push(...a,...n,...h,uv[0][0],uv[0][1],mc);
  o.push(...b,...n,...h,uv[1][0],uv[1][1],mc);
  o.push(...c,...n,...h,uv[2][0],uv[2][1],mc);
}
function quad12(o,a,b,c,d,h,mc,n,uvs){
  n=n||norm(cross(b.map((v,i)=>v-a[i]),c.map((v,i)=>v-a[i])));
  const uv=uvs||[[0,0],[1,0],[1,1],[0,1]];
  tri12(o,a,b,c,h,mc,n,[uv[0],uv[1],uv[2]]);
  tri12(o,a,c,d,h,mc,n,[uv[0],uv[2],uv[3]]);
}
function box12(o,x,y,z,w,h,d,c,mc,uvRect){
  const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z-d/2,k=z+d/2;
  const uvs=uvRect?[[uvRect[0],uvRect[1]],[uvRect[2],uvRect[1]],[uvRect[2],uvRect[3]],[uvRect[0],uvRect[3]]]:undefined;
  quad12(o,[l,b,f],[r,b,f],[r,t,f],[l,t,f],c,mc,[0,0,-1],uvs);
  quad12(o,[r,b,k],[l,b,k],[l,t,k],[r,t,k],c,mc,[0,0,1],uvs);
  quad12(o,[r,b,f],[r,b,k],[r,t,k],[r,t,f],c,mc,[1,0,0],uvs);
  quad12(o,[l,b,k],[l,b,f],[l,t,f],[l,t,k],c,mc,[-1,0,0],uvs);
  quad12(o,[l,t,f],[r,t,f],[r,t,k],[l,t,k],c,MC.CONCRETE,[0,1,0]);
}
function plane12(o,x,y,z,w,d,c,mc){
  quad12(o,[x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2],c,mc,[0,1,0]);
}

/* PERF-02: scratch matrix ring — zero per-frame allocation */
const MATRICES=[];for(let i=0;i<64;i++)MATRICES.push(new Float32Array(16));let matCursor=0;
function scratch(){const m=MATRICES[matCursor];matCursor=(matCursor+1)&63;return m;}
const IDENTITY=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
const POSE={x:0,y:0,z:0,yaw:0,pitch:0,roll:0};
function xfPt(m,x,y,z){return[m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]];}
// Exact Blender-measured 3D lamp & exhaust anchor coordinates per vehicle shape (0=Phoenix, 1=Ford GT, 2=Audi e-tron)
const CAR_ANCHORS=[
  {head:[[-0.70,0.56,-2.31],[0.70,0.56,-2.31]],tail:[[-0.60,0.68,2.39],[0.60,0.68,2.39]],exhaustX:0.48,exhaustY:0.30,exhaustZ:2.38},
  {head:[[-0.73,0.59,-2.04],[0.73,0.59,-2.04]],tail:[[-0.74,0.64,2.34],[0.74,0.64,2.34]],exhaustX:0.14,exhaustY:0.52,exhaustZ:2.32},
  {head:[[-0.82,0.52,-2.18],[0.82,0.52,-2.18]],tail:[[-0.64,0.70,2.56],[0.64,0.70,2.56]],exhaustX:0.40,exhaustY:0.32,exhaustZ:2.52}
];
function at(x,y,z,yaw,pitch,roll){POSE.x=x;POSE.y=y;POSE.z=z;POSE.yaw=yaw||0;POSE.pitch=pitch||0;POSE.roll=roll||0;return POSE;}
function model(p,out){
  const o=out||scratch(),yaw=p&&p.yaw||0,pitch=p&&p.pitch||0,roll=p&&p.roll||0;
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
  o[0]=cy*cr-sy*sp*sr; o[1]=cp*sr;  o[2]=sy*cr+cy*sp*sr; o[3]=0;
  o[4]=-cy*sr-sy*sp*cr;o[5]=cp*cr;  o[6]=-sy*sr+cy*sp*cr;o[7]=0;
  o[8]=-sy*cp;         o[9]=-sp;    o[10]=cy*cp;         o[11]=0;
  o[12]=p&&p.x||0;     o[13]=p&&p.y||0; o[14]=p&&p.z||0; o[15]=1;
  return o;
}
function perspective(fovRad,aspect,out){
  const o=out||scratch(),f=1/Math.tan(fovRad/2),n=.55,d=950,k=1/(n-d);
  o[0]=f/aspect;o[1]=0;o[2]=0;o[3]=0;
  o[4]=0;o[5]=f;o[6]=0;o[7]=0;
  o[8]=0;o[9]=0;o[10]=(d+n)*k;o[11]=-1;
  o[12]=0;o[13]=0;o[14]=2*d*n*k;o[15]=0;
  return o;
}
function ortho(l,r,b,t,n,f,out){
  const o=out||scratch();
  o[0]=2/(r-l);o[1]=0;o[2]=0;o[3]=0;
  o[4]=0;o[5]=2/(t-b);o[6]=0;o[7]=0;
  o[8]=0;o[9]=0;o[10]=-2/(f-n);o[11]=0;
  o[12]=-(r+l)/(r-l);o[13]=-(t+b)/(t-b);o[14]=-(f+n)/(f-n);o[15]=1;
  return o;
}
/* 5 Photographic Atmosphere Presets (Midnight Underpass + HALCYON / Forza Coastal Realism) */
const ENV_PRESETS={
  underpass:{
    id:'underpass',label:'Gece Geçit',
    sunDir:norm([-0.46,0.34,-0.82]),
    sunCol:[0.72,0.78,0.92],
    skyZenith:[0.060,0.088,0.145],
    skyMid:[0.140,0.178,0.252],
    skyHorizon:[0.225,0.258,0.325],
    cloudLit:[0.34,0.38,0.45],
    cloudDark:[0.088,0.106,0.152],
    fogCol:[0.155,0.188,0.242],
    ambLow:[0.085,0.095,0.115],
    ambHigh:[0.25,0.30,0.39],
    waterShallow:[0.03,0.22,0.30],
    waterDeep:[0.012,0.06,0.13],
    nightMix:0.72,wetBoost:0.95,exposure:1.12
  },
  tropic:{
    id:'tropic',label:'Tropik',
    sunDir:norm([-0.54,0.54,-0.64]),
    sunCol:[1.46,1.35,1.16],
    skyZenith:[0.07,0.34,0.78],
    skyMid:[0.26,0.60,0.89],
    skyHorizon:[0.72,0.88,0.95],
    cloudLit:[1.06,1.03,0.99],
    cloudDark:[0.48,0.62,0.78],
    fogCol:[0.66,0.83,0.92],
    ambLow:[0.20,0.25,0.28],
    ambHigh:[0.46,0.66,0.88],
    waterShallow:[0.04,0.68,0.72],
    waterDeep:[0.012,0.20,0.36],
    nightMix:0.0,wetBoost:0.24,exposure:1.06
  },
  golden:{
    id:'golden',label:'Altın',
    sunDir:norm([-0.74,0.17,-0.65]),
    sunCol:[1.72,0.94,0.42],
    skyZenith:[0.13,0.22,0.48],
    skyMid:[0.50,0.38,0.52],
    skyHorizon:[0.98,0.60,0.32],
    cloudLit:[1.18,0.74,0.42],
    cloudDark:[0.30,0.25,0.42],
    fogCol:[0.82,0.56,0.42],
    ambLow:[0.19,0.15,0.14],
    ambHigh:[0.44,0.38,0.52],
    waterShallow:[0.06,0.42,0.46],
    waterDeep:[0.020,0.10,0.20],
    nightMix:0.28,wetBoost:0.50,exposure:1.08
  },
  morning:{
    id:'morning',label:'Sabah',
    sunDir:norm([0.66,0.27,-0.70]),
    sunCol:[1.38,1.20,0.98],
    skyZenith:[0.16,0.36,0.66],
    skyMid:[0.48,0.66,0.82],
    skyHorizon:[0.88,0.84,0.78],
    cloudLit:[1.08,0.99,0.91],
    cloudDark:[0.48,0.57,0.69],
    fogCol:[0.77,0.82,0.85],
    ambLow:[0.20,0.24,0.28],
    ambHigh:[0.48,0.62,0.78],
    waterShallow:[0.06,0.54,0.58],
    waterDeep:[0.018,0.16,0.28],
    nightMix:0.06,wetBoost:0.36,exposure:1.06
  },
  blue:{
    id:'blue',label:'Mavi Saat',
    sunDir:norm([-0.44,0.13,-0.89]),
    sunCol:[0.62,0.74,1.12],
    skyZenith:[0.018,0.048,0.135],
    skyMid:[0.068,0.135,0.29],
    skyHorizon:[0.26,0.20,0.34],
    cloudLit:[0.58,0.36,0.49],
    cloudDark:[0.055,0.095,0.19],
    fogCol:[0.10,0.15,0.27],
    ambLow:[0.075,0.095,0.155],
    ambHigh:[0.18,0.28,0.46],
    waterShallow:[0.02,0.18,0.30],
    waterDeep:[0.008,0.045,0.11],
    nightMix:0.95,wetBoost:0.78,exposure:1.10
  }
};
const BASIS={rx:1,ry:0,rz:0,ux:0,uy:1,uz:0,fx:0,fy:0,fz:-1};
function lookAt(e,t,out){
  const o=out||scratch();
  let zx=e[0]-t[0],zy=e[1]-t[1],zz=e[2]-t[2],n=Math.hypot(zx,zy,zz)||1;
  zx/=n;zy/=n;zz/=n;
  let xx=zz,xy=0,xz=-zx;n=Math.hypot(xx,xy,xz)||1;
  xx/=n;xy/=n;xz/=n;
  const yx=zy*xz-zz*xy,yy=zz*xx-zx*xz,yz=zx*xy-zy*xx;
  o[0]=xx;o[1]=yx;o[2]=zx;o[3]=0;
  o[4]=xy;o[5]=yy;o[6]=zy;o[7]=0;
  o[8]=xz;o[9]=yz;o[10]=zz;o[11]=0;
  o[12]=-(xx*e[0]+xy*e[1]+xz*e[2]);
  o[13]=-(yx*e[0]+yy*e[1]+yz*e[2]);
  o[14]=-(zx*e[0]+zy*e[1]+zz*e[2]);
  o[15]=1;
  BASIS.rx=xx;BASIS.ry=xy;BASIS.rz=xz;
  BASIS.ux=yx;BASIS.uy=yy;BASIS.uz=yz;
  BASIS.fx=-zx;BASIS.fy=-zy;BASIS.fz=-zz;
  return o;
}
function mul(a,b,out){
  const o=out||scratch();
  for(let c=0;c<4;c++)for(let r=0;r<4;r++){
    let s=0;for(let k=0;k<4;k++)s+=a[k*4+r]*b[c*4+k];
    o[c*4+r]=s;
  }
  return o;
}

/* ============================================================================
 * OFFLINE PROCEDURAL PBR TEXTURE SYNTHESIZERS (0 network requests, ~25ms boot)
 * ============================================================================ */
function _hash2(x,y){let n=Math.sin(x*127.1+y*311.7)*43758.5453123;return n-Math.floor(n);}
function _vnoise(x,y,p){
  const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi;
  const u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
  const x0=((xi%p)+p)%p,x1=(x0+1)%p,y0=((yi%p)+p)%p,y1=(y0+1)%p;
  const a=_hash2(x0,y0),b=_hash2(x1,y0),c=_hash2(x0,y1),d=_hash2(x1,y1);
  return (a+(b-a)*u)+((c-a)+(a-b-c+d)*u)*v;
}
function _fbm(x,y,p){
  return _vnoise(x,y,p)*0.55+_vnoise(x*2,y*2,p*2)*0.28+_vnoise(x*4,y*4,p*4)*0.17;
}

function createAsphaltTexture(g){
  const S=256,data=new Uint8Array(S*S*4),h=new Float32Array(S*S);
  // 1. Multi-scale aggregate heightfield + seamless puddle wetness map
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    const u=x/S,v=y/S;
    const fine=_hash2(x*1.3,y*1.7)*0.45+_vnoise(u*64,v*64,64)*0.35;
    const med=_vnoise(u*16,v*16,16)*0.20;
    // Subtle tar crack lines
    const cr=Math.abs(_vnoise(u*8,v*8,8)-0.5);
    const crack=cr<0.016?-0.35:0.0;
    h[y*S+x]=fine+med+crack;
  }
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    const u=x/S,v=y/S,idx=(y*S+x)*4;
    const hL=h[y*S+((x-1+S)%S)],hR=h[y*S+((x+1)%S)];
    const hD=h[((y-1+S)%S)*S+x],hU=h[((y+1)%S)*S+x];
    // Subtle longitudinal tire wear darken
    const laneTrack=Math.exp(-Math.pow((u-0.28)*7,2))+Math.exp(-Math.pow((u-0.72)*7,2));
    const grain=h[y*S+x];
    const alb=Math.max(16,Math.min(62,Math.round((0.095+grain*0.075-laneTrack*0.022)*255)));
    const nx=Math.max(-1,Math.min(1,(hL-hR)*1.8));
    const nz=Math.max(-1,Math.min(1,(hD-hU)*1.8));
    // Large, organic silky rain-puddle sheets (Midnight Underpass wet-road signature!)
    const macro=_vnoise(u*2,v*2,2)*0.64+_vnoise(u*4,v*4,4)*0.26+_vnoise(u*8,v*8,8)*0.10;
    const pud=Math.max(0,Math.min(1,(macro-0.36)*2.85+laneTrack*0.16));
    data[idx]=alb;
    data[idx+1]=Math.round((nx*0.5+0.5)*255);
    data[idx+2]=Math.round((nz*0.5+0.5)*255);
    data[idx+3]=Math.round(pud*255);
  }
  const tex=g.createTexture();
  g.bindTexture(g.TEXTURE_2D,tex);
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false);
  g.texImage2D(g.TEXTURE_2D,0,g.RGBA,S,S,0,g.RGBA,g.UNSIGNED_BYTE,data);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.REPEAT);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.REPEAT);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);
  g.generateMipmap(g.TEXTURE_2D);
  return tex;
}

function createFacadeAtlasTexture(g){
  const S=1024,cv=document.createElement('canvas');
  cv.width=S;cv.height=S;
  const ctx=cv.getContext('2d');
  // Base dark opaque fill (Alpha encodes emissive/lit window intensity!)
  ctx.clearRect(0,0,S,S);

  // Helper to paint pixels with controlled alpha (remember: WebGL premultiplied=false!)
  // Wait: Canvas 2D draws with alpha compositing; so we paint opaque colors first on a color canvas
  // and write exact emissive mask into alpha via ImageData for crystal-clean HDR control!
  const emCv=document.createElement('canvas');emCv.width=S;emCv.height=S;
  const ectx=emCv.getContext('2d');
  ectx.fillStyle='#000000';ectx.fillRect(0,0,S,S);

  // --- Q1 (Top-Left: 0..512, 0..512 -> UV u:0..0.5, v:0.5..1.0): GLASS CURTAIN WALL SKYSCRAPER ---
  ctx.fillStyle='#101824';ctx.fillRect(0,0,512,512);
  const cols=10,rows=16,cw=512/cols,rh=512/rows;
  for(let r=0;r<rows;r++){
    // Concrete/metal spandrel floor slab band
    ctx.fillStyle='#1b2432';ctx.fillRect(0,r*rh,512,rh*0.24);
    ctx.fillStyle='#2a3648';ctx.fillRect(0,r*rh,512,2);
    for(let c=0;c<cols;c++){
      const x=c*cw+3,y=r*rh+rh*0.26,w=cw-6,h=rh*0.70;
      const rnd=_hash2(c*3.1+1.7,r*5.3+2.1);
      const band=_hash2(Math.floor(c/2)*7.1,r*3.7);
      const isLit=(rnd>0.58)||(band>0.74&&rnd>0.26);
      if(isLit){
        // Realistic interior office room depth gradient (warm tungsten / crisp neutral LED / subtle cyan tech)
        const tint=_hash2(c*9.7,r*11.3);
        const grd=ctx.createLinearGradient(x,y,x,y+h);
        if(tint<0.55){grd.addColorStop(0,'#ffe7b8');grd.addColorStop(0.55,'#d9a35f');grd.addColorStop(1,'#5e4326');}
        else if(tint<0.85){grd.addColorStop(0,'#e8f4ff');grd.addColorStop(0.55,'#8ebad9');grd.addColorStop(1,'#364d63');}
        else{grd.addColorStop(0,'#aef2ff');grd.addColorStop(0.6,'#36b5d4');grd.addColorStop(1,'#184a61');}
        ctx.fillStyle=grd;ctx.fillRect(x,y,w,h);
        // Subtle venetian blinds / office desk silhouette
        if(_hash2(c+4,r+9)>0.52){
          ctx.fillStyle='rgba(10,16,24,0.42)';
          ctx.fillRect(x,y,w,h*0.32);
        }
        // Emissive mask (white = glowing room)
        const eVal=Math.round((0.55+0.45*_hash2(c+13,r+7))*255);
        ectx.fillStyle=`rgb(${eVal},${eVal},${eVal})`;
        ectx.fillRect(x+1,y+1,w-2,h-2);
      }else{
        // Dark tinted reflective curtain glass with subtle cool sky vertical gradient
        const grd=ctx.createLinearGradient(x,y,x,y+h);
        grd.addColorStop(0,'#17283b');grd.addColorStop(0.5,'#0e1b29');grd.addColorStop(1,'#1b2e42');
        ctx.fillStyle=grd;ctx.fillRect(x,y,w,h);
      }
      // Crisp anodized aluminum mullion frame
      ctx.strokeStyle='#2c3a4c';ctx.lineWidth=2;ctx.strokeRect(x,y,w,h);
    }
  }

  // --- Q2 (Top-Right: 512..1024, 0..512 -> UV u:0.5..1.0, v:0.5..1.0): ART-DECO / COASTAL RESIDENTIAL ---
  ctx.fillStyle='#2b2c32';ctx.fillRect(512,0,512,512);
  // Precast stone horizontal masonry courses & weathering
  for(let y=0;y<512;y+=16){
    ctx.fillStyle=(y%32===0)?'rgba(255,255,255,0.04)':'rgba(0,0,0,0.12)';
    ctx.fillRect(512,y,512,2);
  }
  const rCols=8,rRows=10,rcw=512/rCols,rrh=512/rRows;
  for(let r=0;r<rRows;r++){
    // Floor stringcourse ledge
    ctx.fillStyle='#3d3f47';ctx.fillRect(512,r*rrh,512,4);
    for(let c=0;c<rCols;c++){
      const x=512+c*rcw+10,y=r*rrh+10,w=rcw-20,h=rrh-18;
      // Deep recessed concrete window surround
      ctx.fillStyle='#191c22';ctx.fillRect(x-3,y-3,w+6,h+6);
      const rnd=_hash2(c*4.3+21,r*6.7+11);
      if(rnd>0.62){
        const warm=_hash2(c*7.1,r*9.2)>0.22;
        const grd=ctx.createLinearGradient(x,y,x,y+h);
        if(warm){grd.addColorStop(0,'#ffe1a6');grd.addColorStop(0.65,'#c98a42');grd.addColorStop(1,'#54371c');}
        else{grd.addColorStop(0,'#d4ecff');grd.addColorStop(0.65,'#72a2c4');grd.addColorStop(1,'#2d4357');}
        ctx.fillStyle=grd;ctx.fillRect(x,y,w,h);
        // Window muntin crossbars
        ctx.fillStyle='#1f232b';ctx.fillRect(x+w*0.5-1,y,2,h);ctx.fillRect(x,y+h*0.48,w,2);
        const ev=Math.round((0.52+0.42*rnd)*255);
        ectx.fillStyle=`rgb(${ev},${ev},${ev})`;ectx.fillRect(x+1,y+1,w-2,h-2);
      }else{
        ctx.fillStyle='#111a26';ctx.fillRect(x,y,w,h);
        ctx.fillStyle='#263344';ctx.fillRect(x,y,w,3);
      }
      // Concrete windowsill
      ctx.fillStyle='#4a4c54';ctx.fillRect(x-4,y+h+1,w+8,4);
    }
  }

  // --- Q3 (Bottom-Left: 0..512, 512..1024 -> UV u:0..0.5, v:0..0.5): INDUSTRIAL CORRUGATED CLADDING ---
  ctx.fillStyle='#242c36';ctx.fillRect(0,512,512,512);
  for(let x=0;x<512;x+=12){
    const g2=ctx.createLinearGradient(x,512,x+12,512);
    g2.addColorStop(0,'#1b222b');g2.addColorStop(0.4,'#343f4d');g2.addColorStop(0.8,'#26303c');g2.addColorStop(1,'#161c24');
    ctx.fillStyle=g2;ctx.fillRect(x,512,12,512);
  }
  // Horizontal steel girder bands + hazard stripe at bottom + glowing upper clerestory strip
  for(const hy of[560,720,880]){
    ctx.fillStyle='#171d26';ctx.fillRect(0,hy,512,10);
  }
  // Clerestory amber factory windows near top of Q3
  for(let c=0;c<8;c++){
    const wx=c*64+10,wy=580,ww=44,wh=22;
    ctx.fillStyle='#ffd27a';ctx.fillRect(wx,wy,ww,wh);
    ctx.strokeStyle='#18202a';ctx.lineWidth=3;ctx.strokeRect(wx,wy,ww,wh);
    ectx.fillStyle='rgb(175,175,175)';ectx.fillRect(wx+2,wy+2,ww-4,wh-4);
  }
  // Industrial yellow-black diagonal safety stripe near base
  ctx.save();ctx.beginPath();ctx.rect(0,982,512,42);ctx.clip();
  ctx.fillStyle='#14181f';ctx.fillRect(0,982,512,42);
  ctx.fillStyle='#d99b16';
  for(let x=-48;x<560;x+=36){ctx.beginPath();ctx.moveTo(x,1024);ctx.lineTo(x+18,1024);ctx.lineTo(x+38,982);ctx.lineTo(x+20,982);ctx.closePath();ctx.fill();}
  ctx.restore();

  // --- Q4 (Bottom-Right: 512..1024, 512..1024 -> UV u:0.5..1.0, v:0..0.5): HIGHWAY SIGNS & BILLBOARDS ---
  // Top-Left Highway Sign (u: 0.50..0.75, v: 0.25..0.50 -> canvas x:512..768, y:512..768)
  ctx.fillStyle='#065f46';ctx.fillRect(512,512,256,256);
  ctx.strokeStyle='#ecfdf5';ctx.lineWidth=8;ctx.strokeRect(522,522,236,236);
  ctx.fillStyle='#047857';ctx.fillRect(528,528,224,224);
  ctx.fillStyle='#fbbf24';ctx.fillRect(542,542,74,34);
  ctx.fillStyle='#0f172a';ctx.font='900 20px system-ui,sans-serif';ctx.textAlign='center';ctx.fillText('D-100',579,566);
  ctx.fillStyle='#ffffff';ctx.font='900 30px system-ui,sans-serif';ctx.fillText('KIZIL LİMAN',640,624);
  ctx.fillStyle='#a7f3d0';ctx.font='800 22px system-ui,sans-serif';ctx.fillText('BAKIR HAT · MERKEZ',640,664);
  ctx.fillStyle='#ffffff';ctx.font='900 44px system-ui,sans-serif';ctx.fillText('↖    ↑',640,726);
  ectx.fillStyle='rgb(160,160,160)';ectx.fillRect(518,518,244,244);

  // Top-Right Expressway Sign (u: 0.75..1.00, v: 0.25..0.50 -> canvas x:768..1024, y:512..768)
  ctx.fillStyle='#0c4a6e';ctx.fillRect(768,512,256,256);
  ctx.strokeStyle='#e0f2fe';ctx.lineWidth=8;ctx.strokeRect(778,522,236,236);
  ctx.fillStyle='#0369a1';ctx.fillRect(784,528,224,224);
  ctx.fillStyle='#10b981';ctx.fillRect(798,542,68,34);
  ctx.fillStyle='#ffffff';ctx.font='900 20px system-ui,sans-serif';ctx.fillText('E-80',832,566);
  ctx.fillStyle='#ffffff';ctx.font='900 30px system-ui,sans-serif';ctx.fillText('ÇAM SIRTI',896,624);
  ctx.fillStyle='#bae6fd';ctx.font='800 22px system-ui,sans-serif';ctx.fillText('TERSANE KOYU · GP',896,664);
  ctx.fillStyle='#fde047';ctx.font='900 44px system-ui,sans-serif';ctx.fillText('↑    ↗',896,726);
  ectx.fillStyle='rgb(165,165,165)';ectx.fillRect(774,518,244,244);

  // Bottom Forza Motorsport Neon Billboard (u: 0.50..1.00, v: 0.0..0.25 -> canvas x:512..1024, y:768..1024)
  const bgB=ctx.createLinearGradient(512,768,1024,1024);
  bgB.addColorStop(0,'#090d1a');bgB.addColorStop(0.5,'#1b0e2e');bgB.addColorStop(1,'#092032');
  ctx.fillStyle=bgB;ctx.fillRect(512,768,512,256);
  // Diagonal cyber speed streaks
  ctx.strokeStyle='#00e5ff';ctx.lineWidth=6;
  ctx.beginPath();ctx.moveTo(520,990);ctx.lineTo(1010,795);ctx.stroke();
  ctx.strokeStyle='#ff2a85';ctx.lineWidth=4;
  ctx.beginPath();ctx.moveTo(520,1012);ctx.lineTo(1010,818);ctx.stroke();
  ctx.strokeStyle='#fbbf24';ctx.lineWidth=3;ctx.strokeRect(524,780,488,232);
  ctx.fillStyle='#ffffff';ctx.font='italic 900 62px Arial Black,Impact,sans-serif';ctx.textAlign='center';
  ctx.fillText('KIYI // 02',768,878);
  ctx.fillStyle='#38bdf8';ctx.font='900 28px system-ui,sans-serif';
  ctx.fillText('MIDNIGHT HORIZON GRAND PRIX',768,934);
  ctx.fillStyle='#fbbf24';ctx.font='800 20px system-ui,sans-serif';
  ctx.fillText('APEX TUNING  ·  TURBO WORKS  ·  NIGHT CIRCUIT',768,980);
  ectx.fillStyle='rgb(225,225,225)';ectx.fillRect(520,776,496,240);

  // Merge color RGB + emissive mask into RGBA pixel buffer
  const cImg=ctx.getImageData(0,0,S,S).data;
  const eImg=ectx.getImageData(0,0,S,S).data;
  const out=new Uint8Array(S*S*4);
  for(let i=0;i<S*S*4;i+=4){
    out[i]=cImg[i];out[i+1]=cImg[i+1];out[i+2]=cImg[i+2];out[i+3]=eImg[i];
  }
  const tex=g.createTexture();
  g.bindTexture(g.TEXTURE_2D,tex);
  // glTF 2.0 TEXCOORD_0 already uses top-left (0,0) origin matching Canvas 2D — do NOT flip Y!
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false);
  g.texImage2D(g.TEXTURE_2D,0,g.RGBA,S,S,0,g.RGBA,g.UNSIGNED_BYTE,out);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);
  g.generateMipmap(g.TEXTURE_2D);
  return tex;
}

function createSkyEnvTexture(g,preset,existingTex=null){
  const P=preset||ENV_PRESETS.tropic;
  const W=256,H=128,cv=document.createElement('canvas');
  cv.width=W;cv.height=H;
  const ctx=cv.getContext('2d');
  const toCss=(c,a=1)=>`rgba(${Math.min(255,Math.round(c[0]*255))},${Math.min(255,Math.round(c[1]*255))},${Math.min(255,Math.round(c[2]*255))},${a})`;
  const sky=ctx.createLinearGradient(0,0,0,H);
  sky.addColorStop(0.00,toCss(P.skyZenith));
  sky.addColorStop(0.32,toCss(P.skyMid));
  sky.addColorStop(0.49,toCss(P.skyHorizon));
  sky.addColorStop(0.52,toCss(P.waterShallow));
  sky.addColorStop(0.68,toCss(P.waterDeep));
  sky.addColorStop(1.00,toCss(P.ambLow));
  ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);

  // Soft sunlit cumulus clouds band across upper dome for realistic car clearcoat sky reflections!
  for(let i=0;i<18;i++){
    const cx=((i*43+17)%W),cy=H*(0.16+((i*29)%26)/100),rx=24+(i%4)*12,ry=7+(i%3)*4;
    const cg=ctx.createRadialGradient(cx,cy,2,cx,cy,rx);
    cg.addColorStop(0,toCss(P.cloudLit,0.72));
    cg.addColorStop(0.6,toCss(P.cloudDark,0.28));
    cg.addColorStop(1,'rgba(0,0,0,0)');
    ctx.save();ctx.translate(cx,cy);ctx.scale(1,ry/rx);ctx.translate(-cx,-cy);
    ctx.fillStyle=cg;ctx.fillRect(cx-rx,cy-rx,rx*2,rx*2);ctx.restore();
  }
  // Bright solar reflection highlight on equirectangular dome at exact uSunDir!
  const az=Math.atan2(P.sunDir[2],P.sunDir[0]);
  const sunU=(az/(2*Math.PI)+0.5)*W;
  const sunV=(Math.acos(Math.max(-1,Math.min(1,P.sunDir[1])))/Math.PI)*H;
  const sg=ctx.createRadialGradient(sunU,sunV,1,sunU,sunV,46);
  sg.addColorStop(0,toCss([Math.min(1,P.sunCol[0]),Math.min(1,P.sunCol[1]),Math.min(1,P.sunCol[2])],1.0));
  sg.addColorStop(0.24,toCss(P.cloudLit,0.62));
  sg.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=sg;ctx.fillRect(sunU-48,sunV-48,96,96);

  // Subtle horizon coastal mountain & city bounce band
  ctx.fillStyle=toCss(P.nightMix>0.5?[0.05,0.09,0.16]:[0.18,0.26,0.24],0.55);
  ctx.fillRect(0,H*0.47,W,H*0.045);

  const tex=existingTex||g.createTexture();
  g.bindTexture(g.TEXTURE_2D,tex);
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false);
  g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,cv);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.REPEAT);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);
  return tex;
}

/* ============================================================================
 * PARTICLE POOL (Fixed 2048 SoA, zero per-frame allocation, 2 draw calls)
 * ============================================================================ */
const SPARK=0,SMOKE=1,DUST=2,NITRO=3,BACKFIRE=4,WATER=5,DEBRIS=6,SPEED_STREAK=7,CORNERS=[-1,-1,1,-1,1,1,-1,-1,1,1,-1,1];
class ParticlePool{
  constructor(gl,capacity=2048){
    this.gl=gl;this.capacity=capacity|0;const n=this.capacity;
    this.x=new Float32Array(n);this.y=new Float32Array(n);this.z=new Float32Array(n);
    this.vx=new Float32Array(n);this.vy=new Float32Array(n);this.vz=new Float32Array(n);
    this.life=new Float32Array(n);this.max=new Float32Array(n);
    this.size=new Float32Array(n);this.grow=new Float32Array(n);
    this.r=new Float32Array(n);this.g=new Float32Array(n);this.b=new Float32Array(n);
    this.kind=new Uint8Array(n);
    this.alive=0;this.spawned=0;this.dropped=0;this.sparkVerts=0;this.smokeVerts=0;this.seed=20260908;
    this.vertices=new Float32Array(n*54);
    if(gl){this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,this.vertices,gl.DYNAMIC_DRAW);}
  }
  get count(){return this.alive;}
  rnd(){this.seed=(this.seed*1664525+1013904223)>>>0;return this.seed/4294967296;}
  clear(){this.alive=0;this.spawned=0;this.dropped=0;this.sparkVerts=0;this.smokeVerts=0;}
  move(a,b){this.x[a]=this.x[b];this.y[a]=this.y[b];this.z[a]=this.z[b];this.vx[a]=this.vx[b];this.vy[a]=this.vy[b];this.vz[a]=this.vz[b];this.life[a]=this.life[b];this.max[a]=this.max[b];this.size[a]=this.size[b];this.grow[a]=this.grow[b];this.r[a]=this.r[b];this.g[a]=this.g[b];this.b[a]=this.b[b];this.kind[a]=this.kind[b];}
  spawn(kind,x,y,z,vx,vy,vz,life,size,grow,r,g,b){if(this.alive>=this.capacity){this.dropped++;return false;}const i=this.alive++;this.kind[i]=kind;this.x[i]=x;this.y[i]=y;this.z[i]=z;this.vx[i]=vx;this.vy[i]=vy;this.vz[i]=vz;this.life[i]=life;this.max[i]=life;this.size[i]=size;this.grow[i]=grow;this.r[i]=r;this.g[i]=g;this.b[i]=b;this.spawned++;return true;}
  burst(x,y,z,nx,nz,sparks=0,smoke=0,strength=1,debris=0){
    const s=Math.max(.25,strength);
    for(let i=0;i<sparks;i++){const a=(this.rnd()-.5)*2.2,ca=Math.cos(a),sa=Math.sin(a),dx=-nx*ca+nz*sa,dz=-nz*ca-nx*sa,sp=3+this.rnd()*9*s;this.spawn(SPARK,x,y,z,dx*sp,1.4+this.rnd()*4.2*s,dz*sp,.16+this.rnd()*.3,.05+this.rnd()*.05,-.02,1,.82+this.rnd()*.18,.30);}
    for(let i=0;i<smoke;i++){const a=this.rnd()*6.28318,sp=.25+this.rnd()*.7;this.spawn(SMOKE,x+(this.rnd()-.5)*.2,y+.15+this.rnd()*.2,z+(this.rnd()-.5)*.2,Math.cos(a)*sp,.6+this.rnd()*.8,Math.sin(a)*sp,.38+this.rnd()*.28,.12+this.rnd()*.06,.24,.45,.48,.52);}
    for(let i=0;i<debris;i++){const a=this.rnd()*6.28318,sp=2+this.rnd()*6*s;this.spawn(DEBRIS,x+(this.rnd()-.5)*.4,y+.3+this.rnd()*.4,z+(this.rnd()-.5)*.4,Math.cos(a)*sp,2+this.rnd()*3*s,Math.sin(a)*sp,.4+this.rnd()*.4,.07+this.rnd()*.05,-.02,.18,.19,.22);}
    return this;
  }
  trail(x,y,z,intensity=1){if(!(intensity>0))return this;const n=intensity>.7?2:1;for(let i=0;i<n;i++)this.spawn(DUST,x+(this.rnd()-.5)*.42,y+.08+this.rnd()*.1,z+(this.rnd()-.5)*.42,(this.rnd()-.5)*.45,.25+this.rnd()*.35,(this.rnd()-.5)*.45,.32+this.rnd()*.28*intensity,.14+this.rnd()*.08,.36,.72,.76,.80);return this;}
  sprayPlume(x,y,z,yaw,speedRatio=0.6,wetBoost=0.35){
    if(speedRatio<0.28)return this;
    const sy=Math.sin(yaw),cy=Math.cos(yaw),rx=cy,rz=sy;
    const bx=x-sy*1.45,bz=z+cy*1.45,inten=Math.min(1,speedRatio*(0.45+wetBoost));
    for(const side of[-0.88,0.88]){
      if(this.rnd()>0.58*inten)continue;
      const sx=bx+rx*side+(this.rnd()-.5)*.22,sz=bz+rz*side+(this.rnd()-.5)*.22;
      const back=2.2+speedRatio*4.5;
      this.spawn(WATER,sx,y+0.12+this.rnd()*0.12,sz,-sy*back+(this.rnd()-.5)*1.2,0.65+this.rnd()*1.15*inten,cy*back+(this.rnd()-.5)*1.2,0.28+this.rnd()*0.26,0.14+this.rnd()*0.10,0.48,0.88,0.94,0.98);
    }
    return this;
  }
  nitroTrail(x,y,z,yaw,intensity=1,pitch=0){if(!(intensity>0))return this;const s=Math.sin(yaw),c=Math.cos(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);const fx=s*cp,fy=sp,fz=-c*cp;const bx=x-fx*2.38,by=y+.38-fy*2.38,bz=z-fz*2.38;for(let i=0;i<2;i++){const spb=14+this.rnd()*8;this.spawn(NITRO,bx+(this.rnd()-.5)*.28,by+(this.rnd()-.5)*.08,bz+(this.rnd()-.5)*.28,-fx*spb,-fy*spb+(this.rnd()-.5)*.3,-fz*spb,.07+this.rnd()*.06,.13+this.rnd()*.08,-.6,.22,.82,1.0);}return this;}
  backfireBurst(x,y,z,yaw,count=2,pitch=0){const s=Math.sin(yaw),c=Math.cos(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);const fx=s*cp,fy=sp,fz=-c*cp;const bx=x-fx*2.38,by=y+.38-fy*2.38,bz=z-fz*2.38;for(let i=0;i<count*3;i++){const spb=7+this.rnd()*9;this.spawn(BACKFIRE,bx+(this.rnd()-.5)*.26,by+(this.rnd()-.5)*.10,bz+(this.rnd()-.5)*.26,-fx*spb+(this.rnd()-.5)*1.5,-fy*spb+(this.rnd()-.5)*1.0,-fz*spb+(this.rnd()-.5)*1.5,.06+this.rnd()*.07,.20+this.rnd()*.12,-1.2,1.0,.52,.12);}for(let i=0;i<count*2;i++){const spb=5+this.rnd()*7;this.spawn(SPARK,bx,by,bz,-fx*spb+(this.rnd()-.5)*2.5,1+this.rnd()*2.5,-fz*spb+(this.rnd()-.5)*2.5,.14+this.rnd()*.16,.05,-.04,1,.85,.35);}return this;}
  speedStreaks(camEye,camTarget,count=2){let dx=camTarget[0]-camEye[0],dy=camTarget[1]-camEye[1],dz=camTarget[2]-camEye[2];const len=Math.hypot(dx,dy,dz)||1;dx/=len;dy/=len;dz/=len;const rx=BASIS.rx,ry=BASIS.ry,rz=BASIS.rz,ux=BASIS.ux,uy=BASIS.uy,uz=BASIS.uz;for(let i=0;i<count;i++){const angle=this.rnd()*6.28318,r=5.5+this.rnd()*7,d=7+this.rnd()*16;const px=camEye[0]+dx*d+rx*Math.cos(angle)*r+ux*Math.sin(angle)*r,py=camEye[1]+dy*d+ry*Math.cos(angle)*r+uy*Math.sin(angle)*r,pz=camEye[2]+dz*d+rz*Math.cos(angle)*r+uz*Math.sin(angle)*r;const sp=-26-this.rnd()*22;this.spawn(SPEED_STREAK,px,py,pz,dx*sp,dy*sp,dz*sp,.07+this.rnd()*.07,.05,.01,.88,.95,1);}return this;}
  update(dt){
    if(!(dt>0))return this;
    for(let i=0;i<this.alive;i++){
      this.life[i]-=dt;
      if(this.life[i]<=0){this.alive--;if(i<this.alive)this.move(i,this.alive);i--;continue;}
      const k=this.kind[i];
      if(k===SPARK||k===DEBRIS){this.vy[i]-=(k===DEBRIS?22:16)*dt;this.vx[i]*=Math.max(0,1-2.2*dt);this.vz[i]*=Math.max(0,1-2.2*dt);}
      else if(k===NITRO||k===BACKFIRE||k===SPEED_STREAK){this.vx[i]*=Math.max(0,1-.5*dt);this.vz[i]*=Math.max(0,1-.5*dt);}
      else{this.vy[i]*=Math.max(0,1-1.1*dt);this.vx[i]*=Math.max(0,1-1.7*dt);this.vz[i]*=Math.max(0,1-1.7*dt);}
      this.x[i]+=this.vx[i]*dt;this.y[i]+=this.vy[i]*dt;this.z[i]+=this.vz[i]*dt;
      if(this.y[i]<.05&&k!==SPEED_STREAK){this.y[i]=.05;if(k===SPARK||k===DEBRIS){this.vy[i]=-this.vy[i]*(k===DEBRIS?.15:.3);this.vx[i]*=.7;this.vz[i]*=.7;}else this.vy[i]=Math.abs(this.vy[i])*.15;}
      const sz=Math.min(.42,this.size[i]+this.grow[i]*dt);this.size[i]=sz<.01?.01:sz;
    }
    return this;
  }
  quadAt(i,ptr,cr,cg,cb,camEye){
    const v=this.vertices,x=this.x[i],y=this.y[i],z=this.z[i];let s=this.size[i];
    if(camEye){const d=Math.hypot(x-camEye[0],y-camEye[1],z-camEye[2]);if(d<2.4)s*=Math.max(0,(d-.7)/1.7);}
    for(let c=0;c<6;c++){
      const cx=CORNERS[c*2],cy=CORNERS[c*2+1],ox=cx*s,oy=cy*s;
      v[ptr++]=x+BASIS.rx*ox+BASIS.ux*oy;v[ptr++]=y+BASIS.ry*ox+BASIS.uy*oy;v[ptr++]=z+BASIS.rz*ox+BASIS.uz*oy;
      v[ptr++]=cx;v[ptr++]=cy;v[ptr++]=2.0;v[ptr++]=cr;v[ptr++]=cg;v[ptr++]=cb;
    }
    return ptr;
  }
  flush(camEye){
    this.sparkVerts=0;this.smokeVerts=0;if(!this.alive)return this;
    let ptr=0;
    for(let i=0;i<this.alive;i++){const k=this.kind[i];if(k===SPARK||k===NITRO||k===BACKFIRE||k===SPEED_STREAK){const f=this.life[i]/(this.max[i]||1);ptr=this.quadAt(i,ptr,this.r[i]*f,this.g[i]*f,this.b[i]*f,camEye);this.sparkVerts+=6;}}
    for(let i=0;i<this.alive;i++){const k=this.kind[i];if(k!==SPARK&&k!==NITRO&&k!==BACKFIRE&&k!==SPEED_STREAK){const f=this.life[i]/(this.max[i]||1),m=1-f;ptr=this.quadAt(i,ptr,this.r[i]*f+.78*m,this.g[i]*f+.82*m,this.b[i]*f+.86*m,camEye);this.smokeVerts+=6;}}
    const g=this.gl;if(g){g.bindBuffer(g.ARRAY_BUFFER,this.buffer);g.bufferSubData(g.ARRAY_BUFFER,0,this.vertices.subarray(0,ptr));}
    return this;
  }
  draw(renderer){
    if(!this.sparkVerts&&!this.smokeVerts)return 0;
    const g=this.gl,st=renderer.stats;
    g.bindBuffer(g.ARRAY_BUFFER,this.buffer);
    renderer.bindAttributes9();
    g.uniformMatrix4fv(renderer.u.M,false,IDENTITY);
    g.uniform1f(renderer.u.ghost,0);
    let draws=0;
    if(this.sparkVerts){g.blendFunc(g.SRC_ALPHA,g.ONE);g.uniform1f(renderer.u.alpha,.95);g.drawArrays(g.TRIANGLES,0,this.sparkVerts);draws++;st.draws++;st.triangles+=this.sparkVerts/3;}
    if(this.smokeVerts){g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);g.uniform1f(renderer.u.alpha,.20);g.drawArrays(g.TRIANGLES,this.sparkVerts,this.smokeVerts);draws++;st.draws++;st.triangles+=this.smokeVerts/3;}
    g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);
    return draws;
  }
}

/* ============================================================================
 * GLSL SHADERS — PHOTOREALISTIC COASTAL PBR + PLANAR REFLECTIONS + PCF SHADOWS + RAYLEIGH SKY
 * ============================================================================ */
const SHADOW_VS=`
attribute vec3 P;
uniform mat4 uLightVP,M;
varying float vDepth;
void main(){
  vec4 lp=uLightVP*M*vec4(P,1.0);
  vDepth=lp.z*0.5+0.5;
  gl_Position=lp;
}`;

const SHADOW_FS=`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying float vDepth;
vec4 packDepth(float d){
  const vec4 bitShift=vec4(1.0,255.0,65025.0,16581375.0);
  const vec4 bitMask=vec4(1.0/255.0,1.0/255.0,1.0/255.0,0.0);
  vec4 enc=fract(d*bitShift);
  enc-=enc.yzww*bitMask;
  return enc;
}
void main(){
  gl_FragColor=packDepth(clamp(vDepth,0.0,0.9999));
}`;

const MAIN_VS=`
attribute vec3 P,N,C;
attribute vec2 UV;
attribute float MC;
uniform mat4 VP,M,uLightVP;
varying vec3 vC,vN,vW;
varying vec2 vUV;
varying float vMC,vEm;
varying vec4 vLightPos;
void main(){
  vec4 wp=M*vec4(P,1.0);
  vW=wp.xyz;
  vC=C;
  vUV=UV;
  vMC=MC;
  vLightPos=uLightVP*wp;
  if(N.z>1.5){
    vN=N;
    vEm=1.0;
  }else{
    vN=mat3(M)*N;
    vEm=1.0-step(0.1,length(N));
  }
  gl_Position=VP*wp;
}`;

const MAIN_FS=`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 eye,uCarPos,uCarDir,uTailPos;
uniform vec3 uSunDir,uSunCol,uSkyZenith,uSkyHorizon,uFogCol,uAmbLow,uAmbHigh,uWaterShallow,uWaterDeep;
uniform vec2 uRes;
uniform float alpha,ghost,uTime,uHasTex,uHasRefl,uHasShadow,uClipY,uNightMix,uWetBoost,uExposure,uBraking,uPostActive,uToneDirect,uShadowTexel,uLowQual;
uniform sampler2D uTexAtlas,uTexAsphalt,uTexEnv,uTexRefl,uTexShadow;
varying vec3 vC,vN,vW;
varying vec2 vUV;
varying float vMC,vEm;
varying vec4 vLightPos;

const float PI=3.14159265;
vec2 dirToEquirect(vec3 d){
  float u=atan(d.z,d.x)/(2.0*PI)+0.5;
  float v=acos(clamp(d.y,-1.0,1.0))/PI;
  return vec2(u,v);
}
vec3 sampleEnv(vec3 R){
  if(uHasTex>0.5)return texture2D(uTexEnv,dirToEquirect(normalize(R))).rgb;
  float y=clamp(R.y*0.5+0.5,0.0,1.0);
  return mix(uSkyHorizon,uSkyZenith,y);
}
float ggxSpec(vec3 N,vec3 V,vec3 L,float rough){
  vec3 H=normalize(L+V);
  float ndh=max(dot(N,H),0.0);
  float a=max(0.025,rough*rough);
  float a2=a*a;
  float d=ndh*ndh*(a2-1.0)+1.0;
  return a2/(PI*d*d+0.0001);
}
float unpackDepth(vec4 rgba){
  return dot(rgba,vec4(1.0,1.0/255.0,1.0/65025.0,1.0/16581375.0));
}
float sampleShadow(vec4 lp,float ndl){
  if(uHasShadow<0.5)return 1.0;
  vec3 sc=lp.xyz/max(lp.w,0.0001)*0.5+0.5;
  if(sc.x<=0.01||sc.x>=0.99||sc.y<=0.01||sc.y>=0.99||sc.z<=0.0||sc.z>=0.995)return 1.0;
  float bias=max(0.0052*(1.0-ndl),0.0026);
  float tx=uShadowTexel*1.4;
  float sh=(sc.z-bias<=unpackDepth(texture2D(uTexShadow,sc.xy)))?1.0:0.0;
  sh+=(sc.z-bias<=unpackDepth(texture2D(uTexShadow,sc.xy+vec2(tx,tx))))?1.0:0.0;
  sh+=(sc.z-bias<=unpackDepth(texture2D(uTexShadow,sc.xy+vec2(-tx,tx))))?1.0:0.0;
  sh+=(sc.z-bias<=unpackDepth(texture2D(uTexShadow,sc.xy+vec2(tx,-tx))))?1.0:0.0;
  sh+=(sc.z-bias<=unpackDepth(texture2D(uTexShadow,sc.xy+vec2(-tx,-tx))))?1.0:0.0;
  sh*=0.2;
  float edge=smoothstep(0.40,0.49,max(abs(sc.x-0.5),abs(sc.y-0.5)));
  return mix(sh,1.0,edge);
}
vec3 acesTone(vec3 x){
  x*=uExposure;
  return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0);
}
float wHash(vec2 p){p=fract(p*vec2(127.1,311.7));p+=dot(p,p+34.34);return fract(p.x*p.y);}
float wNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(wHash(i),wHash(i+vec2(1.,0.)),f.x),mix(wHash(i+vec2(0.,1.)),wHash(i+vec2(1.,1.)),f.x),f.y);
}

void main(){
  if(uClipY>-100.0&&vW.y<uClipY)discard;
  vec3 toEye=eye-vW;
  float dist=length(toEye);
  vec3 V=toEye/max(dist,0.0001);

  // Physical Rayleigh/Mie Aerial Perspective Haze (crystal-clear foreground < 65m, soft misty mountain ridges!)
  float hFog=exp(-max(0.0,vW.y)*0.014);
  float fogDist=max(0.0,dist-62.0);
  float fogDens=mix(0.00145,0.0023,uNightMix);
  float fog=clamp(1.0-exp(-fogDist*fogDens*(0.58+0.42*hFog)),0.0,0.82);
  float sunScatter=pow(max(dot(-V,uSunDir),0.0),5.0)*(1.0-uNightMix*0.75);
  vec3 fogCol=uFogCol+uSunCol*sunScatter*0.24;

  // Soft circular particle / spray / flare billboards
  if(vN.z>1.5){
    float r2=dot(vN.xy,vN.xy);
    if(r2>1.0)discard;
    float soft=smoothstep(1.0,0.04,r2);
    vec3 pc=mix(vC,fogCol,fog*0.55);
    gl_FragColor=vec4(pc,alpha*soft);
    return;
  }

  vec3 N=normalize(vN+vec3(0.0,0.0001,0.0));
  float mc=vMC;

  // Emissive lights & holographic markers
  if(vEm>0.5||mc>0.91){
    vec3 emCol=vC;
    if(mc>0.945&&mc<0.972){
      emCol=vec3(1.0,0.032,0.018)*(1.55+uBraking*2.40);
    }else if(mc>0.915&&mc<=0.945){
      emCol=vec3(0.95,0.97,1.0)*(1.6+uNightMix*1.6);
    }else{
      emCol=vC*(1.35+uNightMix*0.75);
    }
    vec3 outE=mix(emCol,fogCol,fog*0.50);
    if(uToneDirect>0.5)outE=acesTone(outE);
    gl_FragColor=vec4(outE,alpha);
    return;
  }

  // Highway Directional Signs & Coastal Billboards (UV Atlas Q4)
  if(mc>0.84&&mc<=0.91){
    vec4 sTex=(uHasTex>0.5)?texture2D(uTexAtlas,vUV):vec4(vC,0.8);
    float ndlS=max(dot(N,uSunDir),0.0);
    vec3 litSign=sTex.rgb*(mix(0.68+ndlS*0.55,1.35+sTex.a*0.55,uNightMix));
    vec3 outS=mix(litSign,fogCol,fog*0.75);
    if(uToneDirect>0.5)outS=acesTone(outS);
    gl_FragColor=vec4(outS,alpha);
    return;
  }

  // ============================================================================
  // PHOTOREALISTIC HALCYON-GRADE OCEAN WATER (Planar Reflections + Multi-Octave
  // Gerstner/Capillary Normals + Translucent Turquoise Shallows + Foam + Glints!)
  // ============================================================================
  if(mc>0.71&&mc<0.76){
    vec2 wp=vW.xz;
    float t=uTime;
    // 4-octave directional ocean swell + crisp sunlit wave chop (strong HALCYON wave trough/crest contrast!)
    float dFade=clamp(1.0-dist/460.0,0.28,1.0);
    float w1=sin(dot(wp,vec2(0.11,0.055))+t*1.25);
    float w2=cos(dot(wp,vec2(-0.075,0.145))-t*1.58+w1*0.45);
    float w3=sin(dot(wp,vec2(0.32,-0.26))+t*2.35)*0.65;
    float w4=(wNoise(wp*0.42+vec2(t*0.46,-t*0.30))-0.5)*1.8+(wNoise(wp*1.15-vec2(t*0.72,t*0.52))-0.5)*1.05;
    float gx=(w1*0.078-w2*0.065+w3*0.082+w4*0.145)*dFade;
    float gz=(w1*0.052+w2*0.092-w3*0.064+w4*0.130)*dFade;
    vec3 wn=normalize(vec3(gx,1.0,gz));

    // Analytical shallow lagoon depth near coastal seawall (x=-212) AND organic archipelago islands!
    float dCoast=max(0.0,abs(wp.x+212.0));
    float dI1=length(wp-vec2(-305.0,48.0))-44.0;
    float dI2=length(wp-vec2(-395.0,-62.0))-68.0;
    float dI3=length(wp-vec2(-340.0,165.0))-56.0;
    float dI4=length(wp-vec2(-490.0,32.0))-78.0;
    float dI5=length(wp-vec2(-435.0,-195.0))-62.0;
    float dShore=min(dCoast,min(min(dI1,dI2),min(min(dI3,dI4),dI5)));
    float shallow=exp(-max(0.0,dShore)*0.015);
    // Sunlit sandy caustics + rich emerald-to-turquoise wave trough/crest depth shading!
    float waveShade=0.78+0.28*clamp(dot(wn,uSunDir)*1.3,0.0,1.0)+0.16*w1;
    float caust=pow(max(0.0,wNoise(wp*0.24+vec2(t*0.35,t*0.22))),1.8)*shallow*(1.0-uNightMix*0.85);
    float subSurf=pow(max(dot(V,normalize(-uSunDir+wn*0.75)),0.0),2.6)*(1.0-uNightMix*0.75);
    vec3 waterBody=mix(uWaterDeep,uWaterShallow,clamp(shallow*0.80+0.24,0.0,1.0))*waveShade+uWaterShallow*subSurf*0.62+vec3(0.14,0.40,0.36)*caust;

    // Photographic Water Fresnel (clear dark island mirror reflections + glowing turquoise depth!)
    float ndvW=max(dot(wn,V),0.001);
    float omw=1.0-ndvW,omw2=omw*omw;
    float fres=clamp(0.12+0.64*omw2*omw,0.12,0.78);

    // Real-time Planar Reflection FBO distorted organically by multi-octave wave normals!
    vec3 reflCol=sampleEnv(reflect(-V,wn));
    if(uHasRefl>0.5){
      vec2 rUV=vec2(gl_FragCoord.x/uRes.x,1.0-gl_FragCoord.y/uRes.y);
      vec2 distUV=clamp(rUV+wn.xz*vec2(0.048,0.088)*dFade,vec2(0.004),vec2(0.996));
      vec3 planar=texture2D(uTexRefl,distUV).rgb;
      reflCol=mix(reflCol,planar,0.94);
    }

    // Crisp sparkling solar specular glints across wave crests (dual-lobe broad + razor sparkle!)
    float sunSpecBroad=ggxSpec(wn,V,uSunDir,0.12)*0.40;
    float sunSpecGlint=ggxSpec(wn,V,uSunDir,0.022)*2.10;
    vec3 sunGlitter=uSunCol*(sunSpecBroad+sunSpecGlint)*max(uSunDir.y*2.2,0.30);

    // Animated white coastal surf foam along shoreline & island rocks!
    float foamWave=sin(dShore*0.70-t*2.4+w4*2.2)*0.5+0.5;
    float foam=smoothstep(8.0,0.3,dShore)*(0.40+0.60*foamWave)*smoothstep(0.24,0.72,wNoise(wp*0.48+t*0.2));
    vec3 foamCol=mix(vec3(0.94,0.98,1.0),uSunCol*0.75,0.20)*(1.0-uNightMix*0.55);

    vec3 wCol=mix(waterBody,reflCol,fres)+sunGlitter;
    wCol=mix(wCol,foamCol,clamp(foam*0.76,0.0,0.88));
    wCol=mix(wCol,fogCol,fog);
    if(uToneDirect>0.5)wCol=acesTone(wCol);
    gl_FragColor=vec4(wCol,alpha);
    return;
  }

  // Decode PBR Surface Parameters per Material Class
  vec3 albedo=vC;
  float rough=0.58;
  float metal=0.04;
  float clearcoat=0.0;
  vec3 emissive=vec3(0.0);
  float wetness=0.0;

  if(mc<0.035){
    // SILKY RAIN-SLICKED CHARCOAL ASPHALT + LARGE MIRROR PUDDLES (Midnight Underpass wet road!)
    if(uHasTex>0.5){
      vec4 aMacro=texture2D(uTexAsphalt,vW.xz*0.036);
      vec4 aFine=texture2D(uTexAsphalt,vW.xz*0.145);
      vec2 microN=(aFine.gb*2.0-1.0)*0.19;
      wetness=smoothstep(0.30,0.78,aMacro.a)*uWetBoost;
      N=normalize(N+vec3(microN.x,0.0,microN.y)*(1.0-wetness*0.88));
      float grain=0.64+aFine.r*1.32;
      albedo=vC*grain*(1.0-wetness*0.46);
      rough=mix(0.72,0.055,wetness);
    }else{
      rough=0.66;wetness=uWetBoost*0.25;
    }
  }else if(mc>0.09&&mc<0.16){
    // GLOSSY AUTOMOTIVE CLEARCOAT LACQUER (deep obsidian pigment + crisp sky/streetlamp mirror coat!)
    rough=0.14;metal=0.28;clearcoat=1.0;
  }else if(mc>0.17&&mc<0.47){
    // ARCHITECTURAL FACADES (Sleek Reflective Glass in Daylight -> Warm Lit Offices at Dusk/Night!)
    if(uHasTex>0.5){
      vec4 fTex=texture2D(uTexAtlas,vUV);
      float litMask=fTex.a;
      if(mc<0.26){
        // Glass Curtain Wall Skyscraper: dark sky-reflecting architectural glass in daylight!
        vec3 dayGlass=mix(vec3(0.08,0.13,0.20),fTex.rgb*0.55,0.28);
        albedo=mix(dayGlass,fTex.rgb*vC*1.18,smoothstep(0.20,0.85,uNightMix));
        rough=mix(0.06,0.28,litMask*uNightMix);
        metal=0.42*(1.0-litMask*uNightMix*0.7);
        clearcoat=0.88*(1.0-litMask*uNightMix*0.55);
        emissive=fTex.rgb*litMask*1.65*smoothstep(0.22,0.85,uNightMix);
      }else if(mc<0.38){
        // Coastal Limestone / Travertine Residential
        vec3 dayStone=mix(vec3(0.56,0.54,0.50),fTex.rgb,0.45);
        albedo=mix(dayStone,fTex.rgb*vC*1.12,smoothstep(0.20,0.85,uNightMix));
        rough=mix(0.76,0.24,litMask*uNightMix);
        emissive=fTex.rgb*litMask*1.50*smoothstep(0.22,0.85,uNightMix);
      }else{
        // Harbor Corrugated Industrial OR Weathered Street-Art Mural Concrete (mc ~ 0.46)
        if(mc>0.452){
          // Smooth organic painted street-art hibiscus/graffiti swirls + weathered concrete grime!
          float angM=atan(N.z,N.x);
          vec2 mp=vec2(angM*2.4+vW.z*0.18,vW.y*0.85);
          float sw1=wNoise(mp*1.35+vec2(wNoise(mp*2.2),wNoise(mp*2.2+4.7))*1.35);
          float sw2=wNoise(mp*2.6-vec2(sw1*2.1,vW.y*0.4));
          vec3 mA=vec3(0.76,0.16,0.22); // Deep hibiscus crimson
          vec3 mB=vec3(0.88,0.46,0.12); // Warm marigold orange
          vec3 mC=vec3(0.08,0.52,0.58); // Tropical teal
          vec3 mD=vec3(0.24,0.22,0.56); // Dusk violet-blue
          vec3 mural=mix(mix(mA,mB,smoothstep(0.22,0.68,sw1)),mix(mC,mD,smoothstep(0.25,0.75,sw2)),smoothstep(0.32,0.68,wNoise(mp*0.9+3.1)));
          // Subtle warm concrete weathering at top & curb splash grime at bottom
          float grime=smoothstep(0.9,2.1,vW.y)*smoothstep(7.35,6.4,vW.y);
          albedo=mix(vec3(0.24,0.26,0.29),mural*0.85,grime*0.88);
          rough=0.78;metal=0.02;
        }else{
          albedo=fTex.rgb*vC*1.05;
          rough=0.52;metal=0.42;
          emissive=fTex.rgb*litMask*1.20*smoothstep(0.25,0.85,uNightMix);
        }
      }
    }else{
      rough=0.42;metal=0.18;
    }
  }else if(mc>0.47&&mc<0.53){
    // WOVEN CARBON FIBER CLEARCOAT
    float tw=0.84+0.16*sin((vW.x+vW.y)*95.0)*cos((vW.z-vW.y)*95.0);
    albedo*=tw;rough=0.22;metal=0.20;clearcoat=0.78;
  }else if(mc>0.53&&mc<0.59){
    // BRUSHED STEEL / FORGED ALLOY RIM
    rough=0.22;metal=0.86;
  }else if(mc>0.59&&mc<0.65){
    // MIRROR CHROME / POLISHED RIM LIP
    rough=0.05;metal=0.98;
  }else if(mc>0.65&&mc<0.71){
    // TINTED AUTOMOTIVE & ARCHITECTURAL GLASS
    rough=0.04;metal=0.14;clearcoat=1.0;
  }else if(mc>0.76&&mc<0.80){
    // ORGANIC PHOTOGRAPHIC TERRAIN, VOLCANIC CLIFFS & MEDITERRANEAN FOLIAGE (per-pixel triplanar micro-detail!)
    float nFine=wNoise(vW.xz*0.18)+wNoise(vW.xz*0.54)*0.5;
    float nStrata=wNoise(vec2(vW.x*0.07+vW.z*0.07,vW.y*0.28));
    float isTreeCanopy=step(0.08,vC.g-vC.r-0.06)*step(vC.r,0.14);
    float slopeRock=smoothstep(0.68,0.38,N.y);
    vec3 sandCol=vec3(0.78,0.70,0.52)*(0.86+nFine*0.16);
    vec3 vegCol=mix(vec3(0.09,0.28,0.11),vec3(0.22,0.42,0.16),clamp(nFine*0.72,0.0,1.0));
    vec3 rockCol=mix(vec3(0.18,0.20,0.20),vec3(0.35,0.36,0.33),nStrata);
    vec3 terrCol=mix(vegCol,rockCol,clamp(slopeRock+smoothstep(24.0,56.0,vW.y)*0.52,0.0,1.0));
    terrCol=mix(sandCol,terrCol,smoothstep(0.3,2.2,vW.y));
    vec3 treeCol=mix(vec3(0.07,0.24,0.10),vec3(0.17,0.38,0.15),clamp(nFine*0.7,0.0,1.0));
    albedo=(isTreeCanopy>0.5)?treeCol:((vW.y>0.10&&length(vW.xz)>205.0)?terrCol:(vC*(0.82+nFine*0.24)));
    N=normalize(N+vec3((nFine-0.75)*0.30,0.0,(nStrata-0.5)*0.30));
    rough=0.90;metal=0.0;
  }else if(mc>0.80&&mc<=0.84){
    // TIRE RUBBER / INTERIOR ALCANTARA
    rough=0.85;metal=0.02;
  }else{
    // ARCHITECTURAL CONCRETE / CURBS / SIDEWALKS / ROAD MARKINGS
    rough=0.70;metal=0.02;
    if(N.y>0.85&&albedo.r>0.6){rough=0.46;}
  }

  // Primary Directional Sun + 3x3 PCF Soft Shadow Map + Sky Hemisphere Bounce + Ground Contact AO!
  float ndl=max(dot(N,uSunDir),0.0);
  float ndv=max(dot(N,V),0.001);
  float shadow=(ndl>0.001)?sampleShadow(vLightPos,ndl):1.0;
  // Subtle contact AO anchors buildings, curbs & terrain firmly onto ground plane
  float ao=(mc>0.16&&mc<0.48)?mix(0.68,1.0,smoothstep(0.0,2.4,vW.y)):1.0;

  vec3 R=reflect(-V,N);
  vec3 env=sampleEnv(R);
  // Real-time planar reflection on wet road puddles!
  if(wetness>0.04&&uHasRefl>0.5&&N.y>0.75){
    vec2 rUV=vec2(gl_FragCoord.x/uRes.x,1.0-gl_FragCoord.y/uRes.y);
    vec2 distUV=clamp(rUV+N.xz*0.06,vec2(0.005),vec2(0.995));
    vec3 roadRefl=texture2D(uTexRefl,distUV).rgb;
    env=mix(env,roadRefl,0.85);
  }

  vec3 hemi=mix(uAmbLow,uAmbHigh,N.y*0.5+0.5)*ao;
  vec3 F0=mix(vec3(0.04),albedo,metal);
  float omv=1.0-ndv,omv2=omv*omv,fresnel=omv2*omv2*omv;
  vec3 F=F0+(vec3(1.0)-F0)*fresnel;

  vec3 diff=albedo*(1.0-metal)*(hemi+uSunCol*ndl*shadow*0.98);
  float specD=(ndl>0.001)?ggxSpec(N,V,uSunDir,rough):0.0;
  vec3 spec=F*uSunCol*ndl*shadow*specD*0.68;

  // Physical Environment IBL Reflection + Physically Conserved Dual-Lobe Automotive Clearcoat
  float envStr=(1.0-rough)*(1.0-rough);
  vec3 ibl=env*F*mix(0.18,0.88,envStr)*(1.0-clearcoat*0.56)*ao;
  if(clearcoat>0.1){
    float coatSpec=(ndl>0.001)?ggxSpec(N,V,uSunDir,0.042)*0.72*shadow:0.0;
    float coatF=0.04+0.96*fresnel;
    ibl+=env*coatF*clearcoat*0.92+uSunCol*ndl*coatSpec*clearcoat;
  }
  if(wetness>0.04){
    float wetF=0.08+0.92*omv2*omv;
    ibl+=env*wetF*wetness*0.96;
  }

  vec3 color=diff+spec+ibl+emissive;

  // Soft Night / Underpass Analytical Streetlights, Warm Overpass Recessed Lights & Headlights
  float nightL=smoothstep(0.14,0.72,uNightMix)*(1.0-uLowQual);
  if(nightL>0.02){
    float rx=clamp(floor(vW.x/80.0+0.5)*80.0,-160.0,160.0);
    float dxRoad=abs(vW.x-rx);
    float rz=clamp(floor(vW.z/80.0+0.5)*80.0,-160.0,160.0);
    float dzRoad=abs(vW.z-rz);
    vec3 lampPos;
    if(dxRoad<=dzRoad){
      float side=(vW.x>=rx)?10.1:-10.1;
      float lz=clamp(floor((vW.z+182.0)/38.0+0.5)*38.0-182.0,-182.0,186.0);
      lampPos=vec3(rx+side,6.85,lz);
    }else{
      float side=(vW.z>=rz)?10.1:-10.1;
      float lx=clamp(floor((vW.x+182.0)/38.0+0.5)*38.0-182.0,-182.0,186.0);
      lampPos=vec3(lx,6.85,rz+side);
    }
    vec3 toLamp=lampPos-vW;
    float lDist=length(toLamp);
    if(lDist<30.0){
      vec3 lDir=toLamp/max(lDist,0.001);
      float lNdl=max(dot(N,lDir),0.0);
      if(lNdl>0.001){
        float cone=smoothstep(0.10,0.66,lDir.y);
        float atten=cone/(1.0+0.020*lDist*lDist);
        vec3 lampCol=vec3(1.0,0.74,0.40)*nightL;
        float lSpec=ggxSpec(N,V,lDir,max(0.070,rough))*mix(0.45,1.65,max(clearcoat,wetness));
        color+=lampCol*atten*(albedo*(1.0-metal)*lNdl*0.95+F*lNdl*lSpec*0.76);
      }
    }
    // Warm amber recessed ceiling lights under the elevated Midnight Underpass viaduct (x ~ 16.5, y = 7.35)!
    if(abs(vW.x-14.5)<26.0&&vW.y<7.5&&abs(vW.z)<186.0){
      float uz=clamp(floor(vW.z/14.0+0.5)*14.0,-176.0,176.0);
      vec3 uPos=vec3(16.2,7.30,uz);
      vec3 toU=uPos-vW;
      float ud=length(toU);
      if(ud<24.0){
        vec3 uDir=toU/max(ud,0.001);
        float uNdl=max(dot(N,uDir),0.0);
        float uCone=smoothstep(0.06,0.58,uDir.y);
        float uAtten=uCone/(1.0+0.024*ud*ud);
        vec3 uCol=vec3(1.0,0.66,0.30)*nightL*0.95;
        float uSpec=ggxSpec(N,V,uDir,max(0.065,rough))*mix(0.4,1.8,max(clearcoat,wetness));
        color+=uCol*uAtten*(albedo*(1.0-metal)*uNdl*0.88+F*uNdl*uSpec*0.82);
      }
    }
    vec3 toFrag=vW-uCarPos;
    float hd=length(toFrag);
    if(hd>0.5&&hd<82.0){
      vec3 fDir=toFrag/hd;
      vec3 cFwd=normalize(uCarDir);
      float ang=dot(fDir,cFwd);
      if(ang>0.73){
        float cone=smoothstep(0.73,0.945,ang);
        float atten=(1.0-smoothstep(20.0,82.0,hd))/(1.0+0.028*hd+0.0015*hd*hd);
        vec3 cRight=normalize(vec3(-cFwd.z,0.0,cFwd.x));
        float lat=dot(toFrag,cRight);
        float dL=(lat-0.72)*1.55,dR=(lat+0.72)*1.55;
        float dual=0.58+0.68*max(exp(-dL*dL),exp(-dR*dR));
        vec3 xenon=vec3(0.88,0.95,1.0)*nightL;
        float hNdl=max(dot(N,-fDir),0.20);
        float hSpec=ggxSpec(N,V,-fDir,max(0.09,rough))*(0.38+wetness*1.55);
        color+=xenon*cone*atten*dual*(albedo*hNdl*0.90+vec3(hSpec)*0.26);
      }
    }
  }
  // Real-time brake/taillight red wet-asphalt reflection (visible even on damp dusk/morning roads)
  if(vW.y<uTailPos.y-0.34&&N.y>0.65){
    vec3 toTail=vW-uTailPos;
    float td=length(toTail);
    if(td<11.0){
      float tVis=mix(0.18,1.0,max(nightL,wetness));
      float tAtten=exp(-td*0.36)*(0.40+uBraking*1.10)*tVis;
      vec3 tDir=normalize(uTailPos-vW+vec3(0.0,0.45,0.0));
      float tSpec=ggxSpec(N,V,tDir,max(0.14,rough))*(0.20+wetness*1.55);
      color+=vec3(1.0,0.06,0.03)*tAtten*(albedo*0.34+tSpec*0.44);
    }
  }

  color=mix(color,vec3(0.32,0.92,1.0),ghost*0.65);
  color=mix(color,fogCol,fog);
  if(uToneDirect>0.5)color=acesTone(color);
  gl_FragColor=vec4(color,alpha);
}`;

/* PHYSICAL RAYLEIGH / MIE ATMOSPHERIC SKY + VOLUMETRIC LAYERED CUMULUS CLOUDS */
const SKY_VS=`
attribute vec2 p;
varying vec2 vNdc;
void main(){vNdc=p;gl_Position=vec4(p,0.99999,1.0);}`;

const SKY_FS=`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 uCamFwd,uCamRight,uCamUp;
uniform vec3 uSunDir,uSunCol,uSkyZenith,uSkyMid,uSkyHorizon,uCloudLit,uCloudDark;
uniform float uAspect,uTanHalfFov,uTime,uNightMix,uExposure,uToneDirect;
varying vec2 vNdc;

float hash21(vec2 p){p=fract(p*vec2(234.34,435.345));p+=dot(p,p+34.23);return fract(p.x*p.y);}
float noise2(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x),mix(hash21(i+vec2(0.,1.)),hash21(i+vec2(1.,1.)),f.x),f.y);
}
float fbm3(vec2 p){
  float v=0.0,a=0.54;
  mat2 rot=mat2(0.80,0.60,-0.60,0.80);
  for(int i=0;i<3;i++){v+=a*noise2(p);p=rot*p*2.04+vec2(1.7,3.1);a*=0.48;}
  return v;
}
float fbm2(vec2 p){
  float v=0.58*noise2(p);
  p=mat2(0.80,0.60,-0.60,0.80)*p*2.05+vec2(1.7,3.1);
  return v+0.42*noise2(p);
}
vec3 acesTone(vec3 x){x*=uExposure;return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0);}

void main(){
  vec3 dir=normalize(uCamFwd+uCamRight*(vNdc.x*uAspect*uTanHalfFov)+uCamUp*(vNdc.y*uTanHalfFov));
  float elev=clamp(dir.y,-0.15,1.0);
  float az=atan(dir.z,dir.x);

  // 1. Physical 3-stop Rayleigh Atmospheric Sky Dome
  vec3 col=mix(uSkyHorizon,uSkyMid,smoothstep(0.0,0.26,max(0.0,elev)));
  col=mix(col,uSkyZenith,smoothstep(0.20,0.88,max(0.0,elev)));
  // Subtle warm atmospheric horizon band near sun azimuth
  float sDot=max(dot(dir,uSunDir),0.0);
  float mieGlow=pow(sDot,7.0)*0.34+pow(sDot,58.0)*0.65;
  col+=uSunCol*mieGlow*(1.0-uNightMix*0.58);
  // Crisp HDR Sun Disc (or luminous twilight moon in Blue Hour)
  float sunDisc=smoothstep(0.9991,0.99965,sDot);
  col+=uSunCol*sunDisc*mix(4.2,1.6,uNightMix);

  // 2. Crisp Anti-Aliased Twinkling Stars (ONLY visible in clear Blue Hour, NOT overcast Midnight Underpass!)
  if(uNightMix>0.82&&elev>0.08){
    vec2 suv=vec2(az*42.0,elev*76.0);
    vec2 sid=floor(suv);
    vec2 sf=fract(suv)-0.5;
    float r=hash21(sid);
    if(r>0.935){
      vec2 jitter=(vec2(hash21(sid+11.1),hash21(sid+27.7))-0.5)*0.55;
      float d2=length(sf-jitter);
      float twinkle=0.72+0.28*sin(uTime*2.4+r*90.0);
      float star=smoothstep(0.11,0.01,d2)*smoothstep(0.08,0.34,elev)*twinkle*smoothstep(0.82,0.94,uNightMix);
      vec3 sCol=mix(vec3(0.84,0.92,1.0),vec3(1.0,0.90,0.76),fract(r*17.3));
      col+=sCol*star*1.4;
    }
  }

  // 3. Volumetric Self-Shadowed Layered Cumulus + High Cirrus Clouds (HALCYON signature!)
  if(elev>0.015){
    vec2 wind=vec2(uTime*0.0032,uTime*0.0016);
    vec2 cuv=dir.xz/(elev+0.20)*0.58+wind;
    float d1=fbm3(cuv*1.75);
    float mask=smoothstep(0.42,0.76,d1)*smoothstep(0.015,0.14,elev)*smoothstep(0.98,0.22,elev);
    if(mask>0.005){
      float dSun=fbm2((cuv+uSunDir.xz*0.095)*1.75);
      // Cloud self-shadowing: brighter on sun-facing crests, cooler underside, silver-lining rim!
      float lightAmt=clamp(0.55+(d1-dSun)*2.4+pow(sDot,6.0)*0.45,0.0,1.25);
      vec3 cCol=mix(uCloudDark,uCloudLit,clamp(lightAmt,0.0,1.0));
      cCol+=uSunCol*pow(sDot,14.0)*(1.0-d1)*0.42;
      cCol=mix(uSkyHorizon,cCol,smoothstep(0.015,0.18,elev));
      col=mix(col,cCol,mask*0.86);
    }

    // High thin wispy cirrus layer
    if(elev>0.08){
      vec2 cuv2=dir.xz/(elev+0.32)*0.92-wind*0.7;
      float cir=fbm2(cuv2*2.8+vec2(5.1,2.3));
      float cMask=smoothstep(0.58,0.86,cir)*smoothstep(0.08,0.30,elev)*0.30;
      col=mix(col,uCloudLit,cMask);
    }
  }

  // 4. Distant Misty Horizon Mountain Silhouette (computed ONLY near horizon band!)
  if(elev<0.065&&elev>-0.08){
    float azWrap=(az+3.14159265)/(6.2831853);
    float ridge=0.012+0.044*fbm2(vec2(azWrap*9.0,1.8))*(0.35+0.65*smoothstep(-0.2,0.5,cos(az-0.8)));
    if(elev<ridge){
      vec3 distRidge=mix(uSkyHorizon*0.64,uSkyMid*0.58,0.45);
      float b=smoothstep(ridge,ridge-0.008,elev);
      col=mix(col,distRidge,b*0.78);
    }
  }

  if(uToneDirect>0.5)col=acesTone(col);
  gl_FragColor=vec4(col,1.0);
}`;

/* MULTI-PASS HDR BLOOM + PHOTOGRAPHIC SOLAR GLOW + ACES FILMIC COMPOSITE SHADERS */
const POST_VS=`attribute vec2 p;varying vec2 vUV;void main(){vUV=p*0.5+0.5;gl_Position=vec4(p,0.0,1.0);}`;
const BLOOM_EXTRACT_FS=`
precision mediump float;
uniform sampler2D uScene;
varying vec2 vUV;
void main(){
  vec3 c=texture2D(uScene,vUV).rgb;
  float lum=dot(c,vec3(0.2126,0.7152,0.0722));
  float soft=smoothstep(0.76,1.25,lum);
  gl_FragColor=vec4(c*soft*1.05,1.0);
}`;
const BLUR_FS=`
precision mediump float;
uniform sampler2D uTex;
uniform vec2 uDir;
varying vec2 vUV;
void main(){
  vec3 s=texture2D(uTex,vUV).rgb*0.227027;
  s+=texture2D(uTex,vUV+uDir*1.3846).rgb*0.316216;
  s+=texture2D(uTex,vUV-uDir*1.3846).rgb*0.316216;
  s+=texture2D(uTex,vUV+uDir*3.2308).rgb*0.070270;
  s+=texture2D(uTex,vUV-uDir*3.2308).rgb*0.070270;
  gl_FragColor=vec4(s,1.0);
}`;
const COMPOSITE_FS=`
precision mediump float;
uniform sampler2D uScene,uBloom;
uniform vec3 uSunCol;
uniform vec2 uSunScreen;
uniform float uSpeedRatio,uBoost,uSunVis,uExposure;
varying vec2 vUV;
vec3 aces(vec3 x){return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0);}
void main(){
  vec2 d=vUV-0.5;
  float r2=dot(d,d);
  // Subtle high-speed optical lens chromatic aberration
  float ca=(uSpeedRatio*0.0016+uBoost*0.0032)*r2;
  vec3 col;
  if(ca>0.00015){
    col.r=texture2D(uScene,vUV+d*ca).r;
    col.g=texture2D(uScene,vUV).g;
    col.b=texture2D(uScene,vUV-d*ca).b;
  }else{
    col=texture2D(uScene,vUV).rgb;
  }
  vec3 bloom=texture2D(uBloom,vUV).rgb;
  col+=bloom*(0.62+uBoost*0.24);
  // Delicate photographic solar atmospheric Mie lens veil when facing low sun!
  if(uSunVis>0.01){
    float sd=length((vUV-uSunScreen)*vec2(1.5,1.0));
    float veil=exp(-sd*2.8)*0.22*uSunVis;
    col+=uSunCol*veil;
  }
  col=aces(col*uExposure);
  col*=1.0-r2*(0.22+uBoost*0.14);
  gl_FragColor=vec4(col,1.0);
}`;

/* ============================================================================
 * RENDERER CLASS
 * ============================================================================ */
class Renderer{
  constructor(canvas,world){
    this.canvas=canvas;this.world=world;
    this.isMobile=(typeof navigator!=='undefined'&&/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent||''))||(typeof matchMedia!=='undefined'&&matchMedia('(pointer: coarse)').matches);
    const g=this.gl=canvas.getContext('webgl',{alpha:false,antialias:!this.isMobile,powerPreference:'high-performance',preserveDrawingBuffer:false});
    if(!g)throw Error('WebGL destekli Chrome veya Edge ile aç.');
    this.isRealGL=(typeof g.createTexture==='function'&&typeof g.createFramebuffer==='function'&&typeof document!=='undefined');
    let unmaskedRend='';
    if(this.isRealGL&&typeof g.getExtension==='function'){
      try{const dbg=g.getExtension('WEBGL_debug_renderer_info');if(dbg)unmaskedRend=String(g.getParameter(dbg.UNMASKED_RENDERER_WEBGL)||'');}catch{}
    }
    this.isSoftware=this.isRealGL&&/SwiftShader|llvmpipe|Software|Basic Render/i.test(String(g.getParameter(g.RENDERER)||'')+' '+unmaskedRend);
    this.perfTier=(this.isMobile||this.isSoftware)?1:2;this.avgFrameMs=16.6;this.perfWarmup=0;this.resScale=1.0;
    this.shadowReady=false;this.reflReady=false;
    this.envId='underpass';this.env=ENV_PRESETS.underpass;this.autoCam=false;
    this.camDragYaw=0;this.camDragPitch=0;this.camDragIdle=99;this.camDragging=false;
    this.program=this.programOf(MAIN_VS,MAIN_FS);
    this.att=['P','N','C'].map(n=>g.getAttribLocation(this.program,n));
    this.attUV=g.getAttribLocation(this.program,'UV');
    this.attMC=g.getAttribLocation(this.program,'MC');
    this.u=Object.fromEntries([
      'VP','M','uLightVP','eye','alpha','ghost','uCarPos','uCarDir','uTailPos',
      'uSunDir','uSunCol','uSkyZenith','uSkyHorizon','uFogCol','uAmbLow','uAmbHigh','uWaterShallow','uWaterDeep',
      'uRes','uTime','uHasTex','uHasRefl','uHasShadow','uClipY','uNightMix','uWetBoost','uExposure','uBraking','uPostActive','uToneDirect','uShadowTexel','uLowQual',
      'uTexAtlas','uTexAsphalt','uTexEnv','uTexRefl','uTexShadow'
    ].map(n=>[n,g.getUniformLocation(this.program,n)]));

    this.sky=this.programOf(SKY_VS,SKY_FS);
    this.skyPosition=g.getAttribLocation(this.sky,'p');
    this.skyU=Object.fromEntries([
      'uCamFwd','uCamRight','uCamUp','uSunDir','uSunCol','uSkyZenith','uSkyMid','uSkyHorizon','uCloudLit','uCloudDark',
      'uAspect','uTanHalfFov','uTime','uNightMix','uExposure','uToneDirect'
    ].map(n=>[n,g.getUniformLocation(this.sky,n)]));
    this.sb=g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER,this.sb);
    g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);

    // Real browser textures, Shadow Map, Planar Reflection & HDR Bloom FBO pipeline (skipped gracefully on Node mockGL)
    this.hasPost=false;this.hasShadows=false;this.hasRefl=false;this.fboW=0;this.fboH=0;
    this.shadowFBO=null;this.reflFBO=null;this.lightVPM=new Float32Array(16);
    if(this.isRealGL){
      try{
        this.texAsphalt=createAsphaltTexture(g);
        this.texAtlas=createFacadeAtlasTexture(g);
        this.texEnv=createSkyEnvTexture(g,this.env);
        this.hasTextures=true;
      }catch(e){console.warn('Procedural PBR texture init fallback:',e);this.hasTextures=false;}
      try{
        this.pShadow=this.programOf(SHADOW_VS,SHADOW_FS);
        this.shPos=g.getAttribLocation(this.pShadow,'P');
        this.shLightVP=g.getUniformLocation(this.pShadow,'uLightVP');
        this.shM=g.getUniformLocation(this.pShadow,'M');
        const shRes=(this.isMobile||this.isSoftware)?512:1024;
        this.shadowFBO=this._makeFBO(shRes,shRes,true,true);
        this.hasShadows=!!this.shadowFBO;
      }catch(e){console.warn('Shadow map init fallback:',e);this.hasShadows=false;}
      try{
        this.pExtract=this.programOf(POST_VS,BLOOM_EXTRACT_FS);
        this.pBlur=this.programOf(POST_VS,BLUR_FS);
        this.pComp=this.programOf(POST_VS,COMPOSITE_FS);
        this.postU={
          exPos:g.getAttribLocation(this.pExtract,'p'),exScene:g.getUniformLocation(this.pExtract,'uScene'),
          blPos:g.getAttribLocation(this.pBlur,'p'),blTex:g.getUniformLocation(this.pBlur,'uTex'),blDir:g.getUniformLocation(this.pBlur,'uDir'),
          coPos:g.getAttribLocation(this.pComp,'p'),coScene:g.getUniformLocation(this.pComp,'uScene'),coBloom:g.getUniformLocation(this.pComp,'uBloom'),
          coSpd:g.getUniformLocation(this.pComp,'uSpeedRatio'),coBoost:g.getUniformLocation(this.pComp,'uBoost'),
          coSunCol:g.getUniformLocation(this.pComp,'uSunCol'),coSunScr:g.getUniformLocation(this.pComp,'uSunScreen'),
          coSunVis:g.getUniformLocation(this.pComp,'uSunVis'),coExp:g.getUniformLocation(this.pComp,'uExposure')
        };
        this.hasPost=true;
      }catch(e){console.warn('HDR Bloom pipeline fallback:',e);this.hasPost=false;}
    }else{
      this.hasTextures=false;
    }

    this.eye=[5,2.4,152.5];this.target=[5,1.1,136];this.snap=true;this.quality='auto';
    this.reduced=typeof matchMedia!=='undefined'?matchMedia('(prefers-reduced-motion: reduce)').matches:false;
    this.build();
    this.carCache=new Map();this.neonMeshes=new Map();
    this.maxSkids=256;this.skidData=new Float32Array(this.maxSkids*54);this.skidCount=0;this.skidPtr=0;
    this.skidBuffer=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,this.skidBuffer);g.bufferData(g.ARRAY_BUFFER,this.skidData,g.DYNAMIC_DRAW);
    this.skidMesh={buffer:this.skidBuffer,count:0,stride:9};this.lastSkid={x:0,z:0};
    const S=root.KiyiSystems||(typeof require!=='undefined'?require('./systems.js'):null);
    this.camera=new S.StableCamera();
    this.setCar(C.CARS[0],C.PAINTS[0]);

    // Sleek holographic checkpoint arch gate
    const gate=[];
    for(const x of[-11.6,11.6])box(gate,x,2.9,0,.22,5.8,.22,'#38e8ff');
    box(gate,0,5.8,0,23.4,.22,.22,'#a5f3fc');
    plane(gate,0,.055,0,23.4,.35,'#38e8ff');
    this.gate=this.upload(gate);

    // Collectible gold Forza Horizon bonus board diamond
    const gem=[];
    for(let i=0;i<4;i++){const a=i*Math.PI/2,b=(i+1)*Math.PI/2,A=[Math.cos(a)*.85,.85,Math.sin(a)*.85],B=[Math.cos(b)*.85,.85,Math.sin(b)*.85];tri(gem,[0,1.9,0],A,B,'#ffd166');tri(gem,[0,0,0],B,A,'#f59e0b');}
    this.gem=this.upload(gem);

    // Per-vehicle compact multi-layered turbo afterburner exhaust jets (origin at exhaust tips!)
    this.flames=CAR_ANCHORS.map(anc=>{
      const outer=[],core=[],ey=anc.exhaustY,ez=anc.exhaustZ;
      for(const x of[-anc.exhaustX,anc.exhaustX])for(let i=0;i<8;i++){
        const a=i*Math.PI/4,b=(i+1)*Math.PI/4;
        tri(outer,[x+Math.cos(a)*.065,ey+Math.sin(a)*.065,ez],[x+Math.cos(b)*.065,ey+Math.sin(b)*.065,ez],[x,ey,ez+0.42],'#0ea5e9',[0,0,0]);
        tri(core,[x+Math.cos(a)*.036,ey+Math.sin(a)*.036,ez],[x+Math.cos(b)*.036,ey+Math.sin(b)*.036,ez],[x,ey,ez+0.24],'#ffb703',[0,0,0]);
      }
      return {outer:this.upload(outer),core:this.upload(core)};
    });
    this.flame=this.flames[0].outer;
    this.flameCore=this.flames[0].core;

    // Feathered double-ring contact ambient occlusion shadow beneath cars
    const shadowInner=[],shadowOuter=[];
    for(let i=0;i<20;i++){
      const a=i*Math.PI/10,b=(i+1)*Math.PI/10;
      tri(shadowInner,[0,.026,0],[Math.cos(a)*1.12,.026,Math.sin(a)*2.38],[Math.cos(b)*1.12,.026,Math.sin(b)*2.38],'#020408',[0,1,0]);
      tri(shadowOuter,[0,.023,0],[Math.cos(a)*1.65,.023,Math.sin(a)*2.85],[Math.cos(b)*1.65,.023,Math.sin(b)*2.85],'#020408',[0,1,0]);
    }
    this.shadow=this.upload(shadowInner);
    this.shadowOuter=this.upload(shadowOuter);

    // Dynamic headlight & taillight soft billboard flare buffer (used on real WebGL)
    this.flareData=new Float32Array(12*54);
    this.flareBuf=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,this.flareBuf);g.bufferData(g.ARRAY_BUFFER,this.flareData,g.DYNAMIC_DRAW);

    const beaconRed=[],beaconBlue=[];
    for(const b of[beaconRed,beaconBlue])box(b,0,1.20,-0.05,0.78,0.06,0.22,'#0f172a');
    box(beaconRed,-0.22,1.26,-0.05,0.26,0.11,0.20,'#ff003b');box(beaconRed,0.22,1.26,-0.05,0.26,0.11,0.20,'#0f2b5c');
    box(beaconBlue,-0.22,1.26,-0.05,0.26,0.11,0.20,'#5c0f1e');box(beaconBlue,0.22,1.26,-0.05,0.26,0.11,0.20,'#0077ff');
    this.policeBeaconRed=this.upload(beaconRed);this.policeBeaconBlue=this.upload(beaconBlue);

    // Lightweight 24-tri distant wheel LOD (cuts ~5,200 tris per distant traffic/rival car on mobile!)
    const lw=[],lwm=[];
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,b=(i+1)*Math.PI/4,r=.37,ri=.24;
      const y0=Math.cos(a)*r,z0=Math.sin(a)*r,y1=Math.cos(b)*r,z1=Math.sin(b)*r;
      const iy0=Math.cos(a)*ri,iz0=Math.sin(a)*ri,iy1=Math.cos(b)*ri,iz1=Math.sin(b)*ri;
      quad(lw,[-.14,y0,z0],[-.14,y1,z1],[.14,y1,z1],[.14,y0,z0],'#181a1f');
      tri(lw,[-.14,0,0],[-.14,iy1,iz1],[-.14,iy0,iz0],'#c8d2de',[-1,0,0]);
      for(let k=0;k<6;k++)lwm.push(MC.RUBBER);
      for(let k=0;k<3;k++)lwm.push(MC.METAL);
    }
    this.lodWheel=this.upload(lw,lwm);

    // TASTEFUL PHOTOREALISTIC HOLOGRAPHIC POWER-UP RINGS (Sleek telemetry rings, zero chunky toy blocks!)
    this.orbMeshes={};
    const puTypes=C.POWERUP_TYPES||{};
    for(const[k,meta]of Object.entries(puTypes)){
      const core=[],beam=[],cHex=meta.color||'#00f0ff';
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
        // Sleek floating precision crystal jewel core (compact 0.34m radius)
        if(i%2===0){
          const a2=a+Math.PI/3;
          const pA=[Math.cos(a)*0.34,0,Math.sin(a)*0.34],pB=[Math.cos(a2)*0.34,0,Math.sin(a2)*0.34];
          tri(core,[0,0.48,0],pA,pB,cHex,[0,0,0]);
          tri(core,[0,-0.48,0],pB,pA,cHex,[0,0,0]);
        }
        // Refined slim equatorial halo ring + delicate tilted gyro ring
        const rIn=0.76,rOut=0.86;
        quad(core,[Math.cos(a)*rIn,0,Math.sin(a)*rIn],[Math.cos(a)*rOut,0,Math.sin(a)*rOut],[Math.cos(b)*rOut,0,Math.sin(b)*rOut],[Math.cos(b)*rIn,0,Math.sin(b)*rIn],'#e2f4ff',[0,0,0]);
      }
      // Subtle slender vertical optical marker thread (visible ahead without obscuring landscape!)
      for(let i=0;i<4;i++){
        const a=i*Math.PI/2,b=(i+1)*Math.PI/2,r0=0.14,r1=0.04;
        quad(beam,[Math.cos(a)*r0,0.08,Math.sin(a)*r0],[Math.cos(b)*r0,0.08,Math.sin(b)*r0],[Math.cos(b)*r1,3.2,Math.sin(b)*r1],[Math.cos(a)*r1,3.2,Math.sin(a)*r1],cHex,[0,0,0]);
      }
      this.orbMeshes[k]={core:this.upload(core),beam:this.upload(beam)};
    }
    // Homing SHUNT plasma missile dart (magenta outer shell + blazing white nose)
    const shunt=[];
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3,b=(i+1)*Math.PI/3;
      const r=0.34,x0=Math.cos(a)*r,y0=Math.sin(a)*r,x1=Math.cos(b)*r,y1=Math.sin(b)*r;
      tri(shunt,[0,0,-1.25],[x0,y0,0.25],[x1,y1,0.25],'#ff2a78',[0,0,0]);
      tri(shunt,[0,0,0.95],[x1,y1,0.25],[x0,y0,0.25],'#ffe4f0',[0,0,0]);
    }
    this.shuntMesh=this.upload(shunt);

    // Armed proximity plasma MINE (crimson core + amber hazard halo ring)
    const mine=[];
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3,b=(i+1)*Math.PI/3;
      const pA=[Math.cos(a)*0.78,0.18,Math.sin(a)*0.78],pB=[Math.cos(b)*0.78,0.18,Math.sin(b)*0.78];
      tri(mine,[0,0.62,0],pA,pB,'#ff2828',[0,0,0]);
      quad(mine,[Math.cos(a)*1.05,0.06,Math.sin(a)*1.05],[Math.cos(a)*1.38,0.06,Math.sin(a)*1.38],[Math.cos(b)*1.38,0.06,Math.sin(b)*1.38],[Math.cos(b)*1.05,0.06,Math.sin(b)*1.05],'#ff9500',[0,0,0]);
    }
    this.mineMesh=this.upload(mine);

    // Expanding 3D Shockwave Rings (unit radius 1.0 scaled by wave.radius)
    const makeWaveRing=(col)=>{
      const arr=[];
      for(let i=0;i<20;i++){
        const a=i*Math.PI/10,b=(i+1)*Math.PI/10;
        const c0=Math.cos(a),s0=Math.sin(a),c1=Math.cos(b),s1=Math.sin(b);
        quad(arr,[c0*0.86,0.05,s0*0.86],[c0*1.0,0.55,s0*1.0],[c1*1.0,0.55,s1*1.0],[c1*0.86,0.05,s1*0.86],col,[0,0,0]);
        quad(arr,[c0*1.0,0.55,s0*1.0],[c0*0.88,1.05,s0*0.88],[c1*0.88,1.05,s1*0.88],[c1*1.0,0.55,s1*1.0],'#ffffff',[0,0,0]);
      }
      return this.upload(arr);
    };
    this.waveRings={barge:makeWaveRing('#b366ff'),shunt:makeWaveRing('#ff2a78'),mine:makeWaveRing('#ff4d2e')};

    // Translucent Geodesic Cyan SHIELD Energy Dome wrapping the car
    const dome=[];
    const latRings=[0.08,0.42,0.78,1.0];
    const segs=12;
    for(let r=0;r<latRings.length-1;r++){
      const phi0=latRings[r]*Math.PI*0.5,phi1=latRings[r+1]*Math.PI*0.5;
      const y0=Math.sin(phi0)*1.38+0.12,rad0=Math.cos(phi0);
      const y1=Math.sin(phi1)*1.38+0.12,rad1=Math.cos(phi1);
      for(let s=0;s<segs;s++){
        const a=s*Math.PI*2/segs,b=(s+1)*Math.PI*2/segs;
        const p0=[Math.cos(a)*rad0*1.58,y0,Math.sin(a)*rad0*2.72];
        const p1=[Math.cos(b)*rad0*1.58,y0,Math.sin(b)*rad0*2.72];
        const p2=[Math.cos(b)*rad1*1.58,y1,Math.sin(b)*rad1*2.72];
        const p3=[Math.cos(a)*rad1*1.58,y1,Math.sin(a)*rad1*2.72];
        const col=(r+s)%2===0?'#00f0ff':'#5ce1ff';
        quad(dome,p0,p1,p2,p3,col,[0,0,0]);
      }
    }
    this.shieldDome=this.upload(dome);

    g.enable(g.DEPTH_TEST);
    this.info={version:g.getParameter(g.VERSION),renderer:g.getParameter(g.RENDERER)};
    this.stats={draws:0,triangles:0,particles:0,frame:0};
    this.particles=new ParticlePool(g,2048);
    this.spin=new Float32Array(16);this.baseM=new Float32Array(16);this.projM=new Float32Array(16);this.viewM=new Float32Array(16);this.vpM=new Float32Array(16);
    this.cameraDebug={fov:58,eye:[0,0,0],target:[0,0,0],carNdc:[0,0],scale:1,pose:{x:0,y:0,z:0}};
    this.resize();
    if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>this.resize()).observe(canvas);
  }

  programOf(v,f){
    const g=this.gl,p=g.createProgram();
    for(const[type,s]of[[g.VERTEX_SHADER,v],[g.FRAGMENT_SHADER,f]]){
      const sh=g.createShader(type);g.shaderSource(sh,s);g.compileShader(sh);
      if(!g.getShaderParameter(sh,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(sh));
      g.attachShader(p,sh);g.deleteShader(sh);
    }
    g.linkProgram(p);
    if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
    return p;
  }

  setEnvironment(id){
    const next=ENV_PRESETS[id];
    if(!next)return this.envId;
    this.envId=next.id;
    this.env=next;
    if(this.isRealGL&&this.hasTextures){
      try{this.texEnv=createSkyEnvTexture(this.gl,next,this.texEnv);}catch{}
    }
    this.shadowReady=false;this.reflReady=false;
    return this.envId;
  }

  dragCamera(dx,dy){
    this.camDragYaw=C.wrap((this.camDragYaw||0)-dx*0.0068);
    this.camDragPitch=C.clamp((this.camDragPitch||0)+dy*0.0046,-0.24,0.68);
    this.camDragIdle=0;
    this.camDragging=true;
    if(this.autoCam)this.autoCam=false;
  }
  endCameraDrag(){this.camDragging=false;this.camDragIdle=0;}
  resetCameraDrag(){this.camDragYaw=0;this.camDragPitch=0;this.camDragIdle=99;this.camDragging=false;}

  _makeFBO(w,h,withDepth,nearest=false){
    const g=this.gl;
    const tex=g.createTexture();
    g.bindTexture(g.TEXTURE_2D,tex);
    g.texImage2D(g.TEXTURE_2D,0,g.RGBA,w,h,0,g.RGBA,g.UNSIGNED_BYTE,null);
    const flt=nearest?g.NEAREST:g.LINEAR;
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,flt);
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,flt);
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
    const fb=g.createFramebuffer();
    g.bindFramebuffer(g.FRAMEBUFFER,fb);
    g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,tex,0);
    let rb=null;
    if(withDepth){
      rb=g.createRenderbuffer();
      g.bindRenderbuffer(g.RENDERBUFFER,rb);
      g.renderbufferStorage(g.RENDERBUFFER,g.DEPTH_COMPONENT16,w,h);
      g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,rb);
    }
    const ok=(g.checkFramebufferStatus(g.FRAMEBUFFER)===g.FRAMEBUFFER_COMPLETE);
    g.bindFramebuffer(g.FRAMEBUFFER,null);
    if(!ok)return null;
    return {fb,tex,rb,w,h};
  }

  _ensureFBOs(w,h){
    if(!this.isRealGL)return;
    if(this.fboW===w&&this.fboH===h&&this.reflFBO&&(this.sceneFBO||!this.hasPost))return;
    const g=this.gl;
    const kill=f=>{if(!f)return;g.deleteFramebuffer(f.fb);g.deleteTexture(f.tex);if(f.rb)g.deleteRenderbuffer(f.rb);};
    kill(this.sceneFBO);kill(this.bloomA);kill(this.bloomB);kill(this.reflFBO);
    const rShift=(this.isMobile||this.isSoftware)?2:1;
    const rw=Math.max(128,w>>rShift),rh=Math.max(96,h>>rShift);
    this.reflFBO=this._makeFBO(rw,rh,true,false);
    this.hasRefl=!!this.reflFBO;
    this.reflReady=false;
    if(this.hasPost){
      const bw=Math.max(64,w>>2),bh=Math.max(64,h>>2);
      this.sceneFBO=this._makeFBO(w,h,true,false);
      this.bloomA=this._makeFBO(bw,bh,false,false);
      this.bloomB=this._makeFBO(bw,bh,false,false);
      if(!this.sceneFBO||!this.bloomA||!this.bloomB)this.hasPost=false;
    }
    this.fboW=w;this.fboH=h;
  }

  getNeonMesh(c='#00f0ff'){
    if(!this.neonMeshes.has(c)){
      const u=[];for(let i=0;i<16;i++){const a=i*Math.PI/8,b=(i+1)*Math.PI/8;tri(u,[0,.028,0],[Math.cos(a)*1.95,.028,Math.sin(a)*2.75],[Math.cos(b)*1.95,.028,Math.sin(b)*2.75],c,[0,0,0]);}
      this.neonMeshes.set(c,this.upload(u));
    }
    return this.neonMeshes.get(c);
  }

  recordSkid(p,isPro=false){
    const spd=Math.abs(p.speed||0),slip=Math.abs(p.slip||0);
    if((!p.braking||spd<9)&&(slip<0.22||spd<11))return;
    const baseG=C.groundAt(p.x,p.z,isPro,p.y);
    if((p.y||0)>baseG+0.24)return; // Never draw skid marks while airborne!
    const dx=p.x-this.lastSkid.x,dz=p.z-this.lastSkid.z;
    if(dx*dx+dz*dz<0.55)return;
    this.lastSkid.x=p.x;this.lastSkid.z=p.z;
    const yaw=p.yaw||0,rx=Math.cos(yaw),rz=Math.sin(yaw),gy=baseG+0.036,tw=0.18,track=(this.currentCar?.info?.track||1.76)*0.5;
    const rearOff=this.currentCar?.info?.rear||1.3;
    const rbx=p.x-Math.sin(yaw)*rearOff,rbz=p.z+Math.cos(yaw)*rearOff;
    for(const side of[-1,1]){
      const cx=rbx+rx*side*track,cz=rbz+rz*side*track,fx=-Math.sin(yaw)*0.78,fz=Math.cos(yaw)*0.78;
      const p1x=cx-rx*tw,p1z=cz-rz*tw,p2x=cx+rx*tw,p2z=cz+rz*tw,p3x=p2x+fx,p3z=p2z+fz,p4x=p1x+fx,p4z=p1z+fz;
      const off=this.skidPtr*54;
      const v=[p1x,gy,p1z,0,1,0,.04,.04,.05,p2x,gy,p2z,0,1,0,.04,.04,.05,p3x,gy,p3z,0,1,0,.04,.04,.05,p1x,gy,p1z,0,1,0,.04,.04,.05,p3x,gy,p3z,0,1,0,.04,.04,.05,p4x,gy,p4z,0,1,0,.04,.04,.05];
      this.skidData.set(v,off);this.skidPtr=(this.skidPtr+1)%this.maxSkids;
      if(this.skidCount<this.maxSkids)this.skidCount++;
    }
    this.skidMesh.count=this.skidCount*6;
    const g=this.gl;if(g&&g.bufferSubData){g.bindBuffer(g.ARRAY_BUFFER,this.skidBuffer);g.bufferSubData(g.ARRAY_BUFFER,0,this.skidData.subarray(0,this.skidMesh.count*9));}
  }

  upload(a,matArr=null){
    const g=this.gl,b=g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER,b);
    g.bufferData(g.ARRAY_BUFFER,a instanceof Float32Array?a:new Float32Array(a),g.STATIC_DRAW);
    let matBuf=null;
    if(matArr&&this.isRealGL){
      matBuf=g.createBuffer();
      g.bindBuffer(g.ARRAY_BUFFER,matBuf);
      g.bufferData(g.ARRAY_BUFFER,matArr instanceof Float32Array?matArr:new Float32Array(matArr),g.STATIC_DRAW);
    }
    return {buffer:b,matBuf,count:a.length/9,stride:9};
  }

  upload12(a){
    const g=this.gl,b=g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER,b);
    g.bufferData(g.ARRAY_BUFFER,a instanceof Float32Array?a:new Float32Array(a),g.STATIC_DRAW);
    return {buffer:b,count:a.length/12,stride:12};
  }

  meshFor(spec,paint,upgrades=null){
    const upgKey=upgrades?(typeof upgrades==='object'?`${upgrades.spoiler||0}_${upgrades.bumper||0}_${upgrades.wheels||0}`:String(upgrades)):'0';
    const key=spec.id+'|'+paint+'|'+upgKey;
    if(!this.carCache.has(key)){
      const m=KiyiModels.create(spec,paint,upgrades);
      this.carCache.set(key,{
        body:this.upload(m.body,m.bodyMat),
        wheel:this.upload(m.wheel,m.wheelMat),
        lamps:this.upload(m.lamps,m.lampsMat),
        info:m.spec
      });
    }
    return this.carCache.get(key);
  }

  setCar(spec,paint,upgrades=null){
    this.cleanCar=this.currentCar=this.meshFor(spec,paint,upgrades);
    this.carSpec=spec;this.carPaint=paint;this.carUpgrades=upgrades;this.damageKey='';
    this.ghostParts=this.meshFor(spec,'#89efff',upgrades);
  }

  setDamage(damage){
    const z=damage.zones,upgKey=this.carUpgrades?(typeof this.carUpgrades==='object'?`${this.carUpgrades.spoiler||0}_${this.carUpgrades.bumper||0}`:String(this.carUpgrades)):'0';
    const key=this.carSpec.id+'|'+this.carPaint+'|'+upgKey+'|'+Math.floor(z.FRONT/5)+'|'+Math.floor(z.REAR/5)+'|'+Math.floor(z.LEFT/5)+'|'+Math.floor(z.RIGHT/5);
    if(key===this.damageKey)return;
    this.damageKey=key;
    if(damage.total<1){this.currentCar=this.cleanCar;return;}
    const body=KiyiModels.deform(KiyiModels.create(this.carSpec,this.carPaint,this.carUpgrades).body,z),g=this.gl;
    if(!this.damageMesh)this.damageMesh={buffer:g.createBuffer(),matBuf:this.cleanCar.body.matBuf,count:0,stride:9};
    g.bindBuffer(g.ARRAY_BUFFER,this.damageMesh.buffer);
    g.bufferData(g.ARRAY_BUFFER,new Float32Array(body),g.DYNAMIC_DRAW);
    this.damageMesh.matBuf=this.cleanCar.body.matBuf;
    this.damageMesh.count=body.length/9;
    this.currentCar={body:this.damageMesh,wheel:this.cleanCar.wheel,lamps:this.cleanCar.lamps,info:this.cleanCar.info,brokenLamps:z.REAR>=62};
  }

  drawVehicle(p,parts,alpha=1,ghost=0,useLodWheel=false){
    this.gl.uniform1f(this.u.uBraking,(p&&p.braking&&!parts.brokenLamps)?1:0);
    // Wheels stay firmly planted on tarmac while chassis floats & compresses on real 4-wheel spring-damper!
    const wheelBase=model(p,this.baseM),s=parts.info;
    const heave=p.suspHeave||0;
    const bodyM=Math.abs(heave)>0.0005?mul(wheelBase,model(at(0,heave,0,0))):wheelBase;
    this.draw(parts.body,bodyM,alpha,ghost);
    const a=p.wheelSpin||0,c=Math.cos(a),sn=Math.sin(a),spin=this.spin;
    const wMesh=(useLodWheel&&this.lodWheel)?this.lodWheel:parts.wheel;
    for(let wi=0;wi<4;wi++){
      const side=wi<2?-1:1,z=wi%2===0?s.front:s.rear;
      const ssn=side===1?-sn:sn;
      spin[0]=1;spin[1]=0;spin[2]=0;spin[3]=0;
      spin[4]=0;spin[5]=c;spin[6]=ssn;spin[7]=0;
      spin[8]=0;spin[9]=-ssn;spin[10]=c;spin[11]=0;
      spin[12]=0;spin[13]=0;spin[14]=0;spin[15]=1;
      const st=z===s.front?(p.steer||0)*.42:0;
      const m=model(at(side*s.track/2,s.radius+.02,z,side===1?Math.PI+st:st));
      this.draw(wMesh,mul(wheelBase,mul(m,spin)),alpha,ghost);
    }
    if(!parts.body.matBuf&&p.braking&&!ghost&&!parts.brokenLamps)this.draw(parts.lamps,bodyM,alpha,0);
    if((p.isPolice||parts.isPolice||p.name==='POLİS'||parts.name==='POLİS')&&!ghost){
      const flash=(Math.floor(Date.now()/130)%2===0);
      this.draw(flash?this.policeBeaconRed:this.policeBeaconBlue,bodyM,alpha,0);
    }
  }

  _drawHeadAndTailFlares(p,rivals,traffic,isPlayerBraking){
    if(!this.isRealGL)return;
    const g=this.gl,v=this.flareData;
    let ptr=0,quads=0;
    const emitFlare=(wx,wy,wz,rad,cr,cg,cb)=>{
      if(quads>=12)return;
      for(let c=0;c<6;c++){
        const cx=CORNERS[c*2],cy=CORNERS[c*2+1],ox=cx*rad,oy=cy*rad;
        v[ptr++]=wx+BASIS.rx*ox+BASIS.ux*oy;
        v[ptr++]=wy+BASIS.ry*ox+BASIS.uy*oy;
        v[ptr++]=wz+BASIS.rz*ox+BASIS.uz*oy;
        v[ptr++]=cx;v[ptr++]=cy;v[ptr++]=2.0;
        v[ptr++]=cr;v[ptr++]=cg;v[ptr++]=cb;
      }
      quads++;
    };
    const addCarFlares=(st,braking,shapeIdx)=>{
      // Full 3D transform (yaw + pitch + roll) locks flares rigidly onto exact Blender lamp lenses on any ramp or jump!
      const m=model(st);
      const fwdX=-m[8],fwdY=-m[9],fwdZ=-m[10];
      const toCamX=this.eye[0]-st.x,toCamY=this.eye[1]-(st.y||0)-0.6,toCamZ=this.eye[2]-st.z;
      const camLen=Math.hypot(toCamX,toCamY,toCamZ)||1;
      const frontDot=(toCamX*fwdX+toCamY*fwdY+toCamZ*fwdZ)/camLen;
      const anc=CAR_ANCHORS[shapeIdx===1?1:(shapeIdx===2?2:0)];
      const headNight=0.18+0.82*(this.env?.nightMix||0);
      if(frontDot>0.18&&headNight>0.22){
        const vis=Math.min(1,(frontDot-0.18)*2.4)*headNight;
        for(const[lx,ly,lz]of anc.head){
          const wp=xfPt(m,lx,ly,lz);
          emitFlare(wp[0],wp[1],wp[2],0.26*vis,0.92*vis,0.96*vis,1.0*vis);
        }
      }
      if(frontDot<-0.15){
        const vis=Math.min(1,(-frontDot-0.15)*2.4);
        const tRad=(braking?0.30:0.17)*vis,tStr=(braking?1.15:0.65)*vis;
        for(const[lx,ly,lz]of anc.tail){
          const wp=xfPt(m,lx,ly,lz);
          emitFlare(wp[0],wp[1],wp[2],tRad,1.0*tStr,0.04*tStr,0.02*tStr);
        }
      }
    };
    addCarFlares(p,isPlayerBraking,this.carSpec?.shape||0);
    for(let i=0;i<Math.min(2,rivals.length);i++){
      const rs=rivals[i].state||rivals[i];
      if(Math.hypot(rs.x-p.x,rs.z-p.z)<95)addCarFlares(rs,!!rs.braking,rivals[i].spec?.shape||0);
    }
    if(!quads)return;
    g.enable(g.BLEND);g.blendFunc(g.SRC_ALPHA,g.ONE);g.depthMask(false);
    g.bindBuffer(g.ARRAY_BUFFER,this.flareBuf);
    g.bufferSubData(g.ARRAY_BUFFER,0,v.subarray(0,ptr));
    this.bindAttributes9();
    g.uniformMatrix4fv(this.u.M,false,IDENTITY);
    g.uniform1f(this.u.ghost,0);
    g.uniform1f(this.u.alpha,0.48);
    g.drawArrays(g.TRIANGLES,0,quads*6);
    this.stats.draws++;this.stats.triangles+=quads*2;
    g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);g.depthMask(true);g.disable(g.BLEND);
  }

  build(){
    // 1. Clean Forza-Grade Wet Asphalt Boulevard Grid + Beveled Sidewalks + Coastal Ocean + Parks (12-float PBR)
    const fBase=[];
    // Ground urban coastal limestone/earth foundation slab (stops strictly at west seawall x=-212 so bay is pure water!)
    plane12(fBase,16,-.08,0,456,460,'#2c3532',MC.CONCRETE);
    // Expansive animated coastal harbor ocean to the west & south-west (rendered with planar reflections!)
    plane12(fBase,-600,-.38,0,780,1800,'#0e5c6b',MC.WATER);
    // Harbor warm coastal limestone quay seawall apron & granite coping
    box12(fBase,-204,.24,0,16,.64,436,'#52585e',MC.CONCRETE);
    box12(fBase,-212,.38,0,1.2,.88,436,'#7a7e80',MC.CONCRETE);
    // Harbor dockside shortcut road (x: -160 -> -205 -> -160)
    for(let rz=24;rz<=136;rz+=10){
      const rx=rz<40?-160-(rz-20)*2.25:(rz>120?-205+(rz-120)*3.0:-205);
      plane12(fBase,rx,0.024,rz,11.5,10.4,'#181d26',MC.ASPHALT);
    }
    // Dock bollards
    for(let z=20;z<=140;z+=12){
      box12(fBase,-213.4,0.45,z,0.55,0.85,0.55,'#1d2633',MC.METAL);
      box12(fBase,-213.4,0.90,z,0.82,0.22,0.42,'#eab308',MC.METAL);
    }

    // Main 5x5 Forza City Wet-Asphalt Boulevard Network (ZERO ugly mud rectangles, ZERO Lego curbs!)
    for(const v of C.ROADS){
      // Wet-asphalt carriageway (width 24m)
      plane12(fBase,v,.015,0,24,428,'#1b212b',MC.ASPHALT);
      plane12(fBase,0,.018,v,428,24,'#1b212b',MC.ASPHALT);
      // Clean architectural granite curbs & paved concrete sidewalks between intersections!
      for(const s of[-1,1])for(let i=0;i<4;i++){
        const c=C.ROADS[i]+40;
        // Raised granite curbstone (0.45m wide, 0.16m high)
        box12(fBase,v+s*12.22,.08,c,.45,.16,54,'#3c4654',MC.CONCRETE);
        box12(fBase,c,.08,v+s*12.22,54,.16,.45,'#3c4654',MC.CONCRETE);
        // Paved sidewalk promenade (3.6m wide, 0.15m high)
        box12(fBase,v+s*14.2,.075,c,3.6,.15,54,'#222934',MC.CONCRETE);
        box12(fBase,c,.075,v+s*14.2,54,.15,3.6,'#222934',MC.CONCRETE);
      }
      // Crisp double-amber center divider + dashed white lane markers + solid edge lines
      for(let t=-206;t<=206;t+=9){
        if(C.ROADS.some(r=>Math.abs(t-r)<14.5))continue;
        // Double amber center divider lines
        for(const dOff of[-0.18,0.18]){
          plane12(fBase,v+dOff,.030,t,.11,5.2,'#e89c1c',MC.CONCRETE);
          plane12(fBase,t,.032,v+dOff,5.2,.11,'#e89c1c',MC.CONCRETE);
        }
        // Dashed lane separators (for 4-lane boulevard!)
        for(const s of[-1,1]){
          plane12(fBase,v+s*5.4,.029,t,.11,3.2,'#b8c4d0',MC.CONCRETE);
          plane12(fBase,t,.031,v+s*5.4,3.2,.11,'#b8c4d0',MC.CONCRETE);
          // Crisp outer edge shoulder stripe
          plane12(fBase,v+s*10.7,.029,t,.14,8.6,'#d8e2ec',MC.CONCRETE);
          plane12(fBase,t,.031,v+s*10.7,8.6,.14,'#d8e2ec',MC.CONCRETE);
        }
        // Subtle glowing amber highway cat's-eye road studs every 18m
        if(Math.abs(t)%18<9){
          plane12(fBase,v,.034,t,.18,.26,'#ffca4b',MC.EMISSIVE);
          plane12(fBase,t,.036,v,.26,.18,'#ffca4b',MC.EMISSIVE);
        }
      }
    }
    // Crisp urban crosswalk zebra bars & intersection stop lines
    for(const x of C.ROADS)for(const z of C.ROADS)for(const side of[-1,1]){
      // Stop bar before crosswalk
      plane12(fBase,x+side*5.2,.034,z+side*13.0,9.2,0.45,'#d4dde8',MC.CONCRETE);
      plane12(fBase,x+side*13.0,.035,z-side*5.2,0.45,9.2,'#d4dde8',MC.CONCRETE);
      for(let s=-8.4;s<=8.4;s+=2.4){
        plane12(fBase,x+s,.033,z+side*10.4,1.0,2.3,'#cdd7e2',MC.CONCRETE);
        plane12(fBase,x+side*10.4,.034,z+s,2.3,1.0,'#cdd7e2',MC.CONCRETE);
      }
    }

    // Landscaped Mediterranean Urban Parks with warm stone walkways & reflecting fountain
    for(const[cx,cz]of[[-120,40],[40,40]]){
      plane12(fBase,cx,.03,cz,50,50,'#234c33',MC.FOLIAGE);
      plane12(fBase,cx,.046,cz,4.2,50,'#63686a',MC.CONCRETE);
      plane12(fBase,cx,.048,cz,50,4.2,'#63686a',MC.CONCRETE);
      box12(fBase,cx,.25,cz,7.2,.50,7.2,'#7c8082',MC.CONCRETE);
      plane12(fBase,cx,.52,cz,5.6,5.6,'#187096',MC.WATER);
    }

    // Glowing Blur-Style Highway Speed Boost Strips baked into Night City wet asphalt (0 extra draw calls!)
    if(C.CITY_BOOST_PADS){
      const addChev12=(arr,bp,lx0,lz0,lx1,lz1,lx2,lz2,hex)=>{
        const cs=Math.cos(bp.yaw||0),sn=Math.sin(bp.yaw||0),y=(bp.y||0)+0.044;
        const xf=(lx,lz)=>[bp.x+lx*cs-lz*sn,y,bp.z+lx*sn+lz*cs];
        const p0=xf(lx0,lz0),p1=xf(lx1,lz1),p2=xf(lx2,lz2),c=col(hex);
        for(const pt of[p0,p1,p2])arr.push(pt[0],pt[1],pt[2],0,1,0,c[0],c[1],c[2],0,0,MC.EMISSIVE);
      };
      for(const bp of C.CITY_BOOST_PADS){
        const cs=Math.cos(bp.yaw||0),sn=Math.sin(bp.yaw||0),y=(bp.y||0)+0.036;
        const xf=(lx,lz)=>[bp.x+lx*cs-lz*sn,y,bp.z+lx*sn+lz*cs];
        const bg=col('#0b1624'),rail=col('#00f0ff');
        const qPts=(x0,z0,x1,z1,cArr,mc)=>{
          const a=xf(x0,z0),b=xf(x1,z0),c=xf(x1,z1),d=xf(x0,z1);
          for(const pt of[a,b,c,a,c,d])fBase.push(pt[0],pt[1],pt[2],0,1,0,cArr[0],cArr[1],cArr[2],0,0,mc);
        };
        qPts(-2.5,-4.8,2.5,4.8,bg,MC.METAL);
        qPts(-2.65,-4.9,-2.35,4.9,rail,MC.EMISSIVE);
        qPts(2.35,-4.9,2.65,4.9,rail,MC.EMISSIVE);
        for(let ci=-1;ci<=1;ci++){
          const cz=ci*2.75,hex=ci===0?'#ffaa00':'#00f0ff';
          addChev12(fBase,bp,-1.85,cz+0.95,0,cz-1.15,-1.15,cz+0.95,hex);
          addChev12(fBase,bp,1.85,cz+0.95,1.15,cz+0.95,0,cz-1.15,hex);
          addChev12(fBase,bp,-1.15,cz+0.95,0,cz-1.15,0,cz-0.38,hex);
          addChev12(fBase,bp,1.15,cz+0.95,0,cz-0.38,0,cz-1.15,hex);
        }
      }
    }

    // Distant perimeter skyline curtain towers (glTF top-left Q1 glass skyscraper atlas rect!)
    const q1=[0.0,0.0,0.5,0.5];
    for(let i=0;i<22;i++){
      const h=48+(i*23)%72,w=17+(i*7)%10;
      box12(fBase,-210+i*22,h/2,-248,w,h,16,'#8fa8c2',MC.GLASS_FACADE,q1);
      if(i%2===0)box12(fBase,244,h/2,-200+i*20,16,h,w,'#8fa8c2',MC.GLASS_FACADE,q1);
      if(i%3===0)box12(fBase,-190+i*20,h/2,248,w,h,16,'#8fa8c2',MC.GLASS_FACADE,q1);
    }

    this.forzaBase=this.upload12(fBase);

    // 1b. PHOTOREALISTIC 3D COASTAL ARCHIPELAGO, VOLCANIC MOUNTAINS, LIGHTHOUSE & SAILBOATS (1 draw call, realGL only!)
    if(this.isRealGL){
      const land=[];
      const ridgeH=(x,z)=>{
        const n1=Math.abs(_vnoise(x*0.0085+4.2,z*0.0085+1.7,64)*2-1);
        const n2=Math.abs(_vnoise(x*0.021+9.1,z*0.021+6.3,64)*2-1);
        const n3=_vnoise(x*0.048+2.4,z*0.048+8.5,64);
        return Math.pow(1-n1,1.65)*0.64+Math.pow(1-n2,1.5)*0.26+n3*0.10;
      };
      const addTerrainRing=(rIn,rOut,segs,a0,a1,peakMax,seedOff)=>{
        const rings=6,pts=[],nrms=[];
        for(let ri=0;ri<=rings;ri++){
          const t=ri/rings,rad=rIn+(rOut-rIn)*t;
          const bell=Math.sin(t*Math.PI);
          const row=[],nrow=[];
          for(let si=0;si<=segs;si++){
            const ang=a0+(a1-a0)*(si/segs);
            const x=Math.cos(ang)*rad,z=Math.sin(ang)*rad;
            const env=Math.sin((si/segs)*Math.PI);
            const h=(ri===0||ri===rings)?-3.0:(-1.2+peakMax*Math.pow(bell,0.85)*(0.28+0.72*ridgeH(x+seedOff,z-seedOff))*(0.35+0.65*env));
            row.push([x,h,z]);nrow.push([0,0,0]);
          }
          pts.push(row);nrms.push(nrow);
        }
        // Accumulate smooth averaged vertex normals across all neighbor quads (eliminates faceted low-poly edges!)
        for(let ri=0;ri<rings;ri++)for(let si=0;si<segs;si++){
          const a=pts[ri][si],b=pts[ri+1][si],c=pts[ri+1][si+1],d=pts[ri][si+1];
          const fn=norm(cross([b[0]-a[0],b[1]-a[1],b[2]-a[2]],[c[0]-a[0],c[1]-a[1],c[2]-a[2]]));
          for(const[rr,ss]of[[ri,si],[ri+1,si],[ri+1,si+1],[ri,si+1]]){
            nrms[rr][ss][0]+=fn[0];nrms[rr][ss][1]+=fn[1];nrms[rr][ss][2]+=fn[2];
          }
        }
        for(let ri=0;ri<=rings;ri++)for(let si=0;si<=segs;si++)nrms[ri][si]=norm(nrms[ri][si]);
        const pushV=(p,n,c)=>{land.push(p[0],p[1],p[2],n[0],n[1],n[2],c[0],c[1],c[2],0,0,MC.FOLIAGE);};
        const cBase=col('#2b5432');
        for(let ri=0;ri<rings;ri++)for(let si=0;si<segs;si++){
          const p00=pts[ri][si],p10=pts[ri+1][si],p11=pts[ri+1][si+1],p01=pts[ri][si+1];
          const n00=nrms[ri][si],n10=nrms[ri+1][si],n11=nrms[ri+1][si+1],n01=nrms[ri][si+1];
          pushV(p00,n00,cBase);pushV(p10,n10,cBase);pushV(p11,n11,cBase);
          pushV(p00,n00,cBase);pushV(p11,n11,cBase);pushV(p01,n01,cBase);
        }
      };
      // Dramatic multi-layered smooth coastal mountain amphitheater encircling North (-Z), East (+X) & South (+Z)!
      addTerrainRing(245,420,38,-Math.PI*0.74,Math.PI*0.70,122,17);
      addTerrainRing(380,680,44,-Math.PI*0.88,Math.PI*0.84,180,93);

      // 5 Broad Organic Multi-Peak Volcanic Islands & Lush Coastal Massifs (HALCYON natural proportions — NO pointy cones!)
      const islands=[
        {x:-305,z:48, r:46,h:16,sub:[[-14,8,10,18],[12,-10,7,14]],trees:14},    // Foreground Lighthouse Islet
        {x:-395,z:-62,r:72,h:38,sub:[[-22,18,24,28],[24,-14,18,26]],trees:20},  // Mount Cervina Twin Volcanic Peak!
        {x:-340,z:165,r:58,h:28,sub:[[-16,-12,18,24],[18,12,12,20]],trees:16},  // Cathedral Isle
        {x:-490,z:32, r:82,h:46,sub:[[-28,-16,30,34],[26,20,22,30]],trees:22},  // Outer Archipelago Massif
        {x:-435,z:-195,r:66,h:34,sub:[[-18,14,20,26],[20,-18,16,22]],trees:16}  // North-West Coastal Ridge
      ];
      for(let ii=0;ii<islands.length;ii++){
        const isl=islands[ii],segs=18,rings=6,rows=[],nrms=[];
        const islandH=(wx,wz)=>{
          const dx=wx-isl.x,dz=wz-isl.z;
          const ang=Math.atan2(dz,dx);
          const lobe=0.80+0.18*Math.sin(ang*3+ii*2.1)+0.11*Math.cos(ang*5-ii)+0.06*Math.sin(ang*7+ii*1.3);
          const d=Math.hypot(dx,dz)/(isl.r*lobe);
          if(d>=1.0)return -2.4;
          // Smooth natural coastal island shoulder + rounded volcanic summit
          let h=isl.h*Math.pow(Math.cos(d*Math.PI*0.5),1.55)*(0.68+0.44*ridgeH(wx*0.9,wz*0.9));
          for(const[ox,oz,sh,sr]of isl.sub){
            const sd=Math.hypot(dx-ox,dz-oz)/sr;
            if(sd<1.0)h+=sh*Math.pow(Math.cos(sd*Math.PI*0.5),1.6);
          }
          return -1.4+h;
        };
        for(let ri=0;ri<=rings;ri++){
          const t=ri/rings,row=[],nrow=[];
          for(let si=0;si<=segs;si++){
            const ang=(si/segs)*Math.PI*2;
            const lobe=0.80+0.18*Math.sin(ang*3+ii*2.1)+0.11*Math.cos(ang*5-ii)+0.06*Math.sin(ang*7+ii*1.3);
            const rr=isl.r*(1-t*0.97)*lobe;
            const wx=isl.x+Math.cos(ang)*rr,wz=isl.z+Math.sin(ang)*rr;
            const wy=ri===0?-2.4:islandH(wx,wz);
            row.push([wx,wy,wz]);nrow.push([0,0,0]);
          }
          rows.push(row);nrms.push(nrow);
        }
        for(let ri=0;ri<rings;ri++)for(let si=0;si<segs;si++){
          const a=rows[ri][si],b=rows[ri+1][si],c=rows[ri+1][si+1];
          const fn=norm(cross([b[0]-a[0],b[1]-a[1],b[2]-a[2]],[c[0]-a[0],c[1]-a[1],c[2]-a[2]]));
          for(const[rr,ss]of[[ri,si],[ri+1,si],[ri+1,si+1],[ri,si+1]]){
            nrms[rr][ss][0]+=fn[0];nrms[rr][ss][1]+=fn[1];nrms[rr][ss][2]+=fn[2];
          }
        }
        for(let ri=0;ri<=rings;ri++)for(let si=0;si<=segs;si++)nrms[ri][si]=norm(nrms[ri][si]);
        const cIsl=col('#2b5432');
        const pushV=(p,n)=>{land.push(p[0],p[1],p[2],n[0],n[1],n[2],cIsl[0],cIsl[1],cIsl[2],0,0,MC.FOLIAGE);};
        for(let ri=0;ri<rings;ri++)for(let si=0;si<segs;si++){
          pushV(rows[ri][si],nrms[ri][si]);pushV(rows[ri+1][si],nrms[ri+1][si]);pushV(rows[ri+1][si+1],nrms[ri+1][si+1]);
          pushV(rows[ri][si],nrms[ri][si]);pushV(rows[ri+1][si+1],nrms[ri+1][si+1]);pushV(rows[ri][si+1],nrms[ri][si+1]);
        }
      }

      // Iconic Red-and-White Striped Coastal Lighthouse on foreground rocky islet (-274, 48)!
      const lhX=-274,lhZ=48,lhY=4.4;
      for(let band=0;band<5;band++){
        const y0=lhY+band*3.0,y1=y0+3.0,r0=2.3-band*0.22,r1=2.3-(band+1)*0.22;
        const bCol=(band%2===0)?'#eef2f5':'#c9312b';
        for(let s=0;s<10;s++){
          const a=s*Math.PI/5,b=(s+1)*Math.PI/5;
          quad12(land,[lhX+Math.cos(a)*r0,y0,lhZ+Math.sin(a)*r0],[lhX+Math.cos(b)*r0,y0,lhZ+Math.sin(b)*r0],[lhX+Math.cos(b)*r1,y1,lhZ+Math.sin(b)*r1],[lhX+Math.cos(a)*r1,y1,lhZ+Math.sin(a)*r1],bCol,MC.CONCRETE);
        }
      }
      box12(land,lhX,lhY+15.6,lhZ,3.2,0.5,3.2,'#1e293b',MC.METAL);
      box12(land,lhX,lhY+17.2,lhZ,2.0,2.6,2.0,'#fff3c4',MC.EMISSIVE);
      box12(land,lhX,lhY+19.0,lhZ,2.6,1.1,2.6,'#b82924',MC.METAL);

      // 2 Crisp White Coastal Sailing Yachts gently anchored on the turquoise bay!
      for(const[sx,sz,syaw]of[[-254,-16,0.45],[-312,102,-0.62]]){
        const cs=Math.cos(syaw),sn=Math.sin(syaw);
        const sxf=(lx,ly,lz)=>[sx+lx*cs-lz*sn,ly,sz+lx*sn+lz*cs];
        // Sleek white yacht hull + navy trim
        quad12(land,sxf(-1.5,0.6,-4.2),sxf(1.5,0.6,-4.2),sxf(1.2,0.6,4.2),sxf(-1.2,0.6,4.2),'#f5f7fa',MC.PAINT);
        quad12(land,sxf(-1.5,0.6,-4.2),sxf(-1.2,0.6,4.2),sxf(-0.8,-0.2,3.6),sxf(-0.9,-0.2,-3.6),'#1b3556',MC.PAINT);
        quad12(land,sxf(1.5,0.6,-4.2),sxf(0.9,-0.2,-3.6),sxf(0.8,-0.2,3.6),sxf(1.2,0.6,4.2),'#1b3556',MC.PAINT);
        // Tall gleaming white mainsail & triangular foresail
        tri12(land,sxf(0,1.2,0),sxf(0,13.5,0.3),sxf(0.4,1.6,4.0),'#fcfbf7',MC.CONCRETE);
        tri12(land,sxf(0,1.2,0),sxf(0.4,1.6,4.0),sxf(0,13.5,0.3),'#eaece8',MC.CONCRETE);
        tri12(land,sxf(0,1.4,-0.3),sxf(0,11.2,0.0),sxf(-0.3,1.5,-4.0),'#f7f9fc',MC.CONCRETE);
        tri12(land,sxf(0,1.4,-0.3),sxf(-0.3,1.5,-4.0),sxf(0,11.2,0.0),'#e6eaef',MC.CONCRETE);
      }
      this.coastalBackdrop=this.upload12(land);

      // Vast Coastal Ocean Plane for Parkour GP (places the entire elevated bridge & circuit right over a sparkling turquoise coastal bay!)
      const ocean=[];
      plane12(ocean,-160,-0.62,40,1750,1750,'#0e5c6b',MC.WATER);
      this.oceanMesh=this.upload12(ocean);

      // 1c. MIDNIGHT UNDERPASS ARCHITECTURAL CORRIDOR (Elevated Concrete Highway Viaduct, Vibrant Street-Art Mural
      // Columns, Warm Recessed Ceiling Lights, Illuminated Storefronts, Curved Tropical Palms & Overhead Utility Wires!)
      const up=[];
      const isCrossRoad=z=>C.ROADS.some(r=>Math.abs(z-r)<14.0);
      // Helper: draw thin oriented 3D wire / cable beam between two points
      const addWire=(a,b,rad,hex)=>{
        const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
        const l=Math.hypot(dx,dy,dz)||1;
        const px=-dz/l*rad,pz=dx/l*rad;
        quad12(up,[a[0]-px,a[1],a[2]-pz],[a[0]+px,a[1],a[2]+pz],[b[0]+px,b[1],b[2]+pz],[b[0]-px,b[1],b[2]-pz],hex,MC.METAL,[0,1,0]);
        quad12(up,[a[0],a[1]-rad,a[2]],[a[0],a[1]+rad,a[2]],[b[0],b[1]+rad,b[2]],[b[0],b[1]-rad,b[2]],hex,MC.METAL,[1,0,0]);
      };
      // Helper: lush curved tropical palm tree with 8 arched radiating fronds (ZERO low-poly octahedrons!)
      const addPalm=(px,pz,h,leanX,leanZ,seed)=>{
        let cx=px,cy=0.14,cz=pz;
        const segs=5,sh=h/segs;
        for(let i=0;i<segs;i++){
          const nx=cx+leanX*(i*0.18+0.12),ny=cy+sh,nz=cz+leanZ*(i*0.18+0.12);
          const r0=0.25-i*0.028,r1=0.25-(i+1)*0.028;
          const bark=(i%2===0)?'#3d3128':'#4b3c31';
          for(let s=0;s<6;s++){
            const a=s*Math.PI/3,b=(s+1)*Math.PI/3;
            quad12(up,[cx+Math.cos(a)*r0,cy,cz+Math.sin(a)*r0],[cx+Math.cos(b)*r0,cy,cz+Math.sin(b)*r0],[nx+Math.cos(b)*r1,ny,nz+Math.sin(b)*r1],[nx+Math.cos(a)*r1,ny,nz+Math.sin(a)*r1],bark,MC.CONCRETE);
          }
          cx=nx;cy=ny;cz=nz;
        }
        // Lush 12-frond double-tier tropical palm crown (silhouettes organically against overcast twilight sky!)
        for(let fi=0;fi<12;fi++){
          const tier=fi<6?0:1;
          const ang=(fi%6)*(Math.PI/3)+seed*0.7+tier*0.52;
          const dirX=Math.cos(ang),dirZ=Math.sin(ang);
          const sideX=-dirZ,sideZ=dirX;
          const fLen=(tier===0?3.8:2.9)+(fi%3)*0.35;
          const arch=tier===0?(0.55+(fi%2)*0.25):(1.25+(fi%2)*0.22);
          const droop=tier===0?-0.95:-0.25;
          const p0=[cx,cy+tier*0.18,cz];
          const p1=[cx+dirX*fLen*0.48,cy+arch,cz+dirZ*fLen*0.48];
          const p2=[cx+dirX*fLen,cy+droop,cz+dirZ*fLen];
          const w1=0.44,w2=0.30;
          const fCol=tier===0?'#18361c':'#234824';
          tri12(up,p0,[p1[0]-sideX*w1,p1[1],p1[2]-sideZ*w1],[p1[0]+sideX*w1,p1[1],p1[2]+sideZ*w1],fCol,MC.FOLIAGE,[0,1,0]);
          tri12(up,p0,[p1[0]+sideX*w1,p1[1],p1[2]+sideZ*w1],[p1[0]-sideX*w1,p1[1],p1[2]-sideZ*w1],'#132a16',MC.FOLIAGE,[0,-1,0]);
          tri12(up,[p1[0]-sideX*w2,p1[1],p1[2]-sideZ*w2],p2,[p1[0]+sideX*w2,p1[1],p1[2]+sideZ*w2],'#264c26',MC.FOLIAGE,[0,1,0]);
          tri12(up,[p1[0]+sideX*w2,p1[1],p1[2]+sideZ*w2],p2,[p1[0]-sideX*w2,p1[1],p1[2]-sideZ*w2],'#142c17',MC.FOLIAGE,[0,-1,0]);
        }
      };

      // A. Monumental Elevated Concrete Highway Viaduct running down the RIGHT flank of the central x=0 boulevard!
      // Positioned cleanly at x = 13.0 .. 22.8 (100% clear of the x = -12 .. +12 roadway!)
      box12(up,18.0,8.25,-4,9.8,1.55,356,'#4a4f56',MC.CONCRETE); // Main box-girder concrete deck
      box12(up,13.15,9.45,-4,0.48,0.95,356,'#595f67',MC.CONCRETE); // West concrete Jersey barrier facing boulevard
      box12(up,22.85,9.45,-4,0.48,0.95,356,'#43484f',MC.CONCRETE); // East concrete barrier
      box12(up,13.2,7.48,-4,0.65,0.22,356,'#343940',MC.CONCRETE); // Ribbed fascia shadow ledge
      // Upper viaduct sleek streetlamp standards
      for(let z=-170;z<=166;z+=24){
        box12(up,13.18,12.1,z,0.18,4.6,0.18,'#181e27',MC.METAL);
        box12(up,13.9,14.3,z,1.5,0.14,0.18,'#181e27',MC.METAL);
        box12(up,14.5,14.18,z,0.55,0.10,0.34,'#ffd89c',MC.EMISSIVE);
      }
      // Ribbed concrete underside cross-beams + Linear Warm Amber Recessed Underpass Ceiling Lights!
      for(let z=-174;z<=170;z+=14){
        box12(up,18.0,7.36,z,9.4,0.26,0.62,'#373c44',MC.CONCRETE);
        box12(up,15.6,7.42,z,1.15,0.08,0.52,'#ffb454',MC.EMISSIVE);
        box12(up,20.2,7.42,z,1.15,0.08,0.52,'#ffa947',MC.EMISSIVE);
      }

      // B. Cylindrical Street-Art Mural Support Columns on Square Concrete Pedestals (organic swirling mural shader mc=0.46!)
      for(let z=-172;z<=168;z+=20){
        if(isCrossRoad(z))continue;
        for(const px of[13.85,21.65]){
          // Square concrete base pedestal + subtle curb grass tuft
          box12(up,px,0.52,z,2.15,0.86,2.15,'#484d55',MC.CONCRETE);
          box12(up,px-1.18,0.22,z+0.8,0.35,0.28,0.55,'#254020',MC.FOLIAGE);
          // 12-sided smooth cylindrical pier rendered with smooth organic painted street-art mural shader (mc=0.46)!
          const yStart=0.95,yTop=7.42,rad=0.84,mMc=px<18?0.46:MC.CONCRETE;
          for(let s=0;s<12;s++){
            const a=s*Math.PI/6,b=(s+1)*Math.PI/6;
            const nx=Math.cos((a+b)*0.5),nz=Math.sin((a+b)*0.5);
            quad12(up,[px+Math.cos(a)*rad,yStart,z+Math.sin(a)*rad],[px+Math.cos(b)*rad,yStart,z+Math.sin(b)*rad],[px+Math.cos(b)*rad,yTop,z+Math.sin(b)*rad],[px+Math.cos(a)*rad,yTop,z+Math.sin(a)*rad],'#50565e',mMc,[nx,0,nz]);
          }
          // Concrete pier capital beam
          box12(up,px,7.28,z,2.35,0.44,2.35,'#42474f',MC.CONCRETE);
        }
      }

      // C. Distant Concrete Overpass Cross-Spans (placed cleanly at z=36 & z=-92 — leaves spawn sky & z=112 gantry wide open!)
      for(const cz of[36,-92]){
        box12(up,-2.5,8.65,cz,31.0,1.45,9.2,'#464b53',MC.CONCRETE);
        box12(up,-2.5,9.75,cz-4.4,31.0,0.85,0.45,'#575d66',MC.CONCRETE);
        box12(up,-2.5,9.75,cz+4.4,31.0,0.85,0.45,'#575d66',MC.CONCRETE);
        for(const lx of[-7.5,0.0,7.5]){
          box12(up,lx,7.90,cz,2.6,0.08,0.65,'#ffb85c',MC.EMISSIVE);
        }
        box12(up,-14.4,4.0,cz,2.4,7.9,2.4,'#444951',0.46);
      }

      // D. Architectural Multi-Pane Warm-Lit Urban Storefronts (mullioned shop bays, dark tinted glass, subtle warm interior glow & teal awnings!)
      const shopAwningCols=['#0f5e59','#8c3f12','#144f6e','#7a1c36','#1d5c38'];
      const shopPaneCols=['#6b4e2a','#234b46','#5c4328','#264359','#634224'];
      const shopSignCols=['#d98a36','#38bdf8','#f59e0b','#34d399','#f472b6'];
      let si=0;
      const addStorefront=(xWall,faceSign,z)=>{
        const awC=shopAwningCols[si%shopAwningCols.length];
        const pnC=shopPaneCols[si%shopPaneCols.length];
        const sgC=shopSignCols[si%shopSignCols.length];
        si++;
        const xBox=xWall-faceSign*1.8;
        // Dark brick/concrete storefront masonry block + cornice
        box12(up,xBox,2.55,z,3.6,5.1,12.2,'#1d1c22',MC.CONCRETE);
        box12(up,xWall+faceSign*0.08,5.1,z,0.35,0.28,12.4,'#2d3038',MC.CONCRETE);
        // 3 framed storefront window bays separated by dark steel mullions + kickplate!
        const xF=xWall+faceSign*0.03;
        for(let bi=-1;bi<=1;bi++){
          const bz=z+bi*3.55;
          const z0=bz-1.45,z1=bz+1.45;
          const a0=faceSign>0?z0:z1,a1=faceSign>0?z1:z0;
          // Deep warm-lit shop interior pane (reflective tinted glass + subtle interior warmth, NOT blown-out flat white!)
          quad12(up,[xF,0.75,a0],[xF,0.75,a1],[xF,2.85,a1],[xF,2.85,a0],pnC,MC.GLASS,[faceSign,0,0]);
          // Subtle warm upper shop interior light bar behind window transom
          quad12(up,[xF+faceSign*0.01,2.55,a0],[xF+faceSign*0.01,2.55,a1],[xF+faceSign*0.01,2.82,a1],[xF+faceSign*0.01,2.82,a0],'#d89a4a',MC.EMISSIVE,[faceSign,0,0]);
        }
        // Subtle painted mural frieze above awning + small glowing shopfront sign plaque
        const fz0=faceSign>0?(z-5.6):(z+5.6),fz1=faceSign>0?(z+5.6):(z-5.6);
        quad12(up,[xF,3.62,fz0],[xF,3.62,fz1],[xF,4.78,fz1],[xF,4.78,fz0],'#35323b',0.46,[faceSign,0,0]);
        const sz0=faceSign>0?(z-1.6):(z+1.6),sz1=faceSign>0?(z+1.6):(z-1.6);
        quad12(up,[xF+faceSign*0.05,3.88,sz0],[xF+faceSign*0.05,3.88,sz1],[xF+faceSign*0.05,4.42,sz1],[xF+faceSign*0.05,4.42,sz0],sgC,MC.EMISSIVE,[faceSign,0,0]);
        // Slanted fabric awning over sidewalk
        const az0=faceSign>0?(z-5.6):(z+5.6),az1=faceSign>0?(z+5.6):(z-5.6);
        quad12(up,[xWall,3.52,az0],[xWall,3.52,az1],[xWall+faceSign*1.15,3.02,az1],[xWall+faceSign*1.15,3.02,az0],awC,MC.CONCRETE,[faceSign*0.45,0.89,0]);
      };
      for(let z=-156;z<=156;z+=18){
        if(isCrossRoad(z))continue;
        addStorefront(-14.6,1,z);  // Left promenade shopfronts
        addStorefront(23.2,-1,z);  // Under-overpass east shopfronts
      }

      // E. Lush Curved Tropical Palm Trees along left promenade & overpass bays + Overhead Diagonal Utility Wires!
      let pi=0;
      for(let z=-166;z<=162;z+=22){
        if(isCrossRoad(z))continue;
        addPalm(-13.2,z,7.4+(pi%3)*0.9,0.22+(pi%2)*0.12,(pi%2===0?0.12:-0.12),pi);
        if(pi%2===0)addPalm(12.6,z+9,6.0,-0.20,0.08,pi+3);
        // Dark metal gooseneck utility pole on left curb + diagonal overhead power lines across sky!
        box12(up,-12.9,4.5,z+6,0.18,9.0,0.18,'#151a22',MC.METAL);
        box12(up,-12.0,8.7,z+6,2.0,0.12,0.14,'#151a22',MC.METAL);
        box12(up,-11.2,8.58,z+6,0.52,0.09,0.28,'#ffe3ad',MC.EMISSIVE);
        addWire([-12.9,8.95,z+6],[13.15,9.75,z-10],0.032,'#10151d');
        addWire([-12.9,8.45,z+6],[13.15,9.35,z-10],0.026,'#10151d');
        pi++;
      }
      this.underpassMesh=this.upload12(up);
    }

    // 2. Pro GP Start/Finish Grid & Gantry (ONLY drawn in mode === 'pro_circuit', NEVER blocks free-roam city!)
    const proStart=[];
    for(let x=-5.6;x<=5.6;x+=0.8){
      const isWhite=(Math.round(x*10)%16===0);
      plane(proStart,x,0.048,140,0.76,0.5,isWhite?'#ffffff':'#0f172a');
      plane(proStart,x,0.048,140.5,0.76,0.5,isWhite?'#0f172a':'#ffffff');
    }
    box(proStart,-6.8,3.6,140,0.5,7.2,0.5,'#1e293b');
    box(proStart,6.8,3.6,140,0.5,7.2,0.5,'#1e293b');
    box(proStart,0,7.2,140,14.2,0.8,0.6,'#0f172a');
    for(let li=-3.2;li<=3.2;li+=1.6){
      quad(proStart,[li-0.3,7.05,139.5],[li+0.3,7.05,139.5],[li+0.3,7.35,139.5],[li-0.3,7.35,139.5],'#ef4444',[0,0,0]);
    }
    this.proGpStartMesh=this.upload(proStart);

    // 3. Legacy 9-float fallback city & cityBase (for Node mockGL tests & instant boot before Forza GLB unpacks)
    const legacyBase=[];
    plane(legacyBase,-20,-.19,0,440,440,'#0c1017');
    plane(legacyBase,-660,-.42,0,900,1500,'#050d18');
    for(const v of C.ROADS){
      plane(legacyBase,v,.015,0,24,423,'#141720');
      plane(legacyBase,0,.018,v,423,24,'#141720');
      for(let t=-205;t<=205;t+=9){
        if(C.ROADS.some(r=>Math.abs(t-r)<15))continue;
        plane(legacyBase,v,.038,t,.16,4.5,'#ffaa00');
        plane(legacyBase,t,.04,v,4.5,.16,'#ffaa00');
      }
    }
    this.cityBase=this.upload(legacyBase);

    const o=[...legacyBase];
    if(this.world&&this.world.buildings){
      for(const b of this.world.buildings){
        box(o,b.x,b.h/2,b.z,b.w,b.h,b.d,['#16202e','#1b2636','#212d3f','#182332'][b.type]);
      }
    }
    this.city=this.upload(o);
    this.geometryBytes=fBase.length*4;
  }

  loadCityKit(glbBuffer,manifest){
    const M=root.KiyiModels||(typeof require!=='undefined'?require('./models.js'):null);
    if(!M||!M.CityChunkManager)return null;
    this.chunkManager=new M.CityChunkManager();
    const kit=this.chunkManager.loadKit(glbBuffer,manifest);
    const rawChunks=this.chunkManager.buildChunks(this.world,kit);
    this.chunks=rawChunks.map(c=>({...c,mesh:this.upload(c.vertices)}));
    return this.chunks;
  }

  loadForzaCity(glbBuffer){
    const M=root.KiyiModels||(typeof require!=='undefined'?require('./models.js'):null);
    if(!M||!M.ForzaCityBuilder)return null;
    try{
      const builder=new M.ForzaCityBuilder();
      const rawChunks=builder.buildChunks(this.world,glbBuffer,(x,z)=>C.groundAt(x,z));
      this.forzaChunks=rawChunks.map(c=>({...c,mesh:this.upload12(c.vertices)}));
      return this.forzaChunks;
    }catch(err){
      console.warn('Forza city kit yuklenemedi:',err);
      return null;
    }
  }

  buildProBridge(){
    const o=[];
    const x1=-46.88,x2=13.54,z1=104.89,z2=126.28,y=8.80,thick=0.35;
    const w=Math.abs(x2-x1),d=Math.abs(z2-z1),cx=(x1+x2)/2,cz=(z1+z2)/2;
    plane(o,cx,y,cz,w,d,'#18202a');
    plane(o,cx,y-thick,cz,w,d,'#334155');
    box(o,cx,y-thick/2,z1,w,thick,0.2,'#475569');
    box(o,cx,y-thick/2,z2,w,thick,0.2,'#475569');
    for(let x=x1+2;x<x2-2;x+=5)plane(o,x+1.5,y+0.005,cz,3.0,0.3,'#f59e0b');
    plane(o,cx,y+0.004,z1+1.2,w,0.25,'#ffffff');
    plane(o,cx,y+0.004,z2-1.2,w,0.25,'#ffffff');
    for(let i=0;i<12;i++){
      const segX=x1+(i+0.5)*(w/12),segW=w/12,c=(i%2===0)?'#d90429':'#f8fafc';
      box(o,segX,y+0.55,z1+0.08,segW,0.9,0.28,c);
      box(o,segX,y+0.55,z2-0.08,segW,0.9,0.28,c);
    }
    for(const bx of[-17,-45.5,12]){
      box(o,bx,(y-thick)/2,z1+1.2,2.0,y-thick,2.0,'#334155');
      box(o,bx,(y-thick)/2,z2-1.2,2.0,y-thick,2.0,'#334155');
    }
    return o;
  }

  loadProCircuit(glbBuffer){
    const M=root.KiyiModels||(typeof require!=='undefined'?require('./models.js'):null);
    if(!M)return null;
    try{
      // Prefer 12-float PBR Forza Night Parkour GP GLB (single draw call with wet asphalt, neon & atlas UVs!)
      if(this.isRealGL&&M.parseForzaGLB){
        const fParsed=M.parseForzaGLB(glbBuffer);
        if(fParsed&&fParsed.assets&&fParsed.assets.ForzaParkourGP){
          this.proCircuitMesh=this.upload12(fParsed.assets.ForzaParkourGP);
          this.proCircuitIsForza=true;
          return this.proCircuitMesh;
        }
      }
      if(!M.parseGLB)return null;
      const parsed=M.parseGLB(glbBuffer);
      const meshVerts=parsed.assets&&Object.values(parsed.assets)[0];
      if(meshVerts){
        const bridgeVerts=this.buildProBridge();
        const combined=new Float32Array(meshVerts.length+bridgeVerts.length);
        combined.set(meshVerts,0);combined.set(bridgeVerts,meshVerts.length);
        this.proCircuitMesh=this.upload(combined);
        this.proCircuitIsForza=false;
      }
      return this.proCircuitMesh;
    }catch(err){console.warn('Pro circuit GLB yuklenemedi:',err);return null;}
  }

  resize(){
    const dpr=typeof devicePixelRatio!=='undefined'?devicePixelRatio:1;
    const autoCap=this.isMobile?1.08:1.5;
    const baseD=this.quality==='low'?(this.isSoftware?0.45:0.72):this.quality==='high'?Math.min(dpr||1,this.isMobile?1.5:2):Math.min(dpr||1,autoCap);
    const minD=this.isSoftware?0.45:0.72;
    const d=Math.max(minD,baseD*(this.quality==='auto'?this.resScale:1));
    const w=Math.max(1,Math.floor(this.canvas.clientWidth*d)),h=Math.max(1,Math.floor(this.canvas.clientHeight*d));
    if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}
    this.gl.viewport(0,0,w,h);
  }

  bindAttributes9(matBuf=null){
    const g=this.gl,att=this.att;
    for(let i=0;i<att.length;i++){g.enableVertexAttribArray(att[i]);g.vertexAttribPointer(att[i],3,g.FLOAT,false,36,i*12);}
    if(this.isRealGL){
      if(this.attUV>=0){g.disableVertexAttribArray(this.attUV);g.vertexAttrib2f(this.attUV,0,0);}
      if(this.attMC>=0){
        if(matBuf){
          g.bindBuffer(g.ARRAY_BUFFER,matBuf);
          g.enableVertexAttribArray(this.attMC);
          g.vertexAttribPointer(this.attMC,1,g.FLOAT,false,4,0);
        }else{
          g.disableVertexAttribArray(this.attMC);
          g.vertexAttrib1f(this.attMC,MC.CONCRETE);
        }
      }
    }
  }

  bindAttributes12(){
    const g=this.gl,att=this.att;
    for(let i=0;i<att.length;i++){g.enableVertexAttribArray(att[i]);g.vertexAttribPointer(att[i],3,g.FLOAT,false,48,i*12);}
    if(this.isRealGL){
      if(this.attUV>=0){g.enableVertexAttribArray(this.attUV);g.vertexAttribPointer(this.attUV,2,g.FLOAT,false,48,36);}
      if(this.attMC>=0){g.enableVertexAttribArray(this.attMC);g.vertexAttribPointer(this.attMC,1,g.FLOAT,false,48,44);}
    }
  }

  // Backward-compatible alias for ParticlePool or external callers
  bindAttributes(){this.bindAttributes9();}

  draw(mesh,m,alpha=1,ghost=0){
    const g=this.gl;
    g.bindBuffer(g.ARRAY_BUFFER,mesh.buffer);
    if(mesh.stride===12)this.bindAttributes12();
    else this.bindAttributes9(mesh.matBuf||null);
    g.uniformMatrix4fv(this.u.M,false,m);
    g.uniform1f(this.u.alpha,alpha);
    g.uniform1f(this.u.ghost,ghost);
    g.drawArrays(g.TRIANGLES,0,mesh.count);
    this.stats.draws++;this.stats.triangles+=mesh.count/3;
  }

  _uploadEnvUniforms(progIsSky,usePost){
    const g=this.gl,P=this.env;
    if(progIsSky){
      g.uniform3fv(this.skyU.uSunDir,P.sunDir);
      g.uniform3fv(this.skyU.uSunCol,P.sunCol);
      g.uniform3fv(this.skyU.uSkyZenith,P.skyZenith);
      g.uniform3fv(this.skyU.uSkyMid,P.skyMid);
      g.uniform3fv(this.skyU.uSkyHorizon,P.skyHorizon);
      g.uniform3fv(this.skyU.uCloudLit,P.cloudLit);
      g.uniform3fv(this.skyU.uCloudDark,P.cloudDark);
      g.uniform1f(this.skyU.uNightMix,P.nightMix);
      g.uniform1f(this.skyU.uExposure,P.exposure);
      g.uniform1f(this.skyU.uToneDirect,usePost?0:1);
    }else if(this.isRealGL){
      g.uniform3fv(this.u.uSunDir,P.sunDir);
      g.uniform3fv(this.u.uSunCol,P.sunCol);
      g.uniform3fv(this.u.uSkyZenith,P.skyZenith);
      g.uniform3fv(this.u.uSkyHorizon,P.skyHorizon);
      g.uniform3fv(this.u.uFogCol,P.fogCol);
      g.uniform3fv(this.u.uAmbLow,P.ambLow);
      g.uniform3fv(this.u.uAmbHigh,P.ambHigh);
      g.uniform3fv(this.u.uWaterShallow,P.waterShallow);
      g.uniform3fv(this.u.uWaterDeep,P.waterDeep);
      g.uniform1f(this.u.uNightMix,P.nightMix);
      g.uniform1f(this.u.uWetBoost,P.wetBoost);
      g.uniform1f(this.u.uExposure,P.exposure);
    }
  }

  _drawShadowMesh(mesh,m){
    const g=this.gl;
    g.bindBuffer(g.ARRAY_BUFFER,mesh.buffer);
    g.enableVertexAttribArray(this.shPos);
    g.vertexAttribPointer(this.shPos,3,g.FLOAT,false,mesh.stride===12?48:36,0);
    g.uniformMatrix4fv(this.shM,false,m);
    g.drawArrays(g.TRIANGLES,0,mesh.count);
  }

  _renderShadowPass(p,isPro,rivals,traffic){
    if(!this.hasShadows||!this.shadowFBO||!this.isRealGL)return false;
    const g=this.gl,S=this.shadowFBO,P=this.env;
    const R=62.0,texel=(2*R)/S.w;
    // Snap shadow frustum center to texel grid to prevent shimmering while driving!
    const cx=Math.round((p.x||0)/texel)*texel,cz=Math.round((p.z||0)/texel)*texel;
    const lx=cx+P.sunDir[0]*125,ly=Math.max(18,P.sunDir[1]*125),lz=cz+P.sunDir[2]*125;
    const lView=lookAt([lx,ly,lz],[cx,0,cz]);
    const lProj=ortho(-R,R,-R,R,5.0,260.0);
    mul(lProj,lView,this.lightVPM);

    g.bindFramebuffer(g.FRAMEBUFFER,S.fb);
    g.viewport(0,0,S.w,S.h);
    g.clearColor(1,1,1,1);
    g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
    g.enable(g.DEPTH_TEST);g.disable(g.BLEND);g.depthMask(true);
    g.useProgram(this.pShadow);
    g.uniformMatrix4fv(this.shLightVP,false,this.lightVPM);

    if(isPro&&this.proCircuitMesh){
      this._drawShadowMesh(this.proCircuitMesh,IDENTITY);
    }else if(this.forzaChunks&&this.forzaChunks.length){
      if(this.underpassMesh)this._drawShadowMesh(this.underpassMesh,IDENTITY);
      for(let i=0;i<this.forzaChunks.length;i++){
        const ck=this.forzaChunks[i];
        if(ck.isVisible([cx,0,cz],220))this._drawShadowMesh(ck.mesh,IDENTITY);
      }
    }
    if(this.currentCar?.body)this._drawShadowMesh(this.currentCar.body,model(p));
    for(let i=0;i<rivals.length;i++){
      const bs=rivals[i].state||rivals[i];
      if(Math.hypot(bs.x-cx,bs.z-cz)<90){
        const pm=this.meshFor(rivals[i].spec,rivals[i].color);
        if(pm?.body)this._drawShadowMesh(pm.body,model(bs));
      }
    }
    for(let i=0;i<traffic.length;i++){
      const bs=traffic[i].state;
      if(Math.hypot(bs.x-cx,bs.z-cz)<85){
        const pm=this.meshFor(traffic[i].spec,traffic[i].color);
        if(pm?.body)this._drawShadowMesh(pm.body,model(bs));
      }
    }
    g.clearColor(0,0,0,1);
    g.bindFramebuffer(g.FRAMEBUFFER,null);
    return true;
  }

  _renderReflectionPass(p,isPro,fov,aspect,time,rivals,traffic,projM){
    if(!this.hasRefl||!this.reflFBO||!this.isRealGL)return false;
    const g=this.gl,R=this.reflFBO;
    const reflEye=[this.eye[0],-Math.max(0.15,this.eye[1]),this.eye[2]];
    const reflTgt=[this.target[0],-this.target[1],this.target[2]];
    const rView=lookAt(reflEye,reflTgt);
    const rVP=mul(projM,rView);

    g.bindFramebuffer(g.FRAMEBUFFER,R.fb);
    g.viewport(0,0,R.w,R.h);
    g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
    g.enable(g.DEPTH_TEST);g.disable(g.BLEND);g.depthMask(true);
    g.useProgram(this.program);
    g.uniformMatrix4fv(this.u.VP,false,rVP);
    g.uniformMatrix4fv(this.u.uLightVP,false,this.lightVPM);
    g.uniform3fv(this.u.eye,reflEye);
    g.uniform2f(this.u.uRes,R.w,R.h);
    g.uniform1f(this.u.uTime,time||0);
    g.uniform1f(this.u.uHasTex,this.hasTextures?1:0);
    g.uniform1f(this.u.uHasRefl,0);
    g.uniform1f(this.u.uHasShadow,0);
    g.uniform1f(this.u.uClipY,-0.08);
    g.uniform1f(this.u.uToneDirect,0);
    this._uploadEnvUniforms(false,true);
    if(this.hasTextures){
      g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.texAtlas);g.uniform1i(this.u.uTexAtlas,0);
      g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,this.texAsphalt);g.uniform1i(this.u.uTexAsphalt,1);
      g.activeTexture(g.TEXTURE2);g.bindTexture(g.TEXTURE_2D,this.texEnv);g.uniform1i(this.u.uTexEnv,2);
    }
    if(this.coastalBackdrop)this.draw(this.coastalBackdrop,IDENTITY);
    if(isPro&&this.proCircuitMesh){
      this.draw(this.proCircuitMesh,IDENTITY);
    }else if(this.forzaChunks&&this.forzaChunks.length){
      if(this.underpassMesh)this.draw(this.underpassMesh,IDENTITY);
      for(let i=0;i<this.forzaChunks.length;i++){
        const ck=this.forzaChunks[i];
        if(ck.isVisible(this.eye,420))this.draw(ck.mesh,IDENTITY);
      }
    }
    // Reflect player car directly onto wet asphalt & coastal water!
    if(this.currentCar?.body)this.draw(this.currentCar.body,model(p));

    // Early-Z Sky Pass inside Reflection FBO (only shades visible reflected sky pixels!)
    if(g.depthFunc)g.depthFunc(g.LEQUAL);
    g.depthMask(false);
    g.useProgram(this.sky);
    g.bindBuffer(g.ARRAY_BUFFER,this.sb);
    g.enableVertexAttribArray(this.skyPosition);
    g.vertexAttribPointer(this.skyPosition,2,g.FLOAT,false,0,0);
    g.uniform3f(this.skyU.uCamFwd,BASIS.fx,BASIS.fy,BASIS.fz);
    g.uniform3f(this.skyU.uCamRight,BASIS.rx,BASIS.ry,BASIS.rz);
    g.uniform3f(this.skyU.uCamUp,BASIS.ux,BASIS.uy,BASIS.uz);
    g.uniform1f(this.skyU.uAspect,aspect);
    g.uniform1f(this.skyU.uTanHalfFov,Math.tan(fov*Math.PI/360));
    g.uniform1f(this.skyU.uTime,time||0);
    this._uploadEnvUniforms(true,true);
    g.drawArrays(g.TRIANGLES,0,3);
    if(g.depthFunc)g.depthFunc(g.LESS);
    g.depthMask(true);
    g.bindFramebuffer(g.FRAMEBUFFER,null);
    return true;
  }

  _runPostProcess(speedRatio,boost,vp){
    const g=this.gl,pu=this.postU,P=this.env;
    g.disable(g.DEPTH_TEST);g.disable(g.BLEND);
    g.bindBuffer(g.ARRAY_BUFFER,this.sb);

    // 1. Bright-pass extract into 1/4-res bloomA
    g.bindFramebuffer(g.FRAMEBUFFER,this.bloomA.fb);
    g.viewport(0,0,this.bloomA.w,this.bloomA.h);
    g.useProgram(this.pExtract);
    g.enableVertexAttribArray(pu.exPos);g.vertexAttribPointer(pu.exPos,2,g.FLOAT,false,0,0);
    g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.sceneFBO.tex);
    g.uniform1i(pu.exScene,0);
    g.drawArrays(g.TRIANGLES,0,3);

    // 2. Separable 9-tap Gaussian Blur H -> bloomB
    g.bindFramebuffer(g.FRAMEBUFFER,this.bloomB.fb);
    g.useProgram(this.pBlur);
    g.enableVertexAttribArray(pu.blPos);g.vertexAttribPointer(pu.blPos,2,g.FLOAT,false,0,0);
    g.bindTexture(g.TEXTURE_2D,this.bloomA.tex);
    g.uniform1i(pu.blTex,0);
    g.uniform2f(pu.blDir,1.6/this.bloomA.w,0);
    g.drawArrays(g.TRIANGLES,0,3);

    // 3. Separable 9-tap Gaussian Blur V -> bloomA
    g.bindFramebuffer(g.FRAMEBUFFER,this.bloomA.fb);
    g.bindTexture(g.TEXTURE_2D,this.bloomB.tex);
    g.uniform2f(pu.blDir,0,1.6/this.bloomA.h);
    g.drawArrays(g.TRIANGLES,0,3);

    // Project Sun direction to screen UV for subtle photographic solar veil!
    const sd=P.sunDir;
    const sx=this.eye[0]+sd[0]*500,sy=this.eye[1]+sd[1]*500,sz=this.eye[2]+sd[2]*500;
    const scx=sx*vp[0]+sy*vp[4]+sz*vp[8]+vp[12],scy=sx*vp[1]+sy*vp[5]+sz*vp[9]+vp[13],scw=sx*vp[3]+sy*vp[7]+sz*vp[11]+vp[15];
    const sunDotFwd=sd[0]*BASIS.fx+sd[1]*BASIS.fy+sd[2]*BASIS.fz;
    const sunVis=scw>0.1?Math.max(0,(sunDotFwd-0.35)/0.65)*(1-P.nightMix*0.8):0;

    // 4. Final Filmic ACES Composite + Photographic Solar Mie Veil + Vignette -> Screen
    g.bindFramebuffer(g.FRAMEBUFFER,null);
    g.viewport(0,0,this.canvas.width,this.canvas.height);
    g.useProgram(this.pComp);
    g.enableVertexAttribArray(pu.coPos);g.vertexAttribPointer(pu.coPos,2,g.FLOAT,false,0,0);
    g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.sceneFBO.tex);g.uniform1i(pu.coScene,0);
    g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,this.bloomA.tex);g.uniform1i(pu.coBloom,1);
    g.uniform1f(pu.coSpd,this.reduced?0:speedRatio);
    g.uniform1f(pu.coBoost,this.reduced?0:boost);
    g.uniform3fv(pu.coSunCol,P.sunCol);
    g.uniform2f(pu.coSunScr,scw>0.1?(scx/scw*0.5+0.5):0.5,scw>0.1?(scy/scw*0.5+0.5):0.5);
    g.uniform1f(pu.coSunVis,sunVis);
    g.uniform1f(pu.coExp,P.exposure);
    g.drawArrays(g.TRIANGLES,0,3);

    g.enable(g.DEPTH_TEST);
  }

  render(p,dt,{menu=false,mode='free',target=null,badges=[],ghost=null,time=0,rivals=[],traffic=[],paused=false,combat=null}={}){
    const g=this.gl,st=this.stats;
    st.draws=0;st.triangles=0;st.particles=0;st.frame++;
    const portrait=this.canvas.height>this.canvas.width;
    const wasSnap=this.snap;
    if(this.snap)this.camera.reset();
    const isPro=mode==='pro_circuit'||p.isProCircuit;
    const camWorld=isPro?{buildings:C.PRO_CIRCUIT_BUILDINGS||[],isProCircuit:true}:this.world;
    const cam=this.camera.update(p,paused?0:dt,portrait,menu,this.reduced,camWorld);
    this.eye=[cam.eye[0],cam.eye[1],cam.eye[2]];
    this.target=[cam.target[0],cam.target[1],cam.target[2]];
    // Cinematic Auto Camera orbit OR 1-Finger Touch/Mouse Drag Free Camera (with smooth spring auto-return!)
    if(!this.camDragging&&this.camDragIdle<10)this.camDragIdle+=(paused?0:dt);
    if(!this.camDragging&&this.camDragIdle>2.2&&(Math.abs(this.camDragYaw)>0.002||Math.abs(this.camDragPitch)>0.002)){
      const ret=1-Math.exp(-3.6*(paused?0:dt));
      this.camDragYaw*=(1-ret);this.camDragPitch*=(1-ret);
      if(Math.abs(this.camDragYaw)<0.002)this.camDragYaw=0;
      if(Math.abs(this.camDragPitch)<0.002)this.camDragPitch=0;
    }
    if(this.autoCam&&!menu&&this.isRealGL){
      const oa=(time||0)*0.34,rad=8.4;
      this.eye=[p.x+Math.sin(oa)*rad,(p.y||0)+2.15+Math.sin(oa*0.6)*0.55,p.z+Math.cos(oa)*rad];
      this.target=[p.x,(p.y||0)+0.95,p.z];
    }else if(!menu&&this.isRealGL&&(Math.abs(this.camDragYaw)>0.002||Math.abs(this.camDragPitch)>0.002)){
      const baseYaw=(this.camera.yaw||p.yaw||0)+this.camDragYaw;
      const dist=portrait?7.8:6.2;
      const elev=C.clamp(0.24+this.camDragPitch,0.06,0.92);
      const horiz=Math.cos(elev)*dist,vert=Math.sin(elev)*dist;
      const fx=Math.sin(baseYaw),fz=-Math.cos(baseYaw);
      this.eye=[p.x-fx*horiz,(p.y||0)+0.88+vert,p.z-fz*horiz];
      this.target=[p.x+fx*2.6,(p.y||0)+0.98,p.z+fz*2.6];
    }else if(!menu&&!this.reduced&&this.isRealGL){
      // Sleek low-slung Midnight Underpass chase angle + suspension micro-feel + corner apex swing
      if(this.camera.mode===0&&!portrait){this.eye[1]-=0.34;this.target[1]-=0.14;}
      const spdN=Math.min(1,Math.abs(p.speed||0)/55);
      const latSwing=(p.steer||0)*spdN*0.55;
      const rx=Math.cos(p.yaw||0),rz=Math.sin(p.yaw||0);
      this.eye[0]-=rx*latSwing;this.eye[2]-=rz*latSwing;
      this.eye[1]+=(p.suspHeave||0)*0.35;
    }
    this.snap=false;

    const spd=Math.abs(p.speed||Math.hypot(p.vx||0,p.vz||0)),speedRatio=Math.min(1,spd/65);
    const padKick=Math.max(0,p.padFovKick||0);
    const fovExp=speedRatio*7.5+(p.boost?6:0)+padKick*10.5,fov=Math.min(82,cam.fov+fovExp);
    const aspect=this.canvas.width/this.canvas.height;
    const projM=perspective(fov*Math.PI/180,aspect,this.projM);

    // Adaptive mobile/GPU performance governor (reacts fast if GPU/software rasterizer lags!)
    if(this.isRealGL&&this.quality==='auto'&&!paused&&!menu&&dt>0.002&&dt<0.12){
      const ms=dt*1000;
      this.avgFrameMs=this.avgFrameMs*0.82+ms*0.18;
      this.perfWarmup++;
      const minW=this.isSoftware?8:14;
      if(this.perfWarmup>minW){
        if(this.avgFrameMs>28&&this.perfTier>1){this.perfTier=1;this.perfWarmup=0;}
        else if(this.avgFrameMs>42&&this.perfTier>0){this.perfTier=0;this.resScale=this.isSoftware?0.60:0.84;this.resize();this.perfWarmup=0;}
        else if(this.avgFrameMs<15.0&&this.perfTier===0){this.perfTier=1;this.resScale=1.0;this.resize();this.perfWarmup=0;}
        else if(!this.isMobile&&!this.isSoftware&&this.avgFrameMs<15.0&&this.perfTier===1){this.perfTier=2;this.perfWarmup=0;}
      }
    }
    if(this.isRealGL)this._ensureFBOs(this.canvas.width,this.canvas.height);
    const usePost=this.hasPost&&this.isRealGL&&!this.isSoftware&&(this.quality==='high'||(this.quality==='auto'&&this.perfTier>=2));
    const useShadow=this.hasShadows&&this.isRealGL&&(this.quality!=='low'&&this.perfTier>=1);
    const useRefl=this.hasRefl&&this.isRealGL&&(this.quality!=='low'&&this.perfTier>=1);

    // Stagger Shadow Map (even frames) & Planar Reflection (odd frames) -> 2x faster with zero visual loss!
    const needBoth=wasSnap||!this.shadowReady||!this.reflReady;
    const stepStride=this.isSoftware?4:2;
    if(useShadow&&(needBoth||(st.frame%stepStride===0))){
      this.shadowReady=this._renderShadowPass(p,isPro,rivals,traffic);
    }
    const didShadow=useShadow&&this.shadowReady;
    if(useRefl&&(needBoth||(st.frame%stepStride===1))){
      this.reflReady=this._renderReflectionPass(p,isPro,fov,aspect,time,rivals,traffic,projM);
    }
    const didRefl=useRefl&&this.reflReady;

    // Restore main camera view & bind target FBO (sceneFBO for HDR bloom, or default backbuffer)
    const viewM=lookAt(this.eye,this.target,this.viewM);
    const vp=mul(projM,viewM,this.vpM);
    if(usePost&&this.sceneFBO){
      g.bindFramebuffer(g.FRAMEBUFFER,this.sceneFBO.fb);
      g.viewport(0,0,this.sceneFBO.w,this.sceneFBO.h);
    }else if(this.isRealGL){
      g.bindFramebuffer(g.FRAMEBUFFER,null);
      g.viewport(0,0,this.canvas.width,this.canvas.height);
    }

    g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
    g.enable(g.DEPTH_TEST);

    // 1. Main Photorealistic PBR Opaque Pass (drawn BEFORE sky so hardware Early-Z skips 75-85% of sky pixels!)
    g.useProgram(this.program);
    g.uniformMatrix4fv(this.u.VP,false,vp);
    if(this.isRealGL&&this.u.uLightVP)g.uniformMatrix4fv(this.u.uLightVP,false,this.lightVPM);

    const px=p.x,py=p.y+.7,pz=p.z;
    const cx=px*vp[0]+py*vp[4]+pz*vp[8]+vp[12],cy=px*vp[1]+py*vp[5]+pz*vp[9]+vp[13],cw=px*vp[3]+py*vp[7]+pz*vp[11]+vp[15]||1;
    const cd=this.cameraDebug;
    cd.fov=fov;cd.eye[0]=this.eye[0];cd.eye[1]=this.eye[1];cd.eye[2]=this.eye[2];
    cd.target[0]=this.target[0];cd.target[1]=this.target[1];cd.target[2]=this.target[2];
    cd.carNdc[0]=cx/cw;cd.carNdc[1]=cy/cw;cd.scale=this.canvas.width/this.canvas.clientWidth;
    cd.pose.x=p.x;cd.pose.y=p.y;cd.pose.z=p.z;

    g.uniform3fv(this.u.eye,this.eye);
    // Lock headlight beam & taillight wet-road reflection strictly to full 3D car matrix (yaw + pitch + roll)
    const pMat=model(p);
    const bumpPt=xfPt(pMat,0,0.56,-2.18),tailPt=xfPt(pMat,0,0.64,2.32);
    const dirX=-pMat[8],dirY=C.clamp(-pMat[9]-0.075,-0.45,0.45),dirZ=-pMat[10];
    const dirL=Math.hypot(dirX,dirY,dirZ)||1;
    if(this.u.uCarPos&&g.uniform3f)g.uniform3f(this.u.uCarPos,bumpPt[0],bumpPt[1],bumpPt[2]);
    if(this.u.uCarDir&&g.uniform3f)g.uniform3f(this.u.uCarDir,dirX/dirL,dirY/dirL,dirZ/dirL);
    if(this.u.uTailPos&&g.uniform3f)g.uniform3f(this.u.uTailPos,tailPt[0],tailPt[1],tailPt[2]);
    g.uniform1f(this.u.uTime,time||0);
    g.uniform1f(this.u.uBraking,p.braking?1:0);
    g.uniform1f(this.u.uHasTex,this.hasTextures?1:0);
    g.uniform1f(this.u.uPostActive,usePost?1:0);
    g.uniform1f(this.u.uToneDirect,usePost?0:1);
    if(this.isRealGL){
      const rw=usePost&&this.sceneFBO?this.sceneFBO.w:this.canvas.width;
      const rh=usePost&&this.sceneFBO?this.sceneFBO.h:this.canvas.height;
      g.uniform2f(this.u.uRes,rw,rh);
      g.uniform1f(this.u.uClipY,-999.0);
      g.uniform1f(this.u.uHasRefl,didRefl?1:0);
      g.uniform1f(this.u.uHasShadow,didShadow?1:0);
      g.uniform1f(this.u.uShadowTexel,this.shadowFBO?(1.0/this.shadowFBO.w):0.001);
      g.uniform1f(this.u.uLowQual,this.quality==='low'?1:0);
      this._uploadEnvUniforms(false,usePost);
    }

    if(this.hasTextures&&this.isRealGL){
      g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.texAtlas);g.uniform1i(this.u.uTexAtlas,0);
      g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,this.texAsphalt);g.uniform1i(this.u.uTexAsphalt,1);
      g.activeTexture(g.TEXTURE2);g.bindTexture(g.TEXTURE_2D,this.texEnv);g.uniform1i(this.u.uTexEnv,2);
      if(didRefl){g.activeTexture(g.TEXTURE3);g.bindTexture(g.TEXTURE_2D,this.reflFBO.tex);g.uniform1i(this.u.uTexRefl,3);}
      if(didShadow){g.activeTexture(g.TEXTURE4);g.bindTexture(g.TEXTURE_2D,this.shadowFBO.tex);g.uniform1i(this.u.uTexShadow,4);}
    }

    if(!menu&&!paused)this.recordSkid(p,isPro);
    g.disable(g.BLEND);g.depthMask(true);

    // 2. Draw 3D Coastal Mountain Amphitheater + Archipelago Islands + City / Parkour GP
    const lowMode=(this.quality==='low'||this.perfTier===0);
    const chunkRange=lowMode?280:460;
    if(this.isRealGL&&this.coastalBackdrop)this.draw(this.coastalBackdrop,IDENTITY);
    if(isPro&&this.proCircuitMesh){
      if(this.isRealGL&&this.oceanMesh)this.draw(this.oceanMesh,IDENTITY);
      this.draw(this.proCircuitMesh,IDENTITY);
      if(!this.proCircuitIsForza&&this.proGpStartMesh)this.draw(this.proGpStartMesh,IDENTITY);
    }else if(this.forzaChunks&&this.forzaChunks.length&&this.isRealGL){
      this.draw(this.forzaBase,IDENTITY);
      if(this.underpassMesh)this.draw(this.underpassMesh,IDENTITY);
      for(let i=0;i<this.forzaChunks.length;i++){
        const ck=this.forzaChunks[i];
        if(ck.isVisible(this.eye,chunkRange))this.draw(ck.mesh,IDENTITY);
      }
    }else if(this.chunks&&this.chunks.length){
      this.draw(this.isRealGL?this.forzaBase:this.cityBase,IDENTITY);
      if(this.isRealGL&&this.underpassMesh)this.draw(this.underpassMesh,IDENTITY);
      for(let i=0;i<this.chunks.length;i++){
        const ck=this.chunks[i];
        if(ck.isVisible(this.eye,lowMode?260:380))this.draw(ck.mesh,IDENTITY);
      }
    }else{
      this.draw(this.city,IDENTITY);
    }

    if(target){
      // G9 (x=-34.05, z=117.5, heading south) is on the LOWER underpass road (y=0), while G7 (heading west) is on the 8.80m flyover!
      const isFlyoverGate=isPro&&Math.abs(target.z-115.58)<3&&Math.abs(target.nx)>0.5;
      const targetY=(C&&C.groundAt)?C.groundAt(target.x,target.z,isPro,isFlyoverGate?8.80:0):0;
      this.draw(this.gate,model(at(target.x,targetY,target.z,Math.atan2(target.nx,-target.nz))));
    }
    if(!isPro)for(const b of C.PICKUPS){
      if(!badges.includes(b.id)&&Math.hypot(b.x-p.x,b.z-p.z)<210){
        this.draw(this.gem,model(at(b.x,.8+(this.reduced?0:Math.sin(time*2+b.x)*.15),b.z,this.reduced?0:time*.9)));
      }
    }

    // 3. Opaque Vehicles (drawn before Early-Z Sky & transparent passes for crisp depth occlusion!)
    const maxDrawDist=(this.isMobile||lowMode)?95:155;
    const lodDist=(this.isMobile||lowMode)?14:30;
    const isCarVis=(st)=>{
      const dx=st.x-this.eye[0],dz=st.z-this.eye[2],d2=dx*dx+dz*dz;
      if(d2>maxDrawDist*maxDrawDist)return false;
      if(d2<196)return true;
      return (dx*BASIS.fx+dz*BASIS.fz)>-Math.sqrt(d2)*0.18;
    };
    for(const bot of traffic){
      if(!isCarVis(bot.state))continue;
      const dist=Math.hypot(bot.state.x-p.x,bot.state.z-p.z);
      this.drawVehicle(bot.state,this.meshFor(bot.spec,bot.color),1,0,dist>lodDist);
    }
    for(const bot of rivals){
      const bs=bot.state||bot;
      if(!isCarVis(bs))continue;
      const dist=Math.hypot(bs.x-p.x,bs.z-p.z);
      this.drawVehicle(bs,this.meshFor(bot.spec,bot.color),1,0,dist>lodDist);
    }
    this.drawVehicle(p,this.currentCar,1,0,false);

    // 4. Early-Z Physical Rayleigh/Mie Sky Dome + Volumetric Layered Clouds (ONLY shades visible sky pixels!)
    if(g.depthFunc)g.depthFunc(g.LEQUAL);
    g.depthMask(false);
    g.useProgram(this.sky);
    const a=this.skyPosition;
    g.bindBuffer(g.ARRAY_BUFFER,this.sb);
    g.enableVertexAttribArray(a);g.vertexAttribPointer(a,2,g.FLOAT,false,0,0);
    if(this.isRealGL){
      g.uniform3f(this.skyU.uCamFwd,BASIS.fx,BASIS.fy,BASIS.fz);
      g.uniform3f(this.skyU.uCamRight,BASIS.rx,BASIS.ry,BASIS.rz);
      g.uniform3f(this.skyU.uCamUp,BASIS.ux,BASIS.uy,BASIS.uz);
      g.uniform1f(this.skyU.uAspect,aspect);
      g.uniform1f(this.skyU.uTanHalfFov,Math.tan(fov*Math.PI/360));
      g.uniform1f(this.skyU.uTime,time||0);
      this._uploadEnvUniforms(true,usePost);
    }
    g.drawArrays(g.TRIANGLES,0,3);st.draws++;st.triangles++;
    if(g.depthFunc)g.depthFunc(g.LESS);
    g.depthMask(true);

    // 5. Switch back to PBR shader for Ground Decals, Contact Shadows, Ghost & Volumetric VFX
    g.useProgram(this.program);
    g.enable(g.BLEND);g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);g.depthMask(false);
    if(this.skidMesh.count>0)this.draw(this.skidMesh,IDENTITY,.50);
    if(p.neonColor&&p.neonColor.toLowerCase()!=='#00f0ff'){
      g.blendFunc(g.SRC_ALPHA,g.ONE);
      this.draw(this.getNeonMesh(p.neonColor),model(at(p.x,C.groundAt(p.x,p.z,isPro,p.y)+.028,p.z,p.yaw||0,p.pitch||0)),.55);
      g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);
    }
    const drawShadow=(st,op,near=true)=>{
      const gY=C.groundAt(st.x,st.z,isPro,st.y),sy=Math.min(st.y||0,gY),alt=Math.max(0,(st.y||0)-sy);
      const fade=Math.max(0.10,1-alt*0.26);
      const sp=alt<0.25?C.clamp(st.pitch||0,-0.25,0.25):0;
      const sm=model(at(st.x,sy,st.z,st.yaw||0,sp));
      this.draw(this.shadow,sm,op*fade);
      if(this.isRealGL&&near&&!this.isMobile&&!lowMode)this.draw(this.shadowOuter,sm,op*0.42*fade);
    };
    drawShadow(p,.52,true);
    for(const bot of rivals){const bs=bot.state||bot;if(isCarVis(bs))drawShadow(bs,.44,Math.hypot(bs.x-p.x,bs.z-p.z)<36);}
    for(const bot of traffic){if(isCarVis(bot.state))drawShadow(bot.state,.38,Math.hypot(bot.state.x-p.x,bot.state.z-p.z)<32);}
    if(mode==='trial'&&ghost&&Math.hypot(ghost.x-p.x,ghost.z-p.z)>3.5){
      this.drawVehicle(ghost,this.ghostParts,.32,1,true);
    }
    g.depthMask(true);g.disable(g.BLEND);

    // 6. Volumetric Additive Nitro Plasma Jet, Blur 3D Combat VFX & Headlight/Taillight Flares
    if(p.boost){
      g.enable(g.BLEND);g.blendFunc(g.SRC_ALPHA,g.ONE);g.depthMask(false);
      const flick=0.04*Math.sin((time||0)*58.0);
      const fs=this.flames[this.carSpec?.shape===1?1:(this.carSpec?.shape===2?2:0)]||this.flames[0];
      const fm=mul(model(p),model(at(0,0,flick,0)));
      this.draw(fs.outer,fm,0.72);
      if(this.isRealGL)this.draw(fs.core,fm,0.92);
      g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);g.depthMask(true);g.disable(g.BLEND);
    }
    if(combat&&!menu){
      const orbRange=this.isMobile?108:148,orbR2=orbRange*orbRange;
      const tNow=time||combat.time||0;
      /* 6a. Opaque Emissive Cores (Power-Up Orbs, Homing SHUNT Missiles, Armed MINES) */
      if(combat.orbs){
        for(let i=0;i<combat.orbs.length;i++){
          const o=combat.orbs[i];
          if(o.cooldown>0)continue;
          const dx=o.x-this.eye[0],dz=o.z-this.eye[2],d2=dx*dx+dz*dz;
          if(d2>orbR2||d2<9.0)continue;
          if(d2>144&&(dx*BASIS.fx+dz*BASIS.fz)<-Math.sqrt(d2)*0.12)continue;
          const om=this.orbMeshes[o.type];
          if(!om)continue;
          const bob=this.reduced?0:Math.sin(tNow*3.4+o.x*0.3)*0.18;
          this.draw(om.core,model(at(o.x,o.y+1.18+bob,o.z,this.reduced?0:tNow*2.2+i)));
        }
      }
      if(combat.projectiles){
        for(let i=0;i<combat.projectiles.length;i++){
          const pr=combat.projectiles[i];
          this.draw(this.shuntMesh,model(at(pr.x,pr.y,pr.z,pr.yaw,0,tNow*12)));
          if(!paused&&!this.reduced&&this.perfTier>0){
            this.particles.spawn(NITRO,pr.x,pr.y,pr.z,(Math.random()-.5)*2.5,(Math.random()-.5)*1.5,(Math.random()-.5)*2.5,0.22,0.34,0.08,1.0,0.18,0.52);
          }
        }
      }
      if(combat.mines){
        for(let i=0;i<combat.mines.length;i++){
          const mn=combat.mines[i];
          const pulse=1.0+Math.sin(tNow*15+i)*0.12;
          const mm=model(at(mn.x,mn.y,mn.z,tNow*1.6));
          mm[0]*=pulse;mm[1]*=pulse;mm[2]*=pulse;mm[8]*=pulse;mm[9]*=pulse;mm[10]*=pulse;
          this.draw(this.mineMesh,mm);
        }
      }
      /* 6b. Translucent Additive Holographic Beams, Expanding Shockwave Rings & Energy Shield Domes */
      g.enable(g.BLEND);g.blendFunc(g.SRC_ALPHA,g.ONE);g.depthMask(false);
      if(combat.orbs){
        for(let i=0;i<combat.orbs.length;i++){
          const o=combat.orbs[i];
          if(o.cooldown>0)continue;
          const dx=o.x-this.eye[0],dz=o.z-this.eye[2],d2=dx*dx+dz*dz;
          if(d2>orbR2||d2<25.0)continue;
          if(d2>144&&(dx*BASIS.fx+dz*BASIS.fz)<-Math.sqrt(d2)*0.12)continue;
          const om=this.orbMeshes[o.type];
          const nearFade=Math.min(1,(Math.sqrt(d2)-5.0)/5.0);
          if(om)this.draw(om.beam,model(at(o.x,o.y,o.z,tNow*0.7)),0.14*nearFade);
        }
      }
      if(combat.waves){
        for(let i=0;i<combat.waves.length;i++){
          const w=combat.waves[i];
          const ring=(w.rgb&&w.rgb[0]>0.85&&w.rgb[1]<0.2)?this.waveRings.shunt:(w.rgb&&w.rgb[0]>0.85?this.waveRings.mine:this.waveRings.barge);
          const fade=Math.max(0,1-w.age/(w.life||0.48));
          const wm=model(at(w.x,w.y,w.z,tNow*3));
          wm[0]*=w.radius;wm[2]*=w.radius;wm[8]*=w.radius;wm[10]*=w.radius;
          this.draw(ring,wm,fade*0.86);
        }
      }
      const drawShield=(st)=>{
        if(!st||!(st.shieldTimer>0))return;
        const blink=st.shieldTimer<1.2?(0.22+0.26*Math.abs(Math.sin(tNow*18))):0.36;
        this.draw(this.shieldDome,model(st),blink);
      };
      drawShield(p);
      for(const bot of rivals){const bs=bot.state||bot;if(bs.shieldTimer>0&&isCarVis(bs))drawShield(bs);}
      g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);g.depthMask(true);g.disable(g.BLEND);
    }
    this._drawHeadAndTailFlares(p,rivals,traffic,!!p.braking&&!this.currentCar?.brokenLamps);

    // 7. Environmental Particles (Wet Road Rooster-Tail Spray, Tire Smoke, Sparks, Nitro Embers, Speed Streaks)
    if(!menu&&!paused&&!this.reduced&&this.perfTier>0){
      if(speedRatio>.32&&(p.y||0)<=C.groundAt(p.x,p.z,isPro,p.y)+0.28){
        this.particles.sprayPlume(p.x,p.y||0,p.z,p.yaw||0,speedRatio,this.env?.wetBoost||0.3);
      }
      if(speedRatio>.60||p.boost||padKick>0.1)this.particles.speedStreaks(this.eye,this.target,(p.boost||padKick>0.1)?(this.isMobile?3:5):1);
    }
    if(!menu&&!paused)this.particles.update(dt);
    this.particles.flush(this.eye);
    if(this.particles.count){
      g.enable(g.BLEND);g.depthMask(false);
      this.particles.draw(this);
      g.depthMask(true);g.disable(g.BLEND);
    }
    st.particles=this.particles.count;

    // 8. Multi-Pass HDR Bloom + Solar Mie Veil + ACES Filmic Composite
    if(usePost&&this.sceneFBO)this._runPostProcess(speedRatio,Math.max(p.boost?1:0,padKick*1.45),vp);
  }
}

Renderer.ENV_PRESETS=ENV_PRESETS;
Renderer.ParticlePool=ParticlePool;
Renderer.PARTICLES={SPARK,SMOKE,DUST,NITRO,BACKFIRE,WATER,DEBRIS,SPEED_STREAK};
root.KiyiRenderer=Renderer;
if(typeof module!=='undefined')module.exports=Renderer;
})(globalThis);

/* Original procedural WebGL art. MIT. No external assets. */
(function(root){'use strict';const C=root.KiyiCore||(typeof require!=='undefined'?require('./core.js'):null),col=h=>Array.isArray(h)?h:[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255),norm=v=>{let n=Math.hypot(...v)||1;return v.map(x=>x/n)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
function quad(o,a,b,c,d,h,n){n=n||norm(cross(b.map((v,i)=>v-a[i]),c.map((v,i)=>v-a[i])));h=col(h);for(const p of[a,b,c,a,c,d])o.push(...p,...n,...h)}
function tri(o,a,b,c,h,n){n=n||norm(cross(b.map((v,i)=>v-a[i]),c.map((v,i)=>v-a[i])));h=col(h);for(const p of[a,b,c])o.push(...p,...n,...h)}
function box(o,x,y,z,w,h,d,c){const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z-d/2,k=z+d/2;quad(o,[l,b,f],[r,b,f],[r,t,f],[l,t,f],c,[0,0,-1]);quad(o,[r,b,k],[l,b,k],[l,t,k],[r,t,k],c,[0,0,1]);quad(o,[r,b,f],[r,b,k],[r,t,k],[r,t,f],c,[1,0,0]);quad(o,[l,b,k],[l,b,f],[l,t,f],[l,t,k],c,[-1,0,0]);quad(o,[l,t,f],[r,t,f],[r,t,k],[l,t,k],c,[0,1,0]);}
function plane(o,x,y,z,w,d,c){quad(o,[x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2],c,[0,1,0]);}
function wheel(o,x,y,z,r,width,c){for(let i=0;i<12;i++){let a=i*Math.PI/6,b=(i+1)*Math.PI/6,A=[x-width/2,y+Math.sin(a)*r,z+Math.cos(a)*r],B=[x-width/2,y+Math.sin(b)*r,z+Math.cos(b)*r],D=[x+width/2,y+Math.sin(a)*r,z+Math.cos(a)*r],E=[x+width/2,y+Math.sin(b)*r,z+Math.cos(b)*r];quad(o,A,B,E,D,c);tri(o,[x-width/2,y,z],B,A,c,[-1,0,0]);tri(o,[x+width/2,y,z],D,E,c,[1,0,0]);}}
/* PERF-02: matrices come from a fixed scratch ring, so the render loop allocates nothing. */
const MATRICES=[];for(let i=0;i<64;i++)MATRICES.push(new Float32Array(16));let matCursor=0;
function scratch(){const m=MATRICES[matCursor];matCursor=(matCursor+1)&63;return m;}
const IDENTITY=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
const POSE={x:0,y:0,z:0,yaw:0};
function at(x,y,z,yaw){POSE.x=x;POSE.y=y;POSE.z=z;POSE.yaw=yaw||0;return POSE;}
function model(p,out){const o=out||scratch(),a=p&&p.yaw||0,c=Math.cos(a),s=Math.sin(a);o[0]=c;o[1]=0;o[2]=s;o[3]=0;o[4]=0;o[5]=1;o[6]=0;o[7]=0;o[8]=-s;o[9]=0;o[10]=c;o[11]=0;o[12]=p&&p.x||0;o[13]=p&&p.y||0;o[14]=p&&p.z||0;o[15]=1;return o;}
function perspective(fovRad,aspect,out){const o=out||scratch(),f=1/Math.tan(fovRad/2),n=.12,d=550,k=1/(n-d);o[0]=f/aspect;o[1]=0;o[2]=0;o[3]=0;o[4]=0;o[5]=f;o[6]=0;o[7]=0;o[8]=0;o[9]=0;o[10]=(d+n)*k;o[11]=-1;o[12]=0;o[13]=0;o[14]=2*d*n*k;o[15]=0;return o;}
const BASIS={rx:1,ry:0,rz:0,ux:0,uy:1,uz:0};
function lookAt(e,t,out){const o=out||scratch();let zx=e[0]-t[0],zy=e[1]-t[1],zz=e[2]-t[2],n=Math.hypot(zx,zy,zz)||1;zx/=n;zy/=n;zz/=n;let xx=zz,xy=0,xz=-zx;n=Math.hypot(xx,xy,xz)||1;xx/=n;xy/=n;xz/=n;const yx=zy*xz-zz*xy,yy=zz*xx-zx*xz,yz=zx*xy-zy*xx;o[0]=xx;o[1]=yx;o[2]=zx;o[3]=0;o[4]=xy;o[5]=yy;o[6]=zy;o[7]=0;o[8]=xz;o[9]=yz;o[10]=zz;o[11]=0;o[12]=-(xx*e[0]+xy*e[1]+xz*e[2]);o[13]=-(yx*e[0]+yy*e[1]+yz*e[2]);o[14]=-(zx*e[0]+zy*e[1]+zz*e[2]);o[15]=1;BASIS.rx=xx;BASIS.ry=xy;BASIS.rz=xz;BASIS.ux=yx;BASIS.uy=yy;BASIS.uz=yz;return o;}
function mul(a,b,out){const o=out||scratch();for(let c=0;c<4;c++)for(let r=0;r<4;r++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+r]*b[c*4+k];o[c*4+r]=s;}return o;}
/* VFX-01: structure-of-arrays particle pool. Fixed capacity 2048, zero per-frame allocation, exactly two draw calls. */
const SPARK=0,SMOKE=1,DUST=2,NITRO=3,BACKFIRE=4,WATER=5,DEBRIS=6,SPEED_STREAK=7,CORNERS=[-1,-1,1,-1,1,1,-1,-1,1,1,-1,1];
class ParticlePool{
constructor(gl,capacity=2048){this.gl=gl;this.capacity=capacity|0;const n=this.capacity;this.x=new Float32Array(n);this.y=new Float32Array(n);this.z=new Float32Array(n);this.vx=new Float32Array(n);this.vy=new Float32Array(n);this.vz=new Float32Array(n);this.life=new Float32Array(n);this.max=new Float32Array(n);this.size=new Float32Array(n);this.grow=new Float32Array(n);this.r=new Float32Array(n);this.g=new Float32Array(n);this.b=new Float32Array(n);this.kind=new Uint8Array(n);this.alive=0;this.spawned=0;this.dropped=0;this.sparkVerts=0;this.smokeVerts=0;this.seed=20260908;this.vertices=new Float32Array(n*54);if(gl){this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,this.vertices,gl.DYNAMIC_DRAW);}}
get count(){return this.alive;}
rnd(){this.seed=(this.seed*1664525+1013904223)>>>0;return this.seed/4294967296;}
clear(){this.alive=0;this.spawned=0;this.dropped=0;this.sparkVerts=0;this.smokeVerts=0;}
move(a,b){this.x[a]=this.x[b];this.y[a]=this.y[b];this.z[a]=this.z[b];this.vx[a]=this.vx[b];this.vy[a]=this.vy[b];this.vz[a]=this.vz[b];this.life[a]=this.life[b];this.max[a]=this.max[b];this.size[a]=this.size[b];this.grow[a]=this.grow[b];this.r[a]=this.r[b];this.g[a]=this.g[b];this.b[a]=this.b[b];this.kind[a]=this.kind[b];}
spawn(kind,x,y,z,vx,vy,vz,life,size,grow,r,g,b){if(this.alive>=this.capacity){this.dropped++;return false;}const i=this.alive++;this.kind[i]=kind;this.x[i]=x;this.y[i]=y;this.z[i]=z;this.vx[i]=vx;this.vy[i]=vy;this.vz[i]=vz;this.life[i]=life;this.max[i]=life;this.size[i]=size;this.grow[i]=grow;this.r[i]=r;this.g[i]=g;this.b[i]=b;this.spawned++;return true;}
burst(x,y,z,nx,nz,sparks=0,smoke=0,strength=1,debris=0){const s=Math.max(.25,strength);for(let i=0;i<sparks;i++){const a=(this.rnd()-.5)*2.2,ca=Math.cos(a),sa=Math.sin(a),dx=-nx*ca+nz*sa,dz=-nz*ca-nx*sa,sp=3+this.rnd()*9*s;this.spawn(SPARK,x,y,z,dx*sp,1.4+this.rnd()*4.2*s,dz*sp,.16+this.rnd()*.3,.05+this.rnd()*.05,-.02,1,.8+this.rnd()*.2,.32);}for(let i=0;i<smoke;i++){const a=this.rnd()*6.28318,sp=.25+this.rnd()*.7;this.spawn(SMOKE,x+(this.rnd()-.5)*.2,y+.15+this.rnd()*.2,z+(this.rnd()-.5)*.2,Math.cos(a)*sp,.6+this.rnd()*.8,Math.sin(a)*sp,.35+this.rnd()*.25,.08+this.rnd()*.04,.12,.35,.34,.33);}for(let i=0;i<debris;i++){const a=this.rnd()*6.28318,sp=2+this.rnd()*6*s;this.spawn(DEBRIS,x+(this.rnd()-.5)*.4,y+.3+this.rnd()*.4,z+(this.rnd()-.5)*.4,Math.cos(a)*sp,2+this.rnd()*3*s,Math.sin(a)*sp,.4+this.rnd()*.4,.08+this.rnd()*.06,-.02,.15,.15,.16);}return this;}
trail(x,y,z,intensity=1){if(!(intensity>0))return this;const n=intensity>.7?2:1;for(let i=0;i<n;i++)this.spawn(DUST,x+(this.rnd()-.5)*.4,y+.08+this.rnd()*.1,z+(this.rnd()-.5)*.4,(this.rnd()-.5)*.4,.2+this.rnd()*.3,(this.rnd()-.5)*.4,.25+this.rnd()*.25*intensity,.08+this.rnd()*.06,.15,.54,.52,.47);return this;}
nitroTrail(x,y,z,yaw,intensity=1){if(!(intensity>0))return this;const s=Math.sin(yaw),c=Math.cos(yaw),bx=x-s*2.2,bz=z-c*2.2,by=y+.36;for(let i=0;i<2;i++){const sp=-15-this.rnd()*8;this.spawn(NITRO,bx+(this.rnd()-.5)*.2,by+(this.rnd()-.5)*.1,bz+(this.rnd()-.5)*.2,s*sp,(this.rnd()-.5)*.4,c*sp,.09+this.rnd()*.08,.16+this.rnd()*.1,-.5,.1,.88,1);}return this;}
backfireBurst(x,y,z,yaw,count=2){const s=Math.sin(yaw),c=Math.cos(yaw),bx=x-s*2.2,bz=z-c*2.2,by=y+.36;for(let i=0;i<count*3;i++){const sp=-7-this.rnd()*10;this.spawn(BACKFIRE,bx+(this.rnd()-.5)*.3,by+(this.rnd()-.5)*.2,bz+(this.rnd()-.5)*.3,s*sp+(this.rnd()-.5)*2,(this.rnd()-.5)*1.5,c*sp+(this.rnd()-.5)*2,.06+this.rnd()*.08,.26+this.rnd()*.16,-1.2,1,.55,.1);}for(let i=0;i<count*2;i++){const sp=-5-this.rnd()*7;this.spawn(SPARK,bx,by,bz,s*sp+(this.rnd()-.5)*3,1+this.rnd()*3,c*sp+(this.rnd()-.5)*3,.14+this.rnd()*.18,.06,-.04,1,.8,.3);}return this;}
speedStreaks(camEye,camTarget,count=2){let dx=camTarget[0]-camEye[0],dy=camTarget[1]-camEye[1],dz=camTarget[2]-camEye[2];const len=Math.hypot(dx,dy,dz)||1;dx/=len;dy/=len;dz/=len;const rx=BASIS.rx,ry=BASIS.ry,rz=BASIS.rz,ux=BASIS.ux,uy=BASIS.uy,uz=BASIS.uz;for(let i=0;i<count;i++){const angle=this.rnd()*6.28318,r=6+this.rnd()*8,d=8+this.rnd()*18;const px=camEye[0]+dx*d+rx*Math.cos(angle)*r+ux*Math.sin(angle)*r,py=camEye[1]+dy*d+ry*Math.cos(angle)*r+uy*Math.sin(angle)*r,pz=camEye[2]+dz*d+rz*Math.cos(angle)*r+uz*Math.sin(angle)*r;const sp=-24-this.rnd()*24;this.spawn(SPEED_STREAK,px,py,pz,dx*sp,dy*sp,dz*sp,.08+this.rnd()*.08,.06,.02,.92,.96,1);}return this;}
update(dt){if(!(dt>0))return this;for(let i=0;i<this.alive;i++){this.life[i]-=dt;if(this.life[i]<=0){this.alive--;if(i<this.alive)this.move(i,this.alive);i--;continue;}const k=this.kind[i];if(k===SPARK||k===DEBRIS){this.vy[i]-=(k===DEBRIS?22:16)*dt;this.vx[i]*=Math.max(0,1-2.2*dt);this.vz[i]*=Math.max(0,1-2.2*dt);}else if(k===NITRO||k===BACKFIRE||k===SPEED_STREAK){this.vx[i]*=Math.max(0,1-.5*dt);this.vz[i]*=Math.max(0,1-.5*dt);}else{this.vy[i]*=Math.max(0,1-1.1*dt);this.vx[i]*=Math.max(0,1-1.7*dt);this.vz[i]*=Math.max(0,1-1.7*dt);}this.x[i]+=this.vx[i]*dt;this.y[i]+=this.vy[i]*dt;this.z[i]+=this.vz[i]*dt;if(this.y[i]<.05&&k!==SPEED_STREAK){this.y[i]=.05;if(k===SPARK||k===DEBRIS){this.vy[i]=-this.vy[i]*(k===DEBRIS?.15:.3);this.vx[i]*=.7;this.vz[i]*=.7;}else this.vy[i]=Math.abs(this.vy[i])*.15;}const sz=Math.min(.32,this.size[i]+this.grow[i]*dt);this.size[i]=sz<.01?.01:sz;}return this;}
quadAt(i,ptr,nx,ny,nz,cr,cg,cb,camEye){const v=this.vertices,x=this.x[i],y=this.y[i],z=this.z[i];let s=this.size[i];if(camEye){const dx=x-camEye[0],dy=y-camEye[1],dz=z-camEye[2],d=Math.hypot(dx,dy,dz);if(d<2.8)s*=Math.max(0,(d-.9)/1.9);}for(let c=0;c<6;c++){const cx=CORNERS[c*2],cy=CORNERS[c*2+1];const ox=cx*s,oy=cy*s;v[ptr++]=x+BASIS.rx*ox+BASIS.ux*oy;v[ptr++]=y+BASIS.ry*ox+BASIS.uy*oy;v[ptr++]=z+BASIS.rz*ox+BASIS.uz*oy;v[ptr++]=cx;v[ptr++]=cy;v[ptr++]=2.0;v[ptr++]=cr;v[ptr++]=cg;v[ptr++]=cb;}return ptr;}
flush(camEye){this.sparkVerts=0;this.smokeVerts=0;if(!this.alive)return this;let ptr=0;for(let i=0;i<this.alive;i++){const k=this.kind[i];if(k===SPARK||k===NITRO||k===BACKFIRE||k===SPEED_STREAK){const f=this.life[i]/(this.max[i]||1);ptr=this.quadAt(i,ptr,0,0,0,this.r[i]*f,this.g[i]*f,this.b[i]*f,camEye);this.sparkVerts+=6;}}for(let i=0;i<this.alive;i++){const k=this.kind[i];if(k!==SPARK&&k!==NITRO&&k!==BACKFIRE&&k!==SPEED_STREAK){const f=this.life[i]/(this.max[i]||1),m=1-f;ptr=this.quadAt(i,ptr,0,1,0,this.r[i]*f+.79*m,this.g[i]*f+.76*m,this.b[i]*f+.66*m,camEye);this.smokeVerts+=6;}}const g=this.gl;if(g){g.bindBuffer(g.ARRAY_BUFFER,this.buffer);g.bufferSubData(g.ARRAY_BUFFER,0,this.vertices.subarray(0,ptr));}return this;}
draw(renderer){if(!this.sparkVerts&&!this.smokeVerts)return 0;const g=this.gl,st=renderer.stats;g.bindBuffer(g.ARRAY_BUFFER,this.buffer);renderer.bindAttributes();g.uniformMatrix4fv(renderer.u.M,false,IDENTITY);g.uniform1f(renderer.u.ghost,0);let draws=0;if(this.sparkVerts){g.blendFunc(g.SRC_ALPHA,g.ONE);g.uniform1f(renderer.u.alpha,.95);g.drawArrays(g.TRIANGLES,0,this.sparkVerts);draws++;st.draws++;st.triangles+=this.sparkVerts/3;}if(this.smokeVerts){g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);g.uniform1f(renderer.u.alpha,.16);g.drawArrays(g.TRIANGLES,this.sparkVerts,this.smokeVerts);draws++;st.draws++;st.triangles+=this.smokeVerts/3;}g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);return draws;}
}
class Renderer{constructor(canvas,world){this.canvas=canvas;this.world=world;const g=this.gl=canvas.getContext('webgl',{alpha:false,antialias:true});if(!g)throw Error('WebGL destekli Chrome veya Edge ile aç.');const vs='attribute vec3 P,N,C;uniform mat4 VP,M;varying vec3 c,n,w;varying float em;void main(){vec4 p=M*vec4(P,1.);w=p.xyz;c=C;if(N.z>1.5){n=N;em=1.;}else{n=mat3(M)*N;em=1.-step(.1,length(N));}gl_Position=VP*p;}',fs='precision mediump float;uniform vec3 eye;uniform float alpha,ghost;varying vec3 c,n,w;varying float em;void main(){if(n.z>1.5){float r2=dot(n.xy,n.xy);if(r2>1.0)discard;float soft=smoothstep(1.0,0.08,r2);vec3 a=mix(c,vec3(.06,.08,.16),smoothstep(125.,440.,length((eye-w).xz))*.88);gl_FragColor=vec4(a,alpha*soft);return;}vec3 nn=normalize(n+vec3(0.,.0001,0.));vec3 L=normalize(vec3(-.45,.85,.25));float diff=max(dot(nn,L),0.);float l=.42+.58*diff;vec3 V=normalize(eye-w);vec3 H=normalize(L+V);float spec=pow(max(dot(nn,H),0.),32.);float isChrome=step(.85,c.r)*step(.85,c.g)*step(.85,c.b);float specStr=mix(.45,.95,isChrome);vec3 a=c*mix(l,1.28,em);a+=(1.-em)*vec3(.85,.92,1.)*spec*specStr;a=mix(a,vec3(.42,.94,1.),ghost*.65);a=mix(a,vec3(.06,.08,.16),smoothstep(125.,440.,length((eye-w).xz))*.88);gl_FragColor=vec4(a,alpha);}';this.program=this.programOf(vs,fs);this.att=['P','N','C'].map(n=>g.getAttribLocation(this.program,n));this.u=Object.fromEntries(['VP','M','eye','alpha','ghost'].map(n=>[n,g.getUniformLocation(this.program,n)]));this.sky=this.programOf('attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,.9999,1.);}','precision mediump float;varying vec2 v;void main(){gl_FragColor=vec4(mix(vec3(.02,.03,.07),vec3(.08,.10,.20),pow(v.y,.7)),1.);}');this.skyPosition=g.getAttribLocation(this.sky,'p');this.sb=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,this.sb);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);this.eye=[5,6,157];this.target=[5,1,140];this.snap=true;this.quality='auto';this.reduced=typeof matchMedia!=='undefined'?matchMedia('(prefers-reduced-motion: reduce)').matches:false;this.build();this.carCache=new Map();const S=root.KiyiSystems||(typeof require!=='undefined'?require('./systems.js'):null);this.camera=new S.StableCamera();this.setCar(C.CARS[0],C.PAINTS[0]);const gate=[];for(const x of[-11.6,11.6])box(gate,x,2.6,0,.18,5.2,.18,'#69d9cb');box(gate,0,5.2,0,23.4,.18,.18,'#d4f7d9');plane(gate,0,.05,0,23.4,.3,'#70d9c9');this.gate=this.upload(gate);const gem=[];for(let i=0;i<4;i++){const a=i*Math.PI/2,b=(i+1)*Math.PI/2,A=[Math.cos(a)*.85,.85,Math.sin(a)*.85],B=[Math.cos(b)*.85,.85,Math.sin(b)*.85];tri(gem,[0,1.9,0],A,B,'#f9c965');tri(gem,[0,0,0],B,A,'#e7943a');}this.gem=this.upload(gem);const flame=[];for(const x of[-.57,.57])for(let i=0;i<6;i++){const a=i*Math.PI/3,b=(i+1)*Math.PI/3;tri(flame,[x+Math.cos(a)*.18,.44+Math.sin(a)*.18,2.3],[x+Math.cos(b)*.18,.44+Math.sin(b)*.18,2.3],[x,.44,3.5],'#55dfff',[0,0,0]);}this.flame=this.upload(flame);const shadow=[];for(let i=0;i<16;i++){const a=i*Math.PI/8,b=(i+1)*Math.PI/8;tri(shadow,[0,.025,0],[Math.cos(a)*1.6,.025,Math.sin(a)*2.9],[Math.cos(b)*1.6,.025,Math.sin(b)*2.9],'#07171d',[0,1,0]);}this.shadow=this.upload(shadow);g.enable(g.DEPTH_TEST);this.info={version:g.getParameter(g.VERSION),renderer:g.getParameter(g.RENDERER)};this.stats={draws:0,triangles:0,particles:0,frame:0};this.particles=new ParticlePool(g,2048);this.spin=new Float32Array(16);this.baseM=new Float32Array(16);this.projM=new Float32Array(16);this.viewM=new Float32Array(16);this.vpM=new Float32Array(16);this.cameraDebug={fov:58,eye:[0,0,0],target:[0,0,0],carNdc:[0,0],scale:1,pose:{x:0,y:0,z:0}};this.resize();if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>this.resize()).observe(canvas);}
programOf(v,f){const g=this.gl,p=g.createProgram();for(const [type,s]of[[g.VERTEX_SHADER,v],[g.FRAGMENT_SHADER,f]]){const sh=g.createShader(type);g.shaderSource(sh,s);g.compileShader(sh);if(!g.getShaderParameter(sh,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(sh));g.attachShader(p,sh);g.deleteShader(sh);}g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));return p;}
upload(a){const g=this.gl,b=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,b);g.bufferData(g.ARRAY_BUFFER,new Float32Array(a),g.STATIC_DRAW);return{buffer:b,count:a.length/9};}meshFor(spec,paint,upgrades=null){const upgKey=upgrades?(typeof upgrades==='object'?`${upgrades.spoiler||0}_${upgrades.bumper||0}_${upgrades.wheels||0}`:String(upgrades)):'0';const key=spec.id+'|'+paint+'|'+upgKey;if(!this.carCache.has(key)){const m=KiyiModels.create(spec,paint,upgrades);this.carCache.set(key,{body:this.upload(m.body),wheel:this.upload(m.wheel),lamps:this.upload(m.lamps),info:m.spec});}return this.carCache.get(key);}
setCar(spec,paint,upgrades=null){this.cleanCar=this.currentCar=this.meshFor(spec,paint,upgrades);this.carSpec=spec;this.carPaint=paint;this.carUpgrades=upgrades;this.damageKey='';this.ghostParts=this.meshFor(spec,'#89efff',upgrades);}
setDamage(damage){const z=damage.zones,upgKey=this.carUpgrades?(typeof this.carUpgrades==='object'?`${this.carUpgrades.spoiler||0}_${this.carUpgrades.bumper||0}`:String(this.carUpgrades)):'0';const key=this.carSpec.id+'|'+this.carPaint+'|'+upgKey+'|'+Math.floor(z.FRONT/5)+'|'+Math.floor(z.REAR/5)+'|'+Math.floor(z.LEFT/5)+'|'+Math.floor(z.RIGHT/5);if(key===this.damageKey)return;this.damageKey=key;if(damage.total<1){this.currentCar=this.cleanCar;return;}const body=KiyiModels.deform(KiyiModels.create(this.carSpec,this.carPaint,this.carUpgrades).body,z),g=this.gl;if(!this.damageMesh)this.damageMesh={buffer:g.createBuffer(),count:0};g.bindBuffer(g.ARRAY_BUFFER,this.damageMesh.buffer);g.bufferData(g.ARRAY_BUFFER,new Float32Array(body),g.DYNAMIC_DRAW);this.damageMesh.count=body.length/9;this.currentCar={body:this.damageMesh,wheel:this.cleanCar.wheel,lamps:this.cleanCar.lamps,info:this.cleanCar.info,brokenLamps:z.REAR>=62};}
drawVehicle(p,parts,alpha=1,ghost=0){const base=model(p,this.baseM),s=parts.info;this.draw(parts.body,base,alpha,ghost);const a=p.wheelSpin||0,c=Math.cos(a),sn=Math.sin(a),spin=this.spin;spin[0]=1;spin[1]=0;spin[2]=0;spin[3]=0;spin[4]=0;spin[5]=c;spin[6]=sn;spin[7]=0;spin[8]=0;spin[9]=-sn;spin[10]=c;spin[11]=0;spin[12]=0;spin[13]=0;spin[14]=0;spin[15]=1;for(let wi=0;wi<4;wi++){const side=wi<2?-1:1,z=wi%2===0?s.front:s.rear;const st=z===s.front?(p.steer||0)*.42:0;const m=model(at(side*s.track/2,s.radius+.02,z,side===1?Math.PI+st:st));this.draw(parts.wheel,mul(base,mul(m,spin)),alpha,ghost);}if(p.braking&&!ghost&&!parts.brokenLamps)this.draw(parts.lamps,base,alpha,0);}

build(){
const base=[];
plane(base,-20,-.19,0,440,440,'#0c1017');
plane(base,-660,-.42,0,900,1500,'#050d18');
for(let i=0;i<25;i++)plane(base,-270-(i%5)*38,-.405,-380+i*31,30+(i%3)*10,.3,'#0d3847');
for(const v of C.ROADS){
  plane(base,v,.015,0,24,423,'#141720');
  plane(base,0,.018,v,423,24,'#141720');
  for(const s of[-1,1])for(let i=0;i<4;i++){
    const c=C.ROADS[i]+40;
    box(base,v+s*13,.12,c,2,.25,53,(i%2===0?'#d90429':'#edf2f7'));
    box(base,c,.12,v+s*13,53,.25,2,(i%2===0?'#d90429':'#edf2f7'));
  }
  for(let t=-205;t<=205;t+=9){
    if(C.ROADS.some(r=>Math.abs(t-r)<15))continue;
    plane(base,v,.038,t,.16,4.5,'#ffaa00');
    plane(base,t,.04,v,4.5,.16,'#ffaa00');
    for(const s of[-1,1]){
      plane(base,v+s*10.4,.035,t,.12,6,'#edf2f7');
      plane(base,t,.037,v+s*10.4,6,.12,'#edf2f7');
    }
  }
}
for(const x of C.ROADS)for(const z of C.ROADS)for(const side of[-1,1])for(let s=-8;s<=8;s+=2.6){
  plane(base,x+s,.045,z+side*10.5,1.3,2.1,'#edf2f7');
  plane(base,x+side*10.5,.046,z+s,2.1,1.3,'#edf2f7');
}
for(const[cx,cz]of[[-120,40],[40,40]]){
  plane(base,cx,.03,cz,51,51,'#0d2818');
  plane(base,cx,.048,cz,4,51,'#2a323d');
  plane(base,cx,.051,cz,51,4,'#2a323d');
  for(const[dx,dz]of[[-18,-18],[18,-18],[-18,18],[18,18],[-17,0],[17,0]]){
    const x=cx+dx,z=cz+dz;
    box(base,x,1.4,z,.5,2.8,.5,'#2b1e17');
    for(let l=0;l<2;l++)for(let i=0;i<8;i++){
      const a=i*Math.PI/4,b=(i+1)*Math.PI/4,r=3-l*.6,y=2.2+l*1.3;
      tri(base,[x,y+3,z],[x+Math.cos(a)*r,y,z+Math.sin(a)*r],[x+Math.cos(b)*r,y,z+Math.sin(b)*r],l?'#1b4332':'#0f3323');
    }
  }
}
box(base,-202,.3,0,14,.6,420,'#1e2530');
for(let z=-204;z<210;z+=18){
  box(base,-209,1,z,.16,2,.16,'#324150');
  box(base,-209,1.6,z,.1,.1,18,'#4a5d6e');
}
const cColors=['#d90429','#0077b6','#f77f00','#2a9d8f','#e63946'];
for(const z of[-140,-100,-60,70,110,150]){
  box(base,-227,.9,z,16,1.8,7,cColors[Math.abs(z*7)%cColors.length]);
  box(base,-227,2.7,z,16,1.8,7,cColors[Math.abs(z*13)%cColors.length]);
}
for(const v of[-160,0,160])for(let z=-185;z<=195;z+=38){
  box(base,v+13.9,3.1,z,.14,6.2,.14,'#1c252e');
  box(base,v+12.7,6.15,z,2.5,.12,.14,'#1c252e');
  quad(base,[v+11.3,6.04,z-.45],[v+12.0,6.04,z-.45],[v+12.0,6.04,z+.45],[v+11.3,6.04,z+.45],'#ffe082',[0,0,0]);
}
for(const x of[-12,12])box(base,x,4.4,119,.35,8.8,.35,'#232d38');
box(base,0,8.9,119,24.5,1.8,.4,'#182029');
for(let x=-7;x<=7;x+=7)tri(base,[x-1,8.65,119.23],[x,9.25,119.23],[x+1,8.65,119.23],'#00f0ff',[0,0,0]);
quad(base,[-85,.06,45],[-75,.06,45],[-75,3.4,20],[-85,3.4,20],'#1b232c');
for(let z=26;z<44;z+=4){
  let y=C.groundAt(-80,z)+.025;
  quad(base,[-84,y,z],[-76,y,z],[-76,y+.06,z-.45],[-84,y+.06,z-.45],'#ffb703',[0,0,0]);
}
for(let i=0;i<18;i++){
  let h=30+(i*17)%52;
  box(base,-170+i*23,h/2,-239,13,h,15,i%2?'#151c24':'#1b2430');
}
this.cityBase=this.upload(base);

const o=[...base];
for(const b of this.world.buildings){
  const col=['#131a24','#18212e','#1e2838','#151e29'][b.type];
  box(o,b.x,b.h/2,b.z,b.w,b.h,b.d,col);
  box(o,b.x,.48,b.z,b.w+.8,.85,b.d+.8,'#25303f');
  box(o,b.x,b.h+.13,b.z,b.w+.35,.3,b.d+.35,'#2b384a');
  box(o,b.x+b.w*.13,b.h+1.1,b.z,3,2,3,'#1a2330');
  if(b.h>30){
    quad(o,[b.x-.3,b.h+2.2,b.z-.3],[b.x+.3,b.h+2.2,b.z-.3],[b.x+.3,b.h+2.8,b.z-.3],[b.x-.3,b.h+2.8,b.z-.3],'#ff1a1a',[0,0,0]);
  }
  for(let f=0;f<Math.min(11,Math.floor(b.h/3));f++)for(let w=0;w<3;w++){
    const y=2.7+f*3,warm=(f+w+b.accent)%3===0,neon=(f*2+w+b.accent)%7===0;
    const c=neon?'#00f0ff':warm?'#ffd166':'#182330';
    const isLit=warm||neon;
    const x=b.x+(w-1)*b.w*.26,z=b.z+(w-1)*b.d*.26;
    for(const s of[-1,1]){
      const zz=b.z+s*(b.d/2+.012),xx=b.x+s*(b.w/2+.012);
      quad(o,[x-1.4,y,zz],[x+1.4,y,zz],[x+1.4,y+1.2,zz],[x-1.4,y+1.2,zz],c,isLit?[0,0,0]:[0,0,s]);
      quad(o,[xx,y,z-1.4],[xx,y,z+1.4],[xx,y+1.2,z+1.4],[xx,y+1.2,z-1.4],c,isLit?[0,0,0]:[s,0,0]);
    }
  }
}
this.city=this.upload(o);
this.geometryBytes=o.length*4;
}
loadCityKit(glbBuffer,manifest){
  const M=root.KiyiModels||(typeof require!=='undefined'?require('./models.js'):null);
  if(!M||!M.CityChunkManager)return null;
  this.chunkManager=new M.CityChunkManager();
  const kit=this.chunkManager.loadKit(glbBuffer,manifest);
  const rawChunks=this.chunkManager.buildChunks(this.world,kit);
  this.chunks=rawChunks.map(c=>({
    ...c,
    mesh:this.upload(c.vertices)
  }));
  return this.chunks;
}
resize(){const dpr=typeof devicePixelRatio!=='undefined'?devicePixelRatio:1;const d=Math.max(1,this.quality==='low'?1:this.quality==='high'?Math.min(dpr||1,2):Math.min(dpr||1,1.5)),w=Math.max(1,Math.floor(this.canvas.clientWidth*d)),h=Math.max(1,Math.floor(this.canvas.clientHeight*d));if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}this.gl.viewport(0,0,w,h);}

bindAttributes(){const g=this.gl,att=this.att;for(let i=0;i<att.length;i++){g.enableVertexAttribArray(att[i]);g.vertexAttribPointer(att[i],3,g.FLOAT,false,36,i*12);}}
draw(mesh,m,alpha=1,ghost=0){const g=this.gl;g.bindBuffer(g.ARRAY_BUFFER,mesh.buffer);this.bindAttributes();g.uniformMatrix4fv(this.u.M,false,m);g.uniform1f(this.u.alpha,alpha);g.uniform1f(this.u.ghost,ghost);g.drawArrays(g.TRIANGLES,0,mesh.count);this.stats.draws++;this.stats.triangles+=mesh.count/3;}
render(p,dt,{menu=false,target=null,badges=[],ghost=null,time=0,rivals=[],traffic=[],paused=false}={}){const g=this.gl,st=this.stats;st.draws=0;st.triangles=0;st.particles=0;st.frame++;const portrait=this.canvas.height>this.canvas.width;if(this.snap)this.camera.reset();const cam=this.camera.update(p,paused?0:dt,portrait,menu,this.reduced);this.eye=cam.eye;this.target=cam.target;this.snap=false;
const spd=Math.abs(p.speed||Math.hypot(p.vx||0,p.vz||0)),speedRatio=Math.min(1,spd/65),fovExp=speedRatio*8+(p.boost?6:0),fov=Math.min(74,cam.fov+fovExp);
g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.disable(g.DEPTH_TEST);g.useProgram(this.sky);const a=this.skyPosition;g.bindBuffer(g.ARRAY_BUFFER,this.sb);g.enableVertexAttribArray(a);g.vertexAttribPointer(a,2,g.FLOAT,false,0,0);g.drawArrays(g.TRIANGLES,0,3);st.draws++;st.triangles++;g.enable(g.DEPTH_TEST);g.useProgram(this.program);const vp=mul(perspective(fov*Math.PI/180,this.canvas.width/this.canvas.height,this.projM),lookAt(this.eye,this.target,this.viewM),this.vpM);g.uniformMatrix4fv(this.u.VP,false,vp);const px=p.x,py=p.y+.7,pz=p.z,cx=px*vp[0]+py*vp[4]+pz*vp[8]+vp[12],cy=px*vp[1]+py*vp[5]+pz*vp[9]+vp[13],cw=px*vp[3]+py*vp[7]+pz*vp[11]+vp[15]||1,cd=this.cameraDebug;cd.fov=fov;cd.eye[0]=this.eye[0];cd.eye[1]=this.eye[1];cd.eye[2]=this.eye[2];cd.target[0]=this.target[0];cd.target[1]=this.target[1];cd.target[2]=this.target[2];cd.carNdc[0]=cx/cw;cd.carNdc[1]=cy/cw;cd.scale=this.canvas.width/this.canvas.clientWidth;cd.pose.x=p.x;cd.pose.y=p.y;cd.pose.z=p.z;g.uniform3fv(this.u.eye,this.eye);g.disable(g.BLEND);g.depthMask(true);if(this.chunks&&this.chunks.length){this.draw(this.cityBase,IDENTITY);for(let i=0;i<this.chunks.length;i++){const ck=this.chunks[i];if(ck.isVisible(this.eye,380))this.draw(ck.mesh,IDENTITY);}}else{this.draw(this.city,IDENTITY);}if(target)this.draw(this.gate,model(at(target.x,0,target.z,Math.atan2(target.nx,-target.nz))));for(const b of C.PICKUPS)if(!badges.includes(b.id)&&Math.hypot(b.x-p.x,b.z-p.z)<210)this.draw(this.gem,model(at(b.x,.8+(this.reduced?0:Math.sin(time*2+b.x)*.15),b.z,this.reduced?0:time*.9)));g.enable(g.BLEND);g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);g.depthMask(false);this.draw(this.shadow,model(at(p.x,C.groundAt(p.x,p.z),p.z,p.yaw||0)),.24);for(const bot of rivals)this.draw(this.shadow,model(at(bot.state.x,0,bot.state.z,bot.state.yaw||0)),.20);for(const bot of traffic)if(Math.hypot(bot.state.x-p.x,bot.state.z-p.z)<150)this.draw(this.shadow,model(at(bot.state.x,0,bot.state.z,bot.state.yaw||0)),.18);g.depthMask(true);g.disable(g.BLEND);for(const bot of traffic)if(Math.hypot(bot.state.x-p.x,bot.state.z-p.z)<150)this.drawVehicle(bot.state,this.meshFor(bot.spec,bot.color));for(const bot of rivals)this.drawVehicle(bot.state,this.meshFor(bot.spec,bot.color));if(ghost&&Math.hypot(ghost.x-p.x,ghost.z-p.z)>3.5){g.enable(g.BLEND);g.depthMask(false);this.drawVehicle(ghost,this.ghostParts,.32,1);g.depthMask(true);g.disable(g.BLEND);}this.drawVehicle(p,this.currentCar);if(p.boost)this.draw(this.flame,mul(model(p),model(at(0,0,this.currentCar.info.length/2-2.2,0))));if((speedRatio>.62||p.boost)&&!menu&&!paused&&!this.reduced)this.particles.speedStreaks(this.eye,this.target,p.boost?3:1);if(!menu&&!paused)this.particles.update(dt);this.particles.flush(this.eye);if(this.particles.count){g.enable(g.BLEND);g.depthMask(false);this.particles.draw(this);g.depthMask(true);g.disable(g.BLEND);}st.particles=this.particles.count;}

}Renderer.ParticlePool=ParticlePool;Renderer.PARTICLES={SPARK,SMOKE,DUST,NITRO,BACKFIRE,WATER,DEBRIS,SPEED_STREAK};root.KiyiRenderer=Renderer;if(typeof module!=='undefined')module.exports=Renderer;})(globalThis);

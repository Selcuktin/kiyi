import re

with open('models.js', 'r', encoding='utf-8') as f:
    text = f.read()

# Let's fix create() in models.js
# First locate create(spec,paint,upgrades=null){
p1 = text.find('function create(spec,paint,upgrades=null){')
if p1 == -1:
    raise Exception("create function not found")

# Locate return{body:o,wheel:wheelMesh(s.radius,shape,wheelTier),lamps,spec:s};}
p2 = text.find('return{body:o,wheel:wheelMesh(s.radius,shape,wheelTier),lamps,spec:s};}', p1)
if p2 == -1:
    raise Exception("create return not found")

p2 += len('return{body:o,wheel:wheelMesh(s.radius,shape,wheelTier),lamps,spec:s};}')

new_create = """function create(spec,paint,upgrades=null){
const shape=spec.shape||0,s=SPECS[shape];
const tuning=typeof upgrades==='object'&&upgrades!==null?upgrades:(typeof upgrades==='number'&&upgrades>0?{spoiler:upgrades,bumper:upgrades,wheels:upgrades}:null);
const wheelTier=tuning?.wheels||0;
if(shape===0){
  const phx=createPhoenix455(paint,wheelTier);
  const o=phx.body.slice();
  const lamps=[];
  for(const side of[-1,1]){
    box(lamps,side*0.54,0.69,2.40,0.38,0.08,0.04,'#ff3311');
  }
  if(tuning){
    const sp=tuning.spoiler||0,bp=tuning.bumper||0,w=s.width,L=s.length,f=-L/2,k=L/2,dark='#122730';
    if(sp===1){box(o,0,(s.roof+.95)*.48,k-.04,w*1.62,.08,.18,dark);}
    else if(sp===2){for(const side of[-1,1])box(o,side*.46,(s.roof+.95)*.52,k-.14,.05,.28,.12,dark);box(o,0,(s.roof+.95)*.52+.16,k-.14,w*1.85,.04,.32,dark);for(const side of[-1,1])box(o,side*w*.94,(s.roof+.95)*.52+.16,k-.14,.03,.16,.36,paint);}
    else if(sp===3){for(const side of[-1,1])box(o,side*.52,(s.roof+.95)*.55,k+.04,.06,.46,.15,'#1e293b');box(o,0,(s.roof+.95)*.55+.24,k+.04,w*2.05,.05,.42,'#0f172a');box(o,0,(s.roof+.95)*.55+.27,k+.22,w*2.05,.03,.08,paint);for(const side of[-1,1])box(o,side*w*1.05,(s.roof+.95)*.55+.24,k+.04,.04,.26,.48,paint);}
    if(bp===1){box(o,0,.28,f-.08,w*1.95,.04,.35,dark);box(o,0,.30,k+.08,w*1.85,.06,.25,dark);}
    else if(bp===2){box(o,0,.26,f-.12,w*2.05,.05,.42,dark);for(const side of[-1,1])box(o,side*w*1.02,.45,f+.12,.08,.14,.22,paint);box(o,0,.28,k+.12,w*1.95,.08,.32,dark);}
    else if(bp===3){box(o,0,.24,f-.18,w*2.15,.05,.52,'#0f172a');for(const side of[-1,1])box(o,side*.42,.38,f-.08,.02,.22,.02,'#94a3b8');for(const side of[-1,1]){box(o,side*w*1.04,.42,f+.08,.12,.04,.24,paint);box(o,side*w*1.06,.55,f+.18,.10,.04,.20,paint);}box(o,0,.26,k+.16,w*2.08,.12,.38,'#0f172a');}
  }
  return{body:o,wheel:phx.wheel,lamps,spec:s};
}
const o=[],lamps=[],w=s.width,L=s.length,f=-L/2,k=L/2,dark='#122730',glass='#264955',edge='#688992';
const sections=[[f,w*.82,.38,.67],[f+.28,w*.98,.35,.84],[s.front,w*1.04,.34,.93],[-.68,w*.96,.34,.94],[.66,w*.98,.34,.97],[s.rear,w*1.05,.34,.93],[k-.25,w,.36,.87],[k,w*.88,.4,.8]],rings=sections.map(([z,r,low,h])=>[[-r*.90,low,z],[-r,h-.18,z],[-r*.78,h,z],[0,h+.035,z],[r*.78,h,z],[r,h-.18,z],[r*.90,low,z],[0,low,z]]);
for(let i=0;i<rings.length-1;i++)for(let j=0;j<8;j++){const n=(j+1)%8;quad(o,rings[i][j],rings[i+1][j],rings[i+1][n],rings[i][n],j>5?dark:paint,j<2?[-.8,.4,0]:j<4?[0,1,0]:j<6?[.8,.4,0]:[0,-1,0]);}
for(const [r,n]of[[rings[0],[0,0,-1]],[rings.at(-1),[0,0,1]]])for(let i=0;i<8;i++)tri(o,[0,.58,r[0][2]],r[i],r[(i+1)%8],paint,n);
box(o,0,.37,f+.08,w*1.93,.1,.4,dark);box(o,0,.4,k-.08,w*1.93,.13,.36,dark);
for(const side of[-1,1])box(o,side*w,.4,0,.1,.12,2.7,dark);
const roof=s.roof,frontRoof=shape===1?-.25:shape===2?-.5:-.18,rearRoof=shape===2?1.15:shape===1?.55:.6,backGlass=shape===2?1.53:1.19,rw=w*(shape===2?.80:.69),gw=w*.83;
quad(o,[-gw,.98,-.88],[gw,.98,-.88],[rw,roof,frontRoof],[-rw,roof,frontRoof],glass,[0,.65,-.76]);
quad(o,[-rw,roof,frontRoof],[rw,roof,frontRoof],[rw,roof,rearRoof],[-rw,roof,rearRoof],shape===1?dark:shape===2?'#e9e0c9':paint,[0,1,0]);
quad(o,[-rw,roof,rearRoof],[rw,roof,rearRoof],[gw,1.02,backGlass],[-gw,1.02,backGlass],glass,[0,.6,.8]);
for(const side of[-1,1]){
  quad(o,[side*gw,1.02,-.82],[side*rw,roof-.03,frontRoof],[side*rw,roof-.03,rearRoof],[side*gw,1.04,backGlass-.07],glass,[side,0,0]);
  quad(o,[side*gw,1,-.88],[side*rw,roof+.01,frontRoof],[side*(rw-.06),roof+.01,frontRoof+.04],[side*(gw-.04),1,-.73],paint,[side,.2,0]);
  box(o,side*(rw+.02),(roof+1.02)/2,.28,.055,roof-1.02,.07,dark);
  box(o,side*gw,1.025,.21,.035,.045,1.85,edge);
  box(o,side*w*1.025,.98,-.64,.25,.13,.21,paint);
  box(o,side*w*.98,.86,.43,.025,.05,.22,edge);
  for(const z of[s.front,s.rear])for(let i=0;i<16;i++){
    const a=i*Math.PI/16,b=(i+1)*Math.PI/16,r=s.radius+.09,x=side*(w*1.035+.025),p=(a,r)=>[x,s.radius+.015+Math.sin(a)*r,z+Math.cos(a)*r];
    quad(o,p(a,r),p(b,r),p(b,r+.09),p(a,r+.09),shape===2?'#233942':paint,[side,.05,0]);
  }
  box(o,side*.62,.49,k+.06,.25,.14,.22,'#7a929b');
  box(o,side*.62,.49,k+.18,.19,.08,.012,'#0a202a');
  box(o,side*w*.987,.68,.8,.015,.3,.025,dark);
  quad(o,[side*.35,.982,-.74],[side*.4,.975,-1.1],[side*.42,.95,-1.85],[side*.41,.95,-1.8],dark,[0,1,0]);
}
box(o,0,.63,f-.012,w*1.45,.19,.025,dark);
for(let x=-.6;x<=.6;x+=.18)box(o,x,.63,f-.03,.045,.12,.03,'#324c56');
box(o,0,.63,k+.03,.36,.15,.028,'#dedccb');
if(shape===1){
  for(const side of[-1,1]){
    quad(o,[side*.69-.33,.76,f-.02],[side*.69+.33,.76,f-.02],[side*.69+.33,.82,f-.02],[side*.69-.33,.82,f-.02],'#d9fbf1',[0,0,0]);
    box(o,side*.84,.57,f+.01,.31,.16,.035,dark);
    for(let j=0;j<4;j++)box(o,side*.85,.92,1+j*.16,.31,.035,.05,dark);
    box(o,side*.65,1.03,k-.23,.08,.35,.1,dark);
  }
  box(o,0,1.2,k-.23,2.18,.07,.43,dark);
  box(o,0,.79,k+.035,w*1.8,.065,.025,'#ce4b40');
  box(lamps,0,.79,k+.06,w*1.8,.065,.028,'#ff693f');
  for(const x of[-.6,-.3,0,.3,.6])box(o,x,.32,k-.04,.055,.18,.42,dark);
}
if(shape===2){
  box(o,0,1.04,-1.25,.61,.16,.45,paint);
  box(o,0,1.04,-1.49,.5,.08,.02,dark);
  for(const side of[-1,1]){
    box(o,side*.63,roof+.06,.35,.06,.11,1.32,dark);
    box(o,side*.91,1,k+.025,.14,.38,.04,'#b3483c');
    box(lamps,side*.91,1,k+.055,.14,.38,.045,'#ff693f');
    box(o,side*.91,.31,s.rear+.37,.29,.35,.06,dark);
  }
  box(o,0,roof-.05,rearRoof+.06,1.75,.07,.25,dark);
  for(const x of[-.72,-.24,.24,.72])for(let i=0;i<16;i++){
    const a=i*Math.PI/8,b=(i+1)*Math.PI/8;
    tri(o,[x,.9,f-.075],[x+.14*Math.cos(a),.9+.14*Math.sin(a),f-.075],[x+.14*Math.cos(b),.9+.14*Math.sin(b),f-.075],dark,[0,0,-1]);
    tri(o,[x,.9,f-.081],[x+.105*Math.cos(a),.9+.105*Math.sin(a),f-.081],[x+.105*Math.cos(b),.9+.105*Math.sin(b),f-.081],'#fcf2cb',[0,0,0]);
  }
}
if(tuning){
  const sp=tuning.spoiler||0,bp=tuning.bumper||0;
  if(sp===1){box(o,0,(s.roof+.95)*.48,k-.04,w*1.62,.08,.18,dark);}
  else if(sp===2){for(const side of[-1,1])box(o,side*.46,(s.roof+.95)*.52,k-.14,.05,.28,.12,dark);box(o,0,(s.roof+.95)*.52+.16,k-.14,w*1.85,.04,.32,dark);for(const side of[-1,1])box(o,side*w*.94,(s.roof+.95)*.52+.16,k-.14,.03,.16,.36,paint);}
  else if(sp===3){for(const side of[-1,1])box(o,side*.52,(s.roof+.95)*.55,k+.04,.06,.46,.15,'#1e293b');box(o,0,(s.roof+.95)*.55+.24,k+.04,w*2.05,.05,.42,'#0f172a');box(o,0,(s.roof+.95)*.55+.27,k+.22,w*2.05,.03,.08,paint);for(const side of[-1,1])box(o,side*w*1.05,(s.roof+.95)*.55+.24,k+.04,.04,.26,.48,paint);}
  if(bp===1){box(o,0,.28,f-.08,w*1.95,.04,.35,dark);box(o,0,.30,k+.08,w*1.85,.06,.25,dark);}
  else if(bp===2){box(o,0,.26,f-.12,w*2.05,.05,.42,dark);for(const side of[-1,1])box(o,side*w*1.02,.45,f+.12,.08,.14,.22,paint);box(o,0,.28,k+.12,w*1.95,.08,.32,dark);}
  else if(bp===3){box(o,0,.24,f-.18,w*2.15,.05,.52,'#0f172a');for(const side of[-1,1])box(o,side*.42,.38,f-.08,.02,.22,.02,'#94a3b8');for(const side of[-1,1]){box(o,side*w*1.04,.42,f+.08,.12,.04,.24,paint);box(o,side*w*1.06,.55,f+.18,.10,.04,.20,paint);}box(o,0,.26,k+.16,w*2.08,.12,.38,'#0f172a');}
}
return{body:o,wheel:wheelMesh(s.radius,shape,wheelTier),lamps,spec:s};}"""

text = text[:p1] + new_create + text[p2:]
with open('models.js', 'w', encoding='utf-8') as f:
    f.write(text)

print("Fixed create() in models.js successfully!")

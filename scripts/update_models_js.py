import re

with open('models.js', 'r', encoding='utf-8') as f:
    orig = f.read()

with open('scripts/phoenix_snippet.js', 'r', encoding='utf-8') as f:
    phoenix_code = f.read()

# Replace SPECS[0] with accurate dimensions for Phoenix 455
new_specs = "const SPECS=[{length:4.82,width:1.02,roof:1.33,radius:.35,track:1.76,front:-1.35,rear:1.34},{length:4.95,width:1.10,roof:1.29,radius:.415,track:2.13,front:-1.52,rear:1.49},{length:4.08,width:1.03,roof:1.70,radius:.445,track:2.03,front:-1.26,rear:1.25}];"

# Insert phoenix_code right before function create
target = "function create(spec,paint,upgrades=null){"

phoenix_create = """function create(spec,paint,upgrades=null){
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
"""

# Replace in models.js
content = orig.replace(
    "const SPECS=[{length:4.45,width:1.01,roof:1.46,radius:.405,track:1.97,front:-1.35,rear:1.34},{length:4.95,width:1.10,roof:1.29,radius:.415,track:2.13,front:-1.52,rear:1.49},{length:4.08,width:1.03,roof:1.70,radius:.445,track:2.03,front:-1.26,rear:1.25}];",
    new_specs
)

content = content.replace(target, phoenix_code + "\n" + phoenix_create)

with open('models.js', 'w', encoding='utf-8') as f:
    f.write(content)

print("Updated models.js successfully!")

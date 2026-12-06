/* KIYI shared-physics moving actors. MIT. Owner: AI/Traffic.
 * Legacy systems.Rivals remains available as the regression reference.
 * Actors choose inputs; only core.Vehicle and core.resolvePair move them.
 */
(function(root){'use strict';
const C=root.KiyiCore||(typeof require!=='undefined'?require('./core'):null);
const S=root.KiyiSystems||(typeof require!=='undefined'?require('./systems'):null);
const AI_PROFILES={
 MARTI:{aggression:.72,mistakeChance:.002,defenseDist:18,overtake:true,archetype:'DRIFTER'},
 AKINTI:{aggression:.60,mistakeChance:.0002,defenseDist:16,overtake:true,archetype:'CLEAN_LINE'},
 FENER:{aggression:.45,mistakeChance:.0008,defenseDist:12,overtake:true,archetype:'SPRINTER'},
 'DEMİR':{aggression:.92,mistakeChance:.0001,defenseDist:28,overtake:true,isBoss:true,archetype:'BOSS'},
 'SİREN':{aggression:.92,mistakeChance:.0002,defenseDist:26,overtake:true,isBoss:true,archetype:'BOSS'},
 'FIRTINA':{aggression:.95,mistakeChance:.0001,defenseDist:28,overtake:true,isBoss:true,archetype:'BOSS'},
 'GÖLGE':{aggression:.98,mistakeChance:0,defenseDist:32,overtake:true,isBoss:true,archetype:'BOSS'},
 'TRAFİK':{aggression:.05,mistakeChance:0,defenseDist:0,overtake:false,isTraffic:true},
 'POLİS':{aggression:.96,mistakeChance:0,defenseDist:32,overtake:true,isPolice:true,archetype:'POLIS'},
 'POLIS':{aggression:.96,mistakeChance:0,defenseDist:32,overtake:true,isPolice:true,archetype:'POLIS'}
};

const LIGHT_INTERSECTIONS=[{x:-160,z:80},{x:-80,z:80}];
function getTrafficLight(time,isNorthSouth=true){
 const t=((time%28)+28)%28;
 if(isNorthSouth){
  if(t<14)return 'GREEN';
  if(t<17)return 'YELLOW';
  return 'RED';
 }else{
  if(t<17)return 'RED';
  if(t<25)return 'GREEN';
  return 'YELLOW';
 }
}

class Driver {
 constructor(spec, distance, lane, max, name, color, laps=0, profile={}){
  this.spec=spec;this.lane=lane;this.baseLane=lane;this.targetLane=lane;
  this.max=max;this.name=name;this.color=color;
  const pDef=AI_PROFILES[name]||AI_PROFILES['TRAFİK'];
  this.profile={
   aggression:profile.aggression??pDef.aggression,
   mistakeChance:profile.mistakeChance??pDef.mistakeChance,
   defenseDist:profile.defenseDist??pDef.defenseDist,
   overtake:profile.overtake??pDef.overtake,
   isTraffic:profile.isTraffic??!!pDef.isTraffic,
   isPolice:profile.isPolice??!!pDef.isPolice,
   archetype:profile.archetype??pDef.archetype??'STANDARD',
   ...profile
  };
  this.isBoss=!!this.profile.isBoss;
  this.vehicle=new C.Vehicle(spec);this.vehicle.reset(S.pathAt(distance,lane));this.state=this.vehicle.s;
  this.previous={...this.state};this.renderState={...this.state};this.view={name,spec,color,state:this.renderState};
  this.input={throttle:0,brake:0,steer:0,handbrake:false,nitro:false};
  this.stuck=0;this.reversing=0;this.distance=distance;this.aiState='CRUISE';
  this.lastImpacts=0;this.rageTimer=0;this.mistakeTimer=0;this.mistakeSteer=0;
  this.laneTimer=4+Math.random()*4;this.yieldTimer=0;this.takingShortcut=false;this.simTime=0;
  this.race=laps?new C.Race('circuit',laps):null;if(this.race){this.race.status='running';this.race.countdown=0;}
 }
 step(dt,world,player,others){
  Object.assign(this.previous,this.state);
  this.simTime=(this.simTime||0)+dt;
  const p=this.state, v=Math.abs(p.speed);this.distance=S.projectPath(p);

  // AI shortcut decision for Kızıl Liman dock shortcut
  if(!this.profile.isTraffic&&!this.profile.isPolice&&Math.abs(p.x-(-160))<16&&p.z>=15&&p.z<=35&&(p.vz>0||Math.cos(p.yaw)<0)){
   if(!this.takingShortcut){
    if(this.profile.aggression>.6||this.isBoss||this.profile.isBoss||Math.random()<.35){
     this.takingShortcut=true;
    }else{
     this.targetLane=2.5;
    }
   }
  }

  // Retaliation / rage state when taking impacts
  if(this.vehicle.damage.impacts>this.lastImpacts){
   this.lastImpacts=this.vehicle.damage.impacts;
   if(!this.profile.isTraffic)this.rageTimer=5.0;
  }
  if(this.rageTimer>0)this.rageTimer=Math.max(0,this.rageTimer-dt);

  // Dynamic traffic lane change logic
  if(this.profile.isTraffic){
   this.laneTimer-=dt;
   if(this.laneTimer<=0){
    this.laneTimer=5+Math.random()*5;
    const cand=(this.targetLane<-3.5)?-2.2:-5.0;
    let blocked=false;
    if(player&&Math.hypot(player.x-p.x,player.z-p.z)<12)blocked=true;
    if(!blocked&&others){for(const o of others){if(o!==this&&Math.hypot(o.state.x-p.x,o.state.z-p.z)<14){blocked=true;break;}}}
    if(!blocked)this.targetLane=cand;
   }
  }

  // Racing line apex calculation for racers
  let desiredLane=this.targetLane;
  const near0=S.pathAt(this.distance,0),far0=S.pathAt(this.distance+Math.max(15,v*1.4),0);
  const curveTurn=C.wrap(far0.yaw-near0.yaw);
  if(!this.profile.isTraffic&&Math.abs(curveTurn)>.06){
   // Inside clipping on turn apex (positive lane is right, negative is left)
   const apex=curveTurn>0?1.0:-1.0;
   if(this.profile.archetype==='DRIFTER'){
    desiredLane=C.clamp(this.baseLane-apex*0.8,-2.5,2.5); // Wide drift entry
   }else{
    desiredLane=C.clamp(this.baseLane+apex,-2.5,2.5);
   }
  }

  // Defensive blocking against drafting player behind
  if(player&&!this.profile.isTraffic&&!this.profile.isPolice){
   const playerDist=S.projectPath(player),gap=this.distance-playerDist;
   if(gap>1&&gap<(this.rageTimer>0?24:this.profile.defenseDist)){
    const pr=S.pathAt(playerDist,0);
    const pdx=player.x-pr.x,pdz=player.z-pr.z;
    const rfx=Math.sin(pr.yaw),rfz=-Math.cos(pr.yaw);
    const playerSide=pdx*(-rfz)-pdz*(-rfx);
    const defW=this.rageTimer>0?.85:this.profile.aggression*.70;
    if(defW>.25){
     desiredLane=C.mix(desiredLane,C.clamp(playerSide,-2.5,2.5),defW);
     this.aiState='DEFEND';
    }
   }
  }

  // Smooth lane approach
  const minL=this.profile.isTraffic?-5.2:-2.5, maxL=this.profile.isTraffic?-2.2:2.5;
  this.targetLane=C.mix(this.targetLane,this.baseLane,dt*.2);
  this.lane=C.clamp(C.mix(this.lane,desiredLane,dt*(this.profile.isTraffic?1.2:2.2)),minL,maxL);

  const near=S.pathAt(this.distance,this.lane),far=S.pathAt(this.distance+Math.max(15,v*1.4),this.lane);
  const look=Math.max(5,Math.min(13,4+v*.33)),target=S.pathAt(this.distance+look,this.lane);
  let dx=target.x-p.x,dz=target.z-p.z,dist=Math.max(1,Math.hypot(dx,dz)),angle=C.wrap(Math.atan2(dx,-dz)-p.yaw);
  let curve=Math.abs(C.wrap(far.yaw-near.yaw));

  if(this.takingShortcut){
   let targetX=-160,targetZ=p.z+Math.max(8,v*.4);
   if(p.z>125){
    targetX=-160;
    targetZ=Math.min(150,p.z+Math.max(8,v*.4));
    if(p.z>=135||(Math.abs(p.x-(-160))<2.5&&p.z>128)){
     this.takingShortcut=false;
    }
   }else if(p.z>=75){
    targetZ=Math.min(135,p.z+Math.max(8,v*.4));
    const t=C.clamp((targetZ-75)/60,0,1);
    targetX=C.mix(-205,-160,t);
   }else{
    targetZ=Math.min(75,p.z+Math.max(8,v*.4));
    const t=C.clamp((targetZ-20)/55,0,1);
    targetX=C.mix(-160,-205,t);
   }
   dx=targetX-p.x;
   dz=targetZ-p.z;
   dist=Math.max(1,Math.hypot(dx,dz));
   angle=C.wrap(Math.atan2(dx,-dz)-p.yaw);
   curve=.04;
   if(this.aiState!=='DEFEND'&&this.rageTimer<=0){
    this.aiState='SHORTCUT';
   }
  }

  // Police pursuit AI: intercepts player
  if(this.profile.isPolice&&player){
   const pdx=player.x-p.x,pdz=player.z-p.z,pDist=Math.hypot(pdx,pdz);
   if(pDist<120){
    const leadX=player.x+(player.vx||0)*0.45,leadZ=player.z+(player.vz||0)*0.45;
    dx=leadX-p.x;dz=leadZ-p.z;dist=Math.max(1,Math.hypot(dx,dz));
    angle=C.wrap(Math.atan2(dx,-dz)-p.yaw);
    curve=0.03;
    this.aiState='PURSUIT';
   }
  }

  const effAgg=this.rageTimer>0?Math.min(1,this.profile.aggression+.3):this.profile.aggression;
  const arch=this.profile.archetype||'STANDARD';
  const curveThresh=(arch==='BOSS'||this.isBoss)?0.16:(arch==='SPRINTER'?0.09:0.12);
  const baseTop=arch==='SPRINTER'?this.max*1.08:(arch==='DRIFTER'?this.max*0.95:this.max);
  let speed=curve>curveThresh?(9.5+effAgg*2.0):(baseTop+(this.rageTimer>0?2:0));
  if(this.profile.isPolice&&player){
   speed=Math.min(this.max*1.15,Math.max(16,(Math.abs(player.speed||0)+3.5)));
  }
  if(Math.abs(angle)>.7)speed=Math.min(speed,7);
  if(this.aiState!=='DEFEND'&&this.aiState!=='PURSUIT'&&this.aiState!=='SHORTCUT'){
   this.aiState=this.rageTimer>0?'RAGE':curve>curveThresh?'BRAKE_FOR_TURN':'CRUISE';
  }

  // Controlled catch-up (Rubber-banding strictly bounded to +8%)
  if(!this.profile.isTraffic&&!this.profile.isPolice&&player&&this.race&&this.race.status==='running'){
   const playerDist=S.projectPath(player),gap=playerDist-this.distance;
   if(gap>12){
    const catchUp=C.clamp(1.0+Math.min(gap/240,0.08),0.95,1.08);
    speed*=catchUp;
   }else if(gap<-50){
    speed*=0.97;
   }
  }

  const fx=Math.sin(p.yaw),fz=-Math.cos(p.yaw),rx=Math.cos(p.yaw),rz=Math.sin(p.yaw);
  const avoid=q=>{
   if(!q||q===p||Math.abs((q.y||0)-p.y)>2)return;
   const x=q.x-p.x,z=q.z-p.z,forward=x*fx+z*fz,side=Math.abs(x*rx+z*rz);
   if(forward>0&&forward<7+v*.65&&side<2.3){
    speed=Math.min(speed,Math.max(0,(forward-5)*.7));
    this.aiState='YIELD';
    if(this.profile.overtake&&v>2.5){
     const pass=(x*rx+z*rz)>0?-1.5:1.5;
     this.targetLane=C.clamp(this.baseLane+pass,-2.5,2.5);
     this.aiState='OVERTAKE';
    }
   }
  };
  avoid(player);for(const other of others)avoid(other.state);

  // Intersection yielding for traffic at city road grid coordinates
  if(this.profile.isTraffic&&C.ROADS){
   const nearIntersection=C.ROADS.some(r=>Math.abs(p.x-r)<12)&&C.ROADS.some(r=>Math.abs(p.z-r)<12);
   if(nearIntersection){
    const crossing=player&&Math.hypot(player.x-p.x,player.z-p.z)<18;
    if(crossing){speed=Math.min(speed,4.5);this.aiState='INTERSECTION_YIELD';}
   }
   const isNS=Math.abs(fz)>=Math.abs(fx);
   const isRed=isNS?(((this.simTime%28)+28)%28>=17):(((this.simTime%28)+28)%28<17);
   for(const intx of LIGHT_INTERSECTIONS){
    const idx=intx.x-p.x,idz=intx.z-p.z;
    const fwdDist=idx*fx+idz*fz,latDist=Math.abs(idx*(-fz)+idz*fx);
    if(latDist<8&&fwdDist>0&&fwdDist<=18){
     if(isRed){
      const stopDist=Math.max(0,fwdDist-5);
      if(stopDist<=.4){
       speed=0;
       if(v<.2){p.speed=0;p.vx=0;p.vz=0;}
      }else{
       speed=Math.min(speed,stopDist*.65);
      }
      this.aiState='TRAFFIC_LIGHT_STOP';
      break;
     }
    }
   }
  }

  const offroad=this.takingShortcut?false:Math.hypot(p.x-near.x,p.z-near.z)>8;
  if(v<.8&&speed>2&&(!this.race||this.race.status==='running'))this.stuck+=dt;else this.stuck=0;
  if(this.stuck>2&&offroad){this.reversing=1.6;this.stuck=0;}

  // Cornering mistake / oversteer model under high speed load
  if(this.mistakeTimer<=0&&this.profile.mistakeChance>0&&curve>.12&&v>10&&Math.abs(this.lane)<=2.5){
   if(Math.random()<this.profile.mistakeChance){
    this.mistakeTimer=.30;
    this.mistakeSteer=(Math.random()>.5?1:-1)*.18;
   }
  }
  const i=this.input;
  i.steer=C.clamp(Math.atan(2*Math.sin(angle)*2.7/dist)*(1+v*.034)/.53,-1,1);
  if(this.mistakeTimer>0){
   this.mistakeTimer-=dt;
   i.steer=C.clamp(i.steer+this.mistakeSteer,-1,1);
   if(this.aiState==='CRUISE'||this.aiState==='BRAKE_FOR_TURN')this.aiState='OVERSTEER';
   if(Math.hypot(p.x-near.x,p.z-near.z)>2.5)this.mistakeTimer=0;
  }
  i.throttle=speed>v+.5?1:0;
  i.brake=v>speed+1?C.clamp((v-speed)/5,0,1):0;
  if(this.reversing>0){this.reversing-=dt*(this.isBoss||this.profile.isBoss?2.5:1);i.throttle=0;i.brake=1;i.steer=-i.steer;this.aiState='RECOVERY';}
  if(this.race&&this.race.status!=='running'){
   i.throttle=p.speed<-.1?1:0;
   i.brake=p.speed>.1?1:0;
   if(Math.abs(p.speed)<=.1){p.speed=0;p.vx=0;p.vz=0;}
   this.aiState='FINISHED';
  }
  this.vehicle.step(i,dt,world);
 }
 advance(dt){if(this.race)this.race.advance(dt,this.previous,this.state);}
 render(alpha){S.interpolateInto(this.previous,this.state,alpha,this.renderState);this.renderState.isPolice=!!this.profile?.isPolice;this.renderState.name=this.name;this.renderState.shieldTimer=this.state.shieldTimer||0;return this.view;}
}
class PhysicalRivals {
 constructor(laps=2, bossConfig=null){
  let bots=[new Driver(C.CARS[0],9,-2.5,27,'MARTI','#e4d7b6',laps),new Driver(C.CARS[1],19,2.5,30,'AKINTI','#59ced6',laps),new Driver(C.CARS[2],29,0,25,'FENER','#acd97a',laps)];
  if(bossConfig&&(bossConfig.name||bossConfig.boss)){
   const bName=(bossConfig.name||bossConfig.boss||'DEMİR').toLocaleUpperCase('tr-TR');
   const bCar=bossConfig.car||bossConfig.bossCar||'kivilcim';
   const bColor=bossConfig.color||bossConfig.bossColor||'#d90429';
   const bSpec=C.CARS.find(c=>c.id===bCar)||C.CARS[0];
   const bossDriver=new Driver(bSpec,29,0,32,bName,bColor,laps,{aggression:0.95,mistakeChance:0.0001,defenseDist:28,overtake:true,isBoss:true});
   bossDriver.isBoss=true;
   bots=[bossDriver,new Driver(C.CARS[0],9,-2.5,27,'MARTI','#e4d7b6',laps),new Driver(C.CARS[1],19,2.5,29,'AKINTI','#59ced6',laps)];
   this.bossDriver=bossDriver;
  }
  this.bots=bots;
  this.views=this.bots.map(b=>b.view);
 }
 step(dt,world,player,traffic=[]){for(const b of this.bots)b.step(dt,world,player,this.bots);}
 advance(dt){for(const b of this.bots)b.advance(dt);}
 position(race,player){return S.Rivals.prototype.position.call(this,race,player);}
 render(alpha){for(const b of this.bots)b.render(alpha);return this.views;}
}
/* Fixed pool, independent from race ranking. No spawn per frame and no offscreen teleport. */
class Traffic {
 constructor(count=3){
  this.time=0;
  const base=[
   new Driver(C.CARS[0],140,-5,11,'TRAFİK','#a6b2ac'),
   new Driver(C.CARS[1],380,-5,12,'TRAFİK','#a6b2ac'),
   new Driver(C.CARS[2],620,-5,10,'TRAFİK','#a6b2ac')
  ];
  if(count>3){
   const extras=[
    new Driver(C.CARS[0],50,-2.5,10.5,'TRAFİK','#8d99ae'),
    new Driver(C.CARS[1],220,-5.0,11.5,'TRAFİK','#457b9d'),
    new Driver(C.CARS[2],290,-2.5,9.5,'TRAFİK','#e07a5f'),
    new Driver(C.CARS[0],480,-5.0,12.5,'TRAFİK','#81b29a'),
    new Driver(C.CARS[1],700,-2.5,10.0,'TRAFİK','#f2cc8f'),
    new Driver(C.CARS[2],180,-2.2,11.0,'TRAFİK','#d4a373'),
    new Driver(C.CARS[0],540,-4.8,10.8,'TRAFİK','#a8dadc')
   ];
   this.cars=base.concat(extras.slice(0,count-3));
  }else{
   this.cars=base;
  }
  this.views=this.cars.map(b=>b.view);
 }
 step(dt,world,player,rivals=[]){
  this.time+=dt;
  for(const b of this.cars){
   b.simTime=this.time;
   b.step(dt,world,player,this.cars);
  }
 }
 render(alpha){for(const b of this.cars)b.render(alpha);return this.views;}
}
Traffic.getTrafficLight=getTrafficLight;
Traffic.LIGHT_INTERSECTIONS=LIGHT_INTERSECTIONS;
function collisions(player,rivals,traffic){
 const bots=rivals?rivals.bots:EMPTY,cars=traffic?traffic.cars:EMPTY;
 for(let i=0;i<bots.length;i++){
  const prevImp=bots[i].vehicle?.damage?.impacts||0;
  C.resolvePair(player,bots[i].vehicle);
  if(player?.s&&Math.abs(player.s.speed)>16&&bots[i].vehicle?.damage?.impacts>prevImp){
   if(!bots[i].takedownTimer||bots[i].takedownTimer<=0){
    bots[i].takedownTimer=3.5;
    player.s.takedowns=(player.s.takedowns||0)+1;
    player.s.lastTakedown={name:bots[i].name,time:Date.now()};
    player.s.nitro=Math.min(100,(player.s.nitro||0)+40);
   }
  }
  for(let j=i+1;j<bots.length;j++)C.resolvePair(bots[i].vehicle,bots[j].vehicle);
  for(const t of cars)C.resolvePair(bots[i].vehicle,t.vehicle,C.COLLISION.VEHICLE_TRAFFIC);
 }
 for(let i=0;i<cars.length;i++){C.resolvePair(player,cars[i].vehicle,C.COLLISION.VEHICLE_TRAFFIC);for(let j=i+1;j<cars.length;j++)C.resolvePair(cars[i].vehicle,cars[j].vehicle,C.COLLISION.VEHICLE_TRAFFIC);}
}
function checkSlipstream(playerVehicle, others, dt) {
  if (!playerVehicle || !playerVehicle.s || !others || !others.length) return false;
  const s = playerVehicle.s;
  const fx = Math.sin(s.yaw), fz = -Math.cos(s.yaw);
  let inSlipstream = false;
  for (let i = 0; i < others.length; i++) {
    const o = others[i];
    const os = o.state || o.s || o;
    if (!os) continue;
    const dx = os.x - s.x, dz = os.z - s.z, dist = Math.hypot(dx, dz);
    if (dist >= 2.5 && dist <= 14.0) {
      const dot = (dx / dist) * fx + (dz / dist) * fz;
      if (dot > 0.86) {
        const oSpeed = Math.abs(os.speed || 0);
        if (oSpeed > 10.0) {
          inSlipstream = true;
          s.speed = Math.min(s.speed + 2.5 * dt, (playerVehicle.spec?.speed || 48) * 1.15);
          s.nitro = Math.min(100, s.nitro + 15 * dt);
          break;
        }
      }
    }
  }
  s.drafting = inSlipstream;
  s.inSlipstream = inSlipstream;
  return inSlipstream;
}

class RemoteRival {
  constructor(spec = (C.CARS && C.CARS[0]) || {id:'kivilcim',speed:48,mass:1180}, color = '#d90429', name = 'RAKİP (P2P)', slot = 1) {
    this.name = name;
    this.spec = spec;
    this.color = color;
    this.neonColor = '#00f0ff';
    this.slot = slot;
    this.vehicle = new C.Vehicle(spec);
    const initPos = (C.GRID_SLOTS && C.GRID_SLOTS[slot]) || { x: 3.8, z: 154, yaw: 0 };
    this.vehicle.reset(initPos, true);
    this.state = this.vehicle.s;
    this.state.name = name;
    this.state.isRemote = true;
    this.previous = { ...this.state };
    this.target = { ...this.state };
    this.renderState = { ...this.state };
    this.view = { name, spec: this.spec, color: this.color, state: this.renderState };
    this.lastPacketTime = 0;
    this.interpTimer = 0;
    this.interpDuration = 0.033;
    this.lap = 0;
    this.gateIndex = 0;
    this.finished = false;
    this.finishTime = 0;
  }
  onPacket(pkt) {
    if (!pkt) return;
    Object.assign(this.previous, this.state);
    if (pkt.x !== undefined) this.target.x = pkt.x;
    if (pkt.y !== undefined) this.target.y = pkt.y;
    if (pkt.z !== undefined) this.target.z = pkt.z;
    if (pkt.yaw !== undefined) this.target.yaw = pkt.yaw;
    if (pkt.pitch !== undefined) this.target.pitch = pkt.pitch;
    if (pkt.roll !== undefined) this.target.roll = pkt.roll;
    if (pkt.speed !== undefined) this.target.speed = pkt.speed;
    if (pkt.steer !== undefined) this.target.steer = pkt.steer;
    this.target.boost = !!(pkt.nitro || pkt.boost);
    this.target.braking = !!pkt.brake;
    this.target.shieldTimer = pkt.shield ? 1.5 : 0;
    if (pkt.lap !== undefined) this.lap = pkt.lap;
    if (pkt.gate !== undefined) this.gateIndex = pkt.gate;
    if (pkt.finished !== undefined) {
      this.finished = !!pkt.finished;
      if (pkt.time) this.finishTime = pkt.time;
    }
    if (pkt.carId && C.CARS) {
      const sp = C.CARS.find(c => c.id === pkt.carId);
      if (sp) { this.spec = sp; this.view.spec = sp; }
    }
    if (pkt.col) { this.color = pkt.col; this.view.color = pkt.col; }
    if (pkt.neon) this.neonColor = pkt.neon;
    this.interpTimer = 0;
    this.lastPacketTime = Date.now();
  }
  step(dt) {
    this.interpTimer += dt;
    const t = Math.min(1.5, this.interpTimer / this.interpDuration);
    this.state.x = C.mix(this.previous.x, this.target.x, Math.min(1, t));
    this.state.y = C.mix(this.previous.y, this.target.y, Math.min(1, t));
    this.state.z = C.mix(this.previous.z, this.target.z, Math.min(1, t));
    let dy = this.target.yaw - this.previous.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.state.yaw = this.previous.yaw + dy * Math.min(1, t);
    this.state.pitch = C.mix(this.previous.pitch || 0, this.target.pitch || 0, Math.min(1, t));
    this.state.roll = C.mix(this.previous.roll || 0, this.target.roll || 0, Math.min(1, t));
    this.state.speed = C.mix(this.previous.speed, this.target.speed, Math.min(1, t));
    this.state.wheelSpin = C.wrap((this.state.wheelSpin || 0) + this.state.speed * dt / 0.41);
    this.state.steer = this.target.steer;
    this.state.boost = this.target.boost;
    this.state.braking = this.target.braking;
    this.state.shieldTimer = this.target.shieldTimer > 0 ? this.target.shieldTimer : Math.max(0, (this.state.shieldTimer || 0) - dt);
    this.state.vx = Math.sin(this.state.yaw) * this.state.speed;
    this.state.vz = -Math.cos(this.state.yaw) * this.state.speed;
  }
  render(alpha) {
    Object.assign(this.renderState, this.state);
    return this.view;
  }
  reset(pos) {
    const p = pos || (C.GRID_SLOTS && C.GRID_SLOTS[this.slot]) || { x: 3.8, z: 154, yaw: 0 };
    this.vehicle.reset(p, true);
    Object.assign(this.previous, this.state);
    Object.assign(this.target, this.state);
    Object.assign(this.renderState, this.state);
    this.lap = 0;
    this.gateIndex = 0;
    this.finished = false;
    this.finishTime = 0;
  }
}

const EMPTY=[];const api={Driver,PhysicalRivals,Traffic,RemoteRival,collisions,AI_PROFILES,checkSlipstream,getTrafficLight,LIGHT_INTERSECTIONS};root.KiyiDynamics=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);

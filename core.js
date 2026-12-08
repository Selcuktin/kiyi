/* KIYI original game logic. MIT. */
(function(root){'use strict';
const VERSION='kiyi-2.1.0-candidate.1',PHYSICS='arcade-3',clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),mix=(a,b,t)=>a+(b-a)*t;
const ROADS=[-160,-80,0,80,160],START={x:5,z:146,yaw:0};
const CARS=[{id:'kivilcim',name:"PHOENIX 455 '71",type:'SOKAK COUPÉ',price:0,reqRep:0,speed:48,accel:9.2,grip:6.5,steering:1.65,shape:0,mass:1180},{id:'akim',name:'AKIM GT',type:'GRAND TOURER',price:500,reqRep:300,speed:58,accel:11,grip:6,steering:1.55,shape:1,mass:1430},{id:'yanki',name:'YANKI R',type:'RALLİ SPORT',price:900,reqRep:800,speed:54,accel:10.5,grip:8,steering:1.95,shape:2,mass:1290}];
const TIERS=[{id:1,name:'SOKAK',title:'Tier 1: Sokak',minRep:0,rewardMult:1.0,repMult:1.0,repairMult:1.0,desc:'Başlangıç sokak yarışları. Düşük risk.'},{id:2,name:'GECE YARI-PRO',title:'Tier 2: Gece Yarı-Pro',minRep:400,rewardMult:1.75,repMult:1.5,repairMult:1.35,desc:'Yüksek tempo, sert temas. Orta risk.'},{id:3,name:'OUTLAW',title:'Tier 3: Outlaw',minRep:1200,rewardMult:3.0,repMult:2.2,repairMult:1.8,desc:'Yeraltı kanunsuz kapışma. Yüksek hasar kârı eritir!'}];
const UPGRADE_COSTS=[150,300,450],UPGRADE_REP=[100,400,1000];
const PAINTS=['#0e1114','#40b9ce','#eadfc9','#a6d878'],MODES={free:{title:'Serbest gezinti',sub:'Şehri keşfet. Rozetleri topla.',reward:0},sprint:{title:'Checkpoint sprint',sub:'Süre dolmadan 9 kapıyı geç.',reward:250},circuit:{title:'Tur yarışı',sub:'3 AI rakip. 2–4 tur. Podyum.',reward:400},trial:{title:'Zamana karşı',sub:'Kendi en iyi kaydınla yarış.',reward:180},drift:{title:'Drift Saldırısı',sub:'Virajlarda drift puanı topla ve çarpanları katla',laps:2,reward:350,isDrift:true},speedtrap:{title:'Radar Avı',sub:'Hız radarlarından maksimum km/h ile geç',laps:1,reward:300},elimination:{title:'Eleme Yarışı',sub:'Her 30 saniyede son sıradaki araç elenir',laps:3,reward:600},outrun:{title:'Otoyol Kapışması',sub:'1v1 kapışma: Rakibe 150m fark at ve nakavt et',laps:1,reward:500},pro_circuit:{title:'Pro GP Pisti',sub:'P2P Çevrimiçi 1v1 veya Zamana Karşı GP',laps:2,reward:800,isProGP:true}};

const DRIFT = Object.freeze({
  MIN_SPEED: 6.94,
  MIN_SLIP: 0.209,
  BASE_RATE: 24.0,
  ANGLE_GREAT: 0.436,
  ANGLE_EXTREME: 0.785,
  COMBO_WINDOW: 2.0,
  THRESHOLDS: [1500, 5000, 15000, 35000],
  NEAR_MISS_DIST: 2.4,
  NEAR_MISS_BONUS: 750,
  CLIPPING_ZONE_BONUS: 1200
});

const gate=(x,z,nx,nz,half=11.6)=>({x,z,nx,nz,half});
const TRACK_KIZIL_LIMAN = [
  gate(5, 85, 0, -1), gate(5, 15, 0, -1), gate(-65, -5, -1, 0),
  gate(-85, -65, 0, -1), gate(-145, -85, -1, 0), gate(-160, -145, 0, -1),
  gate(-160, 85, 0, 1, 55), gate(-80, 145, 1, 0), gate(5, 145, 1, 0)
];
const TRACK_BAKIR_HAT = [
  gate(5, 70, 0, -1), gate(5, -60, 0, -1), gate(70, -80, 1, 0),
  gate(145, -80, 1, 0), gate(160, -10, 0, 1), gate(160, 70, 0, 1),
  gate(80, 150, -1, 0), gate(15, 150, -1, 0)
];
const TRACK_CAM_SIRTI = [
  gate(5, 70, 0, -1), gate(35, 10, 1, -1), gate(80, -20, 1, 0),
  gate(125, -60, 1, -1), gate(160, -80, 1, 0), gate(160, 30, 0, 1),
  gate(120, 90, -1, 1), gate(60, 140, -1, 0), gate(15, 145, -1, 0)
];
const TRACK_TERSANE_KOYU = [
  gate(0, 160, 1, 0), gate(160, 160, 1, 0), gate(160, -160, 0, -1),
  gate(-160, -160, -1, 0), gate(-160, 160, 0, 1), gate(0, 160, 1, 0)
];
const TRACK_PRO_CIRCUIT = [
  gate(0, 140, 0, -1, 16),
  gate(0.14, 102.5, 0, -1, 16),
  gate(0.14, 20.0, 0, -1, 16),
  gate(18.0, -60.4, 1, 0, 16),
  gate(48.0, -17.5, 1, 1, 16),
  gate(90.0, 57.5, 0, 1, 16),
  gate(67.5, 115.58, -1, 0, 16),
  gate(-30.0, 115.58, -1, 0, 16),
  gate(-104.4, 98.6, 0, -1, 16),
  gate(-34.05, 117.5, 0, 1, 16),
  gate(-16.95, 185.6, 1, 0, 16)
];
const GRID_SLOTS = [
  { x: -3.8, z: 146, yaw: 0 },
  { x: 3.8, z: 154, yaw: 0 }
];
const PRO_GRID_SLOTS = [
  { x: -3.8, z: 146, yaw: 0 },
  { x: 3.8, z: 154, yaw: 0 },
  { x: -3.8, z: 154, yaw: 0 },
  { x: 3.8, z: 146, yaw: 0 },
  { x: -3.8, z: 162, yaw: 0 },
  { x: 3.8, z: 162, yaw: 0 }
];
const PRO_BOOST_PADS = [
  { id: 'bp_start', x: 0.14, y: 0.0, z: 84.0, yaw: 0.0 },
  { id: 'bp_scurve', x: 64.0, y: 0.0, z: -1.2, yaw: 1.33 },
  { id: 'bp_east', x: 94.8, y: 0.0, z: 22.0, yaw: Math.PI },
  { id: 'bp_climb', x: 46.0, y: 0.0, z: 115.58, yaw: -Math.PI * 0.5 },
  { id: 'bp_flyover', x: -16.5, y: 8.80, z: 115.58, yaw: -Math.PI * 0.5 },
  { id: 'bp_return', x: -39.6, y: 0.0, z: 127.0, yaw: Math.PI }
];
const CITY_BOOST_PADS = [
  { id: 'cb_mid_n', x: 0.0, y: 0.0, z: 36.0, yaw: 0.0 },
  { id: 'cb_mid_s', x: 0.0, y: 0.0, z: -102.0, yaw: Math.PI },
  { id: 'cb_west_ramp', x: -80.0, y: 0.0, z: 54.0, yaw: 0.0 },
  { id: 'cb_west_outer', x: -160.0, y: 0.0, z: -24.0, yaw: 0.0 },
  { id: 'cb_east_south', x: 80.0, y: 0.0, z: 112.0, yaw: Math.PI },
  { id: 'cb_east_north', x: 160.0, y: 0.0, z: -84.0, yaw: 0.0 },
  { id: 'cb_cross_w', x: -40.0, y: 0.0, z: 0.0, yaw: -Math.PI * 0.5 },
  { id: 'cb_cross_n', x: 40.0, y: 0.0, z: -160.0, yaw: Math.PI * 0.5 }
];
const POWERUP_TYPES = {
  shunt:  { id: 'shunt',  name: 'SHUNT',  label: 'FÜZE',   icon: '🚀', color: '#ff2a78', rgb: [1.0, 0.16, 0.47], desc: 'Güdümlü plazma füzesi fırlatır' },
  barge:  { id: 'barge',  name: 'BARGE',  label: 'ŞOK',    icon: '💥', color: '#a855f7', rgb: [0.66, 0.33, 0.97], desc: '360° kinetik şok dalgası' },
  shield: { id: 'shield', name: 'SHIELD', label: 'KALKAN', icon: '🛡', color: '#00f0ff', rgb: [0.0, 0.94, 1.0],  desc: '5.5sn enerji kalkanı' },
  nitro:  { id: 'nitro',  name: 'NITRO',  label: 'ROKET',  icon: '⚡', color: '#ff8a00', rgb: [1.0, 0.54, 0.0],  desc: 'Anlık aşırı hız patlaması' },
  mine:   { id: 'mine',   name: 'MINE',   label: 'MAYIN',  icon: '💣', color: '#ff3838', rgb: [1.0, 0.22, 0.22], desc: 'Arkaya plazma mayını bırakır' },
  repair: { id: 'repair', name: 'REPAIR', label: 'ONARIM', icon: '🔧', color: '#22ff88', rgb: [0.13, 1.0, 0.53], desc: 'Anında %38 gövde onarımı' }
};
const PRO_POWERUP_NODES = [
  /* Row 1: Main Start Straight (3-wide Blur lane choice!) */
  { id: 'pu_p1', type: 'shunt',  x: -4.8,  y: 0.0,  z: 112.0 },
  { id: 'pu_p2', type: 'nitro',  x:  0.14, y: 0.0,  z: 112.0 },
  { id: 'pu_p3', type: 'shield', x:  5.0,  y: 0.0,  z: 112.0 },
  /* Row 2: Arch Bridge Summit (y=8.27) */
  { id: 'pu_p4', type: 'barge',  x: -3.4,  y: 8.27, z:  16.0 },
  { id: 'pu_p5', type: 'shunt',  x:  3.6,  y: 8.27, z:  16.0 },
  /* Row 3: North Hairpin Exit */
  { id: 'pu_p6', type: 'nitro',  x: 18.0,  y: 0.0,  z: -60.4 },
  { id: 'pu_p7', type: 'mine',   x: 36.0,  y: 0.0,  z: -32.0 },
  /* Row 4: S-Curve & East Straight (3-wide) */
  { id: 'pu_p8', type: 'shield', x: 86.2,  y: 0.0,  z:  56.0 },
  { id: 'pu_p9', type: 'shunt',  x: 90.6,  y: 0.0,  z:  56.0 },
  { id: 'pu_p10',type: 'repair', x: 95.0,  y: 0.0,  z:  56.0 },
  /* Row 5: Flyover Approach & Elevated Deck (y=8.80) */
  { id: 'pu_p11',type: 'barge',  x: 62.0,  y: 0.0,  z: 115.58 },
  { id: 'pu_p12',type: 'nitro',  x: -4.0,  y: 8.80, z: 112.4 },
  { id: 'pu_p13',type: 'shunt',  x: -4.0,  y: 8.80, z: 118.8 },
  /* Row 6: West Carousel */
  { id: 'pu_p14',type: 'mine',   x:-104.4, y: 0.0,  z:  98.5 },
  { id: 'pu_p15',type: 'shield', x: -64.5, y: 0.0,  z:  81.5 },
  /* Row 7: Return Straight & Final Bowl */
  { id: 'pu_p16',type: 'barge',  x: -37.8, y: 0.0,  z: 148.0 },
  { id: 'pu_p17',type: 'repair', x: -30.4, y: 0.0,  z: 148.0 },
  { id: 'pu_p18',type: 'nitro',  x: -17.0, y: 0.0,  z: 185.6 }
];
const CITY_POWERUP_NODES = [
  /* Central Boulevard North Row (clear of START z=146) */
  { id: 'pu_c1', type: 'shunt',  x: -4.2,  y: 0.0, z:  54.0 },
  { id: 'pu_c2', type: 'nitro',  x:  0.0,  y: 0.0, z:  54.0 },
  { id: 'pu_c3', type: 'shield', x:  4.2,  y: 0.0, z:  54.0 },
  /* Downtown Crossroad */
  { id: 'pu_c4', type: 'barge',  x:  0.0,  y: 0.0, z: -24.0 },
  { id: 'pu_c5', type: 'mine',   x:  0.0,  y: 0.0, z: -64.0 },
  { id: 'pu_c6', type: 'repair', x:  0.0,  y: 0.0, z:-136.0 },
  /* West Avenue */
  { id: 'pu_c7', type: 'shunt',  x: -80.0, y: 0.0, z: 116.0 },
  { id: 'pu_c8', type: 'nitro',  x: -83.8, y: 0.0, z:  20.0 },
  { id: 'pu_c9', type: 'shield', x: -76.2, y: 0.0, z:  20.0 },
  { id: 'pu_c10',type: 'barge',  x: -80.0, y: 0.0, z: -48.0 },
  { id: 'pu_c11',type: 'mine',   x: -80.0, y: 0.0, z:-124.0 },
  /* East Avenue */
  { id: 'pu_c12',type: 'nitro',  x:  80.0, y: 0.0, z:  64.0 },
  { id: 'pu_c13',type: 'shunt',  x:  80.0, y: 0.0, z: -28.0 },
  { id: 'pu_c14',type: 'repair', x:  80.0, y: 0.0, z:-116.0 },
  /* East/West Cross Boulevards */
  { id: 'pu_c15',type: 'barge',  x: -40.0, y: 0.0, z:  80.0 },
  { id: 'pu_c16',type: 'shield', x:  40.0, y: 0.0, z:  80.0 },
  { id: 'pu_c17',type: 'shunt',  x:  40.0, y: 0.0, z:   0.0 },
  { id: 'pu_c18',type: 'nitro',  x: -40.0, y: 0.0, z: -80.0 },
  { id: 'pu_c19',type: 'mine',   x:  40.0, y: 0.0, z: -80.0 },
  { id: 'pu_c20',type: 'repair', x:-160.0, y: 0.0, z:  48.0 },
  { id: 'pu_c21',type: 'shunt',  x: 160.0, y: 0.0, z:  32.0 }
];
const PRO_STUNT_RAMPS = [
  { x0: 92.2, x1: 98.2, z0: 32.0, z1: 52.0, peak: 2.65 },
  { x0: -42.6, x1: -36.6, z0: 136.0, z1: 154.0, peak: 2.40 }
];
const PRO_CIRCUIT_WAYPOINTS = [
  {x:   0.14, z:  168.50, w: 21.4},
  {x:   0.14, z:  140.00, w: 21.4},
  {x:   0.14, z:  103.52, w: 21.4},
  {x:   0.14, z:   72.50, w: 21.4},
  {x:   0.14, z:   35.00, w: 21.4},
  {x:   0.14, z:   -2.50, w: 21.4},
  {x:   0.14, z:  -32.50, w: 21.4},
  {x:   0.14, z:  -42.40, w: 21.4},
  {x:   5.40, z:  -55.09, w: 21.4},
  {x:  18.09, z:  -60.35, w: 21.4},
  {x:  30.78, z:  -55.09, w: 21.4},
  {x:  36.05, z:  -42.40, w: 21.4},
  {x:  36.05, z:  -25.00, w: 21.4},
  {x:  42.75, z:  -10.75, w: 21.4},
  {x:  57.00, z:   -3.25, w: 21.4},
  {x:  75.00, z:    1.25, w: 21.4},
  {x:  87.75, z:   12.50, w: 21.4},
  {x:  90.66, z:   38.00, w: 21.4},
  {x:  88.64, z:   65.00, w: 21.4},
  {x:  90.66, z:   92.00, w: 21.4},
  {x:  88.64, z:  113.00, w: 21.4},
  {x:  75.00, z:  115.58, w: 21.4},
  {x:  52.50, z:  115.58, w: 21.4},
  {x:  32.00, z:  115.58, w: 21.4},
  {x:  13.54, z:  115.58, w: 21.4},
  {x: -16.67, z:  115.58, w: 21.4},
  {x: -46.88, z:  115.58, w: 21.4},
  {x: -64.50, z:  115.58, w: 21.4},
  {x: -87.45, z:  115.55, w: 21.4},
  {x: -99.50, z:  110.57, w: 21.4},
  {x:-104.48, z:   98.52, w: 21.4},
  {x: -99.50, z:   86.48, w: 21.4},
  {x: -87.45, z:   81.50, w: 21.4},
  {x: -64.50, z:   81.50, w: 21.4},
  {x: -46.50, z:   85.25, w: 21.4},
  {x: -34.06, z:  102.50, w: 21.4},
  {x: -34.06, z:  132.50, w: 21.4},
  {x: -34.06, z:  168.50, w: 21.4},
  {x: -29.05, z:  180.59, w: 21.4},
  {x: -16.96, z:  185.60, w: 21.4},
  {x:  -4.88, z:  180.59, w: 21.4}
];
const PRO_CIRCUIT_SEGMENTS = PRO_CIRCUIT_WAYPOINTS.map((p1,i)=>{
  const p2=PRO_CIRCUIT_WAYPOINTS[(i+1)%PRO_CIRCUIT_WAYPOINTS.length],dx=p2.x-p1.x,dz=p2.z-p1.z,lenSq=dx*dx+dz*dz,len=Math.hypot(dx,dz)||1;
  return{i,p1,p2,dx,dz,len,lenSq,tx:dx/len,tz:dz/len,halfWidth:(p1.w||21.4)/2};
});
const PRO_CIRCUIT_BUILDINGS = [
  {x: 36.9, z: 82.6, w: 42.6, d: 42.6, h: 36.0, name: 'tribune'},
  {x: -137.9, z: -29.5, w: 14.2, d: 67.3, h: 21.6, name: 'garages'},
  {x: -35.5, z: -57.5, w: 15.5, d: 18.8, h: 6.8, name: 'house'},
  {x: 103.8, z: 56.6, w: 5.2, d: 5.2, h: 6.0, name: 'stack of wheels'},
  {x: 103.9, z: 200.0, w: 32.1, d: 20.9, h: 45.0, name: 'tower'},
  {x: 132.0, z: -57.2, w: 29.5, d: 29.5, h: 65.6, name: 'tower.001'},
  {x: -114.3, z: 185.5, w: 36.0, d: 28.3, h: 34.8, name: 'big wheel'},
  {x: 17.2, z: -74.5, w: 66.0, d: 6.0, h: 12.0, name: 'barrier_south'},
  {x: -120.0, z: 98.8, w: 6.0, d: 67.5, h: 12.0, name: 'barrier_west'},
  {x: -17.0, z: 201.5, w: 67.5, d: 6.0, h: 12.0, name: 'barrier_north'},
  {x: 106.5, z: 65.0, w: 6.0, d: 120.0, h: 12.0, name: 'barrier_east'}
];
const PRO_CIRCUIT_PROPS = [
  // Start/Finish Gantry Twin Steel Towers (strictly outside 21.4m road at x = 0.14 +- 13.4)
  {x: -13.26, z: 140.0, w: 1.6, d: 1.8, h: 11.0, name: 'gantry_left'},
  {x: 13.54, z: 140.0, w: 1.6, d: 1.8, h: 11.0, name: 'gantry_right'},
  // Overpass Support Piers (h=7.9 so lower-road cars collide solidly while upper-deck cars at y=8.80 fly right over!)
  {x: 13.0, z: 105.38, w: 2.0, d: 2.0, h: 7.9, name: 'pier_e1'},
  {x: 13.0, z: 125.78, w: 2.0, d: 2.0, h: 7.9, name: 'pier_e2'},
  {x: -17.0, z: 105.38, w: 2.0, d: 2.0, h: 7.9, name: 'pier_m1'},
  {x: -17.0, z: 125.78, w: 2.0, d: 2.0, h: 7.9, name: 'pier_m2'},
  {x: -46.6, z: 105.38, w: 2.0, d: 2.0, h: 7.9, name: 'pier_w1'},
  {x: -46.6, z: 125.78, w: 2.0, d: 2.0, h: 7.9, name: 'pier_w2'},
  // Parkour Billboard Monopoles
  {x: -28.0, z: 54.0, w: 1.1, d: 1.1, h: 9.0, name: 'bb_1'},
  {x: 56.0, z: 38.0, w: 1.1, d: 1.1, h: 9.0, name: 'bb_2'},
  {x: -78.0, z: 142.0, w: 1.1, d: 1.1, h: 9.0, name: 'bb_3'},
  {x: 54.0, z: 148.0, w: 1.1, d: 1.1, h: 9.0, name: 'bb_4'}
];
function clampToTrack(vehicle){
  const s=vehicle.s,N=PRO_CIRCUIT_WAYPOINTS.length;
  const isElevated=(s.y>4.5);
  if(s.trackSeg===undefined){
    let bestD=Infinity,bestI=0;
    const fx=Math.sin(s.yaw||0),fz=-Math.cos(s.yaw||0);
    for(let i=0;i<N;i++){
      if(isElevated&&(i<=3||i>=34))continue;
      if(!isElevated&&(i>=24&&i<=25))continue;
      const seg=PRO_CIRCUIT_SEGMENTS[i],vx=s.x-seg.p1.x,vz=s.z-seg.p1.z;
      const u=clamp((vx*seg.dx+vz*seg.dz)/seg.lenSq,0,1);
      const d=Math.hypot(s.x-(seg.p1.x+u*seg.dx),s.z-(seg.p1.z+u*seg.dz));
      const align=fx*seg.tx+fz*seg.tz;
      const score=d*(align>0.2?1.0:5.0);
      if(score<bestD){bestD=score;bestI=i;}
    }
    s.trackSeg=bestI;
  }
  const cur=s.trackSeg;
  let candidates=[(cur-2+N)%N,(cur-1+N)%N,cur,(cur+1)%N,(cur+2)%N,(cur+3)%N];
  if(isElevated)candidates=candidates.filter(idx=>idx>3&&idx<34);
  else candidates=candidates.filter(idx=>idx!==24&&idx!==25);
  if(!candidates.length)candidates=[cur];
  let bestSeg=PRO_CIRCUIT_SEGMENTS[candidates[0]],bestDist=Infinity,bestPx=0,bestPz=0;
  for(const idx of candidates){
    const seg=PRO_CIRCUIT_SEGMENTS[idx],vx=s.x-seg.p1.x,vz=s.z-seg.p1.z;
    const u=clamp((vx*seg.dx+vz*seg.dz)/seg.lenSq,0,1);
    const px=seg.p1.x+u*seg.dx,pz=seg.p1.z+u*seg.dz;
    const d=Math.hypot(s.x-px,s.z-pz);
    if(d<bestDist){bestDist=d;bestSeg=seg;bestPx=px;bestPz=pz;}
  }
  if(bestDist>25){
    for(let i=0;i<N;i++){
      if(isElevated&&(i<=3||i>=34))continue;
      if(!isElevated&&(i>=24&&i<=25))continue;
      const seg=PRO_CIRCUIT_SEGMENTS[i],vx=s.x-seg.p1.x,vz=s.z-seg.p1.z;
      const u=clamp((vx*seg.dx+vz*seg.dz)/seg.lenSq,0,1);
      const px=seg.p1.x+u*seg.dx,pz=seg.p1.z+u*seg.dz;
      const d=Math.hypot(s.x-px,s.z-pz);
      if(d<bestDist){bestDist=d;bestSeg=seg;bestPx=px;bestPz=pz;}
    }
  }
  s.trackSeg=bestSeg.i;
  const dx=s.x-bestPx,dz=s.z-bestPz,latDist=Math.hypot(dx,dz),maxAllowed=bestSeg.halfWidth-2.0;
  if(latDist>maxAllowed&&latDist>1e-4){
    const nx=dx/latDist,nz=dz/latDist;
    const over=latDist-maxAllowed;
    if(over<2.75){
      // Yumuşak kerb/kum tuzağı (8.7..11.45m); görsel Armco bariyer duvarı 12.15m'de!
      s.speed*=Math.max(0.66,1.0-over*0.08);
      const nudge=clamp(over*0.24,0,1.4);
      s.x-=nx*nudge*(1/60);
      s.z-=nz*nudge*(1/60);
      s.vx*=Math.max(0.84,1.0-over*0.055);
      s.vz*=Math.max(0.84,1.0-over*0.055);
    }else{
      // Sert Armco bariyeri: aracın yan gövdesi tam görsel bariyer yüzeyinde durur (içinden geçmez!)
      s.x=bestPx+nx*(maxAllowed+2.45);
      s.z=bestPz+nz*(maxAllowed+2.45);
      const vn=s.vx*nx+s.vz*nz;
      if(vn>0){s.vx-=nx*vn*1.2;s.vz-=nz*vn*1.2;}
      s.speed*=0.76;
      contact(vehicle,COLLISION.VEHICLE_STATIC,-nx,-nz,1);
    }
  }
}

const BOSS_BADGES = ['boss_demir', 'boss_siren', 'boss_firtina', 'boss_golge'];
const CHAPTERS = [
  {id:'kizil_liman',name:'Kızıl Liman',title:'BÖLÜM 1: KIZIL LİMAN',sub:'Tersane & Sanayi',circuit:TRACK_KIZIL_LIMAN,laps:2,targetDrift:25000,reqDrift:25000,reward:600,reqRep:0,boss:'Demir',bossCar:'kivilcim',bossColor:'#d90429',bossReward:1500,bossRep:300,bossBadge:'boss_demir'},
  {id:'bakir_hat',name:'Bakır Hat',title:'BÖLÜM 2: BAKIR HAT',sub:'Şehir Merkezi & Neon',circuit:TRACK_BAKIR_HAT,laps:3,targetDrift:60000,reqDrift:60000,reward:1200,reqRep:250,boss:'Siren',bossCar:'akim',bossColor:'#00f0ff',bossReward:3000,bossRep:500,bossBadge:'boss_siren'},
  {id:'cam_sirti',name:'Çam Sırtı',title:'BÖLÜM 3: ÇAM SIRTI',sub:'Dağ Touge & Virajlar',circuit:TRACK_CAM_SIRTI,laps:2,targetDrift:120000,reqDrift:120000,reward:2200,reqRep:700,boss:'Fırtına',bossCar:'yanki',bossColor:'#ffd166',bossReward:5000,bossRep:800,bossBadge:'boss_firtina'},
  {id:'tersane_koyu',name:'Tersane Koyu',title:'BÖLÜM 4: TERSANE KOYU',sub:'Gece Çevre Yolu',circuit:TRACK_TERSANE_KOYU,laps:3,targetDrift:250000,reqDrift:250000,reward:4000,reqRep:1400,boss:'Gölge',bossCar:'yanki',bossColor:'#a855f7',bossReward:10000,bossRep:1500,bossBadge:'boss_golge'}
];

class DriftTracker {
  constructor(options = {}) {
    this.reset();
    this.protected = options.protected !== undefined ? !!options.protected : true;
    this.totalCareerPoints = 0;
    this.bestCombo = 1;
    this.longestDriftSec = 0;
  }
  reset() {
    this.active = false;
    this.slipAngle = 0;
    this.speed = 0;
    this.combo = 1;
    this.points = 0;
    this.bankedThisSession = 0;
    this.holdTimer = 0;
    this.currentDriftSec = 0;
    this.nearMissCount = 0;
    this.status = 'IDLE';
    this.statusTimer = 0;
    this.lastNearMissTime = 0;
    this.events = [];
  }
  update(vehicle, dt, others = [], world = null) {
    this.events = [];
    if (this.statusTimer > 0) {
      this.statusTimer -= dt;
      if (this.statusTimer <= 0 && !this.active && this.points === 0) {
        this.status = 'IDLE';
      }
    }
    if (!vehicle || !vehicle.s) return this.snapshot();
    const s = vehicle.s;
    const v = Math.abs(s.speed || 0);
    const slip = Math.abs(s.slip || 0);
    this.speed = v;
    this.slipAngle = slip;

    if (s.lastSeverity >= 2 || (s.contacts && s.contacts.some(c => c.severity >= 2))) {
      if (this.points > 0) {
        if (!this.protected) {
          const lost = Math.round(this.points * this.combo);
          this.status = `KOMBO YANDI! -${lost.toLocaleString('tr-TR')}`;
          this.statusTimer = 2.2;
          this.events.push({ type: 'drift_fail', lost });
          this.points = 0;
          this.combo = 1;
          this.holdTimer = 0;
          this.active = false;
          this.currentDriftSec = 0;
          return this.snapshot();
        }
      }
    }

    /* FIX (drift enflasyonu): duvar sürtünmesi (scrape) veya bu karede alınan bir temas,
       geometrik olarak büyük slip açısı üretir ama gerçek drift değildir. Sürtünerek
       duvar boyunca giderek puan toplama sömürüsü kapatılır. */
    const scraping = (s.scrape || 0) > 0.08 || (s.lastSeverity || 0) >= 1 ||
      (Array.isArray(s.contacts) && s.contacts.some(c => c.severity >= 1));
    const isDrifting = (v >= DRIFT.MIN_SPEED) && (slip >= DRIFT.MIN_SLIP) && !scraping;

    if (isDrifting) {
      this.active = true;
      this.holdTimer = DRIFT.COMBO_WINDOW;
      this.currentDriftSec += dt;
      if (this.currentDriftSec > this.longestDriftSec) {
        this.longestDriftSec = this.currentDriftSec;
      }

      let angleMult = 1.0;
      let angleName = 'İYİ AÇI';
      if (slip >= DRIFT.ANGLE_EXTREME) {
        angleMult = 2.0;
        angleName = 'ÇILGIN AÇI!';
      } else if (slip >= DRIFT.ANGLE_GREAT) {
        angleMult = 1.5;
        angleName = 'HARİKA AÇI!';
      }
      this.status = angleName;

      const rate = v * Math.sin(slip) * DRIFT.BASE_RATE * angleMult;
      this.points += rate * dt;

      let newCombo = 1;
      for (let i = 0; i < DRIFT.THRESHOLDS.length; i++) {
        if (this.points >= DRIFT.THRESHOLDS[i]) {
          newCombo = i + 2;
        }
      }
      if (newCombo > this.combo) {
        this.combo = newCombo;
        if (this.combo > this.bestCombo) this.bestCombo = this.combo;
        this.events.push({ type: 'drift_level_up', combo: this.combo });
      }

      if (others && others.length) {
        for (const other of others) {
          const oState = other.state || other.s || other;
          if (!oState) continue;
          const dx = s.x - oState.x;
          const dz = s.z - oState.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.6 && dist <= DRIFT.NEAR_MISS_DIST) {
            const now = Date.now();
            if (now - this.lastNearMissTime > 1500) {
              this.lastNearMissTime = now;
              this.points += DRIFT.NEAR_MISS_BONUS;
              this.nearMissCount++;
              this.status = 'TEĞET GEÇME! +750';
              this.statusTimer = 1.4;
              this.events.push({ type: 'near_miss', bonus: DRIFT.NEAR_MISS_BONUS });
            }
          }
        }
      }
    } else {
      this.active = false;
      this.currentDriftSec = 0;
      if (this.points > 0) {
        this.holdTimer -= dt;
        if (this.statusTimer <= 0) {
          this.status = 'KOMBO BAĞLA...';
        }
        if (this.holdTimer <= 0) {
          const earned = Math.round(this.points * this.combo);
          this.bankedThisSession += earned;
          this.totalCareerPoints += earned;
          this.status = `KASAYA ATILDI! +${earned.toLocaleString('tr-TR')}`;
          this.statusTimer = 2.0;
          this.events.push({ type: 'drift_bank', earned, combo: this.combo });
          this.points = 0;
          this.combo = 1;
          this.holdTimer = 0;
        }
      }
    }

    return this.snapshot();
  }
  snapshot() {
    const currentScore = Math.round(this.points * this.combo);
    return {
      active: this.active,
      speed: this.speed,
      slipAngle: this.slipAngle,
      combo: this.combo,
      points: Math.round(this.points),
      currentScore,
      bankedTotal: this.bankedThisSession,
      totalCareer: this.totalCareerPoints,
      holdTimer: Math.max(0, this.holdTimer),
      holdProgress: this.points > 0 ? clamp(this.holdTimer / DRIFT.COMBO_WINDOW, 0, 1) : 0,
      status: this.status,
      events: [...this.events],
      protected: this.protected
    };
  }
}

const SPRINT=[gate(5,85,0,-1),gate(5,15,0,-1),gate(65,-5,1,0),gate(85,-65,0,-1),gate(145,-85,1,0),gate(155,-145,0,-1),gate(90,-155,-1,0),gate(15,-155,-1,0),gate(-65,-155,-1,0)];
const CIRCUIT=[gate(5,70,0,-1),gate(5,-60,0,-1),gate(70,-80,1,0),gate(145,-80,1,0),gate(160,-10,0,1),gate(160,70,0,1),gate(160,140,0,1),gate(95,160,-1,0),gate(20,160,-1,0),gate(5,135,0,-1)];
const PICKUPS=[[-155,115],[-85,35],[-155,-60],[-80,-150],[0,-165],[85,-155],[155,-45],[150,85],[75,155],[-65,155],[-80,-70],[75,5]].map(([x,z],i)=>({id:'badge-'+i,x,z}));
const GRAFFITI=[
  {id:'graffiti-0',x:-175,z:65,district:'Kızıl Liman',name:'Rıhtım Hayaleti'},
  {id:'graffiti-1',x:-115,z:125,district:'Kızıl Liman',name:'Konteyner Tacı'},
  {id:'graffiti-2',x:-65,z:175,district:'Kızıl Liman',name:'Kızıl Martı'},
  {id:'graffiti-3',x:-145,z:-75,district:'Bakır Hat',name:'Neon Ejderha'},
  {id:'graffiti-4',x:-95,z:-135,district:'Bakır Hat',name:'Geceyarısı Hattı'},
  {id:'graffiti-5',x:-45,z:-45,district:'Bakır Hat',name:'Kanyon Alevi'},
  {id:'graffiti-6',x:75,z:75,district:'Çam Sırtı',name:'Zirve Kurdu'},
  {id:'graffiti-7',x:135,z:115,district:'Çam Sırtı',name:'Touge Maskesi'},
  {id:'graffiti-8',x:175,z:165,district:'Çam Sırtı',name:'Sisli Çam'},
  {id:'graffiti-9',x:65,z:-65,district:'Tersane Koyu',name:'Otoban Canavarı'},
  {id:'graffiti-10',x:125,z:-125,district:'Tersane Koyu',name:'Hız Radarı 03'},
  {id:'graffiti-11',x:165,z:-175,district:'Tersane Koyu',name:'Körfez Çeliği'}
];
const SHORTCUT_KIZIL_LIMAN = { entry: {x: -160, z: 20}, dock: {x: -205, z: 75}, exit: {x: -160, z: 135} };
const onRoad=(x,z)=>ROADS.some(v=>Math.abs(x-v)<=12||Math.abs(z-v)<=12)||(x>=-214&&x<=-152&&z>=16&&z<=142)||(z>=50&&z<=205&&x>=-125&&x<=105)||(z>=-75&&z<=50&&((x>=-25&&x<=25)||(x>=70&&x<=105)||(z<=20&&x>=-25&&x<=105)));
const ARCH_KZ = [-4.0, 2.0, 8.0, 14.0, 20.0, 26.0, 42.0, 48.0, 54.0, 60.0, 66.0, 72.0];
const ARCH_KY = [ 0.0, 1.33, 3.10, 5.38, 7.42, 8.27, 8.27, 7.42, 6.16, 3.70, 1.33,  0.0];
function archBridgeHeight(z){
  if(z<-4.0||z>72.0)return 0.0;
  for(let i=0;i<11;i++){
    if(z>=ARCH_KZ[i]&&z<=ARCH_KZ[i+1]){
      const u=(z-ARCH_KZ[i])/(ARCH_KZ[i+1]-ARCH_KZ[i]);
      return ARCH_KY[i]+u*(ARCH_KY[i+1]-ARCH_KY[i]);
    }
  }
  return 0.0;
}
function groundAt(x,z,isProCircuit=false,currentY=null){
  if(isProCircuit){
    if(Math.abs(x-0.14)<=10.7&&z>=-4.0&&z<=72.0){
      return archBridgeHeight(z);
    }
    if(z>=104.0&&z<=127.0){
      if(x>=13.54&&x<=32.0)return (32.0-x)/18.46*8.75;
      if(x>=-62.70&&x<=-46.88)return (x+62.70)/15.82*8.90;
      if(x>-46.88&&x<13.54){
        if(currentY!==null&&currentY>3.0)return 8.80;
        return 0;
      }
    }
    // Optional outer-lane stunt jump ramps (inner racing line stays flat!)
    if(x>=92.2&&x<=98.2&&z>=32.0&&z<=52.0)return (z-32.0)/20.0*2.65;
    if(x>=-42.6&&x<=-36.6&&z>=136.0&&z<=154.0)return (z-136.0)/18.0*2.40;
    return 0;
  }
  // Only the visible sculpted stunt ramp (FZ_Prop_JumpRamp at x=-80, z=20..45) elevates above flat city roads.
  // Removed leftover invisible Pro Circuit arch/overpass ramps (z=44.5..94.5 & z=122..138) and unaligned hillside bumps.
  if(x>=-85&&x<=-75&&z>=20&&z<=45)return (45-z)/25*3.4;
  return 0;
}
const district=(x,z)=>(x<0?(z>0?'KIZIL LİMAN':'BAKIR HAT'):(z>0?'ÇAM SIRTI':'TERSANE KOYU'));
function crossing(a,b,g){const da=(a.x-g.x)*g.nx+(a.z-g.z)*g.nz,db=(b.x-g.x)*g.nx+(b.z-g.z)*g.nz;if(da>=0||db<0||db-da<1e-8)return null;const t=-da/(db-da),x=mix(a.x,b.x,t)-g.x,z=mix(a.z,b.z,t)-g.z;return Math.abs(x*(-g.nz)+z*g.nx)<=g.half?t:null;}
function makeWorld(){
  let seed=8401;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296},buildings=[];
  for(let xi=0;xi<4;xi++)for(let zi=0;zi<4;zi++){if((xi===0||xi===2)&&zi===2)continue;for(let i=0;i<2;i++)for(let j=0;j<2;j++){const w=15+rnd()*8,d=15+rnd()*8,x=ROADS[xi]+40+(i-.5)*27,z=ROADS[zi]+40+(j-.5)*27,h=10+rnd()*30+(zi===0?14:0);buildings.push({x,z,w,d,h,type:Math.floor(rnd()*4),accent:Math.floor(rnd()*3)});}}
  for(const z of[-200,-125,-50,25,100,185])buildings.push({x:193,z,w:24,d:22,h:18+rnd()*34,type:2,accent:0});
  // Solid trackside props (bus shelters, containers, guardrails, Jersey barriers, gantry pillars, billboards, trees, poles)
  // Indexed in a 12x12 spatial hash grid (40m cells) for O(1) zero-allocation collision checks!
  const props=[];
  const addP=(x,z,w,d,h)=>props.push({x,z,w,d,h});
  // Bus shelters
  for(const[sx,sz]of[[15.2,60],[-15.2,-22],[-64.8,-60],[95.2,-102],[15.2,-102],[-95.2,100]])addP(sx,sz,2.2,4.8,3.2);
  // Kızıl Liman shipping containers
  for(const[cx,cz,lv]of[[-148,46,2],[-148,106,3],[-148,162,2]])addP(cx,cz,2.8,6.2,lv*2.7);
  // Highway gantry twin steel legs (outside +-12m road)
  for(const[gx,gz]of[[0,112],[0,-40],[-80,-42],[-80,-122],[80,-55],[80,-135],[160,-40],[-160,-115]]){addP(gx-13.4,gz,1.3,1.3,9.2);addP(gx+13.4,gz,1.3,1.3,9.2);}
  // Neon billboard monopoles
  for(const[bx,bz]of[[-18,95],[18,45],[-98,-20],[-62,-98],[98,-20],[62,-100],[-142,20],[142,60]])addP(bx,bz,1.1,1.1,9.0);
  // Çam Sırtı W-beam guardrails (skipping road intersections) & East Highway Jersey barriers
  for(let t=44;t<=176;t+=8){if(!ROADS.some(r=>Math.abs(t-r)<16)){addP(67.5,t,0.9,7.6,1.4);addP(t,67.5,7.6,0.9,1.4);}}
  for(let z=-178;z<=-18;z+=8){if(!ROADS.some(r=>Math.abs(z-r)<16))addP(173.5,z,1.1,7.6,1.3);}
  // Park & boulevard tree trunks + Çam Sırtı pines
  for(const[cx,cz]of[[-120,40],[40,40]])for(const[dx,dz]of[[-18,-18],[18,-18],[-18,18],[18,18],[-17,0],[17,0],[0,-17],[0,17]])addP(cx+dx,cz+dz,1.1,1.1,6.0);
  for(const z of[-134,-54,24,48,132]){addP(15.4,z,1.0,1.0,6.0);addP(-15.4,z,1.0,1.0,6.0);}
  for(const z of[-138,-58,-22,22,128]){addP(-64.6,z,1.0,1.0,6.0);addP(-95.4,z,1.0,1.0,6.0);}
  for(const[px,pz]of[[55,75],[75,55],[60,110],[110,60],[95,95],[130,70],[70,130],[112,112],[140,120],[120,140],[165,85],[85,165],[155,155],[175,135],[135,175],[175,175],[100,145],[145,100],[62,148],[148,62]])addP(px,pz,1.1,1.1,7.0);
  // Intersection traffic signal steel gantries (thin sidewalk cobra lampposts stay Forza-style breakaway/non-snagging!)
  for(const ix of[-80,0,80])for(const iz of[-80,0,80]){addP(ix+13.4,iz+13.4,0.8,0.8,6.5);addP(ix-13.4,iz-13.4,0.8,0.8,6.5);}
  const propGrid=Array.from({length:144},()=>[]);
  for(let i=0;i<props.length;i++){
    const pr=props[i],hw=pr.w*0.5+2.0,hd=pr.d*0.5+2.0;
    const x0=clamp(Math.floor((pr.x-hw+240)/40),0,11),x1=clamp(Math.floor((pr.x+hw+240)/40),0,11);
    const z0=clamp(Math.floor((pr.z-hd+240)/40),0,11),z1=clamp(Math.floor((pr.z+hd+240)/40),0,11);
    for(let gx=x0;gx<=x1;gx++)for(let gz=z0;gz<=z1;gz++)propGrid[gx*12+gz].push(pr);
  }
  return{buildings,props,propGrid,roads:ROADS,pickups:PICKUPS,useBoostPads:true};
}
/* PHASE 0 / AGENT 03 — collision typing, relative velocity, arcade impulse, damage state.
   Tuning tables live here (core.js = physics owner, §5). Presentation profiles live in feedback.js. */
const COLLISION={VEHICLE_VEHICLE:'VEHICLE_VEHICLE',VEHICLE_STATIC:'VEHICLE_STATIC',VEHICLE_TRAFFIC:'VEHICLE_TRAFFIC',VEHICLE_WORLD:'VEHICLE_WORLD'};
const COEFFICIENTS={CAR_CAR:.82,CAR_WALL:1,CAR_BARRIER:.72,CAR_TRAFFIC:.6,CAR_PROP:.34};
const TYPE_COEFFICIENT={VEHICLE_VEHICLE:'CAR_CAR',VEHICLE_STATIC:'CAR_WALL',VEHICLE_TRAFFIC:'CAR_TRAFFIC',VEHICLE_WORLD:'CAR_BARRIER'};
const SEVERITY_NAMES=['NONE','LIGHT','MEDIUM','HEAVY','TOTAL'],SEVERITY_THRESHOLDS=[2,7,15,26];
/* §8.13 feedback matrix: minLoss/maxLoss are the contract the impulse must satisfy. */
const RESPONSE=[null,{tangentKeep:.985,restitution:.10,yawGain:.05,minLoss:.05,maxLoss:.15,recovery:0,damage:.55},{tangentKeep:.94,restitution:.16,yawGain:.16,minLoss:.20,maxLoss:.40,recovery:.45,damage:1},{tangentKeep:.82,restitution:.22,yawGain:.30,minLoss:.50,maxLoss:.80,recovery:1.15,damage:1.5},{tangentKeep:.62,restitution:.26,yawGain:.42,minLoss:.90,maxLoss:.95,recovery:2,damage:2.2}];
const DAMAGE_ZONES=['FRONT','REAR','LEFT','RIGHT','ENGINE','SUSPENSION','STEERING','BODY'],DAMAGE_STATES=['NONE','LIGHT','MEDIUM','HEAVY','TOTALLED'],DAMAGE_STATE_THRESHOLDS=[0,8,30,62,100];
const DAMAGE_MULTIPLIER=1.15,CONTACT_COOLDOWN=.14,MIN_APPROACH=.05;
function classify(effective){let s=0;for(let i=0;i<SEVERITY_THRESHOLDS.length;i++)if(effective>=SEVERITY_THRESHOLDS[i])s=i+1;return s;}
function zoneOf(yaw,nx,nz){const dx=-nx,dz=-nz,f=dx*Math.sin(yaw)+dz*-Math.cos(yaw),r=dx*Math.cos(yaw)+dz*Math.sin(yaw);return Math.abs(f)>=Math.abs(r)?(f>0?'FRONT':'REAR'):(r>0?'RIGHT':'LEFT');}
class Damage{constructor(){this.reset();}
reset(){this.zones={};for(const z of DAMAGE_ZONES)this.zones[z]=0;this.total=0;this.stateIndex=0;this.state='NONE';this.impacts=0;}
add(zone,amount){this.zones[zone]=clamp(this.zones[zone]+amount,0,100);}
apply(amount,zone,severity){if(!Number.isFinite(amount)||!(amount>0)||!DAMAGE_ZONES.includes(zone))return this.state;this.impacts++;this.add(zone,amount);this.add('BODY',amount*.6);if(zone==='FRONT')this.add('ENGINE',amount*.7);if(zone==='REAR')this.add('ENGINE',amount*.25);if(zone==='LEFT'||zone==='RIGHT')this.add('SUSPENSION',amount*.6);if(zone==='FRONT'&&severity>=3)this.add('STEERING',amount*.5);this.total=clamp(this.total+amount,0,100);let idx=0;for(let i=1;i<DAMAGE_STATE_THRESHOLDS.length;i++)if(this.total>=DAMAGE_STATE_THRESHOLDS[i])idx=i;if(severity>=4&&this.total>=70)idx=4;this.stateIndex=Math.max(this.stateIndex,idx);this.state=DAMAGE_STATES[this.stateIndex];return this.state;}
recompute(){let idx=0;for(let i=1;i<DAMAGE_STATE_THRESHOLDS.length;i++)if(this.total>=DAMAGE_STATE_THRESHOLDS[i])idx=i;this.stateIndex=idx;this.state=DAMAGE_STATES[idx];}
/* §8.11 repair tiers. Never called mid-race: state only walks upward during a race (§7.10). */
repair(kind='full'){if(kind==='auto'){if(this.stateIndex<=1){this.reset();return true;}return false;}if(kind==='partial'){if(this.stateIndex>=4)return false;for(const z of DAMAGE_ZONES)this.zones[z]*=.5;this.total*=.5;this.recompute();return true;}if(kind==='garage'||kind==='full'){this.reset();return true;}return false;}
load(raw){this.reset();if(!raw||typeof raw!=='object')return this;for(const z of DAMAGE_ZONES)this.zones[z]=clamp(Number.isFinite(raw.zones?.[z])?raw.zones[z]:0,0,100);this.total=clamp(Math.max(Number.isFinite(raw.total)?raw.total:0,...Object.values(this.zones)),0,100);this.impacts=clamp(Number.isFinite(raw.impacts)?Math.floor(raw.impacts):0,0,100000);this.recompute();if(raw.state==='TOTALLED'&&this.total>=70){this.stateIndex=4;this.state='TOTALLED';}return this;}
snapshot(){return{state:this.state,stateIndex:this.stateIndex,total:this.total,impacts:this.impacts,zones:{...this.zones}};}}
/* Single arcade impulse resolver shared by all four collision types (§7.2, §7.3, §7.4, §8.1). */
function contact(vehicle,type,nx,nz,massRatio,rvx,rvz){const s=vehicle.s,yaw0=s.yaw;if(![nx,nz,massRatio].every(Number.isFinite)||massRatio<=0||Math.hypot(nx,nz)<.5||!TYPE_COEFFICIENT[type])return null;if(rvx===undefined){rvx=s.vx;rvz=s.vz;}
if(!Number.isFinite(rvx)||!Number.isFinite(rvz))return null;const relMag=Math.hypot(rvx,rvz),ownMag=Math.hypot(s.vx,s.vz),ownVn=s.vx*nx+s.vz*nz,approach=-(rvx*nx+rvz*nz);
/* Sustained contact resolves as a scrape: cancel the into-surface component and keep the slide.
   This is what removes the old defect where a single wall produced 83 identical impact frames. */
const slide=()=>{if(ownVn<0){s.vx-=nx*ownVn;s.vz-=nz*ownVn;const m=Math.hypot(s.vx,s.vz);if(Math.abs(s.speed)>m)s.speed=Math.sign(s.speed||1)*m;}s.scrape=Math.max(s.scrape,clamp(Math.hypot(s.vx,s.vz)/22,0,1));return null;};
if(approach<=MIN_APPROACH||relMag<1e-4||s.contactCooldown>0)return slide();
const angleFactor=clamp(approach/relMag,0,1),coefficient=COEFFICIENTS[TYPE_COEFFICIENT[type]]||1,effective=approach*angleFactor*coefficient*massRatio,severity=classify(effective);
if(severity===0)return slide();
const R=RESPONSE[severity],tx=s.vx-nx*ownVn,tz=s.vz-nz*ownVn,push=Math.max(0,-ownVn)*R.restitution;
let ox=tx*R.tangentKeep+nx*push,oz=tz*R.tangentKeep+nz*push;const outMag=Math.hypot(ox,oz);
const retention=ownMag>1e-6?clamp(outMag/ownMag,1-R.maxLoss,1-R.minLoss):0;
if(outMag>1e-6){const k=retention*ownMag/outMag;ox*=k;oz*=k;}
s.vx=ox;s.vz=oz;s.speed=Math.sign(s.speed||1)*Math.abs(s.speed)*retention;
/* §8.1 yaw moment: only off-axis impacts rotate the car. A square head-on hit has no lever arm. */
const delta=clamp(wrap(Math.atan2(ox,-oz)-yaw0),-.9,.9)*(1-angleFactor);s.yaw=wrap(yaw0+delta*R.yawGain);
s.recovery=Math.max(s.recovery,R.recovery);s.impact=1;s.lastSeverity=Math.max(s.lastSeverity,severity);s.contactCooldown=CONTACT_COOLDOWN;
const zone=zoneOf(yaw0,nx,nz),impactForce=approach*angleFactor*massRatio*coefficient;
const shieldMit=(s.shieldTimer||0)>0?0.25:1.0;
const damage=impactForce*R.damage*DAMAGE_MULTIPLIER*shieldMit;vehicle.damage.apply(damage,zone,severity);
const ev={type,severity,severityName:SEVERITY_NAMES[severity],approachSpeed:approach,relativeSpeed:relMag,angleFactor,impactAngle:Math.acos(angleFactor),normal:[nx,nz],massRatio,coefficient,impactForce,damage,zone,speedBefore:ownMag,speedAfter:retention*ownMag,retention,damageState:vehicle.damage.state,totalled:vehicle.damage.stateIndex>=4,x:s.x,y:s.y,z:s.z};
s.contacts.push(ev);return ev;}
class Vehicle{constructor(spec=CARS[0],level=0,tuning=null){this.spec=spec;this.level=level;this.tuning=tuning;this.damage=new Damage();this.reset();}reset(p=START,keepDamage=false){this.s={x:p.x,z:p.z,y:p.y||0,yaw:p.yaw||0,pitch:p.pitch||0,roll:0,suspHeave:0,suspVel:0,accelPitch:0,driftMix:0,speed:0,steer:0,vx:0,vz:0,vy:0,nitro:100,boost:false,padBoostTimer:0,padFovKick:0,padCooldown:0,boostPadHit:null,shieldTimer:0,hitFlash:0,slip:0,distance:0,impact:0,reverseHold:0,nitroLocked:false,wheelSpin:0,braking:false,contacts:[],contactCooldown:0,recovery:0,scrape:0,lastSeverity:0};if(!this.damage)this.damage=new Damage();if(!keepDamage)this.damage.reset();}tune(spec,level,tuning=null){this.spec=spec;this.level=clamp(level|0,0,3);if(tuning!==undefined)this.tuning=tuning;}
get mass(){const w=Number.isFinite(this.tuning?.weight)?this.tuning.weight:this.level;return Math.round((this.spec.mass||1200)*(1-w*0.045));}
get pr(){return calculatePR(this.spec.id,this.level,this.tuning);}
/* Public collision API. Rival/traffic gameplay wiring is PHASE 1; the response path is live and unit tested. */
collide(type,nx,nz,massRatio=1,rvx,rvz){const d=Math.hypot(nx,nz)||1;return contact(this,type,nx/d,nz/d,massRatio,rvx,rvz);}
collideWith(other,otherMass=1200,type=COLLISION.VEHICLE_VEHICLE){const s=this.s,dx=s.x-other.x,dz=s.z-other.z,d=Math.hypot(dx,dz)||1;return contact(this,type,dx/d,dz/d,otherMass/(this.mass+otherMass),s.vx-(other.vx||0),s.vz-(other.vz||0));}
step(input,dt,world){const s=this.s,before={...s},spec=this.spec;let throttle=clamp(input.throttle||0,0,1);const brake=clamp(input.brake||0,0,1),hand=!!input.handbrake;s.contacts.length=0;s.scrape=0;s.lastSeverity=0;s.contactCooldown=Math.max(0,s.contactCooldown-dt);s.recovery=Math.max(0,s.recovery-dt);if(this.damage.stateIndex>=4)throttle=0;const dz=this.damage.zones,engine=1-dz.ENGINE*.0045,body=1-dz.BODY*.0015,steering=1-dz.STEERING*.0035,suspension=1-dz.SUSPENSION*.003;const authority=s.recovery>0?.72:1;s.impact=Math.max(0,s.impact-dt*3);s.hitFlash=Math.max(0,(s.hitFlash||0)-dt*2.4);s.shieldTimer=Math.max(0,(s.shieldTimer||0)-dt);const rawSteer=clamp(input.steer||0,-1,1)*authority;const steerRate=Math.abs(rawSteer)<.05?16:13;s.steer+=(rawSteer-s.steer)*(1-Math.exp(-steerRate*steering*dt));s.padBoostTimer=Math.max(0,(s.padBoostTimer||0)-dt);s.padFovKick=Math.max(0,(s.padFovKick||0)-dt*0.72);s.padCooldown=Math.max(0,(s.padCooldown||0)-dt);s.boostPadHit=null;if(!input.nitro&&s.nitro>=20)s.nitroLocked=false;const manualBoost=!!input.nitro&&!s.nitroLocked&&s.nitro>0&&s.speed>4&&throttle>.1&&brake<.1;s.boost=manualBoost||s.padBoostTimer>0;s.nitro=clamp(s.nitro+(manualBoost?-29:9)*dt,0,100);if(s.nitro<=.001){s.nitroLocked=true;if(s.padBoostTimer<=0)s.boost=false;}s.braking=brake>.05||hand;const tEng=Number.isFinite(this.tuning?.engine)?this.tuning.engine:this.level,tTires=Number.isFinite(this.tuning?.tires)?this.tuning.tires:this.level,tBrakes=Number.isFinite(this.tuning?.brakes)?this.tuning.brakes:this.level,tSpoiler=Number.isFinite(this.tuning?.spoiler)?this.tuning.spoiler:this.level;const road=onRoad(s.x,s.z),padLift=s.padBoostTimer>0?mix(1.0,1.38,clamp(s.padBoostTimer/0.85,0,1)):1.0,boostMult=s.boost?Math.max(1.2+tEng*.015,padLift):1,max=spec.speed*(1+tEng*.025)*boostMult*(road?1:.52)*body;const massRatio=(spec.mass||1200)/this.mass,speedRatio=clamp(Math.abs(s.speed)/(spec.speed||48),0,1.35),torqueCurve=1.05-0.10*Math.min(1.2,speedRatio);let thrust=throttle*spec.accel*(1+tEng*.075)*torqueCurve*massRatio*engine*(s.padBoostTimer>0?1.82-dz.ENGINE*.003:s.boost?1.55-dz.ENGINE*.003:1);s.reverseHold=brake>.05&&s.speed<.1&&throttle<.1?s.reverseHold+dt:0;const brakePower=22+tBrakes*3.5;if(brake>.05)thrust=s.speed>.1?-brake*brakePower:s.reverseHold>.45?-brake*7:0;if(throttle>.05&&s.speed<-.1)thrust=throttle*brakePower;if(this.damage.stateIndex>=4&&s.speed<.1)thrust=0;
/* Smooth Forza-grade drift engagement, lateral tire scrub & spin-out prevention */
const wantDrift=hand&&Math.abs(s.speed)>6;
s.driftMix=clamp((s.driftMix||0)+((wantDrift?1:0)-(s.driftMix||0))*(1-Math.exp(-(wantDrift?9.5:3.6)*dt)),0,1);
const curSlip=s.speed>4?wrap(Math.atan2(s.vx,-s.vz)-s.yaw):0;
const sinSlip=Math.sin(curSlip),scrubDrag=sinSlip*sinSlip*(hand?2.2:1.35)*(throttle>.2?0.65:1.15);
const drag=(.62+s.speed*s.speed*.00155+(hand?1.65:0)+scrubDrag+(road?0:3.8)+dz.BODY*.008)*dt;if(thrust>0&&s.speed>max)thrust=0;thrust-=Math.min(Math.max(0,s.speed-max)*1.5,10);s.speed=clamp(s.speed+thrust*dt,-8,Math.max(s.speed,max));if(before.speed>0&&s.speed<0&&s.reverseHold<=.45)s.speed=0;if(before.speed<0&&s.speed>0&&throttle>.05)s.speed=0;s.speed=Math.sign(s.speed)*Math.max(0,Math.abs(s.speed)-drag);if(Math.abs(s.speed)<.04&&throttle===0&&s.reverseHold<.45)s.speed=0;
let turn=clamp(s.speed/2.65*Math.tan(s.steer*.54/(1+Math.abs(s.speed)*.032)),-spec.steering,spec.steering)*(1+s.driftMix*.24);
/* Self-aligning drift angle assist: holds controllable ~35-46 deg slides without violent 180 spin-outs (only active for forward drifts < 66 deg, never head-on wall bounces) */
if(s.speed>6&&Math.abs(curSlip)>0.16&&Math.abs(curSlip)<1.15){const slipSign=Math.sign(curSlip);const intoSpin=Math.sign(turn)===-slipSign;if(intoSpin&&Math.abs(curSlip)>0.56){const cap=clamp(1-(Math.abs(curSlip)-0.56)/0.42,0.18,1);turn*=cap;}else if(Math.abs(s.steer)<0.12&&!hand){turn+=slipSign*Math.min(Math.abs(curSlip)*1.1,0.65);}}
const isPro=!!(world&&world.isProCircuit);if(s.y<=groundAt(s.x,s.z,isPro,s.y)+.25)s.yaw=wrap(s.yaw+turn*dt);
const downforce=1+speedRatio*0.095*tSpoiler;
const baseGrip=spec.grip*1.26*(1+tTires*0.095)*downforce;
const driftGrip=(1.68+tTires*0.24)*(1+speedRatio*0.14);
const grip=mix(baseGrip,driftGrip,s.driftMix)*suspension,fx=Math.sin(s.yaw),fz=-Math.cos(s.yaw),t=1-Math.exp(-grip*dt);
/* Counter-steer power-slide stability & slight momentum retention */
if((hand||s.driftMix>.25)&&Math.abs(s.speed)>8&&Math.abs(curSlip)>0.22){const slipSign=Math.sign(curSlip);if(Math.abs(s.steer)>0.15&&Math.sign(s.steer)===slipSign){s.speed*=(1+0.028*dt);}}
if(before.speed*s.speed<0||Math.abs(before.speed)<.01){s.vx=fx*s.speed;s.vz=fz*s.speed;}s.vx=mix(s.vx,fx*s.speed,t);s.vz=mix(s.vz,fz*s.speed,t);const v=Math.hypot(s.vx,s.vz);if(v>.001){s.vx=s.vx/v*Math.abs(s.speed);s.vz=s.vz/v*Math.abs(s.speed);}s.x+=s.vx*dt;s.z+=s.vz*dt;
/* FAZ 1: Bina ve yol kenarı cisim çarpışması — O(1) spatial hash ile 0 geçiş! */
for(const b of world.buildings){if(s.y>b.h+0.2)continue;if(Math.abs(s.x-b.x)<b.w/2+1.2&&Math.abs(s.z-b.z)<b.d/2+1.2&&s.y<b.h){const dx=b.w/2+1.2-Math.abs(s.x-b.x),dz=b.d/2+1.2-Math.abs(s.z-b.z);let nx=0,nz=0;if(dx<dz){nx=s.x>=b.x?1:-1;s.x=b.x+nx*(b.w/2+1.21);}else{nz=s.z>=b.z?1:-1;s.z=b.z+nz*(b.d/2+1.21);}contact(this,COLLISION.VEHICLE_STATIC,nx,nz,1);}}
const propList=world.propGrid?world.propGrid[clamp(Math.floor((s.x+240)/40),0,11)*12+clamp(Math.floor((s.z+240)/40),0,11)]:world.props;
if(propList&&propList.length){for(let pi=0;pi<propList.length;pi++){const b=propList[pi];if(s.y>b.h+0.2)continue;const hw=b.w*0.5+1.08,hd=b.d*0.5+1.08;const ax=Math.abs(s.x-b.x),az=Math.abs(s.z-b.z);if(ax<hw&&az<hd){const dx=hw-ax,dz=hd-az;let nx=0,nz=0;if(dx<dz){nx=s.x>=b.x?1:-1;s.x=b.x+nx*(hw+0.02);}else{nz=s.z>=b.z?1:-1;s.z=b.z+nz*(hd+0.02);}contact(this,COLLISION.VEHICLE_STATIC,nx,nz,1);}}}
if(world&&world.isProCircuit){clampToTrack(this);}
const boostPads=(world&&world.isProCircuit)?PRO_BOOST_PADS:(world&&world.useBoostPads!==false?CITY_BOOST_PADS:null);
if(boostPads&&s.padCooldown<=0&&s.speed>5){for(let pi=0;pi<boostPads.length;pi++){const bp=boostPads[pi];if(Math.abs((s.y||0)-bp.y)>2.5)continue;const dx=s.x-bp.x,dz=s.z-bp.z;if(dx*dx+dz*dz<=36.0){const cs=Math.cos(-bp.yaw),sn=Math.sin(-bp.yaw);const lx=dx*cs+dz*sn,lz=-dx*sn+dz*cs;if(Math.abs(lx)<=3.35&&Math.abs(lz)<=5.8){s.nitro=clamp(s.nitro+36,0,100);s.nitroLocked=false;s.padBoostTimer=Math.max(s.padBoostTimer||0,1.55);s.padFovKick=1.0;s.padCooldown=1.15;s.boost=true;s.boostPadHit=bp.id;const cap=spec.speed*(1+tEng*.025)*1.38;if(s.speed<cap){s.speed=Math.min(cap,Math.max(s.speed+14.0,spec.speed*1.04));const vm=Math.hypot(s.vx,s.vz);if(vm>.01){s.vx=s.vx/vm*s.speed;s.vz=s.vz/vm*s.speed;}else{s.vx=fx*s.speed;s.vz=fz*s.speed;}}break;}}}}let minX=-207.7,maxX=211,minZ=-211,maxZ=211;if(world&&world.isProCircuit){minX=-125;maxX=110;minZ=-75;maxZ=205;}const cx=clamp(s.x,minX,maxX),cz=clamp(s.z,minZ,maxZ);if(cx!==s.x||cz!==s.z){const nx=cx!==s.x?(s.x>cx?-1:1):0,nz=cz!==s.z?(s.z>cz?-1:1):0;s.x=cx;s.z=cz;const vn=s.vx*nx+s.vz*nz;if(vn>0){s.vx-=nx*vn*1.4;s.vz-=nz*vn*1.4;}contact(this,COLLISION.VEHICLE_WORLD,nx,nz,1);}const oldGround=groundAt(before.x,before.z,isPro,before.y),ground=groundAt(s.x,s.z,isPro,s.y),dGround=ground-oldGround;const wasAir=before.y>oldGround+.28;if(before.y<=oldGround+.25&&dGround>=-1.2){s.y=ground;s.vy=clamp(dGround/dt,-14,14);}else{s.vy-=22*dt;s.y+=s.vy*dt;if(s.y<=ground){if(wasAir)s.suspVel=clamp((s.suspVel||0)+s.vy*0.32,-3.2,0);s.y=ground;s.vy=0;}}const wheelbase=2.4;const frontX=s.x+fx*(wheelbase*0.5),frontZ=s.z+fz*(wheelbase*0.5);const rearX=s.x-fx*(wheelbase*0.5),rearZ=s.z-fz*(wheelbase*0.5);const frontY=groundAt(frontX,frontZ,isPro,s.y),rearY=groundAt(rearX,rearZ,isPro,s.y);const groundPitch=clamp(Math.atan2(frontY-rearY,wheelbase),-0.55,0.55);const vyPitch=clamp(Math.atan2(s.vy,Math.max(6,Math.abs(s.speed))),-0.45,0.45);
/* Realistic 4-wheel spring-damper suspension: accel squat, brake nose-dive, landing compression & rebound */
const longAccel=clamp((s.speed-before.speed)/Math.max(dt,0.001),-28,28);
const targetAccelPitch=(s.y<=ground+0.25)?clamp(longAccel*0.0019,-0.056,0.044):0;
s.accelPitch=(s.accelPitch||0)+(targetAccelPitch-(s.accelPitch||0))*(1-Math.exp(-11*dt));
const suspForce=-74*(s.suspHeave||0)-13.5*(s.suspVel||0);
s.suspVel=(s.suspVel||0)+suspForce*dt;
const roadMicro=(s.y<=ground+0.22&&Math.abs(s.speed)>8)?Math.sin(s.distance*0.42)*0.0045*speedRatio:0;
s.suspHeave=clamp((s.suspHeave||0)+s.suspVel*dt+roadMicro*dt,-0.13,0.11);
const targetPitch=clamp(((s.y<=ground+0.25)?groundPitch:vyPitch)+s.accelPitch,-0.55,0.55);s.pitch=(s.pitch||0)+(targetPitch-(s.pitch||0))*(1-Math.exp(-15*dt));
/* Realistic lateral G-force body roll (driven by true cornering yaw rate & speed) */
const latG=clamp(s.speed*turn*0.036,-3.2,3.2);
const targetRoll=clamp(-latG*0.028*(1+s.driftMix*0.32),-0.105,0.105);s.roll=(s.roll||0)+(targetRoll-(s.roll||0))*(1-Math.exp(-12*dt));
s.slip=s.speed>2?wrap(Math.atan2(s.vx,-s.vz)-s.yaw):0;s.distance+=Math.hypot(s.x-before.x,s.z-before.z);s.wheelSpin=wrap(s.wheelSpin+s.speed*dt/(spec.shape===2?.445:.41));return before;}}
/* Symmetric oriented-box contact. SAT normal points from B to A. No per-step arrays.
 * Dynamic push conserves pair momentum; restitution <1 cannot inject kinetic energy.
 * Existing static response bands stay unchanged. */
function resolvePair(a,b,type=COLLISION.VEHICLE_VEHICLE){
 if(a===b||!a?.s||!b?.s)return false;
 const x=a.s,y=b.s,dx=x.x-y.x,dz=x.z-y.z;if(Math.abs(dx)>6||Math.abs(dz)>6||Math.abs(x.y-y.y)>1.5)return false;
 const ac=Math.cos(x.yaw),as=Math.sin(x.yaw),bc=Math.cos(y.yaw),bs=Math.sin(y.yaw);
 const al=a.spec.shape===1?2.48:a.spec.shape===2?2.04:2.23,bl=b.spec.shape===1?2.48:b.spec.shape===2?2.04:2.23,aw=1.05,bw=1.05;
 let depth=Infinity,nx=0,nz=0;
 for(let k=0;k<4;k++){
  const ux=k===0?ac:k===1?as:k===2?bc:bs,uz=k===0?as:k===1?-ac:k===2?bs:-bc;
  const ra=aw*Math.abs(ux*ac+uz*as)+al*Math.abs(ux*as-uz*ac),rb=bw*Math.abs(ux*bc+uz*bs)+bl*Math.abs(ux*bs-uz*bc),d=dx*ux+dz*uz,overlap=ra+rb-Math.abs(d);
  if(overlap<=0)return false;if(overlap<depth){depth=overlap;const sign=d<0?-1:1;nx=ux*sign;nz=uz*sign;}
 }
 const ma=a.mass,mb=b.mass,invA=1/ma,invB=1/mb,inv=invA+invB,ax=x.vx,az=x.vz,bx=y.vx,bz=y.vz,rvx=ax-bx,rvz=az-bz,approach=-(rvx*nx+rvz*nz);
 // Position correction is mass-weighted, capped, and does not create velocity.
 const correction=Math.min(.4,Math.max(0,depth-.015)*.8);x.x+=nx*correction*invA/inv;x.z+=nz*correction*invA/inv;y.x-=nx*correction*invB/inv;y.z-=nz*correction*invB/inv;
 if(!(approach>0)||!Number.isFinite(approach))return true;
 const ea=contact(a,type,nx,nz,mb/(ma+mb),rvx,rvz),eb=contact(b,type,-nx,-nz,ma/(ma+mb),-rvx,-rvz);
 const impulse=approach*1.08/inv;
 x.vx=ax+nx*impulse*invA;x.vz=az+nz*impulse*invA;y.vx=bx-nx*impulse*invB;y.vz=bz-nz*impulse*invB;
 const amag=Math.hypot(x.vx,x.vz),bmag=Math.hypot(y.vx,y.vz);x.speed=(x.vx*Math.sin(x.yaw)-x.vz*Math.cos(x.yaw)<0?-1:1)*amag;y.speed=(y.vx*Math.sin(y.yaw)-y.vz*Math.cos(y.yaw)<0?-1:1)*bmag;
 if(ea){ea.speedAfter=amag;ea.retention=ea.speedBefore>0?amag/ea.speedBefore:0;}if(eb){eb.speedAfter=bmag;eb.retention=eb.speedBefore>0?bmag/eb.speedBefore:0;}
 return true;
}
class Race{constructor(mode='free',laps=3,tier=1,customGates=null,chapterIndex=0,isBoss=false){if(!MODES[mode])throw Error('Unknown mode');const configuredLaps=(arguments.length<2&&MODES[mode]?.laps!==undefined)?MODES[mode].laps:laps;let finalLaps=1;if(mode==='circuit')finalLaps=clamp(configuredLaps|0,2,4);else if(mode==='pro_circuit')finalLaps=clamp(configuredLaps|0,1,6);else if(mode==='elimination'||mode==='drift')finalLaps=clamp(configuredLaps|0,1,10);else finalLaps=1;const gateSet=(customGates&&customGates.length>0)?customGates:(mode==='sprint'?SPRINT:CIRCUIT);Object.assign(this,{mode,gates:gateSet,laps:finalLaps,tier:clamp(tier|0,1,3),index:0,completedLaps:0,elapsed:0,remaining:35,countdown:mode==='free'?0:3,status:mode==='free'?'running':'countdown',valid:true,rewarded:false,forfeit:false,respawns:0,lastSafe:{...START},events:[],traps:[],totalTrapSpeed:0,radarReadouts:[],elimTimer:30.0,elimCount:0,aliveCars:4,leadDistance:0,outrunTarget:150,rivalCar:null,chapterIndex:chapterIndex||0,isBoss:!!isBoss});}get target(){return this.mode==='free'||this.status==='finished'||this.status==='failed'?null:this.gates[this.index];}forfeitRace(){if(this.status!=='running')return false;this.status='failed';this.forfeit=true;this.events.push('fail');return true;}advance(dt,prev,curr,rivals=null){this.events=[];if(this.status==='countdown'){this.countdown=Math.max(0,this.countdown-dt);if(this.countdown<1e-8){this.status='running';this.events.push('go');}return this.events;}if(this.status!=='running')return this.events;const pt=this.elapsed,pr=this.remaining;this.elapsed+=dt;if(this.mode==='free')return this.events;if(this.mode==='sprint')this.remaining-=dt;if(this.mode==='elimination'){this.elimTimer-=dt;if(this.elimTimer<=0){const effRivals=rivals||this.rivals||null;let playerPos=1;if(effRivals){if(typeof effRivals.position==='function'){playerPos=effRivals.position(this,curr);}else if(Array.isArray(effRivals.bots)){const score=(r,p)=>{const gl=r.gates?.length||1;const cnt=Math.min(r.laps*gl,(r.completedLaps||0)*gl+(r.index||0));const g=r.target;return cnt*1000-(g?Math.hypot(g.x-p.x,g.z-p.z):0);};const active=effRivals.bots.filter(b=>!b.eliminated&&b.race?.status!=='failed');const myScore=score(this,curr);playerPos=1+active.filter(b=>score(b.race,b.state||b.s||b)>myScore).length;}}this.position=playerPos;if(effRivals&&playerPos>=this.aliveCars){this.status='failed';this.events.push('eliminated');this.events.push('fail');return this.events;}else{if(effRivals&&Array.isArray(effRivals.bots)){const score=(r,p)=>{const gl=r.gates?.length||1;const cnt=Math.min(r.laps*gl,(r.completedLaps||0)*gl+(r.index||0));const g=r.target;return cnt*1000-(g?Math.hypot(g.x-p.x,g.z-p.z):0);};const active=effRivals.bots.filter(b=>!b.eliminated&&b.race?.status!=='failed');if(active.length>0){active.sort((a,b)=>score(a.race,a.state||a.s||a)-score(b.race,b.state||b.s||b));const eliminatedBot=active[0];eliminatedBot.eliminated=true;if(eliminatedBot.race)eliminatedBot.race.status='failed';}}this.aliveCars=Math.max(1,this.aliveCars-1);this.elimCount++;this.elimTimer=30.0;this.events.push('elimination');if(this.aliveCars<=1){if(playerPos===1){this.status='finished';this.events.push('finish');return this.events;}}}}}if(this.mode==='outrun'){const effRivals=rivals||this.rivals||null;const rival=this.rivalCar||effRivals?.bots?.[0]||(Array.isArray(effRivals)?effRivals[0]:effRivals);if(rival){this.rivalCar=rival;const rivalState=rival.state||rival.s||rival.vehicle?.s||rival;if(rivalState&&typeof rivalState.z==='number'){const dx=curr.x-rivalState.x;const dz=curr.z-rivalState.z;const yaw=curr.yaw||0;const fx=Math.sin(yaw),fz=-Math.cos(yaw);const projLead=dx*fx+dz*fz;const zLead=rivalState.z-curr.z;const lead=(curr.yaw!==undefined&&Math.abs(curr.yaw)>0.01)?projLead:(Math.abs(zLead)>=Math.abs(projLead)?zLead:projLead);this.leadDistance=lead;if(lead>=this.outrunTarget||zLead>=this.outrunTarget){this.status='finished';this.events.push('finish');return this.events;}else if(lead<=-this.outrunTarget||zLead<=-this.outrunTarget){this.status='failed';this.events.push('fail');return this.events;}}}}const g=this.target,t=crossing(prev,curr,g);if(t!==null&&(this.mode!=='sprint'||dt*t<=pr+1e-8)){this.lastSafe={x:g.x-g.nx*5,z:g.z-g.nz*5,yaw:Math.atan2(g.nx,-g.nz)};this.index++;this.events.push('checkpoint');if(this.mode==='sprint')this.remaining+=7;if(this.mode==='speedtrap'){const speedKmh=Math.abs(curr.speed||0)*3.6;this.traps.push(speedKmh);this.radarReadouts.push(speedKmh);this.totalTrapSpeed+=speedKmh;this.events.push('radar');}if(this.index===this.gates.length){this.completedLaps++;if(this.completedLaps>=this.laps){this.status='finished';this.elapsed=pt+dt*t;this.events.push('finish');}else{this.index=0;this.events.push('lap');}}}if(this.mode==='sprint'&&this.status==='running'&&this.remaining<=0){this.remaining=0;this.status='failed';this.events.push('fail');}return this.events;}respawn(){if(this.status!=='running')return false;this.respawns++;if(this.mode==='sprint'){this.remaining=Math.max(0,this.remaining-3);if(this.remaining===0)this.status='failed';}if(['circuit','elimination','speedtrap','outrun','drift'].includes(this.mode))this.elapsed+=3;if(this.mode==='trial'){this.valid=false;this.elapsed+=3;}return true;}}
class Heat{constructor(){this.reset();}reset(){this.points=0;this.level=0;this.multiplier=1.0;this.pursuit=false;this.bustMeter=0;this.busted=false;this.infractions=[];}addInfraction(type,amount=15){this.points=clamp(this.points+amount,0,600);this.recompute();this.infractions.push({type,amount,time:Date.now()});if(this.infractions.length>20)this.infractions.shift();}recompute(){const thresholds=[0,50,120,220,350,500];const mults=[1.0,1.2,1.5,2.0,2.5,3.5];let lvl=0;for(let i=1;i<thresholds.length;i++){if(this.points>=thresholds[i])lvl=i;}this.level=lvl;this.multiplier=mults[lvl];this.pursuit=lvl>=1;}step(dt,playerSpeed=0,damageStateIndex=0,nearPolice=false){if(playerSpeed>35){this.points=clamp(this.points+dt*4.5,0,600);this.recompute();}if(this.pursuit){if(damageStateIndex>=4||(nearPolice&&playerSpeed<3.0)){this.bustMeter=clamp(this.bustMeter+dt*0.45,0,1);if(this.bustMeter>=1.0){this.busted=true;}}else{this.bustMeter=Math.max(0,this.bustMeter-dt*0.20);}}}}
/* ARCH-03 — versioned save schema with forward migration (§22). v1 saves are upgraded, never dropped. */
const SAVE_VERSION=3,SAVE_KEY='kiyi-save-v1',BACKUP_KEY='kiyi-save-backup',TUNING_PARTS=['engine','tires','weight','brakes','spoiler','bumper','wheels'];
const DRIVER_TITLES=[
  {minLevel:50,title:'Sokak Kralı'},
  {minLevel:30,title:'Touge Efsanesi'},
  {minLevel:20,title:'Asfalt Hakimi'},
  {minLevel:10,title:'Viraj Ustası'},
  {minLevel:5,title:'Geceyarısı Yarışçısı'},
  {minLevel:1,title:'Sokak Çaylağı'}
];
function getDriverLevel(rep){
  const safeRep=Math.max(0,Number.isFinite(rep)?Math.floor(rep):0);
  const level=1+Math.min(49,Math.floor(Math.sqrt(safeRep/25)));
  const matched=DRIVER_TITLES.find(t=>level>=t.minLevel);
  const title=matched?matched.title:'Sokak Çaylağı';
  const baseRep=25*Math.pow(level-1,2);
  const nextRep=level<50?25*Math.pow(level,2):baseRep;
  const currentXp=level<50?(safeRep-baseRep):Math.max(0,safeRep-baseRep);
  const nextXp=level<50?(nextRep-baseRep):0;
  const progressPct=nextXp>0?Math.min(100,Math.max(0,Math.round((currentXp/nextXp)*100))):100;
  return{level,title,currentXp,nextXp,progressPct};
}
const PART_PR_WEIGHTS={engine:.30,tires:.20,weight:.18,brakes:.12,spoiler:.10,bumper:.05,wheels:.05};
const CAR_PR_DELTAS={kivilcim:155,akim:170,yanki:185};
function calculatePR(carId,upgrades=0,tuning=null){
  const spec=(typeof carId==='object'&&carId)?carId:(CARS.find(c=>c.id===carId)||CARS[0]);
  const basePR=Math.round(0.6763*(spec.speed*spec.accel)+19.526*(spec.grip*spec.steering)-223.07);
  let partRatio=0;
  for(const part of TUNING_PARTS){
    const lvl=clamp((tuning&&Number.isFinite(tuning[part]))?tuning[part]:(Number.isFinite(upgrades)?upgrades:0),0,3);
    partRatio+=(lvl/3)*(PART_PR_WEIGHTS[part]||(1/TUNING_PARTS.length));
  }
  const maxBonus=CAR_PR_DELTAS[spec.id]!==undefined?CAR_PR_DELTAS[spec.id]:(155+(basePR-285)*(30/180));
  return Math.round(basePR+maxBonus*partRatio);
}
function evaluateRaceStars(race,vehicleDamage,options={}){
  const isFinished=race?.status==='finished'||race?.mode==='free';
  const isRivalMode=['circuit','elimination','pro_circuit'].includes(race?.mode)||(race?.mode==='outrun'&&Number.isFinite(race?.position));
  let star1=isFinished;
  if(star1&&isRivalMode&&Number.isFinite(race?.position)){
    star1=race.mode==='pro_circuit'?(race.position>=1&&race.position<=2):(race.position>=1&&race.position<=3);
  }
  let star2=false;
  const mode=race?.mode||'sprint';
  if(mode==='circuit'||mode==='pro_circuit'){
    star2=isFinished&&race?.position===1;
  }else if(mode==='sprint'){
    star2=isFinished&&((race?.remaining??0)>=5);
  }else if(mode==='drift'){
    const driftScore=options.driftScore||options.driftPoints||race?.driftScore||race?.driftPoints||0;
    const targetDrift=options.targetDrift||race?.targetDrift||20000;
    star2=isFinished&&(driftScore>=targetDrift);
  }else if(mode==='speedtrap'){
    const totalSpeed=race?.totalTrapSpeed||options.totalSpeed||0;
    star2=isFinished&&(totalSpeed>=450);
  }else if(mode==='elimination'){
    star2=isFinished&&race?.position===1;
  }else if(mode==='outrun'){
    const lead=Number.isFinite(race?.leadDistance)?race.leadDistance:0;
    const target=Number.isFinite(race?.outrunTarget)?race.outrunTarget:150;
    star2=isFinished&&(lead>=target);
  }else if(mode==='free'){
    const badgeCount=Array.isArray(options.badges)?options.badges.length
      :(Array.isArray(race?.badges)?race.badges.length
      :(Number.isFinite(options.badgesCount)?options.badgesCount
      :(Number.isFinite(options.badges)?options.badges
      :(Number.isFinite(options.collectedBadges)?options.collectedBadges
      :(Number.isFinite(options.badgesCollected)?options.badgesCollected
      :(Array.isArray(options.progress?.data?.badges)?options.progress.data.badges.length:0))))));
    star2=badgeCount>=4;
  }else{
    star2=isFinished&&(race?.valid!==false);
  }
  const damageObj=vehicleDamage!==undefined?vehicleDamage:(options.damage||options.vehicleDamage||null);
  let totalDamage=0;
  if(typeof damageObj==='number'){
    totalDamage=damageObj;
  }else if(damageObj&&typeof damageObj==='object'){
    if(Number.isFinite(damageObj.total))totalDamage=damageObj.total;
    else if(damageObj.damage&&Number.isFinite(damageObj.damage.total))totalDamage=damageObj.damage.total;
    else if(Number.isFinite(damageObj.condition))totalDamage=100-damageObj.condition;
  }else if(Number.isFinite(options.damage)){
    totalDamage=options.damage;
  }else if(Number.isFinite(options.condition)){
    totalDamage=100-options.condition;
  }
  const star3=isFinished&&(totalDamage<=25);
  const count=(star1?1:0)+(star2?1:0)+(star3?1:0);
  const star2Reason=(function(m,pass){
    switch(m){
      case 'circuit':
      case 'pro_circuit':return pass?'1. sırada zafer kazanıldı':'Yarışı 1. sırada kazan';
      case 'sprint':return pass?'5s+ süre avantajıyla bitirildi':'En az 5s süre avantajı sağla';
      case 'drift':return pass?'Hedef drift puanına ulaşıldı':'Hedef drift puanına ulaş';
      case 'speedtrap':return pass?'450+ km/h toplam radar hızına ulaşıldı':'Toplam 450 km/h radar hızını geç';
      case 'elimination':return pass?'Yarış lideri olarak hayatta kalındı':'Yarışı 1. sırada tamamla';
      case 'outrun':return pass?'Rakibe 150m+ fark atıldı':'Rakibe 150m fark atarak nakavt et';
      case 'free':return pass?'En az 4 rozet toplandı':'En az 4 rozet topla';
      default:return pass?'Performans hedefi başarıldı':'Performans hedefini tamamla';
    }
  })(mode,star2);
  const reasons=[
    star1?'Yarış başarıyla tamamlandı':(mode==='pro_circuit'?'İlk 2 içinde bitir':isRivalMode?'Yarışı podyumda bitir':'Yarışı tamamla'),
    star2Reason,
    star3?'Araç hasarı %25 altında korundu':'Yarışı %25 veya daha az hasarla bitir'
  ];
  return{star1:!!star1,star2:!!star2,star3:!!star3,count,reasons};
}
function defaults(){return{version:SAVE_VERSION,coins:0,owned:['kivilcim'],selected:'kivilcim',paint:0,upgrades:{kivilcim:0,akim:0,yanki:0},tuning:{kivilcim:{engine:0,tires:0,weight:0,brakes:0,spoiler:0,bumper:0,wheels:0},akim:{engine:0,tires:0,weight:0,brakes:0,spoiler:0,bumper:0,wheels:0},yanki:{engine:0,tires:0,weight:0,brakes:0,spoiler:0,bumper:0,wheels:0}},badges:[],graffiti:[],neonColor:null,records:{},wins:0,sound:true,quality:'auto',claims:[],career:{podiums:0,cleanTrials:0,maxHeat:0,policeEscapes:0,beatenBosses:[],activeChapter:0,stars:{},driverLevel:1,driverXp:0,daily:null},settings:{reducedVfx:false,shake:1,haptics:true,autoGas:false,gyro:false},repairs:0,fleetVersion:1,fleet:{},currency:{credits:0,rep:0},progression:{rep:0,tier:1,heat:0,highestTier:1},garage:{tier:1,unlockedUpgrades:1}};}
function migrate(raw){if(!raw||typeof raw!=='object'||!Number.isFinite(raw.version))return null;if(raw.version>SAVE_VERSION)return null;let out=raw;if(out.version===1)out={...out,version:2,settings:{reducedVfx:false,shake:1,haptics:true},repairs:0};if(out.version===2)out={...out,version:3,fleetVersion:1,fleet:out.fleet||{}};if(out.version===3){const car=out.career||{};out={...out,career:{podiums:0,cleanTrials:0,maxHeat:0,policeEscapes:0,beatenBosses:[],activeChapter:0,stars:{},driverLevel:1,driverXp:0,daily:null,...car,stars:car.stars||{},driverLevel:car.driverLevel||1,driverXp:car.driverXp||0,daily:car.daily||null}};}return out.version===SAVE_VERSION?out:null;}
function sanitize(input){const d=defaults(),raw=migrate(input);if(!raw)return d;const ids=CARS.map(c=>c.id);d.coins=Number.isFinite(raw.coins)?clamp(Math.floor(raw.coins),0,1e6):0;d.owned=[...new Set(['kivilcim',...(Array.isArray(raw.owned)?raw.owned.filter(id=>ids.includes(id)):[])])];d.selected=d.owned.includes(raw.selected)?raw.selected:'kivilcim';d.paint=clamp(Number.isFinite(raw.paint)?Math.floor(raw.paint):0,0,3);for(const id of ids)d.upgrades[id]=clamp(Number.isFinite(raw.upgrades?.[id])?Math.floor(raw.upgrades[id]):0,0,3);d.tuning={};for(const id of ids){d.tuning[id]={};const base=d.upgrades[id]||0,rawT=raw.tuning?.[id]||{};for(const p of TUNING_PARTS)d.tuning[id][p]=clamp(Number.isFinite(rawT[p])?Math.floor(rawT[p]):base,0,3);}d.badges=[...new Set(Array.isArray(raw.badges)?raw.badges.filter(id=>PICKUPS.some(p=>p.id===id)||BOSS_BADGES.includes(id)):[])];d.graffiti=[...new Set(Array.isArray(raw.graffiti)?raw.graffiti.filter(id=>GRAFFITI.some(g=>g.id===id)):[])];d.neonColor=(typeof raw.neonColor==='string'&&/^#[0-9a-fA-F]{6}$/.test(raw.neonColor)&&raw.neonColor.toLowerCase()!=='#00f0ff')?raw.neonColor:null;d.wins=Number.isFinite(raw.wins)?clamp(Math.floor(raw.wins),0,1e5):0;d.sound=raw.sound!==false;d.quality=['low','high','auto'].includes(raw.quality)?raw.quality:'auto';d.claims=[...new Set(Array.isArray(raw.claims)?raw.claims.filter(x=>['first-finish','explorer','podium','clean-trial'].includes(x)):[])];for(const k of['podiums','cleanTrials','maxHeat','policeEscapes'])d.career[k]=Number.isFinite(raw.career?.[k])?clamp(Math.floor(raw.career[k]),0,100000):0;d.career.beatenBosses=Array.isArray(raw.career?.beatenBosses)?[...new Set(raw.career.beatenBosses.filter(b=>typeof b==='string'))]:[];d.career.activeChapter=clamp(Number.isFinite(raw.career?.activeChapter)?Math.floor(raw.career.activeChapter):0,0,3);d.career.stars=(raw.career?.stars&&typeof raw.career.stars==='object'&&!Array.isArray(raw.career.stars))?{...raw.career.stars}:{};for(const[k,v]of Object.entries(d.career.stars)){if(Number.isFinite(v))d.career.stars[k]=clamp(Math.floor(v),0,3);else delete d.career.stars[k];}const dl=getDriverLevel(Number.isFinite(raw.currency?.rep)?raw.currency.rep:Number.isFinite(raw.progression?.rep)?raw.progression.rep:0);d.career.driverLevel=Number.isFinite(raw.career?.driverLevel)?clamp(Math.floor(raw.career.driverLevel),1,50):dl.level;d.career.driverXp=Number.isFinite(raw.career?.driverXp)?clamp(Math.floor(raw.career.driverXp),0,1e9):dl.currentXp;d.career.daily=(raw.career?.daily&&typeof raw.career.daily==='object')?raw.career.daily:null;d.settings={reducedVfx:raw.settings?.reducedVfx===true,shake:clamp(Number.isFinite(raw.settings?.shake)?raw.settings.shake:1,0,1),haptics:raw.settings?.haptics!==false,autoGas:raw.settings?.autoGas===true,gyro:raw.settings?.gyro===true};d.repairs=Number.isFinite(raw.repairs)?clamp(Math.floor(raw.repairs),0,1e5):0;for(const id of ids){if(raw.fleet?.[id])d.fleet[id]=new Damage().load(raw.fleet[id]).snapshot();}const rep=Number.isFinite(raw.currency?.rep)?clamp(Math.floor(raw.currency.rep),0,1e6):Number.isFinite(raw.progression?.rep)?clamp(Math.floor(raw.progression.rep),0,1e6):0;const credits=Number.isFinite(raw.coins)?clamp(Math.floor(raw.coins),0,1e6):Number.isFinite(raw.currency?.credits)?clamp(Math.floor(raw.currency.credits),0,1e6):0;d.coins=credits;d.currency={credits:d.coins,rep};const calcTier=rep>=1200?3:rep>=400?2:1;const tier=clamp(Number.isFinite(raw.progression?.tier)?Math.floor(raw.progression.tier):calcTier,1,3);const highestTier=clamp(Number.isFinite(raw.progression?.highestTier)?Math.floor(raw.progression.highestTier):Math.max(tier,calcTier),1,3);d.progression={rep,tier,heat:0,highestTier};d.garage={tier:clamp(Number.isFinite(raw.garage?.tier)?Math.floor(raw.garage.tier):tier,1,3),unlockedUpgrades:clamp(Number.isFinite(raw.garage?.unlockedUpgrades)?Math.floor(raw.garage.unlockedUpgrades):tier,1,3)};if(raw.records&&typeof raw.records==='object')for(const[key,r]of Object.entries(raw.records).slice(0,12)){if(!/^arcade-3\|harbor-1\|(?:kivilcim|akim|yanki)\|[0-3]$/.test(key)||!r||!Number.isFinite(r.time)||r.time<=0||r.time>3600||!Array.isArray(r.frames)||r.frames.length<2||r.frames.length>3000)continue;let last=-1;const ok=r.frames.every(f=>Array.isArray(f)&&f.length===5&&f.every(Number.isFinite)&&f[0]>=last&&(last=f[0])>=0&&Math.abs(f[1])<=300&&Math.abs(f[2])<=300&&f[3]>=0&&f[3]<100&&Math.abs(f[4])<=Math.PI+.01);if(ok&&r.frames[0][0]===0&&Math.abs(last-r.time)<=.3)d.records[key]={time:r.time,frames:r.frames};}return d;}
class Progress{constructor(storage=null){this.storage=storage;this.persisted=!!storage;this.loadError=false;this.recovered=false;this.migratedFrom=0;this.writeBlocked=false;this.preservedInvalid=false;
const read=key=>{const text=storage?.getItem(key);if(!text)return null;const raw=JSON.parse(text);if(Number.isFinite(raw?.version)&&raw.version>SAVE_VERSION){this.writeBlocked=true;throw Error('Newer save');}if(!migrate(raw)||!Array.isArray(raw.owned)||!Number.isFinite(raw.coins))throw Error('Invalid save');return raw;};
let raw=null;try{raw=read(SAVE_KEY);}catch{this.loadError=true;try{raw=read(BACKUP_KEY);if(raw)this.recovered=true;}catch{raw=null;}}if(raw&&raw.version<SAVE_VERSION)this.migratedFrom=raw.version;this.data=sanitize(raw);if(this.writeBlocked)this.persisted=false;if(raw&&this.migratedFrom&&!this.writeBlocked)this.save();}
get activeChapter(){return this.data.career?.activeChapter||0;}
set activeChapter(v){if(!this.data.career)this.data.career={podiums:0,cleanTrials:0,maxHeat:0,policeEscapes:0,beatenBosses:[],activeChapter:0};this.data.career.activeChapter=clamp(Number.isFinite(v)?Math.floor(v):0,0,3);this.save();}
get beatenBosses(){return this.data.career?.beatenBosses||[];}
isBossBeaten(bossOrChapter){const b=this.data.career?.beatenBosses||[];if(typeof bossOrChapter==='number'){const ch=CHAPTERS[bossOrChapter];return ch?(b.includes(ch.id)||b.includes(ch.boss)):false;}return b.includes(bossOrChapter);}
defeatBoss(chapterIdxOrId){let ch=typeof chapterIdxOrId==='number'?CHAPTERS[chapterIdxOrId]:CHAPTERS.find(c=>c.id===chapterIdxOrId||c.boss===chapterIdxOrId);if(!ch)return null;if(!this.data.career)this.data.career={podiums:0,cleanTrials:0,maxHeat:0,policeEscapes:0,beatenBosses:[],activeChapter:0};if(!Array.isArray(this.data.career.beatenBosses))this.data.career.beatenBosses=[];const bossKey=ch.id;const alreadyBeaten=this.data.career.beatenBosses.includes(bossKey)||this.data.career.beatenBosses.includes(ch.boss);const badgeId=ch.bossBadge||('boss_'+ch.id);let bonusCredits=0,bonusRep=0,isFirstBeat=false;if(!alreadyBeaten){isFirstBeat=true;this.data.career.beatenBosses.push(bossKey);if(ch.boss&&!this.data.career.beatenBosses.includes(ch.boss)){this.data.career.beatenBosses.push(ch.boss);}bonusCredits=ch.bossReward||(ch.reward*2);bonusRep=ch.bossRep||300;this.data.coins=clamp(this.data.coins+bonusCredits,0,1e6);this.rep=clamp(this.rep+bonusRep,0,1e6);if(!this.data.badges.includes(badgeId)){this.data.badges.push(badgeId);}this.syncCurrency();this.save();}return{isFirstBeat,bonusCredits,bonusRep,badgeId,boss:ch.boss,title:ch.title};}
get coins(){return this.data.coins;}
set coins(v){this.data.coins=clamp(Number.isFinite(v)?Math.floor(v):0,0,1e9);if(this.data.currency)this.data.currency.credits=this.data.coins;}
get rep(){return this.data.currency?.rep||0;}
set rep(v){const n=clamp(Number.isFinite(v)?Math.floor(v):0,0,1e6);if(this.data.currency)this.data.currency.rep=n;if(this.data.progression){this.data.progression.rep=n;const t=n>=1200?3:n>=400?2:1;this.data.progression.tier=t;this.data.progression.highestTier=Math.max(this.data.progression.highestTier||1,t);if(this.data.garage)this.data.garage.tier=t;}if(this.data.career){const dl=getDriverLevel(n);this.data.career.driverLevel=dl.level;this.data.career.driverXp=dl.currentXp;}}
get tier(){return this.data.progression?.tier||1;}
syncCurrency(){if(this.data.currency){this.data.currency.credits=this.data.coins;this.data.currency.rep=this.rep;}if(this.data.progression){this.data.progression.rep=this.rep;this.data.progression.tier=this.tier;}if(this.data.career){const dl=getDriverLevel(this.rep);this.data.career.driverLevel=dl.level;this.data.career.driverXp=dl.currentXp;}}
addCoins(amount){this.coins=(this.data.coins||0)+amount;this.save();return this.data.coins;}
  unlockAll(){this.data.owned=['kivilcim','akim','yanki'];this.save();return this.data.owned;}
  maxTune(carId){const id=carId||this.data.car||'kivilcim';if(!this.data.tuning)this.data.tuning={};this.data.tuning[id]={engine:3,tires:3,brakes:3,weight:3,spoiler:3,bumper:3,wheels:3};this.save();return this.data.tuning[id];}
  save(){try{if(!this.storage||this.writeBlocked)throw Error('Storage protected');this.syncCurrency();const previous=this.storage.getItem(SAVE_KEY),next=JSON.stringify(this.data);if(previous&&previous!==next){let valid=false;try{const r=JSON.parse(previous);if(Number.isFinite(r?.version)&&r.version>SAVE_VERSION){this.writeBlocked=true;throw Error('Newer save');}valid=!!migrate(r)&&Array.isArray(r.owned)&&Number.isFinite(r.coins);}catch{}if(this.writeBlocked)throw Error('Newer save');if(valid)this.storage.setItem(BACKUP_KEY,previous);else if(!this.preservedInvalid){this.storage.setItem('kiyi-save-quarantine',previous);this.preservedInvalid=true;}}this.storage.setItem(SAVE_KEY,next);this.persisted=true;return true;}catch{this.persisted=false;return false;}}
importData(raw){if(!migrate(raw)||!Array.isArray(raw.owned)||!Number.isFinite(raw.coins))return false;if(this.writeBlocked)return false;this.data=sanitize(raw);this.save();return true;}
recordStars(raceKey,starCount){if(!this.data.career)this.data.career={podiums:0,cleanTrials:0,maxHeat:0,policeEscapes:0,beatenBosses:[],activeChapter:0,stars:{},driverLevel:1,driverXp:0,daily:null};if(!this.data.career.stars||typeof this.data.career.stars!=='object')this.data.career.stars={};const stars=clamp(Number.isFinite(starCount)?Math.floor(starCount):0,0,3);const cur=this.data.career.stars[raceKey]||0;const updated=Math.max(cur,stars);this.data.career.stars[raceKey]=updated;this.save();return updated;}
getTotalStars(){const stars=this.data.career?.stars;if(!stars||typeof stars!=='object')return 0;return Object.values(stars).reduce((sum,v)=>sum+(Number.isFinite(v)?Math.max(0,Math.floor(v)):0),0);}
get driverLevel(){return getDriverLevel(this.rep);}
getPR(carId=this.data.selected){return calculatePR(carId,this.data.upgrades?.[carId]||0,this.data.tuning?.[carId]||null);}
storeCondition(id,damage){if(!CARS.some(c=>c.id===id)||!damage)return false;this.data.fleet[id]=damage.snapshot();return true;}
condition(id=this.data.selected){return new Damage().load(this.data.fleet[id]);}
calculateRepairBill(total,tier=1,totalled=false){if(!(total>0)&&!totalled)return 0;const t=TIERS[clamp(tier|0,1,3)-1]||TIERS[0];let b=Math.ceil((20+total*1.5)*t.repairMult);if(totalled)b+=Math.round(80*t.repairMult);return b;}
repairQuote(id=this.data.selected,tier=1){const d=this.condition(id);return this.calculateRepairBill(d.total,tier,d.stateIndex>=4);}
repairCar(id=this.data.selected,assist=false,tier=1){if(!this.data.owned.includes(id))return false;const damage=this.condition(id),cost=this.repairQuote(id,tier);if(!cost)return false;if(assist){if(id!=='kivilcim'||damage.stateIndex<3||this.data.coins>=cost)return false;damage.reset();damage.apply(35,'FRONT',2);}else{if(this.data.coins<cost)return false;this.data.coins-=cost;this.syncCurrency();damage.repair('full');}this.storeCondition(id,damage);this.data.repairs++;this.save();return true;}
collect(id){if(GRAFFITI.some(g=>g.id===id)){if(!this.data.graffiti)this.data.graffiti=[];if(this.data.graffiti.includes(id))return 0;this.data.graffiti.push(id);this.data.coins+=75;this.rep+=35;this.syncCurrency();this.save();return 75;}if(!PICKUPS.some(p=>p.id===id)||this.data.badges.includes(id))return 0;this.data.badges.push(id);this.data.coins+=40;this.rep+=20;this.syncCurrency();this.save();return 40;}
canBuy(id){const c=CARS.find(c=>c.id===id);if(!c)return{ok:false,reason:'NOT_FOUND'};if(this.data.owned.includes(id))return{ok:false,reason:'OWNED'};const reqRep=c.reqRep||0;if(this.rep<reqRep)return{ok:false,reason:'REP_LOCKED',reqRep,price:c.price};if(this.data.coins<c.price)return{ok:false,reason:'COINS_LOCKED',reqRep,price:c.price};return{ok:true,reqRep,price:c.price};}
buy(id,enforceRep=false){const c=CARS.find(c=>c.id===id);if(!c)return false;if(!this.data.owned.includes(id)){if(enforceRep&&!this.canBuy(id).ok)return false;if(this.data.coins<c.price)return false;this.data.coins-=c.price;this.syncCurrency();this.data.owned.push(id);}this.data.selected=id;this.save();return true;}
canUpgrade(id=this.data.selected){const l=this.data.upgrades[id];if(l>=3)return{ok:false,reason:'MAX_LEVEL',level:l};const cost=UPGRADE_COSTS[l]||150*(l+1),reqRep=UPGRADE_REP[l]||0;if(this.rep<reqRep)return{ok:false,reason:'REP_LOCKED',reqRep,cost,level:l};if(this.data.coins<cost)return{ok:false,reason:'COINS_LOCKED',reqRep,cost,level:l};return{ok:true,reqRep,cost,level:l};}
canUpgradePart(id=this.data.selected,partName='engine'){if(!TUNING_PARTS.includes(partName))return{ok:false,reason:'INVALID_PART'};const cur=this.data.tuning?.[id]?.[partName]??this.data.upgrades[id]??0;if(cur>=3)return{ok:false,reason:'MAX_LEVEL',level:cur};const cost=Math.round((UPGRADE_COSTS[cur]||150*(cur+1))*0.4),reqRep=Math.round((UPGRADE_REP[cur]||0)*0.8);if(this.rep<reqRep)return{ok:false,reason:'REP_LOCKED',reqRep,cost,level:cur};if(this.data.coins<cost)return{ok:false,reason:'COINS_LOCKED',reqRep,cost,level:cur};return{ok:true,reqRep,cost,level:cur};}
upgradePart(partName,enforceRep=false,id=this.data.selected){const check=this.canUpgradePart(id,partName);if(!check.ok)return false;if(enforceRep&&this.rep<check.reqRep)return false;if(this.data.coins<check.cost)return false;this.data.coins-=check.cost;this.syncCurrency();if(!this.data.tuning)this.data.tuning={};if(!this.data.tuning[id])this.data.tuning[id]={};this.data.tuning[id][partName]=check.level+1;const minPart=Math.min(...TUNING_PARTS.map(p=>this.data.tuning[id][p]??0));if(minPart>this.data.upgrades[id])this.data.upgrades[id]=minPart;this.save();return true;}
upgrade(enforceRep=false){const id=this.data.selected,l=this.data.upgrades[id],cost=UPGRADE_COSTS[l]||150*(l+1);if(l>=3)return false;if(enforceRep&&!this.canUpgrade(id).ok)return false;if(this.data.coins<cost)return false;this.data.coins-=cost;this.syncCurrency();const nextL=l+1;this.data.upgrades[id]=nextL;if(!this.data.tuning)this.data.tuning={};if(!this.data.tuning[id])this.data.tuning[id]={};for(const p of TUNING_PARTS)this.data.tuning[id][p]=Math.max(this.data.tuning[id][p]||0,nextL);this.save();return true;}
key(){return PHYSICS+'|harbor-1|'+this.data.selected+'|'+this.data.upgrades[this.data.selected];}
finish(race,frames,options={}){
  if(!race||race.rewarded)return{reward:0,grossReward:0,repairCost:0,repEarned:0,netProfit:0,newBest:false};
  race.rewarded=true;
  const isFinished=race.status==='finished',isForfeit=!!race.forfeit||!!options.forfeit;
  const tier=clamp(race.tier||options.tier||1,1,3),t=TIERS[tier-1]||TIERS[0];
  const damage=options.damage||this.condition();
  const damageTotal=clamp(Number.isFinite(damage?.total)?damage.total:0,0,100);
  const heat=options.heat||null;
  const heatLevel=heat?clamp(heat.level||0,0,5):0;
  const heatMult=heat?(heat.multiplier||1.0):1.0;
  const isBusted=!!options.busted||!!heat?.busted;
  const totalled=damage?.stateIndex>=4||damage?.state==='TOTALLED'||isBusted;
  let baseCredits=isFinished?(MODES[race.mode]?.reward||0):0;
  let baseRep=isFinished?(race.mode==='sprint'?120:race.mode==='circuit'?200:race.mode==='trial'?100:race.mode==='drift'?180:race.mode==='speedtrap'?160:race.mode==='elimination'?250:race.mode==='outrun'?220:race.mode==='pro_circuit'?240:0):0;
  let newBest=false;
  if(isFinished&&(race.mode==='circuit'||race.mode==='pro_circuit')&&[1,2,3].includes(race.position)){
    baseCredits+=[0,200,100,50][race.position];
    baseRep+=[0,150,80,40][race.position];
    this.data.career.podiums++;
  }
  if(isFinished&&race.mode==='trial'){
    if(!race.valid){baseCredits=0;baseRep=0;}
    else{
      const key=this.key(),old=this.data.records[key];
      if(!old||race.elapsed<old.time-.001){
        const candidate=sanitize({...defaults(),records:{[key]:{time:race.elapsed,frames}}}).records[key];
        if(candidate){
          newBest=true;baseCredits+=70;baseRep+=80;this.data.career.cleanTrials++;
          this.data.records[key]={time:candidate.time,frames:candidate.frames.map(f=>[...f])};
        }
      }
    }
  }
  if(isFinished&&race.mode==='speedtrap'){
    const totalSpeed=race.totalTrapSpeed||options.totalSpeed||(race.traps?.reduce((a,b)=>a+b,0))||0;
    baseCredits=totalSpeed>0?Math.round(totalSpeed*0.8):(MODES.speedtrap?.reward||300);
    baseRep=160+Math.round(totalSpeed*0.2);
  }
  if(isFinished&&race.mode==='elimination'){
    const pos=[1,2,3].includes(race.position)?race.position:1;
    baseCredits=[0,600,350,200][pos];
    baseRep=[0,250,150,80][pos];
    this.data.career.podiums++;
  }
  if(isFinished&&race.mode==='outrun'){
    baseCredits=500;
    baseRep=220;
  }
  if(isFinished&&race.mode==='drift'){
    const driftScore=options.driftScore||options.driftPoints||race.driftScore||race.driftPoints||0;
    baseCredits=(MODES.drift?.reward||350)+Math.round(driftScore*0.05);
    baseRep=180+Math.round(driftScore*0.02);
  }
  if(isForfeit&&!totalled){
    const progressRatio=race.gates?.length?clamp(race.index/race.gates.length,0,1):.3;
    baseRep=Math.round(progressRatio*80);
  }
  let grossCredits=Math.round(baseCredits*t.rewardMult*(isFinished?heatMult:1.0));
  let repEarned=Math.round(baseRep*t.repMult*(isFinished?heatMult:1.0));
  if(totalled||isBusted){grossCredits=0;repEarned=Math.round(repEarned*.25);}
  const repairCost=(options.includeRepairs||options.damage||options.tier)?this.calculateRepairBill(damageTotal,tier,totalled):0;
  const netProfit=grossCredits-repairCost;
  const reward=options.deductRepair?Math.max(0,netProfit):grossCredits;
  this.data.coins=clamp(this.data.coins+reward,0,1e6);
  this.syncCurrency();
  this.rep=clamp(this.rep+repEarned,0,1e6);
  if(isFinished&&reward>0)this.data.wins++;
  if(this.data.career){
    if(heatLevel>0)this.data.career.maxHeat=Math.max(this.data.career.maxHeat||0,heatLevel);
    if(isFinished&&heatLevel>=1)this.data.career.policeEscapes=(this.data.career.policeEscapes||0)+1;
  }
  let bossDefeated=null;
  const isBossRace=!!race.isBoss||!!options.isBoss||!!options.bossRace;
  if(isFinished&&isBossRace){
    const won=(race.mode==='circuit'||race.mode==='elimination')?(!race.position||race.position===1):true;
    if(won){
      const chIdx=Number.isFinite(race.chapterIndex)?race.chapterIndex:(Number.isFinite(options.chapterIndex)?options.chapterIndex:(this.data.career?.activeChapter||0));
      bossDefeated=this.defeatBoss(chIdx);
    }
  }
  this.save();
  return{reward,grossReward:grossCredits,repairCost,netProfit,repEarned,tier,tierName:t.name,wrecked:totalled,busted:isBusted,heatLevel,heatMult,forfeit:isForfeit,newBest,bossDefeated};
}
}
function ghostAt(frames,t){if(!frames?.length||t<frames[0][0]||t>frames.at(-1)[0])return null;let lo=0,hi=frames.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(frames[m][0]<=t)lo=m;else hi=m;}const a=frames[lo],b=frames[hi],k=clamp((t-a[0])/(b[0]-a[0]||1),0,1);return{x:mix(a[1],b[1],k),z:mix(a[2],b[2],k),y:mix(a[3],b[3],k),yaw:a[4]+wrap(b[4]-a[4])*k};}
function formatTime(seconds){const s=Math.max(0,seconds||0);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0')+'.'+String(Math.floor((s-Math.floor(s))*100)).padStart(2,'0');}
function getDailyGoals(date){
  const d=date||(typeof Date!=='undefined'?new Date().toDateString():'2026-09-22');
  let seed=0;for(let i=0;i<d.length;i++)seed=(seed*31+d.charCodeAt(i))>>>0;
  const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const pool=[
    {id:'daily_drift_25k',title:'Gece Drifti',description:'Serbest sürüş veya yarışta 25.000 drift puanı topla',target:25000,reward:350,type:'drift'},
    {id:'daily_circuit_win',title:'Pist Zaferi',description:'Bir pist yarışını 1. sırada tamamla',target:1,reward:400,type:'win'},
    {id:'daily_badges_3',title:'Rozet Avı',description:'Şehirde 3 altın rozet topla',target:3,reward:300,type:'badges'},
    {id:'daily_clean_race',title:'Hasarsız Tur',description:'Hiç hasar almadan temiz bir tur tamamla',target:1,reward:500,type:'clean'},
    {id:'daily_radar_140',title:'Radar Rekoru',description:'Foto-radardan en az 140 km/s ile geç',target:140,reward:350,type:'speed'},
    {id:'daily_escape_heat',title:'Polis Baskını',description:'En az Seviye 2 polis takibinden kaç',target:2,reward:450,type:'heat'},
    {id:'daily_near_miss_4',title:'Adrenalin Ustası',description:'Trafikte 4 kez teğet geçiş yap',target:4,reward:300,type:'near_miss'},
    {id:'daily_pro_gp',title:'Pro GP Sürüşü',description:'Pro GP pistinde 2 temiz tur at',target:2,reward:400,type:'pro_gp'}
  ];
  const shuffled=[...pool];
  for(let i=shuffled.length-1;i>0;i--){
    const j=Math.floor(rnd()*(i+1));
    [shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];
  }
  return shuffled.slice(0,3).map(g=>({...g}));
}
/* BLUR-STYLE ARCADE COMBAT SYSTEM — 3-Slot Power-Ups, Homing Shunt, Barge Shockwave, Shield Dome, Mines, Repair & AI/1v1 Sync */
class CombatSystem{
  constructor(){this.reset(false);}
  reset(isPro=false){
    this.isPro=!!isPro;
    this.slots=[null,null,null];
    this.activeSlot=0;
    const src=isPro?PRO_POWERUP_NODES:CITY_POWERUP_NODES;
    this.orbs=src.map(n=>({id:n.id,type:n.type,x:n.x,y:n.y||0,z:n.z,cooldown:0}));
    this.projectiles=[];
    this.mines=[];
    this.waves=[];
    this.events=[];
    this.incomingWarning={active:false,dist:999,timer:0};
    this.time=0;
    this.aiCooldown=6.5;
    this._seq=1;
    this._lastWarnBeep=0;
  }
  drainEvents(){const out=this.events.slice();this.events.length=0;return out;}
  _stateOf(e){return e?.vehicle?.s||e?.s||e?.state||null;}
  _damageOf(e){return e?.vehicle?.damage||e?.damage||null;}
  _nameOf(e){return e?.name||'RAKİP';}
  selectSlot(idx){
    const i=clamp(idx|0,0,2);
    this.activeSlot=i;
    return this.slots[i];
  }
  cycleSlot(dir=1){
    const step=dir<0?-1:1;
    for(let k=1;k<=3;k++){
      const cand=(this.activeSlot+step*k+3)%3;
      if(this.slots[cand]){this.activeSlot=cand;return this.slots[cand];}
    }
    this.activeSlot=(this.activeSlot+step+3)%3;
    return this.slots[this.activeSlot];
  }
  grantSlot(type){
    if(!POWERUP_TYPES[type])return false;
    const emptyIdx=this.slots.indexOf(null);
    if(emptyIdx===-1)return false;
    this.slots[emptyIdx]=type;
    if(!this.slots[this.activeSlot])this.activeSlot=emptyIdx;
    return true;
  }
  _advanceSlot(){
    for(let k=0;k<3;k++){
      const idx=(this.activeSlot+k)%3;
      if(this.slots[idx]){this.activeSlot=idx;return;}
    }
  }
  _findHomingTarget(shooterState,targets){
    const fx=Math.sin(shooterState.yaw||0),fz=-Math.cos(shooterState.yaw||0);
    let best=null,bestScore=Infinity;
    for(let i=0;i<targets.length;i++){
      const t=targets[i];
      if(!t||t.eliminated)continue;
      const ts=this._stateOf(t);
      if(!ts)continue;
      const dx=ts.x-shooterState.x,dz=ts.z-shooterState.z,dy=Math.abs((ts.y||0)-(shooterState.y||0));
      if(dy>6.5)continue;
      const d=Math.hypot(dx,dz);
      if(d<4||d>125)continue;
      const dot=(dx/d)*fx+(dz/d)*fz;
      if(dot<0.28)continue;
      const score=d*(1.55-dot*0.85);
      if(score<bestScore){bestScore=score;best=t;}
    }
    return best;
  }
  _applyHitImpulse(target,nx,nz,speedKeep,knockSpeed,yawJolt,dmgAmount,isPlayerTarget,cause,attackerIsPlayer){
    const ts=this._stateOf(target);
    if(!ts)return false;
    if((ts.shieldTimer||0)>0){
      this.events.push({type:'shield_block',cause,x:ts.x,y:ts.y||0,z:ts.z,isPlayer:isPlayerTarget,name:this._nameOf(target)});
      return false;
    }
    ts.vx=(ts.vx||0)*speedKeep+nx*knockSpeed;
    ts.vz=(ts.vz||0)*speedKeep+nz*knockSpeed;
    const mag=Math.hypot(ts.vx,ts.vz);
    const fx=Math.sin(ts.yaw||0),fz=-Math.cos(ts.yaw||0);
    const sign=(ts.vx*fx+ts.vz*fz)<0?-1:1;
    ts.speed=sign*Math.min(mag,72);
    ts.yaw=wrap((ts.yaw||0)+yawJolt);
    ts.impact=1;
    ts.hitFlash=1;
    ts.recovery=Math.max(ts.recovery||0,0.55);
    const dmg=this._damageOf(target);
    if(dmg&&dmgAmount>0)dmg.apply(dmgAmount,'BODY',2);
    if(isPlayerTarget){
      this.events.push({type:'player_hit',cause,x:ts.x,y:ts.y||0,z:ts.z,damage:dmgAmount});
    }else if(attackerIsPlayer){
      this.events.push({type:cause+'_hit',cause,x:ts.x,y:ts.y||0,z:ts.z,name:this._nameOf(target),reward:cause==='shunt'?250:cause==='mine'?220:180});
    }
    return true;
  }
  firePlayer(vehicle,rivals=[],traffic=[],remoteRival=null){
    if(!vehicle?.s)return null;
    let slotIdx=this.activeSlot;
    if(!this.slots[slotIdx]){
      const alt=this.slots.findIndex(Boolean);
      if(alt===-1)return null;
      slotIdx=alt;this.activeSlot=alt;
    }
    const kind=this.slots[slotIdx];
    this.slots[slotIdx]=null;
    this._advanceSlot();
    const s=vehicle.s,fx=Math.sin(s.yaw),fz=-Math.cos(s.yaw);
    const allTargets=[];
    if(remoteRival)allTargets.push(remoteRival);
    for(let i=0;i<rivals.length;i++)if(rivals[i]&&!rivals[i].eliminated)allTargets.push(rivals[i]);
    for(let i=0;i<traffic.length;i++)if(traffic[i])allTargets.push(traffic[i]);
    this.events.push({type:'fire',kind,owner:'player',x:s.x,y:s.y||0,z:s.z});
    if(kind==='shunt'){
      const tgt=this._findHomingTarget(s,allTargets);
      this.projectiles.push({
        id:this._seq++,owner:'player',kind:'shunt',isHostileToPlayer:false,
        x:s.x+fx*2.9,y:(s.y||0)+0.95,z:s.z+fz*2.9,
        yaw:s.yaw,speed:Math.max(92,Math.abs(s.speed)+44),life:4.6,targetRef:tgt
      });
    }else if(kind==='barge'){
      this.waves.push({id:this._seq++,owner:'player',x:s.x,y:(s.y||0)+0.65,z:s.z,radius:1.8,maxRadius:16.5,age:0,life:0.48,rgb:POWERUP_TYPES.barge.rgb});
      for(let i=0;i<allTargets.length;i++){
        const ts=this._stateOf(allTargets[i]);if(!ts)continue;
        const dx=ts.x-s.x,dz=ts.z-s.z,d=Math.hypot(dx,dz);
        if(d>0.1&&d<=16.5&&Math.abs((ts.y||0)-(s.y||0))<=4.5){
          const nx=dx/d,nz=dz/d,str=(1-d/16.5)*0.6+0.4;
          this._applyHitImpulse(allTargets[i],nx,nz,0.72,19*str,(i%2?1:-1)*0.34,12,false,'barge',true);
        }
      }
      /* Barge also vaporizes incoming hostile missiles and nearby mines! */
      for(let i=this.projectiles.length-1;i>=0;i--){
        const p=this.projectiles[i];
        if(p.isHostileToPlayer&&Math.hypot(p.x-s.x,p.z-s.z)<=17.0){
          this.events.push({type:'missile_intercept',cause:'barge',x:p.x,y:p.y,z:p.z});
          this.projectiles.splice(i,1);
        }
      }
      for(let i=this.mines.length-1;i>=0;i--){
        const m=this.mines[i];
        if(Math.hypot(m.x-s.x,m.z-s.z)<=16.5){
          this.events.push({type:'mine_clear',x:m.x,y:m.y,z:m.z});
          this.mines.splice(i,1);
        }
      }
    }else if(kind==='shield'){
      s.shieldTimer=5.5;
    }else if(kind==='nitro'){
      const tEng=Number.isFinite(vehicle.tuning?.engine)?vehicle.tuning.engine:(vehicle.level||0);
      s.nitro=clamp((s.nitro||0)+45,0,100);
      s.nitroLocked=false;
      s.padBoostTimer=Math.max(s.padBoostTimer||0,1.75);
      s.padFovKick=1.18;
      s.boost=true;
      const cap=(vehicle.spec?.speed||48)*(1+tEng*0.025)*1.42;
      s.speed=Math.min(cap,Math.max(s.speed+16.0,(vehicle.spec?.speed||48)*1.08));
      const vm=Math.hypot(s.vx,s.vz);
      if(vm>0.05){s.vx=s.vx/vm*s.speed;s.vz=s.vz/vm*s.speed;}else{s.vx=fx*s.speed;s.vz=fz*s.speed;}
    }else if(kind==='mine'){
      this.mines.push({
        id:this._seq++,owner:'player',
        x:s.x-fx*4.6,y:(s.y||0)+0.45,z:s.z-fz*4.6,
        arm:0.42,life:26.0,radius:3.5
      });
    }else if(kind==='repair'){
      if(vehicle.damage){
        for(const z of DAMAGE_ZONES)vehicle.damage.zones[z]*=0.62;
        vehicle.damage.total=clamp(vehicle.damage.total-38,0,100);
        vehicle.damage.recompute();
      }
      s.nitro=clamp((s.nitro||0)+22,0,100);
      this.events.push({type:'repair',x:s.x,y:s.y||0,z:s.z,total:vehicle.damage?.total||0});
    }
    return{fired:true,kind,slot:slotIdx};
  }
  spawnRemoteAction(pkt,remoteRival,playerVehicle){
    if(!pkt||!pkt.kind||!POWERUP_TYPES[pkt.kind])return;
    const kind=pkt.kind;
    const rx=Number.isFinite(pkt.x)?pkt.x:(remoteRival?.state?.x||0);
    const ry=Number.isFinite(pkt.y)?pkt.y:(remoteRival?.state?.y||0);
    const rz=Number.isFinite(pkt.z)?pkt.z:(remoteRival?.state?.z||0);
    const ryaw=Number.isFinite(pkt.yaw)?pkt.yaw:(remoteRival?.state?.yaw||0);
    const rspd=Number.isFinite(pkt.speed)?pkt.speed:(remoteRival?.state?.speed||30);
    const fx=Math.sin(ryaw),fz=-Math.cos(ryaw);
    this.events.push({type:'fire',kind,owner:'remote',x:rx,y:ry,z:rz});
    if(kind==='shunt'){
      this.projectiles.push({
        id:this._seq++,owner:'remote',kind:'shunt',isHostileToPlayer:true,
        x:rx+fx*3.0,y:ry+0.95,z:rz+fz*3.0,
        yaw:ryaw,speed:Math.max(88,Math.abs(rspd)+40),life:4.8,targetRef:playerVehicle||null
      });
    }else if(kind==='barge'){
      this.waves.push({id:this._seq++,owner:'remote',x:rx,y:ry+0.65,z:rz,radius:1.8,maxRadius:16.5,age:0,life:0.48,rgb:POWERUP_TYPES.barge.rgb});
      if(playerVehicle?.s){
        const ps=playerVehicle.s,dx=ps.x-rx,dz=ps.z-rz,d=Math.hypot(dx,dz);
        if(d>0.1&&d<=16.5&&Math.abs((ps.y||0)-ry)<=4.5){
          this._applyHitImpulse(playerVehicle,dx/d,dz/d,0.72,18,0.32,12,true,'barge',false);
        }
      }
    }else if(kind==='mine'){
      this.mines.push({id:this._seq++,owner:'remote',x:rx-fx*4.6,y:ry+0.45,z:rz-fz*4.6,arm:0.35,life:26.0,radius:3.5});
    }else if(kind==='shield'&&remoteRival?.state){
      remoteRival.state.shieldTimer=5.5;
    }
  }
  step(dt,playerVehicle,rivals=[],traffic=[],isPro=false,remoteRival=null,allowAiCombat=true){
    if(!Number.isFinite(dt)||dt<=0)return;
    this.time+=dt;
    const ps=playerVehicle?.s||null;
    /* 1. Orbs respawn + player/rival pickup */
    for(let i=0;i<this.orbs.length;i++){
      const o=this.orbs[i];
      if(o.cooldown>0){o.cooldown=Math.max(0,o.cooldown-dt);continue;}
      if(ps){
        const dx=ps.x-o.x,dz=ps.z-o.z,dy=Math.abs((ps.y||0)-o.y);
        if(dy<2.6&&dx*dx+dz*dz<=8.41){
          o.cooldown=9.0;
          if(this.grantSlot(o.type)){
            this.events.push({type:'pickup',kind:o.type,x:o.x,y:o.y,z:o.z});
          }else{
            ps.nitro=clamp((ps.nitro||0)+18,0,100);
            this.events.push({type:'overcharge',kind:o.type,x:o.x,y:o.y,z:o.z,reward:50});
          }
          continue;
        }
      }
      if(allowAiCombat&&rivals.length){
        for(let r=0;r<rivals.length;r++){
          const bot=rivals[r];if(!bot||bot.eliminated||bot.powerup)continue;
          const bs=this._stateOf(bot);if(!bs)continue;
          const dx=bs.x-o.x,dz=bs.z-o.z,dy=Math.abs((bs.y||0)-o.y);
          if(dy<2.6&&dx*dx+dz*dz<=7.84){
            o.cooldown=9.0;
            bot.powerup=o.type;
            break;
          }
        }
      }
    }
    /* 2. Fair AI Rival Combat Usage (after 5s opening grace, 7s cooldown) */
    if(allowAiCombat&&ps&&this.time>5.0&&rivals.length){
      this.aiCooldown=Math.max(0,this.aiCooldown-dt);
      if(this.aiCooldown<=0){
        for(let r=0;r<rivals.length;r++){
          const bot=rivals[r];if(!bot||bot.eliminated||!bot.powerup)continue;
          const bs=this._stateOf(bot);if(!bs)continue;
          const kind=bot.powerup;
          const dx=ps.x-bs.x,dz=ps.z-bs.z,d=Math.hypot(dx,dz);
          const fx=Math.sin(bs.yaw||0),fz=-Math.cos(bs.yaw||0);
          const dot=d>0.1?(dx/d)*fx+(dz/d)*fz:0;
          if(kind==='shunt'&&d>14&&d<72&&dot>0.72&&Math.abs((ps.y||0)-(bs.y||0))<4){
            bot.powerup=null;this.aiCooldown=7.8;
            this.projectiles.push({
              id:this._seq++,owner:'bot_'+r,kind:'shunt',isHostileToPlayer:true,
              x:bs.x+fx*3.0,y:(bs.y||0)+0.95,z:bs.z+fz*3.0,
              yaw:bs.yaw,speed:Math.max(82,Math.abs(bs.speed)+36),life:4.4,targetRef:playerVehicle
            });
            this.events.push({type:'fire',kind:'shunt',owner:'ai',name:bot.name,x:bs.x,y:bs.y||0,z:bs.z});
            break;
          }else if(kind==='mine'&&d>6&&d<20&&dot<-0.55){
            bot.powerup=null;this.aiCooldown=7.0;
            this.mines.push({id:this._seq++,owner:'bot_'+r,x:bs.x-fx*4.8,y:(bs.y||0)+0.45,z:bs.z-fz*4.8,arm:0.45,life:22.0,radius:3.4});
            break;
          }else if(kind==='barge'&&d<13){
            bot.powerup=null;this.aiCooldown=8.2;
            this.waves.push({id:this._seq++,owner:'bot_'+r,x:bs.x,y:(bs.y||0)+0.65,z:bs.z,radius:1.8,maxRadius:15.5,age:0,life:0.48,rgb:POWERUP_TYPES.barge.rgb});
            this._applyHitImpulse(playerVehicle,dx/(d||1),dz/(d||1),0.74,16,0.28,10,true,'barge',false);
            this.events.push({type:'fire',kind:'barge',owner:'ai',x:bs.x,y:bs.y||0,z:bs.z});
            break;
          }else if(kind==='shield'){
            /* Pop shield defensively when a player missile approaches */
            let threatened=false;
            for(let p=0;p<this.projectiles.length;p++){
              const pr=this.projectiles[p];
              if(pr.owner==='player'&&Math.hypot(pr.x-bs.x,pr.z-bs.z)<28){threatened=true;break;}
            }
            if(threatened){bot.powerup=null;bs.shieldTimer=5.0;this.aiCooldown=5.5;break;}
          }else if(kind==='nitro'&&bs.speed>22){
            bot.powerup=null;bs.padBoostTimer=1.2;bs.speed=Math.min((bot.spec?.speed||46)*1.28,bs.speed+11);this.aiCooldown=6.0;break;
          }else if(kind==='repair'){
            bot.powerup=null;if(bot.vehicle?.damage){bot.vehicle.damage.total=Math.max(0,bot.vehicle.damage.total-35);bot.vehicle.damage.recompute();}this.aiCooldown=5.0;break;
          }
        }
      }
    }
    /* 3. Projectiles (Homing SHUNT plasma missiles) */
    let warnActive=false,warnDist=999;
    const nonPlayerTargets=[];
    if(remoteRival)nonPlayerTargets.push(remoteRival);
    for(let i=0;i<rivals.length;i++)if(rivals[i]&&!rivals[i].eliminated)nonPlayerTargets.push(rivals[i]);
    for(let i=0;i<traffic.length;i++)if(traffic[i])nonPlayerTargets.push(traffic[i]);
    for(let i=this.projectiles.length-1;i>=0;i--){
      const p=this.projectiles[i];
      p.life-=dt;
      if(p.life<=0){this.projectiles.splice(i,1);continue;}
      if(p.targetRef){
        const ts=this._stateOf(p.targetRef);
        if(ts){
          const dx=ts.x-p.x,dz=ts.z-p.z,d=Math.hypot(dx,dz);
          if(d>0.5){
            const desired=Math.atan2(dx,-dz),diff=wrap(desired-p.yaw);
            p.yaw=wrap(p.yaw+clamp(diff,-3.9*dt,3.9*dt));
          }
          p.y=mix(p.y,(ts.y||0)+0.95,clamp(dt*7,0,1));
        }
      }else{
        const gY=groundAt(p.x,p.z,isPro,p.y);
        p.y=mix(p.y,gY+0.95,clamp(dt*8,0,1));
      }
      const pfx=Math.sin(p.yaw),pfz=-Math.cos(p.yaw);
      p.x+=pfx*p.speed*dt;p.z+=pfz*p.speed*dt;
      /* Check mine interception! (Classic Blur defense: drop MINE to shoot down chasing SHUNT!) */
      let destroyed=false;
      for(let m=this.mines.length-1;m>=0;m--){
        const mn=this.mines[m];
        if(Math.hypot(p.x-mn.x,p.z-mn.z)<=3.6&&Math.abs(p.y-mn.y)<=3.0){
          this.events.push({type:'missile_intercept',cause:'mine',x:p.x,y:p.y,z:p.z});
          this.mines.splice(m,1);this.projectiles.splice(i,1);destroyed=true;break;
        }
      }
      if(destroyed)continue;
      if(p.isHostileToPlayer&&ps){
        const dx=ps.x-p.x,dz=ps.z-p.z,d=Math.hypot(dx,dz);
        if(d<62){warnActive=true;if(d<warnDist)warnDist=d;}
        if(d<=2.9&&Math.abs((ps.y||0)+0.9-p.y)<=2.8){
          this._applyHitImpulse(playerVehicle,pfx,pfz,0.58,15,(i%2?1:-1)*0.38,18,true,'shunt',false);
          this.waves.push({id:this._seq++,owner:p.owner,x:p.x,y:p.y,z:p.z,radius:0.9,maxRadius:6.8,age:0,life:0.32,rgb:POWERUP_TYPES.shunt.rgb});
          this.projectiles.splice(i,1);continue;
        }
      }else if(p.owner==='player'){
        for(let t=0;t<nonPlayerTargets.length;t++){
          const tgt=nonPlayerTargets[t],ts=this._stateOf(tgt);if(!ts)continue;
          const d=Math.hypot(ts.x-p.x,ts.z-p.z);
          if(d<=3.1&&Math.abs((ts.y||0)+0.9-p.y)<=3.0){
            this._applyHitImpulse(tgt,pfx,pfz,0.56,17,(t%2?1:-1)*0.42,18,false,'shunt',true);
            this.waves.push({id:this._seq++,owner:'player',x:p.x,y:p.y,z:p.z,radius:0.9,maxRadius:7.5,age:0,life:0.34,rgb:POWERUP_TYPES.shunt.rgb});
            this.projectiles.splice(i,1);destroyed=true;break;
          }
        }
        if(destroyed)continue;
      }
    }
    this.incomingWarning.active=warnActive;
    this.incomingWarning.dist=warnDist;
    this.incomingWarning.timer=warnActive?(this.incomingWarning.timer+dt):0;
    if(warnActive&&this.time-this._lastWarnBeep>clamp(warnDist/95,0.22,0.72)){
      this._lastWarnBeep=this.time;
      this.events.push({type:'incoming_lock',dist:warnDist});
    }
    /* 4. Armed Proximity Mines */
    for(let i=this.mines.length-1;i>=0;i--){
      const m=this.mines[i];
      m.life-=dt;
      if(m.arm>0)m.arm=Math.max(0,m.arm-dt);
      if(m.life<=0){this.mines.splice(i,1);continue;}
      if(m.arm>0)continue;
      let boom=false;
      if(ps&&Math.hypot(ps.x-m.x,ps.z-m.z)<=m.radius&&Math.abs((ps.y||0)-m.y)<=2.6){
        const dx=ps.x-m.x,dz=ps.z-m.z,d=Math.hypot(dx,dz)||1;
        this._applyHitImpulse(playerVehicle,dx/d,dz/d,0.54,14,0.40,16,true,'mine',false);
        boom=true;
      }
      if(!boom){
        for(let t=0;t<nonPlayerTargets.length;t++){
          const tgt=nonPlayerTargets[t],ts=this._stateOf(tgt);if(!ts)continue;
          const dx=ts.x-m.x,dz=ts.z-m.z,d=Math.hypot(dx,dz);
          if(d<=m.radius&&Math.abs((ts.y||0)-m.y)<=2.6){
            this._applyHitImpulse(tgt,dx/(d||1),dz/(d||1),0.52,16,-0.44,16,false,'mine',m.owner==='player');
            boom=true;break;
          }
        }
      }
      if(boom){
        this.waves.push({id:this._seq++,owner:m.owner,x:m.x,y:m.y+0.4,z:m.z,radius:1.0,maxRadius:8.5,age:0,life:0.38,rgb:POWERUP_TYPES.mine.rgb});
        this.mines.splice(i,1);
      }
    }
    /* 5. Expanding 3D Shockwave Rings */
    for(let i=this.waves.length-1;i>=0;i--){
      const w=this.waves[i];
      w.age+=dt;
      if(w.age>=w.life){this.waves.splice(i,1);continue;}
      const k=1-Math.pow(1-w.age/w.life,2.4);
      w.radius=mix(1.2,w.maxRadius,k);
    }
  }
  snapshot(){
    return{slots:this.slots,activeSlot:this.activeSlot,orbs:this.orbs,projectiles:this.projectiles,mines:this.mines,waves:this.waves,incomingWarning:this.incomingWarning,time:this.time};
  }
}
const api={VERSION,PHYSICS,clamp,wrap,mix,ROADS,START,CARS,PAINTS,MODES,TIERS,UPGRADE_COSTS,UPGRADE_REP,gate,SPRINT,CIRCUIT,TRACK_PRO_CIRCUIT,GRID_SLOTS,PRO_GRID_SLOTS,PRO_BOOST_PADS,CITY_BOOST_PADS,POWERUP_TYPES,PRO_POWERUP_NODES,CITY_POWERUP_NODES,CombatSystem,PRO_STUNT_RAMPS,PRO_CIRCUIT_BUILDINGS,PRO_CIRCUIT_PROPS,PRO_CIRCUIT_WAYPOINTS,clampToTrack,PICKUPS,GRAFFITI,onRoad,SHORTCUT_KIZIL_LIMAN,groundAt,district,crossing,makeWorld,Vehicle,Race,Progress,defaults,sanitize,ghostAt,formatTime,SAVE_VERSION,COLLISION,COEFFICIENTS,TYPE_COEFFICIENT,SEVERITY_NAMES,SEVERITY_THRESHOLDS,RESPONSE,DAMAGE_ZONES,DAMAGE_STATES,DAMAGE_STATE_THRESHOLDS,resolvePair,classify,zoneOf,Damage,migrate,TUNING_PARTS,Heat,DRIFT,CHAPTERS,DriftTracker,BOSS_BADGES,calculatePR,getDriverLevel,evaluateRaceStars,DRIVER_TITLES,PART_PR_WEIGHTS,CAR_PR_DELTAS,getDailyGoals};root.KiyiCore=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);

/* KIYI input, responsive UI, audio and gameplay integration. MIT. */
(()=>{'use strict';const C=KiyiCore,S=KiyiSystems,D=KiyiDynamics,$=id=>document.getElementById(id),world=C.makeWorld();
/* FIX: "Drift Koruma" bir admin hilesidir; normal oyuncu için kapalı başlar.
   Eskiden herkes için açık (protected:true) başlıyordu — çarpışmada combo yanmıyordu. */
const driftTracker=new C.DriftTracker({protected:false});
const combat=new C.CombatSystem();
const adminState={godMode:false,infNitro:false,activeChapter:0};let isBossDuelActive=false;let storage=null;try{storage=localStorage}catch{}const progress=new C.Progress(storage),vehicle=new C.Vehicle();if(progress.data.neonColor==='#00f0ff'||progress.data.neonColor==='#00F0FF'){progress.data.neonColor=null;progress.save();}let renderer=null,race=null,overlay='menu',mode='circuit',frames=[],lastRecord=0,interval=.1,record=null,ghost=null,acc=0,last=performance.now(),lastHUD=0,time=0,toastEnd=0,ready=false;const keys=new Set(),touches=new Map(),commands=[];let input={},padNeutral=true,padButtons=[],rivals=null,traffic=null,heat=null,smokeTimer=0,conditionDirty=false,conditionSaveTime=0,totalledTimer=0,previewObservers=[],joySteer=0,joyActive=false,joyTouchId=null,hintFadeTimer=0,radio=null,lastTakedownTime=0,lastSpeedtrapTime=0,bannerTimer=null,lastCountdownStep=0,mp=null,lastPowerupKey='';
function getProCircuitPosition(playerRace,playerPose,remoteRival){
  if(!remoteRival||!remoteRival.state)return 1;
  const pLaps=playerRace.completedLaps||0,rLaps=remoteRival.lap||0;
  if(pLaps!==rLaps)return pLaps>rLaps?1:2;
  const pGate=playerRace.index||0,rGate=remoteRival.gateIndex||0;
  if(pGate!==rGate)return pGate>rGate?1:2;
  const gate=playerRace.target;
  if(gate){
    const pDist=Math.hypot(gate.x-playerPose.x,gate.z-playerPose.z);
    const rDist=Math.hypot(gate.x-remoteRival.state.x,gate.z-remoteRival.state.z);
    return pDist<=rDist?1:2;
  }
  return 1;
}
function updateMpDot(state){
  const dot=$('mpStatusDot');if(!dot)return;
  dot.classList.remove('connected','busy','error');
  if(state==='connected')dot.classList.add('connected');
  else if(state==='preparing'||state==='joining'||state==='connecting')dot.classList.add('busy');
  else if(state==='failed'||state==='disconnected')dot.classList.add('error');
}
function setupMultiplayer(forceOpts){
  if(typeof KiyiMultiplayer==='undefined')return;
  if(forceOpts&&mp){mp.disconnect();mp=null;}
  if(!mp){
    mp=new KiyiMultiplayer.Multiplayer(forceOpts||{});
    mp.on('signal_status',ev=>{
      if(mp.peerConnected)return;
      updateMpDot(ev.state);
      const st=$('mpPeerStatus');if(st&&ev.text)st.textContent=ev.text;
    });
    mp.on('peer_connect',info=>{
      updateMpDot('connected');
      const st=$('mpPeerStatus');if(st)st.textContent='RAKİP BAĞLANDI! ('+(info.role==='host'?'HOST':'MİSAFİR')+')';
      toast('🌐 Arkadaşın bağlandı! Sürüşe başla.');
      if(progress.data.sound&&synth.playCoin)synth.playCoin();
    });
    mp.on('peer_disconnect',()=>{
      updateMpDot('error');
      const st=$('mpPeerStatus');if(st)st.textContent='BAĞLANTI KOPTU · ↻ YENİLE';
    });
    mp.on('start_countdown',msg=>{
      if(msg&&msg.laps&&$('laps'))$('laps').value=String(msg.laps);
      if(overlay==='menu'||overlay==='result'){
        mode='pro_circuit';
        start();
      }
    });
    mp.on('peer_finish',msg=>{
      toast('🏁 Rakip yarışı tamamladı! Süre: '+C.formatTime(msg.time));
    });
    mp.on('peer_powerup',msg=>{
      if(race&&race.status==='running'){
        combat.spawnRemoteAction(msg,mp.remoteRival,vehicle);
      }
    });
    mp.connect();
    if(KiyiMultiplayer.canAutoSignal&&KiyiMultiplayer.canAutoSignal()){
      mp.startAutoSignaling();
    }
  }
  const roomCodeEl=$('mpRoomCode');if(roomCodeEl)roomCodeEl.textContent='ODA: '+mp.roomId;
  const roleTagEl=$('mpRoleTag');if(roleTagEl)roleTagEl.textContent=mp.isHost?'P1 (HOST)':'P2 (MİSAFİR)';
  const refBtn=$('mpRefreshBtn');
  if(refBtn){
    refBtn.onclick=()=>{
      if(!mp)return;
      if(KiyiMultiplayer.canAutoSignal&&KiyiMultiplayer.canAutoSignal()){
        mp.retryAutoSignaling();
        toast('↻ Oda bağlantısı yenileniyor ('+mp.roomId+')...');
      }else{
        setupMultiplayer({roomId:KiyiMultiplayer.generateRoomId(),isGuest:false});
        toast('↻ Yeni oda: '+mp.roomId);
      }
    };
  }
  const joinBtn=$('mpJoinBtn'),joinInp=$('mpJoinInput');
  if(joinBtn&&joinInp){
    const doJoin=()=>{
      const norm=KiyiMultiplayer.normalizeRoomId?KiyiMultiplayer.normalizeRoomId(joinInp.value):joinInp.value.trim().toUpperCase();
      if(!norm){toast('⚠️ Geçerli bir oda kodu gir (örn: 7K9M).');return;}
      joinInp.value=norm;
      setupMultiplayer({roomId:norm,isGuest:true});
      const startPose=(C.GRID_SLOTS&&C.GRID_SLOTS[1])||{x:3.8,z:154,yaw:0};
      vehicle.reset(startPose,true);
      toast('🔵 '+norm+' odasına bağlanılıyor...');
    };
    joinBtn.onclick=doJoin;
    joinInp.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();doJoin();}};
  }
  const shareBtn=$('mpShareBtn');
  if(shareBtn){
    shareBtn.onclick=()=>{
      const url=KiyiMultiplayer.getShareUrl(mp.roomId);
      if(navigator.share){
        navigator.share({title:'KIYI 2.1 — Forza Parkur GP (1v1)',text:`Rampalı gece parkurunda 1v1 kapışalım! Oda: ${mp.roomId}`,url}).catch(()=>{});
      }else if(navigator.clipboard&&navigator.clipboard.writeText){
        navigator.clipboard.writeText(url).then(()=>toast('🔗 Davet linki kopyalandı! Arkadaşına gönder.')).catch(()=>prompt('Oda bağlantısı:',url));
      }else{
        prompt('Oda bağlantısı:',url);
      }
    };
  }
  const waBtn=$('mpWhatsappBtn');
  if(waBtn){
    waBtn.onclick=()=>{
      const url=KiyiMultiplayer.getShareUrl(mp.roomId);
      const text=encodeURIComponent(`🏎️ KIYI 2.1 — Forza Gece Parkuru 1v1!\nTıkla direkt aynı odaya bağlan (${mp.roomId}):\n${url}`);
      window.open(`https://api.whatsapp.com/send?text=${text}`,'_blank');
    };
  }
  /* FIX: İnternet üzerinden gerçek P2P (WebRTC DataChannel, manuel kod alışverişi).
     Kopyala/WhatsApp yolu yalnızca oda bağlantısı paylaşıyordu; iki farklı cihaz
     birbirine asla bağlanamıyordu. TURN gerekiyorsa ?turn=urls|kullanici|sifre ile eklenir. */
  const webrtcBtn=$('mpWebrtcBtn');
  if(webrtcBtn){
    webrtcBtn.onclick=async()=>{
      audio.unlock();
      try{
        if(mp.isHost){
          const offer=await mp.createOfferCode();
          if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(offer).catch(()=>{});
          const answer=prompt('Teklif kodu panoğa kopyalandı. Rakibe gönderin. Rakibin dönüş yanıt kodunu buraya yapıştırın:',offer);
          if(answer)await mp.acceptAnswerCode(answer);
        }else{
          const offer=prompt('Host teklif kodunu buraya yapıştırın:');
          if(!offer)return;
          const answer=await mp.acceptOfferCode(offer);
          if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(answer).catch(()=>{});
          prompt("Yanıt kodu hazır ve panoğa kopyalandı. Host'a gönderin:",answer);
        }
        toast('📡 Kod alışverişi tamam — bağlantı kurulunca bildirim alırsınız.');
      }catch(err){toast('⚠️ WebRTC hatası: '+err.message);}
    };
  }
  mp.on('webrtc_open',()=>{toast('📡 İnternet üzerinden rakip bağlandı!');if(progress.data.sound&&synth.playCoin)synth.playCoin();});
}
let gyroEnabled=false,gyroSteer=0,gyroZero=null,gyroRawAngle=0,gyroListening=false,lastMapDraw=0;
function readGyroAxis(ev){
  const ang=typeof screen!=='undefined'&&screen.orientation&&Number.isFinite(screen.orientation.angle)?screen.orientation.angle:(typeof window.orientation==='number'?window.orientation:0);
  const norm=((ang%360)+360)%360;
  if(norm===90)return Number.isFinite(ev.beta)?ev.beta:0;
  if(norm===270)return Number.isFinite(ev.beta)?-ev.beta:0;
  if(norm===180)return Number.isFinite(ev.gamma)?-ev.gamma:0;
  return Number.isFinite(ev.gamma)?ev.gamma:0;
}
function onDeviceOrientation(ev){
  if(!gyroEnabled)return;
  const val=readGyroAxis(ev);
  if(!Number.isFinite(val))return;
  gyroRawAngle=val;
  if(gyroZero===null)gyroZero=val;
  const delta=val-gyroZero;
  const dead=3.2,maxTilt=26.0;
  let target=0;
  if(Math.abs(delta)>dead){
    const mag=C.clamp((Math.abs(delta)-dead)/(maxTilt-dead),0,1);
    // Smooth progressive curve: precise around center, crisp full lock at +-26 deg
    target=Math.sign(delta)*(mag*0.42+mag*mag*0.58);
  }
  gyroSteer+=(target-gyroSteer)*0.30;
  const th=$('gyroThumb');
  if(th)th.style.left=(50+gyroSteer*44)+'%';
}
function syncGyroUI(){
  const btn=$('gyroBtn');if(btn){btn.classList.toggle('gyro-on',gyroEnabled);btn.setAttribute('aria-pressed',String(gyroEnabled));}
  const bar=$('gyroHudBar');if(bar)bar.hidden=!gyroEnabled;
  const ctrl=$('controls');if(ctrl)ctrl.dataset.gyro=String(gyroEnabled);
  const chk=$('gyroSetting');if(chk)chk.checked=gyroEnabled;
}
async function setGyroMode(enable,silent=false){
  if(!enable){
    gyroEnabled=false;gyroSteer=0;gyroZero=null;
    progress.data.settings.gyro=false;progress.save();
    syncGyroUI();
    if(!silent)toast('🧭 Jiroskop kapatıldı · Dokunmatik aktif.');
    return false;
  }
  if(typeof window==='undefined'||!('DeviceOrientationEvent' in window)){
    gyroEnabled=false;progress.data.settings.gyro=false;progress.save();syncGyroUI();
    if(!silent)toast('🧭 Bu cihazda jiroskop sensörü bulunamadı.');
    return false;
  }
  try{
    if(typeof DeviceOrientationEvent.requestPermission==='function'){
      const perm=await DeviceOrientationEvent.requestPermission();
      if(perm!=='granted'){
        gyroEnabled=false;progress.data.settings.gyro=false;progress.save();syncGyroUI();
        if(!silent)toast('🧭 Jiroskop izni reddedildi.');
        return false;
      }
    }
  }catch{
    gyroEnabled=false;progress.data.settings.gyro=false;progress.save();syncGyroUI();
    if(!silent)toast('🧭 Jiroskop izni alınamadı (HTTPS gerekli).');
    return false;
  }
  if(!gyroListening){
    window.addEventListener('deviceorientation',onDeviceOrientation,true);
    gyroListening=true;
  }
  gyroEnabled=true;gyroZero=null;gyroSteer=0;
  progress.data.settings.gyro=true;progress.save();
  syncGyroUI();
  if(!silent)toast('🧭 Jiroskop AÇIK! Telefonu direksiyon gibi eğ (Sıfırla ile ortala).');
  return true;
}
function calibrateGyro(){
  gyroZero=Number.isFinite(gyroRawAngle)?gyroRawAngle:null;
  gyroSteer=0;
  toast('🧭 Jiroskop merkezi sıfırlandı!');
}
function showEventBanner(t,c='#fbbf24'){const b=$('eventBanner');if(!b)return;b.textContent=t;b.style.borderColor=c;b.style.boxShadow=`0 0 35px ${c}, 0 12px 30px rgba(0,0,0,0.8)`;b.hidden=false;if(bannerTimer)clearTimeout(bannerTimer);bannerTimer=setTimeout(()=>{b.hidden=true;},1800);}
function flashScreen(){const o=$('flashOverlay');if(!o)return;o.hidden=false;o.classList.add('active');setTimeout(()=>{o.classList.remove('active');setTimeout(()=>{o.hidden=true;},160);},60);}
function cycleRadio(){audio.unlock();if(!radio)radio=new F.KiyiRadio(audio.ctx);else if(audio.ctx)radio.setAudioContext(audio.ctx);const st=radio.cycleStation();toast(st.name||'RADYO');}
function cycleCamera(){
  if(!renderer||!renderer.camera)return;
  if(renderer.resetCameraDrag)renderer.resetCameraDrag();
  if(renderer.autoCam){
    renderer.autoCam=false;
    renderer.camera.setMode(0);
    const ob=$('orbitCamBtn');if(ob)ob.setAttribute('aria-pressed','false');
    toast('🎥 KAMERA: GECE GEÇİT TAKİP');
    return;
  }
  const cur=renderer.camera.mode||0;
  if(cur===2){
    renderer.autoCam=true;
    const ob=$('orbitCamBtn');if(ob)ob.setAttribute('aria-pressed','true');
    toast('🎥 KAMERA: SİNEMATİK ORBİT (SÜRÜKLEYEREK DÖNDÜR)');
    return;
  }
  const m=renderer.camera.cycleMode();
  const names=['🎥 KAMERA: GECE GEÇİT TAKİP','🎥 KAMERA: YAKIN AKSİYON','🎥 KAMERA: KAPUT / 1. ŞAHIS'];
  toast(names[m]||'KAMERA');
}
const ENV_ORDER=['underpass','morning','tropic','golden','blue'];
const ENV_LABELS={underpass:'🌃 Gece Geçit',morning:'🌅 Sabah',tropic:'☀ Tropik',golden:'🌇 Altın',blue:'🌙 Mavi Saat'};
function setEnvironmentMode(id,silent=false){
  if(!renderer||!renderer.setEnvironment)return;
  const active=renderer.setEnvironment(id);
  document.querySelectorAll('[data-env]').forEach(b=>{const on=b.dataset.env===active;b.setAttribute('aria-pressed',String(on));b.classList.toggle('is-active',on);});
  const mb=$('envCycleMobile');if(mb)mb.textContent=ENV_LABELS[active]||active;
  if(!silent)toast('Atmosfer: '+(ENV_LABELS[active]||active));
}
function toggleOrbitCam(){
  if(!renderer)return;
  renderer.autoCam=!renderer.autoCam;
  const ob=$('orbitCamBtn');if(ob)ob.setAttribute('aria-pressed',String(renderer.autoCam));
  toast(renderer.autoCam?'Sinematik Orbit Kamera AÇIK':'Takip Kamerası AÇIK');
}
const tickBefore={x:0,y:0,z:0,yaw:0,pitch:0,roll:0,steer:0,nitro:100,wheelSpin:0,speed:0,vx:0,vz:0};function copyPose(d,s){d.x=s.x;d.y=s.y;d.z=s.z;d.yaw=s.yaw||0;d.pitch=s.pitch||0;d.roll=s.roll||0;d.steer=s.steer||0;d.nitro=s.nitro??100;d.wheelSpin=s.wheelSpin||0;d.speed=s.speed||0;d.vx=s.vx||0;d.vz=s.vz||0;return d;}let previousPose=copyPose(tickBefore,vehicle.s);
/* PHASE 0 integration: one bus fans a collision out to camera, audio, haptics, screen and VFX (§7.5, §40). */
const F=KiyiFeedback,bus=new F.Bus(),synth=new F.AudioSynthesizer();let impactEnd=0,annotationEnd=0,lastImpact=null,fps=0,fpsAcc=0,fpsFrames=0,frameMs=0;const debugMode=new URLSearchParams(location.search).has('debug');
/* AUD-02 — engine bus + six procedural collision categories (§7.8). No external assets: the CSP
   blocks every remote resource, so every sound is synthesised from one shared noise buffer. */
const audio={ctx:null,noise:null,scrapeGain:null,shots:0,
unlock(){try{if(!this.ctx){const A=window.AudioContext||window.webkitAudioContext;if(!A)return;this.ctx=new A();
this.master=this.ctx.createGain();this.master.gain.value=1;this.master.connect(this.ctx.destination);
this.sfx=this.ctx.createGain();this.sfx.gain.value=1;this.sfx.connect(this.master);
this.osc=this.ctx.createOscillator();this.osc.type='sawtooth';this.filter=this.ctx.createBiquadFilter();this.filter.type='lowpass';this.gain=this.ctx.createGain();this.gain.gain.value=0;this.osc.connect(this.filter);this.filter.connect(this.gain);this.gain.connect(this.master);this.osc.start();
const n=this.ctx.sampleRate*.6|0,buf=this.ctx.createBuffer(1,n,this.ctx.sampleRate),ch=buf.getChannelData(0);let seed=1337;for(let i=0;i<n;i++){seed=(seed*1664525+1013904223)>>>0;ch[i]=seed/2147483648-1;}this.noise=buf;
const sg=this.ctx.createGain();sg.gain.value=0;const sf=this.ctx.createBiquadFilter();sf.type='bandpass';sf.frequency.value=1800;sf.Q.value=4;const src=this.ctx.createBufferSource();src.buffer=buf;src.loop=true;src.connect(sf);sf.connect(sg);sg.connect(this.master);src.start();this.scrapeGain=sg;
}synth.initContext(this.ctx);this.ctx.resume().catch(()=>{})}catch{}},
CATEGORIES:{METAL_LIGHT:{type:'bandpass',freq:2400,q:1.2,decay:.13,gain:.055},METAL_HEAVY:{type:'bandpass',freq:760,q:.9,decay:.4,gain:.095},GLASS:{type:'highpass',freq:4600,q:.7,decay:.24,gain:.05},TIRE:{type:'bandpass',freq:1150,q:2.6,decay:.3,gain:.042},BODY:{type:'lowpass',freq:240,q:.7,decay:.32,gain:.1,thud:true},SCRAPE:{type:'bandpass',freq:1800,q:4,decay:.2,gain:.035}},
/* One-shot impact layer. Both level and pitch scale with impact magnitude. */
collision(category,magnitude=1){if(!this.ctx||!this.noise||!progress.data.sound)return false;const c=this.CATEGORIES[category];if(!c)return false;const t=this.ctx.currentTime,m=C.clamp(magnitude,0,1),src=this.ctx.createBufferSource();src.buffer=this.noise;src.playbackRate.value=.7+m*.7;const f=this.ctx.createBiquadFilter();f.type=c.type;f.frequency.value=c.freq*(.75+m*.5);f.Q.value=c.q;const g=this.ctx.createGain(),peak=c.gain*(.35+m*.65),dur=c.decay*(.7+m*.6);g.gain.setValueAtTime(peak,t);g.gain.exponentialRampToValueAtTime(.0008,t+dur);src.connect(f);f.connect(g);g.connect(this.sfx);src.start(t);src.stop(t+dur+.02);src.onended=()=>{src.disconnect();f.disconnect();g.disconnect()};
if(c.thud){const o=this.ctx.createOscillator(),og=this.ctx.createGain();o.type='sine';o.frequency.setValueAtTime(95*(.8+m*.5),t);o.frequency.exponentialRampToValueAtTime(42,t+dur);og.gain.setValueAtTime(peak*.9,t);og.gain.exponentialRampToValueAtTime(.0008,t+dur);o.connect(og);og.connect(this.sfx);o.start(t);o.stop(t+dur+.02);o.onended=()=>{o.disconnect();og.disconnect()};}
this.shots++;return true;},
/* Sustained scrape while the body slides along a surface. */
scrape(intensity){if(!this.ctx||!this.scrapeGain)return;this.scrapeGain.gain.setTargetAtTime(progress.data.sound&&!overlay?C.clamp(intensity,0,1)*.05:0,this.ctx.currentTime,.06);},
update(){if(!this.ctx)return;const t=this.ctx.currentTime;this.gain.gain.setTargetAtTime(0,t,.08);const active=progress.data.sound&&!overlay&&race?.status==='running';if(active){const s=vehicle.s,spdKmh=Math.abs(s.speed||0)*3.6,gear=Math.min(5,Math.max(1,1+Math.floor(spdKmh/42))),isPro=race?.mode==='pro_circuit',gY=C.groundAt(s.x,s.z,isPro,s.y);synth.update(1/60,{speed:s.speed,vx:s.vx,vz:s.vz,slip:s.slip,boost:s.boost,throttle:input.throttle||0,brake:input.brake||0,gear,shape:vehicle.spec?.shape||0,grounded:(s.y||0)<=gY+0.28,active:true});}else{synth.update(1/60,{speed:0,throttle:0,driftFactor:0,active:false});}},
playDriftCombo(combo){
  if(!this.ctx||!progress.data.sound)return;
  const t=this.ctx.currentTime;
  const freqs=[440,554,659,880,1108];
  const f=freqs[Math.min(freqs.length-1,Math.max(0,(combo||1)-1))];
  const o=this.ctx.createOscillator();o.type='triangle';o.frequency.setValueAtTime(f,t);
  const g=this.ctx.createGain();g.gain.setValueAtTime(0.12,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.18);
  o.connect(g);g.connect(this.master);o.start(t);o.stop(t+0.2);
},
playDriftBank(earned){
  if(!this.ctx||!progress.data.sound)return;
  const t=this.ctx.currentTime;
  for(let i=0;i<3;i++){
    const o=this.ctx.createOscillator();o.type='sine';
    o.frequency.setValueAtTime(523.25*(i===0?1:i===1?1.25:1.5),t+i*0.07);
    const g=this.ctx.createGain();g.gain.setValueAtTime(0.15,t+i*0.07);g.gain.exponentialRampToValueAtTime(0.001,t+i*0.07+0.25);
    o.connect(g);g.connect(this.master);o.start(t+i*0.07);o.stop(t+i*0.07+0.27);
  }
},
playDriftFail(){
  if(!this.ctx||!progress.data.sound)return;
  const t=this.ctx.currentTime;
  const o=this.ctx.createOscillator();o.type='sawtooth';
  o.frequency.setValueAtTime(180,t);o.frequency.exponentialRampToValueAtTime(65,t+0.35);
  const g=this.ctx.createGain();g.gain.setValueAtTime(0.18,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.38);
  o.connect(g);g.connect(this.master);o.start(t);o.stop(t+0.4);
},
playNearMiss(){
  if(!this.ctx||!progress.data.sound)return;
  const t=this.ctx.currentTime;
  const o=this.ctx.createOscillator();o.type='sine';
  o.frequency.setValueAtTime(320,t);o.frequency.exponentialRampToValueAtTime(680,t+0.1);o.frequency.exponentialRampToValueAtTime(240,t+0.25);
  const g=this.ctx.createGain();g.gain.setValueAtTime(0.14,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.28);
  o.connect(g);g.connect(this.master);o.start(t);o.stop(t+0.3);
},
beep(){if(!this.ctx||!progress.data.sound)return;const t=this.ctx.currentTime,o=this.ctx.createOscillator(),g=this.ctx.createGain();o.frequency.setValueAtTime(520,t);o.frequency.exponentialRampToValueAtTime(1040,t+.15);g.gain.setValueAtTime(.045,t);g.gain.exponentialRampToValueAtTime(.001,t+.3);o.connect(g);g.connect(this.sfx||this.ctx.destination);o.start();o.stop(t+.31);o.onended=()=>{o.disconnect();g.disconnect()}}};
/* HAP-01 — gamepad rumble with a mobile vibrate fallback (§7.9). */
function haptic(profile){if(!profile||progress.data.settings?.haptics===false)return false;try{const pads=navigator.getGamepads?.()||[];for(const p of pads)if(p?.connected&&p.vibrationActuator){p.vibrationActuator.playEffect('dual-rumble',{startDelay:0,duration:profile.duration,strongMagnitude:profile.strong,weakMagnitude:profile.weak}).catch(()=>{});return true;}if(navigator.vibrate){navigator.vibrate(Math.round(profile.duration*.6));return true;}}catch{}return false;}
/* UI-01 — screen feedback layer (§7.7). Edge vignette only: the road is never fully hidden. */
function screenFeedback(profile,reduced){if(!profile||profile.mode==='none')return false;const mode=reduced?(profile.mode==='none'?'none':'outline'):profile.mode;if(mode==='none')return false;const el=$('impact');if(!el)return false;el.dataset.mode=mode;document.body.dataset.impact=mode;impactEnd=performance.now()+profile.duration*1000;return true;}
function clearScreenFeedback(){const el=$('impact');if(el)el.removeAttribute('data-mode');delete document.body.dataset.impact;impactEnd=0;}
/* FB-01 — drain this step's contacts and drive every feedback channel (§40 game feel stack). */
function feedback(){const s=vehicle.s,set=progress.data.settings||{},shakeScale=renderer?.reduced?0:C.clamp(set.shake??1,0,1),reducedVfx=set.reducedVfx===true||!!renderer?.reduced;
for(const c of s.contacts){const payload=bus.collision(c);if(!payload)continue;const pf=payload.profile,mag=C.clamp(c.approachSpeed/26,.18,1);
if(renderer&&shakeScale>0)renderer.camera.impact(pf.shake,shakeScale);
for(const cat of pf.audio)audio.collision(cat,mag);
synth.playImpact(payload.severity);
haptic(pf.haptic);screenFeedback(pf.screen,reducedVfx);
if(renderer&&!reducedVfx)renderer.particles.burst(c.x,c.y,c.z,c.normal[0],c.normal[1],pf.vfx.sparks,pf.vfx.smoke,mag,pf.vfx.debris||(pf.vfx.sparks>20?4:0));
if(pf.annotation&&performance.now()>annotationEnd){toast(pf.annotation);annotationEnd=performance.now()+1400;}
lastImpact=payload;damageChanged();}
if(s.scrape>.08){if(renderer&&!reducedVfx)renderer.particles.trail(s.x,s.y,s.z,s.scrape);audio.scrape(s.scrape);}else audio.scrape(0);
if(renderer&&!reducedVfx&&Math.abs(s.slip||0)>0.24&&Math.abs(s.speed||0)>9&&(s.y||0)<=C.groundAt(s.x,s.z,race?.mode==='pro_circuit',s.y)+0.25){const sy=Math.sin(s.yaw||0),cy=Math.cos(s.yaw||0),rx=cy,rz=sy,bx=s.x-sy*1.32,bz=s.z+cy*1.32,inten=C.clamp((Math.abs(s.slip)-0.20)*1.6,0.2,1);for(const side of[-0.82,0.82])if(Math.random()<0.45*inten)renderer.particles.trail(bx+rx*side,s.y,bz+rz*side,inten*0.75);}}
/* PERF-01 — developer overlay, enabled with ?debug=1 and never shown in a normal session (§23). */
function debugView(){if(!debugMode)return;const el=$('debug');if(!el)return;el.hidden=false;const s=vehicle.s,st=renderer?.stats||{draws:0,triangles:0},dm=vehicle.damage;
el.textContent='FPS '+fps.toFixed(0)+'   FRAME '+frameMs.toFixed(2)+' ms\nSPEED '+(Math.abs(s.speed)*3.6).toFixed(0)+' km/h   NITRO '+s.nitro.toFixed(0)+'%\nPOS '+s.x.toFixed(1)+' / '+s.z.toFixed(1)+'   '+C.district(s.x,s.z)+'\nSURFACE '+(C.onRoad(s.x,s.z)?'ASPHALT':'OFFROAD')+'   RACE '+(race?race.mode+' '+race.status:'-')+'\nDAMAGE '+dm.state+' '+dm.total.toFixed(0)+'/100   HITS '+dm.impacts+'   RECOVER '+s.recovery.toFixed(2)+'s\nDRAWS '+st.draws+'   TRIS '+Math.round(st.triangles||0)+'   PARTICLES '+(renderer?.particles.count||0)+'\nLAST '+(lastImpact?lastImpact.severityName+' '+lastImpact.zone+' -'+Math.round((1-lastImpact.retention)*100)+'%':'-');}
function clear(){keys.clear();touches.clear();commands.length=0;input={throttle:0,brake:0,steer:0,handbrake:false,nitro:false};padNeutral=true;joySteer=0;joyActive=false;joyTouchId=null;const js=$('joyStick');if(js)js.style.transform='translate(0px,0px)';const jz=$('joystickZone');if(jz)jz.classList.remove('active');document.querySelectorAll('[data-input]').forEach(b=>b.dataset.active='false')}
function toast(text){$('toast').textContent=text;$('toast').hidden=false;toastEnd=performance.now()+2600;$('announce').textContent=text}
function show(s){overlay=s;clear();acc=0;copyPose(tickBefore,vehicle.s);previousPose=tickBefore;for(const id of['menu','garage','goals','pause','result','fatal'])$(id).hidden=id!==s;$('hud').hidden=!(race&&(!s||s==='pause'||s==='result'));$('controls').hidden=!!s;document.body.dataset.driving=String(!s);$('countdown').hidden=!!s||race?.status!=='countdown';$('route').hidden=true;if(renderer)renderer.snap=true;const f={menu:'play',garage:'garageClose',goals:'goalsClose',pause:'resume',result:'retry',fatal:'reload'}[s];if(f)setTimeout(()=>$(f).focus({preventScroll:true}),0)}
const car=()=>C.CARS.find(c=>c.id===progress.data.selected)||C.CARS[0];function tune(){const tuning=progress.data.tuning?.[car().id]||progress.data.upgrades[car().id];vehicle.tune(car(),progress.data.upgrades[car().id],tuning);vehicle.damage.load(progress.data.fleet[car().id]);renderer?.setCar(car(),C.PAINTS[progress.data.paint],tuning);renderer?.setDamage(vehicle.damage);}
function saveCondition(){progress.storeCondition(vehicle.spec.id,vehicle.damage);if(conditionDirty){progress.save();conditionDirty=false;}renderer?.setDamage(vehicle.damage);}
function damageChanged(){progress.storeCondition(vehicle.spec.id,vehicle.damage);conditionDirty=true;renderer?.setDamage(vehicle.damage);}

const DRIVER_LEVELS=[
  {lvl:1,title:'ÇAYLAK SÜRÜCÜ',reqRep:0},
  {lvl:2,title:'SOKAK MERAKLISI',reqRep:250},
  {lvl:3,title:'GECE KOŞUCUSU',reqRep:600},
  {lvl:4,title:'VİRAJ USTASI',reqRep:1200},
  {lvl:5,title:'ASFALT HAKİMİ',reqRep:2000},
  {lvl:6,title:'EFSANE PİLOT',reqRep:3200},
  {lvl:7,title:'KIYI KRALI',reqRep:5000}
];
function getDriverLevelInfo(rep=0){
  if(C.getDriverLevel){
    const dl=C.getDriverLevel(rep);
    return {lvl:dl.level,title:dl.title,percent:dl.progressPct,next:dl.nextXp};
  }
  let cur=DRIVER_LEVELS[0],next=DRIVER_LEVELS[1];
  for(let i=0;i<DRIVER_LEVELS.length;i++){
    if(rep>=DRIVER_LEVELS[i].reqRep){
      cur=DRIVER_LEVELS[i];
      next=DRIVER_LEVELS[i+1]||null;
    }
  }
  let pct=100;
  if(next){
    const range=next.reqRep-cur.reqRep;
    const prog=rep-cur.reqRep;
    pct=Math.min(100,Math.max(5,Math.round((prog/range)*100)));
  }
  return {lvl:cur.lvl,title:cur.title,percent:pct,next};
}
function calcPR(carId,upgradeLevel=0){
  if(C.calculatePR){
    return C.calculatePR(carId,upgradeLevel,progress.data.tuning?.[carId]||null);
  }
  const basePR={kivilcim:285,akim:340,yanki:415}[carId]||285;
  const delta={kivilcim:35,akim:40,yanki:45}[carId]||35;
  return basePR+(upgradeLevel||0)*delta;
}
const MODE_RECOMMENDED_PR={
  free:250,sprint:285,circuit:320,pro_circuit:380,trial:340,drift:360,speedtrap:380,elimination:400,outrun:420
};

function renderChapters(){
  const cg=$('chapterGrid');
  if(!cg)return;
  cg.innerHTML='';
  const activeIdx=progress.data.career?.activeChapter||0;
  const beaten=progress.data.career?.beatenBosses||[];
  C.CHAPTERS.forEach((ch,i)=>{
    const locked=progress.rep<ch.reqRep;
    const isBeaten=beaten.includes(ch.id)||beaten.includes(ch.boss);
    const isSelected=activeIdx===i;
    const btn=document.createElement('button');
    btn.className='chapter-card'+(isSelected?' active':'')+(locked?' locked':'');
    btn.setAttribute('aria-pressed',String(isSelected));
    btn.disabled=locked;
    btn.innerHTML='<div class="ch-num">0'+(i+1)+' · '+(locked?'🔒 '+ch.reqRep+' REP':(isBeaten?'👑 MAĞLUP EDİLDİ':'⚔️ BOSS'))+'</div>'
      +'<div class="ch-name">'+ch.title.replace(/^BÖLÜM \d+:\s*/,'')+'</div>'
      +'<div class="ch-meta"><span>'+ch.sub+'</span><span class="ch-boss '+(isBeaten?'beaten':'')+'">'+(isBeaten?'👑 ':'⚔️ ')+ch.boss+'</span></div>';
    btn.onclick=()=>{
      if(locked){
        toast('Bu bölge için en az '+ch.reqRep+' REP gerekiyor!');
        return;
      }
      progress.activeChapter=i;
      progress.save();
      menuRefresh();
      toast(ch.title+' seçildi!');
    };
    cg.append(btn);
  });
  const bossBtn=$('bossDuelBtn');
  if(bossBtn){
    const curCh=C.CHAPTERS[activeIdx]||C.CHAPTERS[0];
    const isCurLocked=progress.rep<curCh.reqRep;
    bossBtn.disabled=isCurLocked;
    const curBeaten=beaten.includes(curCh.id)||beaten.includes(curCh.boss);
    bossBtn.setAttribute('aria-pressed',String(isBossDuelActive));
    bossBtn.classList.toggle('active',isBossDuelActive);
    const bLabel=$('bossDuelLabel');
    if(bLabel)bLabel.textContent=isBossDuelActive?('⚔️ DÜELLO: '+curCh.boss):(curBeaten?('👑 BOSS: '+curCh.boss):('⚡ BOSS DÜELLOSU: '+curCh.boss));
  }
}
function getDailyProgress(){
  const today=new Date().toDateString();
  if(!progress.data.career)progress.data.career={podiums:0,cleanTrials:0,maxHeat:0,policeEscapes:0,beatenBosses:[],activeChapter:0,stars:{},driverLevel:1,driverXp:0,daily:null};
  if(!progress.data.career.daily||progress.data.career.daily.date!==today){
    progress.data.career.daily={date:today,claimed:[],progress:{}};
    progress.save();
  }
  return progress.data.career.daily;
}
function recordDailyProgress(type,amount=1){
  const d=getDailyProgress();
  if(type==='speed'){
    d.progress.speed=Math.max(d.progress.speed||0,amount);
  }else{
    d.progress[type]=(d.progress[type]||0)+amount;
  }
  progress.save();
}
function menuRefresh(){
  $('coins').textContent=progress.data.coins.toLocaleString('tr-TR');
  if($('rep'))$('rep').textContent=progress.rep.toLocaleString('tr-TR');
  $('carName').textContent=car().name;
  const lvlInfo=getDriverLevelInfo(progress.rep);
  if($('driverLevelTag'))$('driverLevelTag').textContent='LVL '+lvlInfo.lvl;
  if($('driverTitle'))$('driverTitle').textContent=lvlInfo.title;
  if($('driverXpBar'))$('driverXpBar').style.width=lvlInfo.percent+'%';
  if($('carPR'))$('carPR').textContent='PR '+calcPR(car().id,progress.data.upgrades[car().id]);
  $('quality').value=progress.data.quality;
  $('saveStatus').textContent=progress.writeBlocked?'Daha yeni kayıt korundu · yazma kapalı':!progress.persisted?'Kayıt yok · bu oturum geçici':progress.recovered?'Yedek kayıt kurtarıldı':progress.loadError?'Bozuk kayıt korundu · geçici başlangıç':'Bu tarayıcıda yerel kayıt';
  $('sound').textContent=progress.data.sound?'♪':'♪̸';
  const gs=S.goals(progress.data),availableLeague=gs.filter(g=>!g.claimed&&g.current>=g.target).length;
  const dProg=getDailyProgress(),dgList=C.getDailyGoals(dProg.date),availableDaily=dgList.filter(g=>!dProg.claimed.includes(g.id)&&(dProg.progress[g.type]||0)>=g.target).length;
  const totalAvailable=availableLeague+availableDaily;
  $('goalsOpen').innerHTML='<span>HEDEFLER <b>'+(gs.filter(g=>g.claimed).length+dProg.claimed.length)+'/'+(4+dgList.length)+'</b></span><span>'+(totalAvailable?totalAvailable+' ÖDÜL HAZIR →':'Topla · Yarış · Kazan →')+'</span>';
  $('goalsOpen').classList.toggle('available',totalAvailable>0);
  const tierEl=$('raceTier');
  if(tierEl){
    C.TIERS.forEach(t=>{
      const opt=tierEl.querySelector(`option[value="${t.id}"]`);
      if(opt){
        const locked=progress.rep<t.minRep;
        opt.disabled=locked;
        opt.textContent=locked?`${t.title} · KİLİTLİ (${t.minRep} REP)`:t.title;
      }
    });
    if(progress.rep<400)tierEl.value='1';
    else if(progress.rep<1200&&tierEl.value==='3')tierEl.value='2';
  }
  renderChapters();
  renderNextGoal(progress);
}
function getNextGoal(prog){
  const beaten=prog.data.career?.beatenBosses||[];
  const rep=prog.rep;
  const coins=prog.data.coins;
  const curCar=prog.data.selected;
  const pr=prog.getPR?prog.getPR(curCar):calcPR(curCar,prog.data.upgrades[curCar]);
  if(!beaten.includes('kizil_liman')&&!beaten.includes('DEMİR')){
    return{sub:'BÖLÜM 1 · KIZIL LİMAN',title:'⚔️ DEMİR DÜELLOSU',desc:"Kızıl Liman rıhtımında Demir'e meydan oku ve Bakır Hat vizesini kap.",btnText:'⚔️ DEMİR İLE DÜELLOYA BAŞLA ➔',action:'boss_0'};
  }
  if(rep<400){
    const need=400-rep;
    return{sub:'BÖLÜM 2 VİZESİ · BAKIR HAT',title:`⚡ BAKIR HAT VİZESİ (${rep}/400 REP)`,desc:`Bakır Hat'a geçmek için ${need} REP gerekiyor. Pist yarışlarında podyum gör ve rozet topla.`,btnText:'⚡ PİST YARIŞINA BAŞLA ➔',action:'race_circuit'};
  }
  if(!beaten.includes('bakir_hat')&&!beaten.includes('SİREN')){
    return{sub:'BÖLÜM 2 · BAKIR HAT',title:'⚔️ SİREN DÜELLOSU',desc:"Bakır Hat otoyolunda Siren ile kapış ve Çam Sırtı vizesini aç.",btnText:'⚔️ SİREN İLE DÜELLOYA BAŞLA ➔',action:'boss_1'};
  }
  const canUpg=prog.canUpgrade(curCar);
  if(canUpg.ok&&coins>=canUpg.cost){
    return{sub:'ATÖLYE & PERFORMANS',title:`🔧 MOTOR GÜNCELLEMESİ (${pr} PR)`,desc:`Aracının gücünü artırarak sonraki liglere hazırlan (${canUpg.cost} Kredi).`,btnText:'🔧 GARAJA GİT VE YÜKSELT ➔',action:'garage'};
  }
  if(rep<1200){
    const need=1200-rep;
    return{sub:'BÖLÜM 3 VİZESİ · ÇAM SIRTI',title:`⚡ ÇAM SIRTI VİZESİ (${rep}/1200 REP)`,desc:`Dağ touge rotalarına geçiş için ${need} REP topla.`,btnText:'🏎️ TOUGE DRIFT YARIŞI ➔',action:'race_drift'};
  }
  if(!beaten.includes('cam_sirti')&&!beaten.includes('KARASU')){
    return{sub:'BÖLÜM 3 · ÇAM SIRTI',title:'⚔️ KARASU DÜELLOSU',desc:'Çam Sırtı zirvesinde Karasu ile kapış.',btnText:'⚔️ KARASU İLE DÜELLOYA BAŞLA ➔',action:'boss_2'};
  }
  return{sub:'BÖLÜM 4 · TERSANE KOYU',title:'👑 KIYI EFSANESİ ŞAMPİYONLUĞU',desc:'Tüm şehir sokaklarının mutlak şampiyonu olmak için son düelloyu kazan.',btnText:'👑 FİNAL DÜELLOSU ➔',action:'boss_3'};
}
function renderNextGoal(prog){
  const goal=getNextGoal(prog);
  if(!goal)return;
  for(const prefix of['menu','result']){
    const sub=$(`${prefix}NextGoalSub`),title=$(`${prefix}NextGoalTitle`),desc=$(`${prefix}NextGoalDesc`),btn=$(`${prefix}NextGoalBtn`);
    if(sub)sub.textContent=goal.sub;
    if(title)title.textContent=goal.title;
    if(desc)desc.textContent=goal.desc;
    if(btn){
      btn.textContent=goal.btnText;
      btn.onclick=()=>{if(progress.data.sound)synth.playClick();executeNextGoal(goal.action);};
    }
  }
}
function executeNextGoal(action){
  if(!action)return;
  if(action.startsWith('boss_')){
    const chIdx=parseInt(action.split('_')[1],10);
    progress.activeChapter=chIdx;
    isBossDuelActive=true;
    start();
  }else if(action==='garage'){
    garage();
    show('garage');
  }else if(action.startsWith('race_')){
    const m=action.split('_')[1];
    isBossDuelActive=false;
    choose(m);
    start();
  }
}
function choose(id){
  mode=id;
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===id)));
  $('lapWrap').hidden=id!=='circuit'&&id!=='elimination'&&id!=='drift'&&id!=='pro_circuit';
  if($('tierWrap'))$('tierWrap').hidden=id==='free'||id==='pro_circuit';
  $('modeNote').hidden=id==='circuit';
  const old=progress.data.records[progress.key()];
  $('modeNote').textContent=id==='free'?'12 rozetin izini sür.':id==='sprint'?'Her kapı +7 saniye.':id==='pro_circuit'?'Özel Pro GP Pisti. Bağlantıyı arkadaşına ilet, P2P kapış!':id==='trial'?(old?'En iyi: '+C.formatTime(old.time):'İlk temiz turun hayaletin olacak.'):(C.MODES[id]?.sub||'');
  const mpP=$('mpPanel');
  if(mpP){
    mpP.hidden=id!=='pro_circuit';
    if(id==='pro_circuit'){
      setupMultiplayer();
      if(renderer&&!renderer.proCircuitMesh&&KiyiModels.getProCircuitBuffer){
        KiyiModels.getProCircuitBuffer().then(b=>{if(b&&renderer)renderer.loadProCircuit(b);}).catch(()=>{});
      }
      const slotIdx=(mp?mp.slot:0);
      const startPose=(C.GRID_SLOTS&&C.GRID_SLOTS[slotIdx])||{x:-3.8,z:146,yaw:0};
      vehicle.reset(startPose,true);
    }else if(overlay==='menu'){
      vehicle.reset(C.START,true);
    }
  }
}
function garage(){const d=progress.data;$('wallet').textContent=d.coins+' kredi · '+progress.rep+' REP · '+d.badges.length+'/12 rozet · '+(C.TIERS[progress.tier-1]?.name||'SOKAK');
const selPR=calcPR(d.selected,d.upgrades[d.selected]);
if($('garageCarPR'))$('garageCarPR').textContent='PR '+selPR;
const upgDeltaEl=$('prUpgradeDelta');
if(upgDeltaEl){
  if(d.upgrades[d.selected]<3){
    const nextDelta=calcPR(d.selected,d.upgrades[d.selected]+1)-selPR;
    upgDeltaEl.textContent='+'+nextDelta+' PR';
    upgDeltaEl.hidden=false;
  }else{
    upgDeltaEl.textContent='MAX PR';
    upgDeltaEl.hidden=false;
  }
}
previewObservers.forEach(o=>o.disconnect());previewObservers=[];$('cars').textContent='';C.CARS.forEach((c,i)=>{const owned=d.owned.includes(c.id),selected=d.selected===c.id,el=document.createElement('article');el.className='car'+(selected?' selected':'');el.innerHTML='<h3>'+c.name+'</h3><small>'+c.type+'</small><div class="card-pr">PR '+calcPR(c.id,d.upgrades[c.id])+'</div><div class="spec">'+Math.round(c.speed*(1+d.upgrades[c.id]*.025)*3.6)+' <span>km/h</span></div><p class="info">'+['Amerikan V8 klasiği. Güçlü tork, agresif çizgi.','Uzun düzlüklerin hızlı karakteri.','Dar virajlarda daha çevik.'][i]+'</p>';const b=document.createElement('button');b.dataset.car=c.id;b.className=selected?'':'primary';const check=progress.canBuy(c.id);if(selected){b.textContent='SEÇİLİ ARAÇ';b.disabled=true;}else if(owned){b.textContent='BU ARACI SEÇ';b.disabled=false;}else if(check.reason==='REP_LOCKED'){b.textContent='KİLİTLİ · '+c.reqRep+' REP';b.disabled=true;}else if(check.reason==='COINS_LOCKED'){b.textContent=c.price+' KREDİ · AÇ';b.disabled=true;}else{b.textContent=c.price+' KREDİ · AÇ';b.disabled=false;}b.onclick=()=>{saveCondition();if(progress.buy(c.id,true)){tune();garage();menuRefresh();toast(c.name+' hazır.')}};el.append(b);const cv=document.createElement('canvas');cv.className='car-preview';cv.setAttribute('aria-label',c.name+' araç modeli; sürükleyerek çevir');el.prepend(cv);$('cars').append(el);let angle=0,lastX=0,drag=false;const draw=()=>{if(!cv.isConnected)return;const rect=cv.getBoundingClientRect();if(rect.width<1)return;const w=Math.round(rect.width*2),h=Math.round(rect.height*2);if(cv.width!==w)cv.width=w;if(cv.height!==h)cv.height=h;KiyiModels.preview(cv,c,C.PAINTS[d.paint],angle,d.tuning?.[c.id]||d.upgrades[c.id]);};const ob=new ResizeObserver(draw);ob.observe(cv);previewObservers.push(ob);requestAnimationFrame(draw);cv.onpointerdown=e=>{lastX=e.clientX;drag=true;cv.setPointerCapture(e.pointerId)};cv.onpointermove=e=>{if(drag){angle+=(e.clientX-lastX)*.018;lastX=e.clientX;draw()}};cv.onpointerup=cv.onpointercancel=()=>drag=false});document.querySelectorAll('[data-paint]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.paint===d.paint)));document.querySelectorAll('[data-neon]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.neon===(d.neonColor||'#00f0ff'))));const l=d.upgrades[d.selected],upg=progress.canUpgrade(d.selected);$('level').textContent='MOTOR / SEVİYE '+l+' / 3'+(l<3?' (Gereken: '+(C.UPGRADE_REP[l]||0)+' REP)':'');if(l>=3){$('upgrade').textContent='TAM GELİŞTİRİLDİ';$('upgrade').disabled=true;}else if(upg.reason==='REP_LOCKED'){$('upgrade').textContent='KİLİTLİ · '+upg.reqRep+' REP';$('upgrade').disabled=true;}else if(upg.reason==='COINS_LOCKED'){$('upgrade').textContent='YÜKSELT · '+upg.cost+' KREDİ';$('upgrade').disabled=true;}else{$('upgrade').textContent='YÜKSELT · '+upg.cost;$('upgrade').disabled=false;}repairView();}
function start(){
  if(!ready)return;
  saveCondition();
  audio.unlock();
  tune();
  driftTracker.reset();
  if(vehicle.damage.stateIndex>=4){
    garage();show('garage');toast('Araç yürümüyor. Garajda onar veya başka araç seç.');return;
  }
  vehicle.reset(C.START,true);
  combat.reset(mode==='pro_circuit');
  lastPowerupKey='';
  smokeTimer=0;totalledTimer=0;renderer?.particles.clear();renderer?.camera.shake.reset();bus.log.length=0;lastImpact=null;clearScreenFeedback();
  const activeChIdx=progress.data.career?.activeChapter||0;
  const activeCh=C.CHAPTERS[activeChIdx]||C.CHAPTERS[0];
  const isBoss=!!isBossDuelActive;
  const selectedTier=+$('raceTier')?.value||1;
  const trackCircuit=(activeCh&&activeCh.circuit&&activeCh.circuit.length)?activeCh.circuit:C.CIRCUIT;
  const trackGates=(mode==='pro_circuit')?C.TRACK_PRO_CIRCUIT:(mode==='sprint')?C.SPRINT:trackCircuit;
  const laps=isBoss?activeCh.laps:(+$('laps')?.value||(mode==='pro_circuit'?2:activeCh.laps)||2);
  const raceMode=isBoss?'circuit':mode;
  race=new C.Race(raceMode,laps,selectedTier,trackGates,activeChIdx,isBoss);
  heat=new C.Heat();
  if(selectedTier===2)heat.points=50;else if(selectedTier===3)heat.points=140;
  heat.recompute();
  const bossCfg=isBoss?{name:activeCh.boss,car:activeCh.bossCar,color:activeCh.bossColor,isBoss:true}:null;
  rivals=(raceMode==='circuit'||raceMode==='elimination'||raceMode==='outrun')?new KiyiDynamics.PhysicalRivals(race.laps,bossCfg):null;
  traffic=(raceMode==='trial'||raceMode==='pro_circuit')?null:new KiyiDynamics.Traffic(8);
  if(raceMode==='trial'&&vehicle.damage.total>0)race.valid=false;
  if(raceMode==='pro_circuit'){
    if(!mp&&typeof KiyiMultiplayer!=='undefined')setupMultiplayer();
    const slotIdx=(mp?mp.slot:0);
    const startPose=(C.GRID_SLOTS&&C.GRID_SLOTS[slotIdx])||{x:-3.8,z:146,yaw:0};
    vehicle.reset(startPose,true);
    race.lastSafe={...startPose,y:0};
    if(mp&&mp.remoteRival){
      const peerSlot=slotIdx===0?1:0;
      const peerPose=(C.GRID_SLOTS&&C.GRID_SLOTS[peerSlot])||{x:3.8,z:154,yaw:0};
      mp.remoteRival.reset(peerPose);
    }
    if(mp&&mp.peerConnected&&mp.isHost){
      mp.startSynchronizedRace(race.laps);
    }
  }else if(raceMode!=='free'&&trackGates&&trackGates.length){
    const g=trackGates[0];
    vehicle.reset({x:g.x-g.nx*10,z:g.z-g.nz*10,yaw:Math.atan2(g.nx,-g.nz)},true);
  }
  copyPose(tickBefore,vehicle.s);previousPose=tickBefore;frames=[[0,5,146,0,0]];lastRecord=0;interval=.1;record=raceMode==='trial'?progress.data.records[progress.key()]||null:null;ghost=null;show(null);$('toast').hidden=true;toastEnd=0;
  if(isBoss)toast('⚔️ BÖLGE LİDERİ: '+activeCh.boss.toUpperCase()+' İLE DÜELLO!');
  else if(mode==='pro_circuit')toast(mp&&mp.peerConnected?'🏁 PRO GP PİSTİ: CANLI P2P YARIŞI!':'🏁 PRO GP PİSTİ: ZAMANA KARŞI & P2P LOBİSİ');
  else if(mode==='free')toast('Altın rozetler +40 kredi. Şehir senin.');
}
function toMenu(){
  if(hintFadeTimer){clearTimeout(hintFadeTimer);hintFadeTimer=0;}
  const h=$('hint');if(h)h.style.opacity='1';
  if($('bossHUD'))$('bossHUD').hidden=true;
  if($('mpGap'))$('mpGap').hidden=true;
  if($('threatAlert'))$('threatAlert').hidden=true;
  if($('shieldPill'))$('shieldPill').hidden=true;
  combat.reset(false);lastPowerupKey='';
  if(mp&&mp.remoteRival)mp.remoteRival.reset();
  if(synth&&synth.stopSiren)synth.stopSiren();
  saveCondition();race=null;heat=null;rivals=null;traffic=null;ghost=null;vehicle.reset(C.START,true);
  show('menu');menuRefresh();choose(mode);$('toast').hidden=true;toastEnd=0;
}
function pause(){if(!overlay&&race&&['running','countdown'].includes(race.status)){if(synth&&synth.stopSiren)synth.stopSiren();saveCondition();if($('forfeit'))$('forfeit').hidden=race.mode==='free';show('pause')}}
function finish(isForfeit=false,isBusted=false){
  if(rivals)race.position=rivals.position(race,vehicle.s);
  if(race?.mode==='pro_circuit'&&mp){
    race.position=getProCircuitPosition(race,vehicle.s,mp.remoteRival);
    mp.notifyFinish(race.elapsed,race.position||1);
  }
  const win=race.status==='finished',wrecked=vehicle.damage.stateIndex>=4;
  const selectedTier=race?.tier||+$('raceTier')?.value||1;
  const prevLvl=getDriverLevelInfo(progress.rep).lvl;
  const r=(win||isForfeit||wrecked||isBusted)?progress.finish(race,frames,{damage:vehicle.damage,tier:selectedTier,includeRepairs:true,deductRepair:true,forfeit:isForfeit,heat:heat,busted:isBusted||!!heat?.busted,isBoss:race?.isBoss,chapterIndex:race?.chapterIndex}):{reward:0,grossReward:0,repairCost:0,repEarned:0,netProfit:0,newBest:false};
  const invalid=race.mode==='trial'&&!race.valid;
  show('result');
  $('retry').textContent=(wrecked||isBusted)?'GARAJA GİT':'YENİDEN YARIŞ';
  $('toast').hidden=true;
  if($('bossHUD'))$('bossHUD').hidden=true;
  if(isForfeit){
    $('resultKicker').textContent='YARIŞTAN ÇEKİLDİN';
    $('resultTitle').textContent='GÜVENLİ LİMAN.';
    $('resultMsg').textContent='Risk almayıp aracı kenara çektin. Kısmi itibar korundu, çekici ve polis cezasından kurtuldun.';
  }else if(isBusted||r.busted){
    $('resultKicker').textContent='YAKALANDIN / BUSTED';
    $('resultTitle').textContent='POLİS / BASKI.';
    $('resultMsg').textContent='Kıstırıldın ve yakalandın! Tüm yarış ödülü ve çarpanlar sıfırlandı, çekici faturası kesildi.';
  }else if(wrecked){
    $('resultKicker').textContent='ARAÇ SERVİS DIŞI';
    $('resultTitle').textContent='AĞIR HASAR / TOTALLED';
    $('resultMsg').textContent='Motor durdu ve pert oldu. Ödül sıfırlandı, çekici faturası kesildi. Garajda onarım gerekiyor.';
  }else if(win){
    recordDailyProgress('win',1);
    if(vehicle.damage.total<=5)recordDailyProgress('clean',1);
    if(race?.mode==='pro_circuit')recordDailyProgress('pro_gp',1);
    if(heat&&heat.level>=2)recordDailyProgress('heat',1);
    const isBossWon=race?.isBoss&&race.position===1;
    if(isBossWon){
      const ch=C.CHAPTERS[race.chapterIndex||0]||C.CHAPTERS[0];
      $('resultKicker').textContent='👑 BÖLGE LİDERİ MAĞLUP EDİLDİ!';
      $('resultTitle').textContent='BOSS MAĞLUP EDİLDİ: '+ch.boss+'!';
      let msg='Tebrikler! '+ch.title+' lideri '+ch.boss+' dize getirildi. ';
      if(r.bossDefeated&&r.bossDefeated.isFirstBeat){
        msg+='TEK SEFERLİK DEV ÖDÜL: +'+r.bossDefeated.bonusCredits+' Kredi, +'+r.bossDefeated.bonusRep+' REP ve '+r.bossDefeated.badgeId+' Rozeti kazanıldı! ';
      }
      if(heat&&heat.level>0)msg+='Heat L'+heat.level+' (x'+heat.multiplier.toFixed(1)+') çarpanı uygulandı! ';
      if(r.repairCost>0)msg+=('Hasar tamir faturası: -'+r.repairCost+' Kredi.');else msg+='Temiz sürüş!';
      $('resultMsg').textContent=msg;
    }else{
      const isProCircuit=race?.mode==='pro_circuit';
      const isP1=race?.position===1;
      $('resultKicker').textContent=isProCircuit?(isP1?'🏆 GP ZAFERİ (P1)':'🏁 GP İKİNCİLİĞİ (P2)'):(r.newBest?'YENİ KİŞİSEL REKOR':(rivals&&race.position<=3?'PODYUM SENİN':'ROTA TAMAMLANDI'));
      $('resultTitle').textContent=isProCircuit?(isP1?'1. SIRA / PODYUM ZİRVESİ':'2. SIRA / ÇEKİŞMELİ FİNİŞ'):(rivals?race.position+'. SIRA / 4':'ROTA SENİN.');
      let msg=isProCircuit?(isP1?'Mükemmel yarış çizgisi! Rakibini geride bırakıp damalı bayrağı ilk gören sen oldun.':'Harika mücadele! Aradaki farkı kapatmak için apeks noktalarına daha erken gir.'):(rivals?(race.position<=3?'Podyum bonusu dahil. ':'Viraj çıkışlarını daha iyi kullan. '):(r.newBest?'Hayaletin kaydedildi. ':'Krediler ve itibar garajına eklendi. '));
      if(heat&&heat.level>0)msg+='Heat L'+heat.level+' (x'+heat.multiplier.toFixed(1)+') çarpanı uygulandı! ';
      if(r.repairCost>0)msg+=('Hasar tamir faturası: -'+r.repairCost+' Kredi.');else msg+='Temiz sürüş!';
      $('resultMsg').textContent=msg;
    }
  }else{
    $('resultKicker').textContent='ZAMAN TÜKENDİ';
    $('resultTitle').textContent='BU KEZ OLMADI.';
    $('resultMsg').textContent=invalid?'Tur kayıt dışı veya araç hasarlı.':'Biraz daha erken frenle, kapıları sırayla geç.';
  }
  if(S.goals(progress.data).some(g=>!g.claimed&&g.current>=g.target))$('resultMsg').textContent+=' Hedefler menüsünde alınabilir ödülün var.';
  if(!progress.persisted)$('resultMsg').textContent+=' Kalıcı kayıt yok; ilerleme bu oturumla sınırlı.';
  $('resultTime').textContent=C.formatTime(race.elapsed);
  $('reward').textContent=(r.reward>=0?'+':'')+r.reward;
  if($('rewardCounter'))$('rewardCounter').textContent=(r.reward>=0?'+':'')+r.reward.toLocaleString('tr-TR')+' KR';
  if($('resultBreakdown'))$('resultBreakdown').textContent='+'+(r.grossReward||0)+' / -'+(r.repairCost||0)+' ('+(r.tierName||'T'+selectedTier)+')';
  if($('resultRep'))$('resultRep').textContent='+'+(r.repEarned||0)+' REP';
  if($('repCounter'))$('repCounter').textContent='+'+(r.repEarned||0).toLocaleString('tr-TR')+' REP';
  if($('resultHeatBonus'))$('resultHeatBonus').textContent=heat&&heat.level>0?('x'+heat.multiplier.toFixed(1)+' (L'+heat.level+')'):'x1.0';
  const stars=C.evaluateRaceStars?C.evaluateRaceStars(race,vehicle.damage,{driftScore:driftTracker?.bankedThisSession,targetDrift:race.targetDrift,totalSpeed:race.totalTrapSpeed}):{star1:win,star2:win&&(rivals?race.position<=3:true),star3:win&&(vehicle.damage.total<20),count:win?2:0,reasons:['Rotayı Tamamla','Podyum (İlk 3)','Temiz Sürüş']};
  if(progress.recordStars)progress.recordStars(progress.key()+'|'+race.mode,stars.count);
  if(win){setTimeout(()=>{if(progress.data.sound)synth.playVictory();},150);}
  function animateRoll(el,target,suffix,isCoin=false){
    if(!el)return;
    const start=0,t0=performance.now(),dur=1000;
    let lastSnd=0;
    function f(now){
      const p=Math.min((now-t0)/dur,1),ease=1-Math.pow(1-p,3);
      const val=Math.round(start+(target-start)*ease);
      el.textContent=(target>=0?'+':'')+val.toLocaleString('tr-TR')+suffix;
      if(isCoin&&target>0&&p<0.95&&(now-lastSnd>80)&&progress.data.sound){
        lastSnd=now;synth.playCoin();
      }
      if(p<1)requestAnimationFrame(f);
    }
    requestAnimationFrame(f);
  }
  animateRoll($('rewardCounter'),r.reward,' KR',true);
  animateRoll($('repCounter'),r.repEarned,' REP',false);
  const starSlots=[document.querySelector('.star-slot[data-star="1"]'),document.querySelector('.star-slot[data-star="2"]'),document.querySelector('.star-slot[data-star="3"]')];
  starSlots.forEach((slot,idx)=>{
    if(slot){
      slot.classList.remove('earned');
      const earned=idx===0?stars.star1:idx===1?stars.star2:stars.star3;
      if(earned){
        setTimeout(()=>{
          slot.classList.add('earned');
          if(progress.data.sound)synth.playStar(idx);
        },380+idx*350);
      }
    }
  });
  if($('starDesc1'))$('starDesc1').textContent=stars.reasons[0]||'Rotayı Tamamla';
  if($('starDesc2'))$('starDesc2').textContent=stars.reasons[1]||'Podyum Hedefi';
  if($('starDesc3'))$('starDesc3').textContent=stars.reasons[2]||'Temiz Sürüş';
  const curLvlInfo=getDriverLevelInfo(progress.rep);
  if(curLvlInfo.lvl>prevLvl){
    if($('newLevelNum'))$('newLevelNum').textContent=curLvlInfo.lvl;
    if($('newLevelTitle'))$('newLevelTitle').textContent=curLvlInfo.title;
    if($('levelUpBonusText'))$('levelUpBonusText').textContent='KAZANILAN BONUS: +2,500 KR & YENİ GARAJ PARÇASI';
    progress.addCoins(2500);
    const lum=$('levelUpModal');
    if(lum){
      setTimeout(()=>{
        lum.hidden=false;
        if(progress.data.sound)synth.playLevelUp();
      },1600);
    }
  }
  const state=vehicle.damage.state;
  if(wrecked){}else if(state!=='NONE'){
    let repair=false;
    if(win){
      if(vehicle.damage.stateIndex<=1)repair=vehicle.damage.repair('auto');
      else if(vehicle.damage.stateIndex===2)repair=vehicle.damage.repair('partial');
    }
    $('resultMsg').textContent+=' Hasar: '+state+(repair?' · yarış sonrası bakım uygulandı.':' · garajda onarım gerekiyor.');
  }
  if(synth&&synth.stopSiren)synth.stopSiren();
  damageChanged();saveCondition();audio.beep();menuRefresh();renderNextGoal(progress);
}
function reset(){if(!race||!race.respawn())return;const ls=race.lastSafe||C.START;const isPro=race.mode==='pro_circuit';const isFly=isPro&&Math.abs(ls.z-115.58)<6&&Math.abs(Math.sin(ls.yaw||0))>0.5;const safeY=isPro?C.groundAt(ls.x,ls.z,true,isFly?8.80:0):C.groundAt(ls.x,ls.z,false,0);vehicle.reset({...ls,y:safeY},true);if(vehicle.damage.stateIndex>=4){toast('Servis dışı araç yola dönüşle onarılmaz.');}if(race.status==='failed'){finish();return}show(null);toast(race.mode==='free'?'Yola döndün.':race.mode==='trial'?'Tur kayıt dışı · temiz tur için yeniden başla.':'Yola dönüldü · 3 saniye ceza.')}
function handleEvents(es){for(const e of es){if(e==='checkpoint')audio.beep();if(e==='go'){lastCountdownStep=0;if(progress.data.sound)synth.playCountdown(0,true);}if(e==='lap')toast('TUR '+(race.completedLaps+1)+' / '+race.laps);if(e==='radar'){const spd=Math.round(race.traps?.at(-1)||0);toast('RADAR: '+spd+' km/h');flashScreen();showEventBanner('📸 FOTO-RADAR: '+spd+' KM/S!','#00f0ff');recordDailyProgress('speed',spd);}if(e==='elimination')toast('BİR ARAÇ ELENDİ! KALAN: '+race.aliveCars);if(e==='finish'||e==='fail')finish()}}
function recordFrame(){if(race.mode!=='trial'||!race.valid)return;if(frames.length>=2999){frames=frames.filter((_,i)=>i%2===0);interval*=2}if(race.elapsed-lastRecord>=interval-.001||race.status==='finished'){const s=vehicle.s,f=[race.elapsed,s.x,s.z,s.y,s.yaw];if(frames.at(-1)?.[0]===race.elapsed)frames[frames.length-1]=f;else frames.push(f);lastRecord=race.elapsed}}
function tick(dt){copyPose(tickBefore,vehicle.s);const before=tickBefore;previousPose=before;const activeWorld=(race?.mode==='pro_circuit'||mode==='pro_circuit')?{buildings:C.PRO_CIRCUIT_BUILDINGS||[],props:C.PRO_CIRCUIT_PROPS||[],roads:C.ROADS,pickups:[],isProCircuit:true}:world;if(race.status==='running'){vehicle.step(input,dt,activeWorld);rivals?.step(dt,activeWorld,vehicle.s);traffic?.step(dt,activeWorld,vehicle.s);KiyiDynamics.collisions(vehicle,rivals,traffic);rivals?.advance(dt);
if(mp&&race.mode==='pro_circuit'){
  mp.sendState(vehicle,race,progress);
  if(mp.remoteRival&&mp.peerConnected){
    mp.remoteRival.step(dt);
    if(C.resolvePair)C.resolvePair(vehicle,mp.remoteRival.vehicle);
  }
}
if(vehicle.s.boostPadHit){if(progress.data.sound&&(synth.playBoostPad||synth.playCoin))(synth.playBoostPad?synth.playBoostPad():synth.playCoin());screenFeedback({mode:'outline',duration:0.26},progress.data.settings?.reducedVfx===true);if(renderer&&renderer.camera)renderer.camera.impact({duration:0.24,intensity:0.22,frequency:20,falloff:1.6},progress.data.settings?.shake??1);if(renderer&&!progress.data.settings?.reducedVfx)renderer.particles.burst(vehicle.s.x,vehicle.s.y+0.4,vehicle.s.z,0,1,16,0,0.85,0);if(navigator.vibrate&&progress.data.settings?.haptics!==false)try{navigator.vibrate(28);}catch{}showEventBanner('⚡ HIZ PEDİ! AŞIRI HIZ +N₂O','#00f0ff');}
const allowAiCombat=race.mode!=='free'&&race.mode!=='trial';
combat.step(dt,vehicle,rivals?.bots||[],traffic?.cars||[],race.mode==='pro_circuit',mp&&mp.peerConnected?mp.remoteRival:null,allowAiCombat);
handleCombatEvents();
if(vehicle.s.lastTakedown&&vehicle.s.lastTakedown.time!==lastTakedownTime){lastTakedownTime=vehicle.s.lastTakedown.time;progress.addCoins(1000);showEventBanner('💥 TAKEDOWN! +1.000 KREDİ','#ff0055');if(renderer&&renderer.camera)renderer.camera.impact({duration:0.45,amplitude:1.5,frequency:24},1.2);}
if(KiyiDynamics.checkSlipstream)KiyiDynamics.checkSlipstream(vehicle,(rivals?.bots||[]).concat(mp&&mp.remoteRival?[mp.remoteRival.view]:[]),dt);
if(adminState.godMode){vehicle.damage.reset();vehicle.s.contacts.length=0;}
if(adminState.infNitro){vehicle.s.nitro=100;if(input.nitro)vehicle.s.boost=true;}
/* FIX: drift puanı yalnızca aktif yarışta birikir. Yarış bittikten sonra donuk kalan
   poz/velocity slip'i puan üretip kasaya atıyordu — bitiş sonrası kredi sömürüsü ve
   ödül enflasyonu (test: 250 beklerken 2750). */
const dSnap=(race.status==='running')?driftTracker.update(vehicle,dt,rivals?.bots||[],world):driftTracker.snapshot();
for(const ev of dSnap.events){
  if(ev.type==='drift_level_up')audio.playDriftCombo(ev.combo);
  else if(ev.type==='drift_bank'){
    progress.data.coins+=Math.round(ev.earned*0.1);progress.data.rep+=Math.round(ev.earned*0.05);progress.save();menuRefresh();
    recordDailyProgress('drift',ev.earned);
    audio.playDriftBank(ev.earned);toast('Drift Kasaya Atıldı: +'+ev.earned.toLocaleString('tr-TR')+' PT');
  }else if(ev.type==='drift_fail')audio.playDriftFail();
  else if(ev.type==='near_miss'){audio.playNearMiss();vehicle.s.nitro=Math.min(100,(vehicle.s.nitro||0)+25);showEventBanner('⚡ TEĞET GEÇİŞ! +NITRO','#ffaa00');recordDailyProgress('near_miss',1);screenFeedback({mode:'outline',duration:0.25});}
}feedback();if(vehicle.s.boost&&renderer&&!progress.data.settings.reducedVfx&&!renderer.reduced){renderer.particles.nitroTrail(vehicle.s.x,vehicle.s.y,vehicle.s.z,vehicle.s.yaw,1,vehicle.s.pitch||0);}if(race.mode==='trial'&&vehicle.damage.total>0)race.valid=false;smokeTimer+=dt;if(!overlay&&Math.abs(vehicle.s.speed)>3&&$('hint')&&!hintFadeTimer){
  hintFadeTimer=setTimeout(()=>{const h=$('hint');if(h)h.style.opacity='0';},3000);
}
if(smokeTimer>=.15){smokeTimer=0;if(vehicle.damage.stateIndex>=3&&!progress.data.settings.reducedVfx&&!renderer.reduced){const s=vehicle.s;renderer.particles.burst(s.x+Math.sin(s.yaw)*1.5,s.y+.75,s.z-Math.cos(s.yaw)*1.5,0,1,0,vehicle.damage.stateIndex===4?2:1,.15);}}if(conditionDirty&&(conditionSaveTime+=dt)>=.75){saveCondition();conditionSaveTime=0;}if(heat&&race.mode!=='pro_circuit'){if(Math.abs(vehicle.s.speed)>35)heat.addInfraction('SPEEDING',dt*6);if(vehicle.s.contacts?.length>0){for(const c of vehicle.s.contacts)if(c.damage>0)heat.addInfraction('COLLISION',c.damage*1.5);}let policeDist=Infinity;if(traffic&&traffic.cars){if(heat.pursuit&&!traffic.cars.some(c=>c.profile?.isPolice)){const pCar=traffic.cars[1]||traffic.cars[0];if(pCar&&!pCar.isPolice){pCar.name='POLİS';pCar.color='#ffffff';pCar.profile=KiyiDynamics.AI_PROFILES.POLIS;pCar.isPolice=true;}}for(const b of traffic.cars){if(b.profile?.isPolice||b.isPolice){const d=Math.hypot(b.state.x-vehicle.s.x,b.state.z-vehicle.s.z);if(d<policeDist)policeDist=d;}}}const nearPursuer=(rivals?rivals.bots.some(b=>Math.hypot(b.state.x-vehicle.s.x,b.state.z-vehicle.s.z)<14):false)||(policeDist<14);heat.step(dt,Math.abs(vehicle.s.speed),vehicle.damage.stateIndex,nearPursuer);if(heat.pursuit&&Number.isFinite(policeDist)&&policeDist<85&&progress.data.sound&&!overlay){synth.setSirenIntensity(Math.max(0,1-policeDist/75));}else{synth.setSirenIntensity(0);}if(heat.busted){if(synth&&synth.stopSiren)synth.stopSiren();race.status='failed';finish(false,true);return;}}if(vehicle.damage.stateIndex>=4){totalledTimer+=dt;if(totalledTimer>=1.2){race.status='failed';finish();return;}}}const es=race.advance(dt,before,vehicle.s,rivals);if(race.status!=='countdown')recordFrame();handleEvents(es);if(overlay)return;if(race.mode!=='pro_circuit'){for(const b of C.PICKUPS)if(vehicle.s.y<3&&Math.hypot(b.x-vehicle.s.x,b.z-vehicle.s.z)<4.2&&progress.collect(b.id)){toast('ROZET '+progress.data.badges.length+'/12 · +40 KREDİ');audio.beep();recordDailyProgress('badges',1);}if(C.GRAFFITI)for(const g of C.GRAFFITI)if(vehicle.s.y<3&&Math.hypot(g.x-vehicle.s.x,g.z-vehicle.s.z)<4.2&&progress.collect(g.id)){toast('GRAFİTİ: '+g.name+' · +75 KREDİ');audio.beep()}}ghost=record?C.ghostAt(record.frames,race.elapsed):null}
const ctx=$('map').getContext('2d');function map(){ctx.clearRect(0,0,356,356);ctx.save();ctx.beginPath();ctx.arc(178,178,177,0,7);ctx.clip();ctx.fillStyle='#0c202c';ctx.fillRect(0,0,356,356);ctx.translate(178,178);if(race.mode==='pro_circuit'&&C.PRO_CIRCUIT_WAYPOINTS){ctx.scale(1.06,1.06);ctx.translate(6,-62);const wps=C.PRO_CIRCUIT_WAYPOINTS;ctx.strokeStyle='#334155';ctx.lineWidth=18;ctx.lineJoin='round';ctx.beginPath();wps.forEach((p,i)=>{if(i===0)ctx.moveTo(p.x,p.z);else ctx.lineTo(p.x,p.z);});ctx.closePath();ctx.stroke();ctx.strokeStyle='#38bdf8';ctx.lineWidth=4;ctx.beginPath();wps.forEach((p,i)=>{if(i===0)ctx.moveTo(p.x,p.z);else ctx.lineTo(p.x,p.z);});ctx.closePath();ctx.stroke();/* Highlight elevated bridge & flyover */ctx.strokeStyle='#fbbf24';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(0.14,72);ctx.lineTo(0.14,-4);ctx.stroke();ctx.strokeStyle='#f472b6';ctx.beginPath();ctx.moveTo(32,115.58);ctx.lineTo(-62.7,115.58);ctx.stroke();/* Start line */ctx.fillStyle='#ffffff';ctx.fillRect(-10,138,20,4);/* Boost pads */if(C.PRO_BOOST_PADS)for(const bp of C.PRO_BOOST_PADS){ctx.fillStyle=bp.y>4?'#f472b6':'#00f0ff';ctx.fillRect(bp.x-4,bp.z-4,8,8);}/* Blur Power-Up Orbs & Hazards */if(combat&&combat.orbs)for(const o of combat.orbs){if(o.cooldown>0)continue;const pm=C.POWERUP_TYPES[o.type];ctx.fillStyle=pm?pm.color:'#00f0ff';ctx.beginPath();ctx.arc(o.x,o.z,3.6,0,7);ctx.fill();}if(combat&&combat.mines)for(const m of combat.mines){ctx.fillStyle='#ff2828';ctx.beginPath();ctx.arc(m.x,m.z,4.8,0,7);ctx.fill();}if(combat&&combat.projectiles)for(const pr of combat.projectiles){ctx.fillStyle='#ff2a78';ctx.beginPath();ctx.arc(pr.x,pr.z,5.2,0,7);ctx.fill();}/* Next gate */if(race.target){ctx.fillStyle='#96f1e8';ctx.strokeStyle='#0f172a';ctx.lineWidth=2;ctx.beginPath();ctx.arc(race.target.x,race.target.z,8,0,7);ctx.fill();ctx.stroke();}/* Remote 1v1 rival dot */if(mp&&mp.remoteRival&&mp.remoteRival.state){const rs=mp.remoteRival.state;ctx.fillStyle='#ff2a6d';ctx.strokeStyle='#ffffff';ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(rs.x,rs.z,7,0,7);ctx.fill();ctx.stroke();}ctx.translate(vehicle.s.x,vehicle.s.z);ctx.rotate(vehicle.s.yaw);ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(8,9);ctx.lineTo(0,5);ctx.lineTo(-8,9);ctx.closePath();ctx.fillStyle='#fff1d2';ctx.strokeStyle='#0b1922';ctx.lineWidth=2.5;ctx.stroke();ctx.fill();ctx.restore();return;}ctx.scale(.72,.72);ctx.fillStyle='#235363';ctx.fillRect(-250,-250,38,500);ctx.strokeStyle='#668084';ctx.lineWidth=20;ctx.beginPath();for(const v of C.ROADS){ctx.moveTo(v,-210);ctx.lineTo(v,210);ctx.moveTo(-210,v);ctx.lineTo(210,v)}ctx.stroke();if(race.mode!=='free'){ctx.strokeStyle='#edbd7a';ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(5,146);for(const g of race.gates)ctx.lineTo(g.x,g.z);ctx.stroke();if(race.target){ctx.fillStyle='#96f1e8';ctx.beginPath();ctx.arc(race.target.x,race.target.z,8,0,7);ctx.fill()}}for(const b of C.PICKUPS)if(!progress.data.badges.includes(b.id)){ctx.fillStyle='#f4c26a';ctx.save();ctx.translate(b.x,b.z);ctx.rotate(Math.PI/4);ctx.fillRect(-4,-4,8,8);ctx.restore()}if(C.CITY_BOOST_PADS)for(const bp of C.CITY_BOOST_PADS){ctx.fillStyle='#00f0ff';ctx.fillRect(bp.x-4,bp.z-4,8,8);}if(combat&&combat.orbs)for(const o of combat.orbs){if(o.cooldown>0)continue;const pm=C.POWERUP_TYPES[o.type];ctx.fillStyle=pm?pm.color:'#00f0ff';ctx.beginPath();ctx.arc(o.x,o.z,4.2,0,7);ctx.fill();}if(combat&&combat.mines)for(const m of combat.mines){ctx.fillStyle='#ff2828';ctx.beginPath();ctx.arc(m.x,m.z,5.2,0,7);ctx.fill();}if(traffic)for(const bot of traffic.cars){ctx.fillStyle='#c2c7c4';ctx.fillRect(bot.state.x-3,bot.state.z-3,6,6);}if(rivals)for(const bot of rivals.bots){ctx.fillStyle=bot.color;ctx.beginPath();ctx.arc(bot.state.x,bot.state.z,6,0,7);ctx.fill();}if(ghost){ctx.fillStyle='#90eef2';ctx.beginPath();ctx.arc(ghost.x,ghost.z,6,0,7);ctx.fill()}ctx.translate(vehicle.s.x,vehicle.s.z);ctx.rotate(vehicle.s.yaw);ctx.beginPath();ctx.moveTo(0,-13);ctx.lineTo(9,10);ctx.lineTo(0,6);ctx.lineTo(-9,10);ctx.closePath();ctx.fillStyle='#fff1d2';ctx.strokeStyle='#102b32';ctx.lineWidth=3;ctx.stroke();ctx.fill();ctx.restore()}
function fireActivePowerup(){
  if(overlay||!race||race.status!=='running')return false;
  audio.unlock();
  const res=combat.firePlayer(vehicle,rivals?.bots||[],traffic?.cars||[],mp&&mp.peerConnected?mp.remoteRival:null);
  if(!res){toast('⚡ Önce yoldaki neon kürelerden güç topla!');return false;}
  if(mp&&mp.peerConnected&&race.mode==='pro_circuit'&&mp.sendPowerup){
    mp.sendPowerup(res.kind,vehicle);
  }
  handleCombatEvents();
  syncPowerupHUD();
  return true;
}
function handleCombatEvents(){
  const evs=combat.drainEvents();
  if(!evs.length)return;
  const snd=progress.data.sound,rvfx=progress.data.settings?.reducedVfx===true,shk=progress.data.settings?.shake??1;
  for(let i=0;i<evs.length;i++){
    const ev=evs[i],meta=C.POWERUP_TYPES[ev.kind];
    if(ev.type==='pickup'&&meta){
      if(snd&&synth.playPowerupPickup)synth.playPowerupPickup(ev.kind);
      if(navigator.vibrate&&progress.data.settings?.haptics!==false)try{navigator.vibrate(16);}catch{}
      if(renderer&&!rvfx)renderer.particles.burst(ev.x,ev.y+1.0,ev.z,0,1,12,0,0.65,0);
      toast(meta.icon+' '+meta.name+' ('+meta.label+') ALINDI · E / ATEŞLE');
    }else if(ev.type==='overcharge'){
      if(snd&&synth.playCoin)synth.playCoin();
      progress.addCoins(ev.reward||50);
      showEventBanner('⚡ SLOT DOLU! +N₂O & +50 KR','#00f0ff');
    }else if(ev.type==='fire'&&ev.owner==='player'&&meta){
      if(snd){
        if(ev.kind==='shunt'&&synth.playShuntFire)synth.playShuntFire();
        else if(ev.kind==='barge'&&synth.playBargeBlast)synth.playBargeBlast();
        else if(ev.kind==='shield'&&synth.playShieldOn)synth.playShieldOn();
        else if(ev.kind==='nitro'&&synth.playBoostPad)synth.playBoostPad();
        else if(ev.kind==='mine'&&synth.playMineDrop)synth.playMineDrop();
        else if(ev.kind==='repair'&&synth.playRepair)synth.playRepair();
      }
      if(navigator.vibrate&&progress.data.settings?.haptics!==false)try{navigator.vibrate(24);}catch{}
      if(ev.kind==='barge'||ev.kind==='nitro'){
        if(renderer&&renderer.camera)renderer.camera.impact({duration:0.24,intensity:0.22,frequency:19,falloff:1.7},shk);
      }
      showEventBanner(meta.icon+' '+meta.name+' · '+meta.label+'!',meta.color);
    }else if(ev.type==='shunt_hit'||ev.type==='barge_hit'||ev.type==='mine_hit'){
      if(snd&&synth.playMineBoom)synth.playMineBoom();
      const bonus=ev.reward||200;
      progress.addCoins(bonus);progress.rep+=75;progress.save();
      if(renderer&&!rvfx)renderer.particles.burst(ev.x,ev.y+0.8,ev.z,0,1,24,6,1.0,3);
      if(renderer&&renderer.camera)renderer.camera.impact({duration:0.26,intensity:0.24,frequency:22,falloff:1.6},shk);
      showEventBanner('🎯 '+String(ev.cause||'VURUŞ').toUpperCase()+' İSABET! +'+bonus+' KR','#ff2a78');
    }else if(ev.type==='shield_block'){
      if(snd&&synth.playShieldOn)synth.playShieldOn();
      if(renderer&&!rvfx)renderer.particles.burst(ev.x,ev.y+0.9,ev.z,0,1,18,0,0.8,0);
      if(ev.isPlayer)showEventBanner('🛡 KALKAN DARBEYİ EMİLDİ!','#00f0ff');
    }else if(ev.type==='missile_intercept'){
      if(snd&&synth.playMineBoom)synth.playMineBoom();
      if(renderer&&!rvfx)renderer.particles.burst(ev.x,ev.y,ev.z,0,1,20,4,0.9,0);
      showEventBanner('💥 FÜZE İMHA EDİLDİ!','#a855f7');
    }else if(ev.type==='repair'){
      damageChanged();
      if(renderer&&!rvfx)renderer.particles.burst(ev.x,ev.y+0.8,ev.z,0,1,14,0,0.6,0);
    }else if(ev.type==='player_hit'){
      if(snd&&synth.playMineBoom)synth.playMineBoom();
      damageChanged();
      screenFeedback({mode:'flash',duration:0.42},rvfx);
      if(renderer&&renderer.camera)renderer.camera.impact({duration:0.38,intensity:0.36,frequency:17,falloff:1.8},shk);
      if(renderer&&!rvfx)renderer.particles.burst(ev.x,ev.y+0.8,ev.z,0,1,26,8,1.0,4);
      haptic({duration:260,strong:0.8,weak:0.7});
      showEventBanner('💥 İSABET ALDIN! ('+String(ev.cause||'').toUpperCase()+')','#ff3838');
    }else if(ev.type==='incoming_lock'){
      if(snd&&synth.playLockWarning)synth.playLockWarning(ev.dist);
    }
  }
}
function syncPowerupHUD(){
  const hudEl=$('powerupHud');if(!hudEl)return;
  const hasAny=combat.slots.some(Boolean);
  hudEl.hidden=!hasAny&&race?.mode!=='pro_circuit';
  const key=combat.slots.join('|')+'#'+combat.activeSlot;
  if(key!==lastPowerupKey){
    lastPowerupKey=key;
    const slotBtns=hudEl.querySelectorAll('.pu-slot');
    for(let i=0;i<slotBtns.length;i++){
      const b=slotBtns[i],kind=combat.slots[i],meta=kind?C.POWERUP_TYPES[kind]:null;
      b.classList.toggle('filled',!!meta);
      b.classList.toggle('active',i===combat.activeSlot);
      b.style.setProperty('--pu-col',meta?meta.color:'#38bdf8');
      const ico=b.querySelector('.pu-ico'),lbl=b.querySelector('.pu-lbl');
      if(ico)ico.textContent=meta?meta.icon:'·';
      if(lbl)lbl.textContent=meta?meta.label:'BOŞ';
    }
    const fBtn=$('firePowerupBtn');
    if(fBtn){
      const ak=combat.slots[combat.activeSlot]||combat.slots.find(Boolean)||null;
      const am=ak?C.POWERUP_TYPES[ak]:null;
      fBtn.classList.toggle('armed',!!am);
      fBtn.style.setProperty('--pu-col',am?am.color:'#ff2a78');
      fBtn.innerHTML=am?('<b>'+am.icon+' '+am.label+'</b><small>ATEŞLE · E</small>'):'<b>BOŞ</b><small>E / Q</small>';
    }
  }
  const sp=$('shieldPill');
  if(sp){
    const st=vehicle.s.shieldTimer||0;
    sp.hidden=st<=0.05||!!overlay;
    if(!sp.hidden)sp.textContent='🛡 KALKAN AKTİF · '+st.toFixed(1)+'s';
  }
  const ta=$('threatAlert');
  if(ta){
    const w=combat.incomingWarning;
    ta.hidden=!w.active||!!overlay;
    if(!ta.hidden)ta.textContent='⚠️ FÜZE GELİYOR ('+Math.round(w.dist)+' m) · KALKAN / ŞOK / MAYIN';
  }
}
function hud(now){
const dh=$('driftHUD');
if(dh){
  const ds=driftTracker.snapshot();
  if(ds.active||ds.points>0||ds.statusTimer>0){
    dh.hidden=false;
    $('driftPts').textContent='+'+(ds.currentScore||ds.points).toLocaleString('tr-TR');
    $('driftMult').textContent='x'+ds.combo;
    $('driftBar').style.width=(ds.holdProgress*100)+'%';
    $('driftStatus').textContent=ds.status;
  }else{
    dh.hidden=true;
  }
}if(!race)return;
const bh=$('bossHUD');
if(bh){
  if(race.isBoss){
    bh.hidden=false;
    const ch=C.CHAPTERS[race.chapterIndex||0]||C.CHAPTERS[0];
    $('bossNameHUD').textContent='LİDER: '+(ch.boss||'DEMİR').toLocaleUpperCase('tr-TR');
  }else{
    bh.hidden=true;
  }
}
$('damageText').textContent=damageLabel(vehicle.damage)+' · '+Math.round(vehicle.damage.total)+'%';const s=vehicle.s,g=race.target;$('district').textContent=race.mode==='pro_circuit'?'FORZA PARKUR GP':C.district(s.x,s.z);$('sector').textContent=race.mode==='pro_circuit'?'GP':(s.z<-60?'03':s.x<-55?'01':'02');$('speed').textContent=String(Math.round(Math.abs(s.speed)*3.6)).padStart(3,'0');$('gear').textContent=Math.abs(s.speed)<.3?'N':s.speed<0?'R':Math.min(6,1+Math.floor(s.speed/10));$('nitroFill').style.width=s.nitro+'%';$('nitroText').textContent=Math.round(s.nitro)+'%';$('nitroState').textContent=s.nitroLocked?(s.nitro>=20?'NİTROYU BIRAK':'YENİLENİYOR'):'NİTRO';
if(race.mode==='pro_circuit'&&mp){
  $('position').hidden=false;
  const pos=getProCircuitPosition(race,s,mp.remoteRival);
  race.position=pos;
  $('position').innerHTML=mp.peerConnected?('SIRA <strong>'+pos+' / 2</strong> · '+(pos===1?'LİDERDESİN':'TAKİPTESİN')+' (1v1)'):('🏁 <strong>ANTRENMAN</strong> · ODA: '+mp.roomId);
  const gapEl=$('mpGap');
  if(gapEl){
    gapEl.hidden=!mp.peerConnected;
    const gap=mp.getGap(s);
    gapEl.classList.toggle('ahead',!!gap.ahead);
    gapEl.classList.toggle('behind',!gap.ahead);
    const textEl=$('mpGapText');
    if(textEl)textEl.textContent='FARK: '+gap.text;
  }
}else{
  const gapEl=$('mpGap');if(gapEl)gapEl.hidden=true;
  $('position').hidden=!rivals;
  if(rivals){
    if(race.isBoss){
      const ch=C.CHAPTERS[race.chapterIndex||0]||C.CHAPTERS[0];
      $('position').innerHTML='👑 <strong>LİDER: '+ch.boss.toUpperCase()+'</strong> · SIRA <strong>'+rivals.position(race,s)+' / 4</strong>';
    }else{
      $('position').innerHTML='SIRA <strong>'+rivals.position(race,s)+' / 4</strong> · 3 AI RAKİP';
    }
  }
}
$('mapLabel').textContent=race.mode==='free'?'ROZET '+progress.data.badges.length+' / 12':'ROTA / KAPI '+Math.min(race.index+1,race.gates.length);$('raceTitle').textContent=race.isBoss?('BOSS: '+(C.CHAPTERS[race.chapterIndex||0]?.boss||'DEMİR').toUpperCase()):C.MODES[race.mode].title.toLocaleUpperCase('tr-TR');$('racePanel').classList.toggle('danger',race.mode==='sprint'&&race.remaining<10);$('racePanel').dataset.racemode=race.mode;$('timer').textContent=race.mode==='free'?'ŞEHİR SENİN':race.mode==='sprint'?Math.max(0,race.remaining).toFixed(1)+' sn':race.mode==='elimination'?'ELEME: '+Math.max(0,race.elimTimer).toFixed(1)+' sn':race.mode==='outrun'?'FARK: '+Math.round(race.leadDistance)+' m':C.formatTime(race.elapsed);$('detail').textContent=race.isBoss?('👑 '+(C.CHAPTERS[race.chapterIndex||0]?.title||'BÖLÜM')+' · TUR '+Math.min(race.completedLaps+1,race.laps)+' / '+race.laps):race.mode==='free'?progress.data.coins+' KREDİ · 3 BÖLGE':race.mode==='pro_circuit'?'TUR '+Math.min(race.completedLaps+1,race.laps)+' / '+race.laps+' · PRO GP PİSTİ':race.mode==='circuit'?'TUR '+Math.min(race.completedLaps+1,race.laps)+' / '+race.laps+' · KAPI '+Math.min(race.index+1,race.gates.length)+' / '+race.gates.length:race.mode==='elimination'?'KALAN: '+race.aliveCars+' / 4 · TUR '+(race.completedLaps+1):race.mode==='speedtrap'?'RADAR: '+Math.round(race.totalTrapSpeed)+' km/h · KAPI '+Math.min(race.index+1,race.gates.length)+' / '+race.gates.length:race.mode==='outrun'?'HEDEF: 150m · '+(race.leadDistance>=0?'+':'')+Math.round(race.leadDistance)+'m':race.mode==='drift'?'DRIFT SALDIRISI · TUR '+(race.completedLaps+1):race.mode==='trial'?(!race.valid?'TUR KAYIT DIŞI · HASAR / CEZA':record?'EN İYİ '+C.formatTime(record.time):'İLK TEMİZ TURUNU KAYDET'):'KAPI '+Math.min(race.index+1,9)+' / 9 · +7 sn';if(heat&&$('detail')){if(heat.level>0)$('detail').textContent+=' · HEAT '+heat.level+' (x'+heat.multiplier.toFixed(1)+')';if(heat.bustMeter>.05)$('detail').textContent+=' [BUST: '+Math.round(heat.bustMeter*100)+'%]';}const eb=$('eventBanner');$('route').hidden=!g||!!overlay||race.status==='countdown'||now<toastEnd||(eb&&!eb.hidden);if(g){const dx=g.x-s.x,dz=g.z-s.z,a=C.wrap(Math.atan2(dx,-dz)-s.yaw);$('arrow').textContent=Math.abs(a)>2.2?'↶':a>.45?'↗':a<-.45?'↖':'↑';$('distance').textContent=Math.round(Math.hypot(dx,dz))+' m'}$('countdown').hidden=!!overlay||race.status!=='countdown';if(race.status==='countdown'){const cdVal=Math.max(1,Math.ceil(race.countdown));$('countdown').textContent=cdVal;if(cdVal!==lastCountdownStep){lastCountdownStep=cdVal;if(progress.data.sound)synth.playCountdown(cdVal,false);}}const mapInterval=(renderer&&renderer.isMobile)?95:55;if(now-lastMapDraw>=mapInterval){lastMapDraw=now;map();}syncPowerupHUD();}
function gamepad(){let p;try{p=[...(navigator.getGamepads?.()||[])].find(x=>x?.connected&&x.mapping==='standard')}catch{}const zero={throttle:0,brake:0,steer:0,handbrake:false,nitro:false};if(!p){padButtons=[];return zero}const val=i=>p.buttons[i]?.value||0,down=i=>val(i)>.5,rise=i=>down(i)&&!padButtons[i],ids=Object.keys(C.MODES);if(overlay==='menu'){if(rise(14))choose(ids[(ids.indexOf(mode)+ids.length-1)%ids.length]);if(rise(15))choose(ids[(ids.indexOf(mode)+1)%ids.length]);if(rise(0))commands.push('start');if(rise(3))commands.push('garage')}else if((overlay==='garage'||overlay==='goals')&&rise(1))commands.push('menu');else if(rise(9))commands.push('pause');if(!overlay&&rise(8))commands.push('reset');if(!overlay&&rise(2))commands.push('fire_powerup');if(!overlay&&rise(5))commands.push('cycle_powerup');padButtons=p.buttons.map(b=>b.value>.5);const a=p.axes[0]||0,v={throttle:val(7),brake:val(6),steer:Math.abs(a)<.12?0:Math.sign(a)*(Math.abs(a)-.12)/.88,handbrake:down(0),nitro:down(1)};if(padNeutral){if(v.throttle<.05&&v.brake<.05&&Math.abs(v.steer)<.05&&!v.handbrake&&!v.nitro)padNeutral=false;return zero}return v}
function sample(){const p=gamepad(),t=new Set(touches.values()),has=(...k)=>k.some(x=>keys.has(x));const btnSteer=(t.has('right')||has('KeyD','ArrowRight')?1:0)-(t.has('left')||has('KeyA','ArrowLeft')?1:0);const brake=Math.max(p.brake,t.has('brake')||has('KeyS','ArrowDown')?1:0);let throttle=Math.max(p.throttle,t.has('throttle')||has('KeyW','ArrowUp')?1:0);if(progress.data.settings?.autoGas&&brake<=0)throttle=1;const touchOrKeySteer=joySteer+btnSteer;const effSteer=(gyroEnabled&&Math.abs(touchOrKeySteer)<0.05&&Math.abs(p.steer)<0.05)?gyroSteer:(p.steer+touchOrKeySteer);return{throttle,brake,steer:C.clamp(effSteer,-1,1),handbrake:p.handbrake||t.has('handbrake')||has('Space'),nitro:p.nitro||t.has('nitro')||has('ShiftLeft','ShiftRight')}}
window.addEventListener('keydown',e=>{if(e.target instanceof HTMLSelectElement||e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement)return;if(['Escape','KeyP'].includes(e.code)&&!e.repeat){e.preventDefault();if(overlay==='garage'||overlay==='result'||overlay==='goals')toMenu();else commands.push('pause');return}if(e.code==='KeyR'&&!e.repeat){e.preventDefault();commands.push('reset');return}if(e.code==='KeyC'&&!e.repeat){e.preventDefault();cycleCamera();return}if(e.code==='KeyM'&&!e.repeat){e.preventDefault();cycleRadio();return}if(e.code==='KeyT'&&!overlay&&!e.repeat){e.preventDefault();const cur=renderer?.envId||'underpass';setEnvironmentMode(ENV_ORDER[(ENV_ORDER.indexOf(cur)+1)%ENV_ORDER.length]);return}if(e.code==='KeyO'&&!overlay&&!e.repeat){e.preventDefault();toggleOrbitCam();return}if((e.code==='KeyE'||e.code==='KeyF')&&!overlay&&!e.repeat){e.preventDefault();commands.push('fire_powerup');return}if(e.code==='KeyQ'&&!overlay&&!e.repeat){e.preventDefault();commands.push('cycle_powerup');return}if(!overlay&&['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight'].includes(e.code)){e.preventDefault();keys.add(e.code)}});window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{clear();pause()});document.addEventListener('visibilitychange',()=>{if(document.hidden){clear();pause()}});window.addEventListener('orientationchange',()=>{clear();gyroZero=null;gyroSteer=0;pause()});document.addEventListener('click',e=>{if(progress.data.sound&&e.target.closest('button,select,[data-input],.paint,.mode,.chapter-card')){audio.unlock();synth.playClick();}});
for(const b of document.querySelectorAll('[data-input]')){b.addEventListener('pointerdown',e=>{if(overlay)return;e.preventDefault();audio.unlock();try{b.setPointerCapture(e.pointerId);}catch{}touches.set(e.pointerId,b.dataset.input);b.dataset.active='true';if(navigator.vibrate)try{navigator.vibrate(10);}catch{}haptic({duration:12,strong:0.15,weak:0.1});});for(const name of['pointerup','pointercancel','lostpointercapture'])b.addEventListener(name,e=>{touches.delete(e.pointerId);b.dataset.active=String([...touches.values()].includes(b.dataset.input))})}
const joyZone=$('joystickZone'),joyBase=$('joyBase'),joyStick=$('joyStick');
if(joyZone&&joyBase&&joyStick){
  function moveJoy(cx,cy){
    const r=joyBase.getBoundingClientRect();
    const bx=r.left+r.width/2,by=r.top+r.height/2;
    const maxR=r.width/2-12;
    const dx=cx-bx,dy=cy-by;
    const mx=C.clamp(dx,-maxR,maxR),my=C.clamp(dy,-12,12);
    joyStick.style.transform=`translate(${mx}px,${my}px)`;
    const nx=mx/maxR;
    joySteer=Math.abs(nx)<0.08?0:Math.sign(nx)*(Math.abs(nx)-0.08)/0.92;
  }
  function stopJoy(e){
    if(joyTouchId===null||e.pointerId===joyTouchId){
      joyActive=false;
      joyTouchId=null;
      joySteer=0;
      joyStick.style.transform='translate(0px,0px)';
      joyZone.classList.remove('active');
      touches.delete(e.pointerId);
      document.querySelectorAll('.joy-btn').forEach(b=>b.dataset.active=String([...touches.values()].includes(b.dataset.input)));
    }
  }
  joyZone.addEventListener('pointerdown',e=>{
    if(overlay)return;
    joyActive=true;
    joyTouchId=e.pointerId;
    joyZone.classList.add('active');
    try{joyZone.setPointerCapture(e.pointerId);}catch{}
    audio.unlock();
    moveJoy(e.clientX,e.clientY);
  });
  joyZone.addEventListener('pointermove',e=>{
    if(!joyActive||e.pointerId!==joyTouchId)return;
    moveJoy(e.clientX,e.clientY);
  });
  window.addEventListener('pointermove',e=>{
    if(!joyActive||e.pointerId!==joyTouchId)return;
    moveJoy(e.clientX,e.clientY);
  });
  joyZone.addEventListener('pointerup',stopJoy);
  joyZone.addEventListener('pointercancel',stopJoy);
  joyZone.addEventListener('lostpointercapture',stopJoy);
  window.addEventListener('pointerup',stopJoy);
  window.addEventListener('pointercancel',stopJoy);
}
// 1-Finger Touch / Mouse Drag Free Camera directly on 3D canvas (swipe anywhere to orbit car, double-tap to center!)
const worldCanvas=$('world');
if(worldCanvas){
  let camPtr=null,camLastX=0,camLastY=0,lastTapTime=0,camMoved=0;
  worldCanvas.addEventListener('pointerdown',e=>{
    if(overlay||e.button>0||touches.has(e.pointerId)||e.pointerId===joyTouchId)return;
    camPtr=e.pointerId;camLastX=e.clientX;camLastY=e.clientY;camMoved=0;
    try{worldCanvas.setPointerCapture(e.pointerId);}catch{}
  });
  worldCanvas.addEventListener('pointermove',e=>{
    if(camPtr===null||e.pointerId!==camPtr||overlay||!renderer)return;
    const dx=e.clientX-camLastX,dy=e.clientY-camLastY;
    camLastX=e.clientX;camLastY=e.clientY;camMoved+=Math.hypot(dx,dy);
    if(camMoved>4&&renderer.dragCamera)renderer.dragCamera(dx,dy);
  });
  const endCamDrag=e=>{
    if(camPtr===null||e.pointerId!==camPtr)return;
    camPtr=null;
    if(renderer&&renderer.endCameraDrag)renderer.endCameraDrag();
    if(camMoved<8){
      const now=performance.now();
      if(now-lastTapTime<320&&renderer&&renderer.resetCameraDrag){
        renderer.resetCameraDrag();
        toast('🎥 Kamera ortalandı');
      }
      lastTapTime=now;
    }
  };
  worldCanvas.addEventListener('pointerup',endCamDrag);
  worldCanvas.addEventListener('pointercancel',endCamDrag);
  worldCanvas.addEventListener('lostpointercapture',endCamDrag);
}
const CORE_PILLARS=[
  {id:'circuit',num:'01',icon:'🏆',title:'PİST YARIŞI (KARİYER)',sub:'Bölge şampiyonluğu. 3 AI rakip, podyum ve nakit ödül.',pr:320},
  {id:'pro_circuit',num:'02',icon:'🏁',title:'BLUR PARKUR GP (1v1)',sub:'Neon güç küreleri, füze, şok, kalkan, hız pedleri ve 1v1 canlı yarış!',pr:380},
  {id:'drift',num:'03',icon:'🏎️',title:'TOUGE DRİFT',sub:'Dağ virajlarında drift puanı topla ve çarpanları katla.',pr:360},
  {id:'free',num:'04',icon:'🌆',title:'SERBEST SÜRÜŞ & POLİS',sub:'Açık şehir, 12 rozet avı, radar hız rekorları ve polis takibi.',pr:250},
  {id:'sprint',num:'05',icon:'⚡',title:'ZAMANLI SPRINT',sub:'Trafiğe karşı süre yarışı, her kapıda +7 saniye kazan.',pr:290},
  /* FIX: menü yenilemesinde yanlışlıkla düşen mod geri eklendi. Hayalet/kayıt altyapısı
     (records, ghostAt, temiz tur sözleşmesi) duruyordu ama menüden başlatılamıyordu. */
  {id:'trial',num:'06',icon:'👻',title:'ZAMANA KARIŞI (HAYALET)',sub:'Kendi en iyi turunun hayaletiyle yarış. Temiz tur kaydet.',pr:210}
];
CORE_PILLARS.forEach((p,i)=>{
  const b=document.createElement('button');
  b.className='mode';
  b.dataset.mode=p.id;
  b.innerHTML='<div class="mode-top"><span>'+p.num+' · '+p.icon+'</span><span class="mode-pr-badge">TAVSİYE: '+p.pr+' PR</span></div><strong>'+p.title+'</strong><small>'+p.sub+'</small>';
  b.onclick=()=>{if(progress.data.sound)synth.playClick();choose(p.id);};
  $('modeGrid').append(b);
});
C.PAINTS.forEach((c,i)=>{const b=document.createElement('button');b.className='paint';b.dataset.paint=i;b.style.background=c;b.setAttribute('aria-label',['Bakır turuncu','Kıyı mavisi','Kum beyazı','Ada yeşili'][i]);b.onclick=()=>{progress.data.paint=i;progress.save();tune();garage()};$('paints').append(b)});const NEON_COLORS=[{c:'#00e5ff',n:'Turkuaz Neon'},{c:'#b026ff',n:'Mor Gece Neon'},{c:'#ffaa00',n:'Altın Kehribar Neon'},{c:'#39ff14',n:'Asit Yeşil Neon'},{c:'#ff073a',n:'Ateş Kırmızı Neon'},{c:'#0066ff',n:'Kobalt Mavi Neon'}];if($('neons')){const bOff=document.createElement('button');bOff.className='paint neon-swatch';bOff.dataset.neon='off';bOff.textContent='✕';bOff.style.fontSize='18px';bOff.setAttribute('aria-label','Neon Kapalı');bOff.onclick=()=>{progress.data.neonColor=null;progress.save();tune();garage();toast('Neon kapatıldı.')};$('neons').append(bOff);NEON_COLORS.forEach(({c,n})=>{const b=document.createElement('button');b.className='paint neon-swatch';b.dataset.neon=c;b.style.background=c;b.style.boxShadow='0 0 10px '+c;b.setAttribute('aria-label',n);b.onclick=()=>{progress.data.neonColor=c;progress.save();tune();garage();toast(n+' takıldı.')};$('neons').append(b)});}
function goalsView(){
  $('goalList').textContent='';
  const daily=getDailyProgress();
  const dailyGoals=C.getDailyGoals(daily.date);

  const dHead=document.createElement('div');
  dHead.style.cssText='display:flex;justify-content:space-between;align-items:center;padding:4px 2px;margin-bottom:6px;';
  dHead.innerHTML='<span style="color:#38bdf8;font-weight:900;letter-spacing:.08em;font-size:12px;">📅 GÜNLÜK GÖREVLER</span><small style="color:#94a3b8;font-size:11px;">GÜNLÜK YENİLENİR</small>';
  $('goalList').append(dHead);

  for(const dg of dailyGoals){
    const current=daily.progress[dg.type]||0;
    const isClaimed=daily.claimed.includes(dg.id);
    const canClaim=!isClaimed&&current>=dg.target;
    const el=document.createElement('article');
    el.className='goal-card daily-goal';
    el.innerHTML='<div><h3>'+dg.title+'</h3><p>'+dg.description+'</p><div class="goal-track"><i style="width:'+Math.min(100,100*current/dg.target)+'%"></i></div><small>'+Math.min(current,dg.target)+' / '+dg.target+' · +'+dg.reward+' kredi</small></div>';
    const b=document.createElement('button');
    b.className=isClaimed?'':'primary';
    b.textContent=isClaimed?'ALINDI':canClaim?'ÖDÜLÜ AL':'DEVAM ET';
    b.disabled=isClaimed||!canClaim;
    b.onclick=()=>{
      if(canClaim){
        daily.claimed.push(dg.id);
        progress.addCoins(dg.reward);
        progress.save();
        if(progress.data.sound&&synth.playCoin)synth.playCoin();
        goalsView();menuRefresh();toast('GÜNLÜK HEDEF TAMAM · +'+dg.reward+' KREDİ');
      }
    };
    el.append(b);
    $('goalList').append(el);
  }

  const cHead=document.createElement('div');
  cHead.style.cssText='display:flex;justify-content:space-between;align-items:center;padding:4px 2px;margin:14px 0 6px;';
  cHead.innerHTML='<span style="color:#fbbf24;font-weight:900;letter-spacing:.08em;font-size:12px;">🏆 ŞEHİR LİGİ BAŞARILARI</span><small style="color:#94a3b8;font-size:11px;">TEK SEFERLİK</small>';
  $('goalList').append(cHead);

  for(const g of S.goals(progress.data)){
    const el=document.createElement('article');
    el.className='goal-card';
    el.innerHTML='<div><h3>'+g.title+'</h3><p>'+g.description+'</p><div class="goal-track"><i style="width:'+100*g.current/g.target+'%"></i></div><small>'+g.current+' / '+g.target+' · '+g.reward+' kredi</small></div>';
    const b=document.createElement('button');
    b.dataset.goal=g.id;
    b.className=g.claimed?'':'primary';
    b.textContent=g.claimed?'ALINDI':g.current>=g.target?'ÖDÜLÜ AL':'DEVAM ET';
    b.disabled=g.claimed||g.current<g.target;
    b.onclick=()=>{if(S.claim(progress,g.id)){goalsView();menuRefresh();toast('HEDEF TAMAM · +'+g.reward+' KREDİ')}};
    el.append(b);
    $('goalList').append(el);
  }
}
$('goalsOpen').onclick=()=>{goalsView();show('goals')};$('goalsClose').onclick=toMenu;
$('exportSave').onclick=()=>{const blob=new Blob([JSON.stringify(progress.data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='kiyi-kaydim.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Kayıt yedeği indirildi.')};$('importSave').onclick=()=>$('saveFile').click();$('saveFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>4*1024*1024)throw Error('Dosya çok büyük.');const raw=JSON.parse(await f.text());if(!C.migrate(raw)||!Array.isArray(raw.owned)||!Number.isFinite(raw.coins))throw Error('Geçerli bir KIYI kaydı değil.');if(!confirm('Bu dosyadaki ilerleme mevcut kaydının yerine geçsin mi?'))return;if(!progress.importData(raw))throw Error('Kayıt korunuyor; daha yeni sürümün üzerine yazılamaz.');conditionDirty=false;tune();menuRefresh();goalsView();toast('Kayıt içe aktarıldı.')}catch(err){toast(err.message||'Kayıt okunamadı.')}finally{e.target.value=''}};
function damageLabel(d){return ['TEMİZ','HAFİF HASAR','ORTA HASAR','AĞIR HASAR','SERVİS DIŞI'][d.stateIndex];}
function repairView(){const d=vehicle.damage,cost=progress.repairQuote(),assist=car().id==='kivilcim'&&d.stateIndex>=3&&progress.data.coins<cost;$('condition').textContent=damageLabel(d)+' · '+Math.round(d.total)+' / 100';$('repair').textContent='TAM ONARIM · '+cost+' KREDİ';$('repair').disabled=cost===0||progress.data.coins<cost;$('assistRepair').hidden=!assist;$('conditionNote').textContent=assist?'Başlangıç aracına ücretsiz kısmi destek: orta hasarla yola dön. Tam onarım değildir.':'Hasar yeniden başlatınca silinmez. Bitirilen yarışlarda hafif hasar temizlenir, orta hasar yarıya iner.';for(const [id,value] of [['reduceVfx',progress.data.settings.reducedVfx],['hapticsSetting',progress.data.settings.haptics]])$(id).checked=value;if($('autoGasSetting'))$('autoGasSetting').checked=!!progress.data.settings?.autoGas;if($('gyroSetting'))$('gyroSetting').checked=!!progress.data.settings?.gyro;$('shakeSetting').value=String(progress.data.settings.shake);}
function repairAction(assist){saveCondition();if(progress.repairCar(car().id,assist)){tune();garage();menuRefresh();toast(assist?'Kısmi yol desteği uygulandı.':'Araç tamamen onarıldı.');}}
$('repair').onclick=()=>repairAction(false);$('assistRepair').onclick=()=>repairAction(true);
$('reduceVfx').onchange=e=>{progress.data.settings.reducedVfx=e.target.checked;progress.save();if(e.target.checked){renderer.particles.clear();clearScreenFeedback();}};
$('hapticsSetting').onchange=e=>{progress.data.settings.haptics=e.target.checked;progress.save();};
if($('autoGasSetting'))$('autoGasSetting').onchange=e=>{progress.data.settings.autoGas=e.target.checked;progress.save();};
if($('gyroSetting'))$('gyroSetting').onchange=e=>{setGyroMode(e.target.checked);};
if($('gyroBtn'))$('gyroBtn').onclick=()=>{setGyroMode(!gyroEnabled);};
if($('gyroHudBar'))$('gyroHudBar').onclick=calibrateGyro;
if($('firePowerupBtn'))$('firePowerupBtn').onclick=e=>{e.stopPropagation();fireActivePowerup();};
document.querySelectorAll('[data-env]').forEach(btn=>{btn.onclick=e=>{e.stopPropagation();setEnvironmentMode(btn.dataset.env);};});
if($('envCycleMobile'))$('envCycleMobile').onclick=e=>{e.stopPropagation();const cur=renderer?.envId||'underpass';setEnvironmentMode(ENV_ORDER[(ENV_ORDER.indexOf(cur)+1)%ENV_ORDER.length]);};
if($('orbitCamBtn'))$('orbitCamBtn').onclick=e=>{e.stopPropagation();toggleOrbitCam();};
if($('mpQuickPlayBtn'))$('mpQuickPlayBtn').onclick=()=>{
  choose('pro_circuit');
  const mpEl=$('mpPanel');
  if(mpEl){mpEl.hidden=false;mpEl.scrollIntoView({behavior:'smooth',block:'center'});}
  toast('🌐 1v1 Oda hazır! WhatsApp veya link ile arkadaşını davet et.');
};
document.querySelectorAll('.pu-slot').forEach(btn=>{
  btn.onclick=e=>{
    e.stopPropagation();
    const idx=+btn.dataset.slot;
    if(idx===combat.activeSlot&&combat.slots[idx]){fireActivePowerup();}
    else{combat.selectSlot(idx);syncPowerupHUD();}
  };
});
if(progress.data.settings?.gyro&&typeof DeviceOrientationEvent!=='undefined'&&typeof DeviceOrientationEvent.requestPermission!=='function'){setGyroMode(true,true);}else{syncGyroUI();}
$('shakeSetting').onchange=e=>{progress.data.settings.shake=Number(e.target.value);progress.save();renderer.camera.shake.reset();};
window.addEventListener('pagehide',saveCondition);
if($('bossDuelBtn'))$('bossDuelBtn').onclick=()=>{
  const curCh=C.CHAPTERS[progress.data.career?.activeChapter||0]||C.CHAPTERS[0];
  if(progress.rep<curCh.reqRep){
    toast('Bu bölge kilitli! ('+curCh.reqRep+' REP)');
    return;
  }
  isBossDuelActive=!isBossDuelActive;
  menuRefresh();
  if(isBossDuelActive)toast('⚔️ '+curCh.boss+' ile düello seçildi! Sürüşe başla.');
  else toast('Normal yarış moduna dönüldü.');
};
$('play').onclick=start;$('garageOpen').onclick=()=>{garage();show('garage')};$('garageClose').onclick=toMenu;$('pauseOpen').onclick=pause;$('resume').onclick=()=>{audio.unlock();show(null)};$('reset').onclick=reset;if($('quickRestartBtn'))$('quickRestartBtn').onclick=()=>{if(!overlay||overlay==='pause')reset();};if($('mobileRestartBtn'))$('mobileRestartBtn').onclick=()=>{if(!overlay||overlay==='pause')reset();};if($('quickRetryBtn'))$('quickRetryBtn').onclick=()=>{show(null);start();};$('quit').onclick=toMenu;if($('forfeit'))$('forfeit').onclick=()=>{if(race&&race.status==='running'){race.forfeitRace();finish(true);}else{toMenu();}};$('retry').onclick=start;$('resultClose').onclick=toMenu;if($('resultClaimBtn'))$('resultClaimBtn').onclick=toMenu;if($('levelUpCloseBtn'))$('levelUpCloseBtn').onclick=()=>{const m=$('levelUpModal');if(m)m.hidden=true;};if($('radioBtn'))$('radioBtn').onclick=cycleRadio;if($('mobileRadioBtn'))$('mobileRadioBtn').onclick=cycleRadio;if($('cameraBtn'))$('cameraBtn').onclick=cycleCamera;if($('mobileCamBtn'))$('mobileCamBtn').onclick=cycleCamera;$('upgrade').onclick=()=>{if(progress.upgrade(true)){tune();garage();menuRefresh();toast('Motor geliştirildi. Yeni hayalet kategorisi.')}};$('quality').onchange=e=>{progress.data.quality=e.target.value;progress.save();renderer.quality=e.target.value;renderer.resize()};$('sound').onclick=()=>{progress.data.sound=!progress.data.sound;progress.save();audio.unlock();menuRefresh()};$('full').onclick=()=>{try{(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>toast('Bu görünümde tam ekran desteklenmiyor.'))}catch{toast('Bu görünümde tam ekran desteklenmiyor.')}};$('reload').onclick=()=>location.reload();
function fatal(e){ready=false;show('fatal');$('errorText').textContent=e}try{renderer=new KiyiRenderer($('world'),world);renderer.quality=progress.data.quality;renderer.resize();
if(KiyiModels.getCityKitBuffer&&KiyiModels.CITY_MANIFEST){renderer.loadCityKit(KiyiModels.getCityKitBuffer(),KiyiModels.CITY_MANIFEST);}
if(KiyiModels.getForzaCityBuffer){KiyiModels.getForzaCityBuffer().then(b=>{if(b&&renderer)renderer.loadForzaCity(b);}).catch(()=>{});}
if(KiyiModels.getProCircuitBuffer){KiyiModels.getProCircuitBuffer().then(b=>{if(b&&renderer)renderer.loadProCircuit(b);}).catch(()=>{});}else if(typeof fetch!=='undefined'){fetch('dist/assets/city/pro_circuit.glb').then(r=>r.ok?r.arrayBuffer():null).then(b=>{if(b&&renderer)renderer.loadProCircuit(b);}).catch(()=>{});}
tune();
// Admin Panel Wiring
if($('adminBtn'))$('adminBtn').onclick=()=>{const m=$('adminModal');if(m)m.hidden=!m.hidden;};
if($('adminClose'))$('adminClose').onclick=()=>{const m=$('adminModal');if(m)m.hidden=true;};
if($('admAdd100k'))$('admAdd100k').onclick=()=>{progress.addCoins(100000);menuRefresh();garage();toast('+100.000 Kredi eklendi!');};
if($('admAdd1m'))$('admAdd1m').onclick=()=>{progress.addCoins(1000000);menuRefresh();garage();toast('+1.000.000 Kredi eklendi!');};
if($('admUnlockAll'))$('admUnlockAll').onclick=()=>{progress.unlockAll();menuRefresh();garage();toast('Tüm araçların kilidi açıldı!');};
if($('admMaxTune'))$('admMaxTune').onclick=()=>{progress.maxTune(car().id);tune();garage();toast('Maksimum modifiye uygulandı!');};
if($('admGodMode'))$('admGodMode').onclick=()=>{adminState.godMode=!adminState.godMode;$('admGodMode').textContent='Ölümsüzlük (God): '+(adminState.godMode?'AÇIK':'KAPALI');$('admGodMode').classList.toggle('active',adminState.godMode);toast('Ölümsüzlük: '+(adminState.godMode?'AÇIK':'KAPALI'));};
if($('admInfNitro'))$('admInfNitro').onclick=()=>{adminState.infNitro=!adminState.infNitro;$('admInfNitro').textContent='Sınırsız Nitro: '+(adminState.infNitro?'AÇIK':'KAPALI');$('admInfNitro').classList.toggle('active',adminState.infNitro);toast('Sınırsız Nitro: '+(adminState.infNitro?'AÇIK':'KAPALI'));};
if($('admDriftProtect'))$('admDriftProtect').onclick=()=>{driftTracker.protected=!driftTracker.protected;$('admDriftProtect').textContent='Drift Koruma: '+(driftTracker.protected?'AÇIK':'KAPALI');$('admDriftProtect').classList.toggle('active',driftTracker.protected);toast('Drift Koruma: '+(driftTracker.protected?'AÇIK':'KAPALI'));};
document.querySelectorAll('.adm-heat').forEach(btn=>{btn.onclick=()=>{const h=+btn.dataset.heat;if(!heat)heat=new C.Heat();heat.points=h*50;heat.recompute();toast('Isı Seviyesi: '+h);};});
document.querySelectorAll('.adm-warp').forEach(btn=>{btn.onclick=()=>{const warpIdx=+btn.dataset.warp;const ch=C.CHAPTERS[warpIdx];if(ch&&ch.circuit&&ch.circuit.length){progress.activeChapter=warpIdx;progress.save();menuRefresh();const g=ch.circuit[0];vehicle.reset({x:g.x-g.nx*10,z:g.z-g.nz*10,yaw:Math.atan2(g.nx,-g.nz)},true);toast(ch.title+' konumuna ışınlandı!');if($('adminModal'))$('adminModal').hidden=true;}};});
ready=true;show('menu');if(typeof KiyiMultiplayer!=='undefined'&&KiyiMultiplayer.getRoomFromUrl()){choose('pro_circuit');}else{choose('free');}menuRefresh()}catch(e){fatal(e.message)}$('world').addEventListener('webglcontextlost',e=>{e.preventDefault();fatal('3B bağlam kayboldu. Yeniden yükle; kaydedilmiş ilerleme korunur.')});document.addEventListener('keydown',e=>{if(e.key!=='Tab'||!overlay)return;const a=[...$(overlay).querySelectorAll('button:not(:disabled),select,input:not([type=hidden])')].filter(x=>x.offsetParent!==null);if(e.shiftKey&&document.activeElement===a[0]){e.preventDefault();a.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===a.at(-1)){e.preventDefault();a[0].focus()}});
function frame(now){const dt=C.clamp((now-last)/1000,0,.1);frameMs=now-last;last=now;fpsAcc+=dt;fpsFrames++;if(fpsAcc>=.5){fps=fpsFrames/fpsAcc;fpsAcc=0;fpsFrames=0;}input=sample();for(const c of commands.splice(0)){if(c==='pause'){if(overlay==='pause')show(null);else pause()}if(c==='reset'&&(!overlay||overlay==='pause'))reset();if(c==='fire_powerup')fireActivePowerup();if(c==='cycle_powerup'){combat.cycleSlot(1);syncPowerupHUD();}if(c==='start'&&overlay==='menu')start();if(c==='garage'&&overlay==='menu'){garage();show('garage')}if(c==='menu')toMenu()}if(!overlay&&race){acc+=dt;let n=0;while(acc>=1/60&&n++<6){tick(1/60);acc-=1/60;if(overlay){acc=0;break}}time+=dt}else acc=0;const alpha=overlay?1:C.clamp(acc/(1/60),0,1),renderPose=overlay?vehicle.s:S.interpolate(previousPose,vehicle.s,alpha),renderTime=race?Math.max(0,race.elapsed-(1-alpha)/60):0,renderGhost=(race&&race.mode==='trial'&&record)?C.ghostAt(record.frames,renderTime):null;if(!overlay){renderPose.neonColor=(progress.data.neonColor&&progress.data.neonColor.toLowerCase()!=='#00f0ff')?progress.data.neonColor:null;renderPose.shieldTimer=vehicle.s.shieldTimer||0;renderPose.padFovKick=vehicle.s.padFovKick||0;renderPose.suspHeave=vehicle.s.suspHeave||0;}const activeMode=race?race.mode:mode;if(renderer&&overlay!=='fatal')renderer.render(renderPose,dt,{menu:['menu','garage','goals'].includes(overlay),mode:activeMode,target:race?.target,badges:progress.data.badges,ghost:renderGhost,time,rivals:rivals?rivals.render(alpha):(mp&&mp.remoteRival&&mp.peerConnected&&activeMode==='pro_circuit'?[mp.remoteRival.render(alpha)]:[]),traffic:traffic?traffic.render(alpha):[],paused:!!overlay,combat:(!overlay&&race)?combat.snapshot():null});audio.update();if(now-lastHUD>(renderer&&renderer.isMobile?75:55)){hud(now);debugView();lastHUD=now}if(impactEnd&&now>impactEnd)clearScreenFeedback();if(toastEnd&&now>toastEnd){$('toast').hidden=true;toastEnd=0}requestAnimationFrame(frame)}requestAnimationFrame(frame);
if(new URLSearchParams(location.search).has('test'))window.__KIYI_TEST__=Object.freeze({snapshot:()=>({ready,overlay,mode,input:{...input},state:{...vehicle.s},race:race?{mode:race.mode,status:race.status,index:race.index,laps:race.laps,completedLaps:race.completedLaps,elapsed:race.elapsed,countdown:race.countdown,remaining:race.remaining,valid:race.valid,tier:race.tier,forfeit:race.forfeit}:null,heat:heat?{points:heat.points,level:heat.level,multiplier:heat.multiplier,pursuit:heat.pursuit,bustMeter:heat.bustMeter,busted:heat.busted}:null,progress:JSON.parse(JSON.stringify(progress.data)),persisted:progress.persisted,ghostVisible:!!ghost,camera:renderer?.cameraDebug,goals:S.goals(progress.data),damage:vehicle.damage.snapshot(),traffic:traffic?.cars.map(b=>({x:b.state.x,z:b.state.z,yaw:b.state.yaw,speed:b.state.speed,aiState:b.aiState})),actorPhysics:'arcade-3',lastImpact:lastImpact?{type:lastImpact.type,severity:lastImpact.severity,damage:lastImpact.damage}:null,contacts:vehicle.s.contacts.map(c=>({type:c.type,severity:c.severity,severityName:c.severityName,zone:c.zone,retention:c.retention,approachSpeed:c.approachSpeed,damage:c.damage})),feedbackLog:bus.log.slice(-8).map(e=>e.type),stats:renderer?{draws:renderer.stats.draws,triangles:Math.round(renderer.stats.triangles),particles:renderer.particles.count,spawned:renderer.particles.spawned,dropped:renderer.particles.dropped}:null,shakeActive:!!renderer?.camera?.shake?.active,audioShots:audio.shots,rivals:rivals?.bots.map(b=>({name:b.name,state:{...b.state},status:b.race.status,index:b.race.index,completedLaps:b.race.completedLaps})),position:rivals&&race?rivals.position(race,vehicle.s):null,padNeutral,padButtons:[...padButtons],combat:combat.snapshot()}),target:()=>race?.target?{...race.target}:null,damageFixture(amount,zone='FRONT',severity=3){vehicle.damage.apply(amount,zone,severity);damageChanged();saveCondition();},powerupFixture(kind,fireNow=false){if(kind)combat.grantSlot(kind);syncPowerupHUD();if(fireNow)fireActivePowerup();return combat.snapshot();},setEnv(id){setEnvironmentMode(id,true);return renderer?.envId;},setAutoCam(on){if(renderer)renderer.autoCam=!!on;const ob=$('orbitCamBtn');if(ob)ob.setAttribute('aria-pressed',String(!!on));},poseFixture(p){Object.assign(vehicle.s,p);previousPose={...vehicle.s};if(renderer)renderer.snap=true;},segment(a,b,dt=1/60){if(!race||overlay||race.status!=='running')throw Error('Race not active');const es=race.advance(dt,a,b);if(race.mode==='trial'&&race.status==='finished')frames.push([race.elapsed,b.x,b.z,0,0]);handleEvents(es)}});
if(typeof navigator!=='undefined'&&'serviceWorker' in navigator&&(location.protocol==='http:'||location.protocol==='https:')){window.addEventListener('load',()=>{navigator.serviceWorker.register('./sw.js').then(reg=>{reg.update().catch(()=>{});}).catch(()=>{});});}
})();

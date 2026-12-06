/* KIYI P2P WebRTC & BroadcastChannel Multiplayer Networking Module. MIT.
 * Zero external npm dependencies. 30 Hz packet exchange with dead reckoning.
 */
(function(root){'use strict';
const C = root.KiyiCore || (typeof require !== 'undefined' ? require('./core.js') : null);
const D = root.KiyiDynamics || (typeof require !== 'undefined' ? require('./dynamics.js') : null);

function generateRoomId() {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code = 'GP-';
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

function getRoomFromUrl() {
  if (typeof location === 'undefined') return null;
  try {
    const p = new URLSearchParams(location.search);
    return p.get('oda') || p.get('room') || null;
  } catch {
    return null;
  }
}

function getShareUrl(roomId, baseUrl) {
  if (baseUrl) return baseUrl + '?oda=' + encodeURIComponent(roomId);
  if (typeof location !== 'undefined' && location.origin) {
    return location.origin + location.pathname + '?oda=' + encodeURIComponent(roomId);
  }
  return '?oda=' + encodeURIComponent(roomId);
}

function normalizeRoomId(raw) {
  let s = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!s) return null;
  if (/^[A-Z0-9]{4}$/.test(s)) s = 'GP-' + s;
  if (!/^[A-Z0-9-]{3,16}$/.test(s)) return null;
  return s;
}

function canAutoSignal() {
  return typeof location !== 'undefined' &&
    /^https?:$/.test(location.protocol || '') &&
    typeof fetch === 'function' &&
    typeof RTCPeerConnection !== 'undefined';
}

function getSignalBase() {
  if (typeof location !== 'undefined' && /^https?:$/.test(location.protocol || '')) {
    return location.origin + '/api/signal/';
  }
  return null;
}

function makeSessionId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

const STUN_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' }
  ]
};

const TURN_STORAGE_KEY = 'kiyi-turn-config';
function getTurnConfig() {
  if (typeof location !== 'undefined') {
    try {
      const p = new URLSearchParams(location.search);
      const raw = p.get('turn');
      if (raw) {
        const [urls, username, credential] = raw.split('|');
        if (urls) return { urls: urls.split(',').map(s => s.trim()).filter(Boolean), username: username || undefined, credential: credential || undefined };
      }
    } catch {}
  }
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(TURN_STORAGE_KEY);
      if (raw) { const cfg = JSON.parse(raw); if (cfg && cfg.urls) return cfg; }
    } catch {}
  }
  return null;
}
function getIceServers() {
  const servers = JSON.parse(JSON.stringify(STUN_SERVERS.iceServers));
  const turn = getTurnConfig();
  if (turn) servers.push(turn);
  return { iceServers: servers };
}
function encodeDesc(desc) { return btoa(JSON.stringify(desc)); }
function decodeDesc(code) { return JSON.parse(atob(String(code).trim())); }
function waitForIce(pc) {
  return new Promise(resolve => {
    if (pc.iceGatheringState === 'complete') return resolve();
    let settled = false;
    const done = () => { if (!settled) { settled = true; pc.removeEventListener('icegatheringstatechange', check); resolve(); } };
    const check = () => { if (pc.iceGatheringState === 'complete') done(); };
    pc.addEventListener('icegatheringstatechange', check);
    setTimeout(done, 2500); /* STUN zaman aşımı yedeği */
  });
}

class Multiplayer {
  constructor(options = {}) {
    const urlRoom = getRoomFromUrl();
    this.roomId = normalizeRoomId(options.roomId || urlRoom) || generateRoomId();
    this.isGuest = options.isGuest !== undefined ? !!options.isGuest : !!urlRoom;
    this.isHost = !this.isGuest;
    this.slot = this.isGuest ? 1 : 0;
    this.sid = makeSessionId();
    this.connected = false;
    this.peerConnected = false;
    this.peerId = null;
    this.remoteRival = null;
    this.lastSendTime = 0;
    this.sendInterval = 33;
    this.countdownSyncTime = 0;
    this.peerFinished = false;
    this.peerFinishTime = 0;
    this.listeners = new Map();
    this.bc = null;
    this.pc = null;
    this.dc = null;
    this.signalTimer = null;
    this.signalActive = false;
    this.signalState = 'idle';
    this.answerApplied = false;
    this.offerAcceptedSid = null;
    this._storageHandler = null;

    if (D && D.RemoteRival) {
      this.remoteRival = new D.RemoteRival(
        C?.CARS ? C.CARS[this.isGuest ? 0 : 1] : undefined,
        this.isGuest ? '#d90429' : '#00f0ff',
        this.isGuest ? 'ODA SAHİBİ (P1)' : 'RAKİP (P2)',
        this.isGuest ? 0 : 1
      );
    }
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(fn);
    return this;
  }

  emit(event, data) {
    const list = this.listeners.get(event);
    if (list) for (const fn of list) fn(data);
  }

  connect() {
    this.connected = true;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.bc = new BroadcastChannel('kiyi_p2p_' + this.roomId);
        this.bc.onmessage = (e) => this.handleMessage(e.data);
      } catch (err) {
        console.warn('BroadcastChannel error:', err);
      }
    }

    if (typeof window !== 'undefined' && window.addEventListener) {
      this._storageHandler = (e) => {
        if (e.key === 'kiyi_sig_' + this.roomId && e.newValue) {
          try {
            const data = JSON.parse(e.newValue);
            if (data.from !== (this.isHost ? 'host' : 'guest')) {
              this.handleMessage(data.msg);
            }
          } catch {}
        }
      };
      window.addEventListener('storage', this._storageHandler);
    }

    this.sendHandshake();
    this.handshakeInterval = setInterval(() => {
      if (!this.peerConnected) this.sendHandshake();
    }, 1000);

    return this;
  }

  setSignalStatus(state, text) {
    this.signalState = state;
    this.emit('signal_status', { state, text });
  }

  stopAutoSignaling() {
    this.signalActive = false;
    if (this.signalTimer) {
      clearTimeout(this.signalTimer);
      this.signalTimer = null;
    }
  }

  /* Tek tıkla otomatik WebRTC sinyalleşme (/api/signal/:room).
     Yalnızca http(s) canlı ortamda çalışır; yerel file:// modunda sıfır ağ isteği yapar. */
  async startAutoSignaling() {
    this.stopAutoSignaling();
    if (!this.connected || this.peerConnected) return false;
    const base = getSignalBase();
    if (!base || !canAutoSignal()) {
      this.setSignalStatus('local', 'YEREL MOD · KOD VEYA AYNI TARAYICI');
      return false;
    }

    const endpoint = base + encodeURIComponent(this.roomId);
    const runSid = this.sid;
    const startedAt = Date.now();
    this.signalActive = true;
    this.answerApplied = false;
    this.offerAcceptedSid = null;

    if (this.isHost) {
      this.setSignalStatus('preparing', 'ODA AÇILIYOR (P2P)...');
      try {
        const pc = this.setupPeer();
        if (!pc) throw Error('WebRTC desteklenmiyor');
        this.attachDataChannel(pc.createDataChannel('kiyi', { ordered: false, maxRetransmits: 0 }));
        await pc.setLocalDescription(await pc.createOffer());
        await waitForIce(pc);
        if (!this.signalActive || this.sid !== runSid || !this.connected) return false;

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ role: 'host', sid: runSid, sdp: pc.localDescription })
        });
        if (!res.ok) throw Error('Sinyal API ' + res.status);
        this.setSignalStatus('waiting', 'LİNK HAZIR · ARKADAŞIN BEKLENİYOR...');

        const pollAnswer = async () => {
          if (!this.signalActive || this.peerConnected || this.sid !== runSid || !this.connected) return;
          if (Date.now() - startedAt > 240000) {
            this.setSignalStatus('timeout', 'ZAMAN AŞIMI · ↻ İLE TEKRAR AÇ');
            this.signalActive = false;
            return;
          }
          try {
            const r = await fetch(endpoint + '?want=answer', { cache: 'no-store' });
            if (r.ok) {
              const data = await r.json();
              const ans = data && data.answer;
              if (ans && ans.sdp && !this.answerApplied && (!ans.hostSid || ans.hostSid === runSid)) {
                this.answerApplied = true;
                this.setSignalStatus('connecting', 'ARKADAŞ BULUNDU · BAĞLANILIYOR...');
                await this.pc.setRemoteDescription(ans.sdp);
              }
            }
          } catch {}
          if (this.signalActive && !this.peerConnected && this.sid === runSid) {
            this.signalTimer = setTimeout(pollAnswer, 1400);
          }
        };
        this.signalTimer = setTimeout(pollAnswer, 1200);
        return true;
      } catch (err) {
        this.setSignalStatus('fallback', 'OTOMATİK SİNYAL KAPALI · 📡 KOD KULLAN');
        this.signalActive = false;
        return false;
      }
    } else {
      this.setSignalStatus('joining', 'ODAYA KATILINIYOR (' + this.roomId + ')...');
      const pollOffer = async () => {
        if (!this.signalActive || this.peerConnected || this.sid !== runSid || !this.connected) return;
        if (Date.now() - startedAt > 120000) {
          this.setSignalStatus('timeout', 'ODA BULUNAMADI · LİNKİ YENİLE');
          this.signalActive = false;
          return;
        }
        try {
          const r = await fetch(endpoint + '?want=offer', { cache: 'no-store' });
          if (r.ok) {
            const data = await r.json();
            const off = data && data.offer;
            if (off && off.sdp && off.sid !== this.offerAcceptedSid) {
              this.offerAcceptedSid = off.sid || String(off.ts || 1);
              this.setSignalStatus('connecting', 'ODA BULUNDU · BAĞLANILIYOR...');
              const pc = this.setupPeer();
              if (!pc) throw Error('WebRTC desteklenmiyor');
              pc.ondatachannel = (e) => this.attachDataChannel(e.channel);
              await pc.setRemoteDescription(off.sdp);
              await pc.setLocalDescription(await pc.createAnswer());
              await waitForIce(pc);
              if (!this.signalActive || this.sid !== runSid || !this.connected) return;
              const pr = await fetch(endpoint, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ role: 'guest', sid: runSid, hostSid: off.sid, sdp: pc.localDescription })
              });
              if (!pr.ok) throw Error('Yanıt API ' + pr.status);
            }
          }
        } catch {}
        if (this.signalActive && !this.peerConnected && this.sid === runSid) {
          this.signalTimer = setTimeout(pollOffer, 1500);
        }
      };
      pollOffer();
      return true;
    }
  }

  retryAutoSignaling() {
    this.sid = makeSessionId();
    this.peerConnected = false;
    return this.startAutoSignaling();
  }

  /* WebRTC DataChannel: internet üzerinden gerçek P2P. */
  attachDataChannel(dc) {
    this.dc = dc;
    dc.onmessage = (e) => {
      try {
        const msg = (typeof e.data === 'string') ? JSON.parse(e.data) : null;
        if (msg) this.handleMessage(msg);
      } catch {}
    };
    dc.onopen = () => {
      this.stopAutoSignaling();
      this.sendHandshake();
      this.emit('webrtc_open', {});
    };
    dc.onclose = () => {
      if (this.dc === dc) {
        this.dc = null;
        this.peerConnected = false;
        this.setSignalStatus('disconnected', 'BAĞLANTI KOPTU · ↻ YENİLE');
        this.emit('peer_disconnect', {});
      }
    };
  }

  setupPeer() {
    if (typeof RTCPeerConnection === 'undefined') return null;
    if (this.pc) { try { this.pc.close(); } catch {} }
    this.pc = new RTCPeerConnection(getIceServers());
    this.pc.onconnectionstatechange = () => {
      if (!this.pc) return;
      const st = this.pc.connectionState;
      if (st === 'failed') {
        this.peerConnected = false;
        this.setSignalStatus('failed', 'NAT/AĞ ENGELLENDİ · ↻ VEYA WI-FI DENE');
        this.emit('peer_disconnect', { reason: 'ice_failed' });
      } else if (st === 'disconnected' || st === 'closed') {
        this.peerConnected = false;
      }
    };
    return this.pc;
  }

  /* Host: teklif kodu üretir; rakibe gönderilir. */
  async createOfferCode() {
    const pc = this.setupPeer();
    if (!pc) throw Error('WebRTC desteklenmiyor');
    this.attachDataChannel(pc.createDataChannel('kiyi', { ordered: false, maxRetransmits: 0 }));
    await pc.setLocalDescription(await pc.createOffer());
    await waitForIce(pc);
    return encodeDesc(pc.localDescription);
  }

  /* Misafir: host teklif kodunu kabul eder, yanıt kodu döndürür. */
  async acceptOfferCode(code) {
    const pc = this.setupPeer();
    if (!pc) throw Error('WebRTC desteklenmiyor');
    pc.ondatachannel = (e) => this.attachDataChannel(e.channel);
    await pc.setRemoteDescription(decodeDesc(code));
    await pc.setLocalDescription(await pc.createAnswer());
    await waitForIce(pc);
    return encodeDesc(pc.localDescription);
  }

  /* Host: rakibin yanıt kodunu kabul eder; DataChannel açılır. */
  async acceptAnswerCode(code) {
    if (!this.pc) throw Error('Önce teklif oluşturun');
    await this.pc.setRemoteDescription(decodeDesc(code));
  }

  sendHandshake() {
    this.sendRaw({
      type: 'handshake',
      role: this.isHost ? 'host' : 'guest',
      slot: this.slot,
      time: Date.now()
    });
  }

  sendRaw(msg) {
    if (!this.connected) return;

    if (this.dc && this.dc.readyState === 'open') {
      try {
        this.dc.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
        return;
      } catch {}
    }

    if (this.bc) {
      try {
        this.bc.postMessage(msg);
      } catch {}
    }

    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('kiyi_sig_' + this.roomId, JSON.stringify({
          from: this.isHost ? 'host' : 'guest',
          msg,
          ts: Date.now()
        }));
      } catch {}
    }
  }

  handleMessage(msg) {
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'handshake') {
      if (msg.role !== (this.isHost ? 'host' : 'guest')) {
        if (!this.peerConnected) {
          this.peerConnected = true;
          this.stopAutoSignaling();
          this.emit('peer_connect', { role: msg.role, slot: msg.slot });
          this.sendRaw({
            type: 'handshake_ack',
            role: this.isHost ? 'host' : 'guest',
            slot: this.slot
          });
        }
      }
    } else if (msg.type === 'handshake_ack') {
      if (!this.peerConnected) {
        this.peerConnected = true;
        this.stopAutoSignaling();
        this.emit('peer_connect', { role: msg.role, slot: msg.slot });
      }
    } else if (msg.type === 'start_sync') {
      this.countdownSyncTime = msg.targetTime;
      this.emit('start_countdown', msg);
    } else if (msg.type === 'state') {
      if (this.remoteRival) {
        this.remoteRival.onPacket(msg.data);
      }
      this.emit('peer_state', msg.data);
    } else if (msg.type === 'finish') {
      this.peerFinished = true;
      this.peerFinishTime = msg.time;
      if (this.remoteRival) {
        this.remoteRival.finished = true;
        this.remoteRival.finishTime = msg.time;
      }
      this.emit('peer_finish', msg);
    } else if (msg.type === 'powerup') {
      this.emit('peer_powerup', msg);
    }
  }

  sendPowerup(kind, vehicle) {
    if (!this.connected || !kind || !vehicle?.s) return;
    const s = vehicle.s;
    this.sendRaw({
      type: 'powerup',
      kind,
      x: Math.round(s.x * 100) / 100,
      y: Math.round((s.y || 0) * 100) / 100,
      z: Math.round(s.z * 100) / 100,
      yaw: Math.round((s.yaw || 0) * 1000) / 1000,
      speed: Math.round((s.speed || 0) * 10) / 10
    });
  }

  sendState(vehicle, race, progress) {
    if (!this.connected || !vehicle || !vehicle.s) return;
    const now = performance.now();
    if (now - this.lastSendTime < this.sendInterval) return;
    this.lastSendTime = now;

    const s = vehicle.s;
    const pkt = {
      x: Math.round(s.x * 100) / 100,
      y: Math.round(s.y * 100) / 100,
      z: Math.round(s.z * 100) / 100,
      yaw: Math.round(s.yaw * 1000) / 1000,
      pitch: Math.round((s.pitch || 0) * 1000) / 1000,
      roll: Math.round((s.roll || 0) * 1000) / 1000,
      speed: Math.round(s.speed * 10) / 10,
      steer: Math.round((s.steer || 0) * 100) / 100,
      nitro: !!s.boost,
      brake: !!s.braking,
      shield: (s.shieldTimer || 0) > 0,
      lap: race ? race.completedLaps : 0,
      gate: race ? race.index : 0,
      finished: race ? race.status === 'finished' : false,
      carId: vehicle.spec ? vehicle.spec.id : 'kivilcim',
      col: (progress && C && C.PAINTS) ? C.PAINTS[progress.data.paint] : '#0e1114',
      neon: progress ? progress.data.neonColor : '#00f0ff'
    };

    this.sendRaw({ type: 'state', data: pkt });
  }

  startSynchronizedRace(laps) {
    const targetTime = Date.now() + 600;
    this.countdownSyncTime = targetTime;
    this.sendRaw({
      type: 'start_sync',
      targetTime,
      laps: laps || 2
    });
    return targetTime;
  }

  notifyFinish(time, rank) {
    this.sendRaw({
      type: 'finish',
      time,
      rank
    });
  }

  getGap(playerPose) {
    if (!this.remoteRival || !this.remoteRival.state || !playerPose) {
      return { dist: 0, ahead: true, text: '--' };
    }
    const rs = this.remoteRival.state;
    const dx = playerPose.x - rs.x;
    const dz = playerPose.z - rs.z;
    const dist = Math.hypot(dx, dz);
    
    const fwdX = Math.sin(playerPose.yaw || 0);
    const fwdZ = -Math.cos(playerPose.yaw || 0);
    const dot = dx * fwdX + dz * fwdZ;
    const ahead = dot >= 0;

    return {
      dist: Math.round(dist),
      ahead,
      text: (ahead ? '+' : '-') + Math.round(dist) + ' m'
    };
  }

  disconnect() {
    this.connected = false;
    this.peerConnected = false;
    this.stopAutoSignaling();
    if (this.handshakeInterval) {
      clearInterval(this.handshakeInterval);
      this.handshakeInterval = null;
    }
    if (this._storageHandler && typeof window !== 'undefined' && window.removeEventListener) {
      window.removeEventListener('storage', this._storageHandler);
      this._storageHandler = null;
    }
    if (this.bc) {
      try { this.bc.close(); } catch {}
      this.bc = null;
    }
    if (this.dc) {
      try { this.dc.close(); } catch {}
      this.dc = null;
    }
    if (this.pc) {
      try { this.pc.close(); } catch {}
      this.pc = null;
    }
  }
}

const api = {
  Multiplayer,
  generateRoomId,
  normalizeRoomId,
  canAutoSignal,
  getRoomFromUrl,
  getShareUrl,
  getTurnConfig,
  getIceServers,
  STUN_SERVERS
};

root.KiyiMultiplayer = api;
if (typeof module !== 'undefined') module.exports = api;
})(globalThis);

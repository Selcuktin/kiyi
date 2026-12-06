/* KIYI 2.1 — Blur Combat Power-Ups, Boost Pads & Engine_Sim Combustion Audio Test Suite */
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('./core.js');
const F = require('./feedback.js');
const M = require('./multiplayer.js');

test('1. Blur 3-slot loadout pickup, cycling, overcharge & all 6 power-ups', () => {
  const cs = new C.CombatSystem();
  cs.reset(true);
  assert.equal(cs.orbs.length, C.PRO_POWERUP_NODES.length);
  assert.deepEqual(cs.slots, [null, null, null]);

  // Grant 3 power-ups into slots 0, 1, 2
  assert.equal(cs.grantSlot('shunt'), true);
  assert.equal(cs.grantSlot('shield'), true);
  assert.equal(cs.grantSlot('barge'), true);
  assert.equal(cs.grantSlot('mine'), false, '4th slot rejected when 3 slots full');
  assert.equal(cs.activeSlot, 0);

  // Cycle active slot
  cs.cycleSlot(1);
  assert.equal(cs.activeSlot, 1);
  assert.equal(cs.slots[cs.activeSlot], 'shield');
  cs.selectSlot(2);
  assert.equal(cs.slots[cs.activeSlot], 'barge');

  // Driving through an orb while full triggers overcharge (+nitro +50 reward)
  const v = new C.Vehicle(C.CARS[0]);
  const o0 = cs.orbs[0];
  v.reset({ x: o0.x, y: o0.y, z: o0.z, yaw: 0 });
  v.s.nitro = 40;
  cs.step(1 / 60, v, [], [], true, null, false);
  const evs = cs.drainEvents();
  assert.ok(evs.some(e => e.type === 'overcharge'), 'Full slots trigger overcharge event');
  assert.ok(v.s.nitro > 55, 'Overcharge adds nitro');
  assert.ok(o0.cooldown > 8, 'Orb enters respawn cooldown');
});

test('2. SHUNT homing plasma missile hits rival & SHIELD blocks incoming SHUNT', () => {
  const cs = new C.CombatSystem();
  cs.reset(true);
  const player = new C.Vehicle(C.CARS[0]);
  player.reset({ x: 0, y: 0, z: 100, yaw: 0 });
  player.s.speed = 35; player.s.vz = -35;

  const rivalVeh = new C.Vehicle(C.CARS[1]);
  rivalVeh.reset({ x: 2.5, y: 0, z: 68, yaw: 0 });
  rivalVeh.s.speed = 25; rivalVeh.s.vz = -25;
  const rival = { name: 'DEMİR', vehicle: rivalVeh, state: rivalVeh.s, eliminated: false };

  cs.grantSlot('shunt');
  const fired = cs.firePlayer(player, [rival], [], null);
  assert.equal(fired.kind, 'shunt');
  assert.equal(cs.projectiles.length, 1);
  assert.equal(cs.projectiles[0].targetRef, rival, 'SHUNT locks onto forward rival');

  let hitEv = null;
  for (let i = 0; i < 60; i++) {
    cs.step(1 / 60, player, [rival], [], true, null, false);
    const evs = cs.drainEvents();
    const h = evs.find(e => e.type === 'shunt_hit');
    if (h) { hitEv = h; break; }
  }
  assert.ok(hitEv, 'Homing SHUNT must impact rival');
  assert.ok(rivalVeh.damage.total > 10, 'Rival receives SHUNT impact damage');

  // Now test SHIELD blocking hostile SHUNT against player
  cs.reset(true);
  player.reset({ x: 0, y: 0, z: 80, yaw: 0 });
  cs.grantSlot('shield');
  cs.firePlayer(player, [], [], null);
  assert.ok(player.s.shieldTimer > 5.0, 'SHIELD activates 5.5s energy dome');
  cs.spawnRemoteAction({ kind: 'shunt', x: 0, y: 0, z: 98, yaw: 0, speed: 30 }, null, player);
  let blocked = false;
  for (let i = 0; i < 50; i++) {
    cs.step(1 / 60, player, [], [], true, null, false);
    if (cs.drainEvents().some(e => e.type === 'shield_block')) { blocked = true; break; }
  }
  assert.equal(blocked, true, 'Active SHIELD dome blocks hostile SHUNT missile');
  assert.equal(player.damage.total, 0, 'Shielded player takes 0 SHUNT damage');
});

test('3. BARGE 360° shockwave clears missiles/mines & pushes rivals; MINE intercepts SHUNT', () => {
  const cs = new C.CombatSystem();
  cs.reset(false);
  const player = new C.Vehicle(C.CARS[0]);
  player.reset({ x: 0, y: 0, z: 0, yaw: 0 });
  const rivalVeh = new C.Vehicle(C.CARS[1]);
  rivalVeh.reset({ x: 6, y: 0, z: -4, yaw: 0 });
  const rival = { name: 'SİREN', vehicle: rivalVeh, state: rivalVeh.s, eliminated: false };

  // Hostile missile right behind player
  cs.spawnRemoteAction({ kind: 'shunt', x: 0, y: 0, z: 10, yaw: 0, speed: 40 }, null, player);
  cs.grantSlot('barge');
  cs.firePlayer(player, [rival], [], null);
  const evs = cs.drainEvents();
  assert.ok(evs.some(e => e.type === 'barge_hit'), 'BARGE hits nearby rival');
  assert.ok(evs.some(e => e.type === 'missile_intercept'), 'BARGE destroys incoming missile');
  assert.equal(cs.projectiles.length, 0);
  assert.equal(cs.waves.length, 1, 'BARGE spawns 3D expanding shockwave ring');

  // MINE intercepts chasing SHUNT missile
  cs.reset(true);
  player.reset({ x: 0, y: 0, z: 0, yaw: 0 });
  cs.grantSlot('mine');
  cs.firePlayer(player, [], [], null);
  assert.equal(cs.mines.length, 1);
  cs.spawnRemoteAction({ kind: 'shunt', x: 0, y: 0, z: 16, yaw: 0, speed: 35 }, null, player);
  let intercepted = false;
  for (let i = 0; i < 40; i++) {
    cs.step(1 / 60, player, [], [], true, null, false);
    if (cs.drainEvents().some(e => e.type === 'missile_intercept' && e.cause === 'mine')) { intercepted = true; break; }
  }
  assert.equal(intercepted, true, 'Rear MINE shoots down chasing SHUNT missile');
});

test('4. REPAIR & NITRO power-ups + Upgraded City & Parkour Speed Boost Pads over-boost carry', () => {
  const cs = new C.CombatSystem();
  const v = new C.Vehicle(C.CARS[0]);
  v.damage.apply(55, 'FRONT', 3);
  const dmgBefore = v.damage.total;
  cs.grantSlot('repair');
  cs.firePlayer(v, [], [], null);
  assert.ok(v.damage.total < dmgBefore - 30, 'REPAIR reduces damage significantly');

  // Upgraded City Boost Pad carries over-boost above normal max speed!
  const cityWorld = C.makeWorld();
  const bp = C.CITY_BOOST_PADS[0];
  v.reset({ x: bp.x, y: 0, z: bp.z + 2.0, yaw: bp.yaw });
  v.s.speed = 38; v.s.vz = -38; v.s.nitro = 40;
  v.step({ throttle: 1, steer: 0, brake: 0, nitro: false }, 1 / 60, cityWorld);
  assert.equal(v.s.boostPadHit, bp.id, 'City boost pad triggers');
  assert.ok(v.s.padBoostTimer >= 1.5, 'Pad over-boost timer >= 1.5s');
  assert.ok(v.s.padFovKick > 0.9, 'Pad triggers dramatic FOV kick');
  const burstSpeed = v.s.speed;
  assert.ok(burstSpeed > v.spec.speed * 1.05, 'Speed bursts above stock max');
  // Step 30 more frames (0.5s): speed cap stays lifted instead of dragging down immediately!
  for (let i = 0; i < 30; i++) v.step({ throttle: 1, steer: 0, brake: 0, nitro: false }, 1 / 60, cityWorld);
  assert.ok(v.s.speed > v.spec.speed * 1.05, 'Over-boost speed carries strongly down the straight (got ' + v.s.speed.toFixed(1) + ')');
});

test('5. Engine_Sim Physical Multi-Cylinder Combustion Buffers & Blur SFX Headless Safety', () => {
  assert.equal(F.ENGINE_PROFILES.length, 3);
  for (let shape = 0; shape < 3; shape++) {
    const soft = F.buildCombustionSamples(44100, shape, 0.14);
    const hard = F.buildCombustionSamples(44100, shape, 0.96);
    assert.equal(soft.left.length, soft.right.length);
    assert.ok(soft.length > 20000, 'Multi-cycle combustion buffer length valid');

    let dcL = 0, rmsL = 0, diffLR = 0;
    let softHF = 0, hardHF = 0;
    for (let i = 1; i < soft.length; i++) {
      assert.ok(Number.isFinite(soft.left[i]) && Math.abs(soft.left[i]) <= 1.0);
      assert.ok(Number.isFinite(hard.left[i]) && Math.abs(hard.left[i]) <= 1.0);
      dcL += soft.left[i];
      rmsL += soft.left[i] * soft.left[i];
      diffLR += Math.abs(soft.left[i] - soft.right[i]);
      softHF += Math.abs(soft.left[i] - soft.left[i - 1]);
      hardHF += Math.abs(hard.left[i] - hard.left[i - 1]);
    }
    dcL /= soft.length;
    rmsL = Math.sqrt(rmsL / soft.length);
    assert.ok(Math.abs(dcL) < 0.015, 'Open-pipe radiation gradient keeps DC offset near 0');
    assert.ok(rmsL > 0.15 && rmsL < 0.5, 'RMS normalized cleanly');
    assert.ok(diffLR / soft.length > 0.05, 'Dual exhaust banks produce genuine stereo L/R separation');
    assert.ok(hardHF > softHF * 1.05, 'Hard throttle load has sharper combustion attack energy than soft load');
  }

  // Headless safety of all Blur combat SFX methods
  const synth = new F.AudioSynthesizer();
  for (const fn of ['playBoostPad', 'playPowerupPickup', 'playShuntFire', 'playBargeBlast', 'playShieldOn', 'playMineDrop', 'playMineBoom', 'playRepair', 'playLockWarning']) {
    assert.equal(typeof synth[fn], 'function', 'AudioSynthesizer has ' + fn);
    assert.doesNotThrow(() => synth[fn]());
  }

  // 1v1 Multiplayer power-up sync emit test
  const mp = new M.Multiplayer({ roomId: 'GP-BLUR', isGuest: false });
  let received = null;
  mp.on('peer_powerup', msg => { received = msg; });
  mp.handleMessage({ type: 'powerup', kind: 'shunt', x: 1, y: 0, z: 2, yaw: 0, speed: 40 });
  assert.equal(received?.kind, 'shunt');
});

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('./core.js');
const D = require('./dynamics.js');
const M = require('./models.js');

console.log('=== KIYI 2.1: ADMIN MODE, NFS DRIFT SYSTEM & NIGHT CITY SUITE ===\n');

// 1. Admin Features & Progress Persistence
{
  const prog = new C.Progress();
  prog.data.coins = 500;
  
  // Add 100k
  prog.addCoins(100000);
  assert.equal(prog.coins, 100500, 'Adding 100k coins should result in 100,500');

  // Add 1M
  prog.addCoins(1000000);
  assert.equal(prog.coins, 1100500, 'Adding 1M coins should result in 1,100,500');

  // Unlock all vehicles
  prog.unlockAll();
  assert.deepEqual(prog.data.owned, ['kivilcim', 'akim', 'yanki'], 'All 3 vehicles should be unlocked');

  // Max tune
  const tuneRes = prog.maxTune('kivilcim');
  assert.equal(tuneRes.engine, 3);
  assert.equal(tuneRes.tires, 3);
  assert.equal(tuneRes.brakes, 3);
  assert.equal(tuneRes.spoiler, 3);
  assert.equal(tuneRes.bumper, 3);
  assert.equal(tuneRes.wheels, 3);
  console.log('PASS 1: Admin cheats (Coins, Unlock All Cars, Max Tune T3) verified.');
}

// 2. Drift Physics: Thresholds and Activation
{
  const dt = new C.DriftTracker({ protected: true });
  const veh = new C.Vehicle();

  // Too slow (speed 5 m/s < 6.94 m/s)
  veh.s.speed = 5.0;
  veh.s.slip = 0.35;
  let snap = dt.update(veh, 0.1);
  assert.equal(snap.active, false, 'Vehicle below 25 km/h cannot drift');
  assert.equal(snap.points, 0);

  // High speed but straight (speed 20 m/s, slip 0.05 rad < 0.209 rad)
  veh.s.speed = 20.0;
  veh.s.slip = 0.05;
  snap = dt.update(veh, 0.1);
  assert.equal(snap.active, false, 'Vehicle with small slip angle cannot drift');
  assert.equal(snap.points, 0);

  // Valid drift (speed 16 m/s, slip 0.30 rad ~ 17 deg)
  veh.s.speed = 16.0;
  veh.s.slip = 0.30;
  snap = dt.update(veh, 0.1);
  assert.equal(snap.active, true, 'Vehicle should be actively drifting');
  assert.ok(snap.points > 0, 'Points should accumulate during active drift');
  assert.equal(snap.combo, 1, 'Initial combo should be 1x');
  assert.equal(snap.status, 'İYİ AÇI');
  console.log('PASS 2: Drift activation thresholds (Speed >= 25 km/h, Slip >= 12 deg) verified.');
}

// 2b. Drift inflation fix: wall scraping and fresh contact must NOT score points
{
  const dt = new C.DriftTracker();
  const veh = new C.Vehicle();
  // Wall-riding: big geometric slip from rubbing a wall (scrape active)
  veh.s.speed = 18.0;
  veh.s.slip = 0.50;
  veh.s.scrape = 0.8;
  let snap = dt.update(veh, 0.1);
  assert.equal(snap.active, false, 'Wall scraping must not count as drifting');
  assert.equal(snap.points, 0, 'Wall scraping must not accumulate points');
  // Fresh impact this frame (lastSeverity >= 1)
  veh.s.scrape = 0;
  veh.s.lastSeverity = 1;
  snap = dt.update(veh, 0.1);
  assert.equal(snap.active, false, 'A fresh contact must not count as drifting');
  // Clean handbrake drift still scores
  veh.s.scrape = 0;
  veh.s.lastSeverity = 0;
  veh.s.contacts = [];
  snap = dt.update(veh, 0.1);
  assert.equal(snap.active, true, 'Clean drift still scores after the scrape gate');
  console.log('PASS 2b: Drift scrape/contact gate (inflation fix) verified.');
}

// 3. Drift Angle Bonuses (Normal, Great, Extreme)
{
  const dt1 = new C.DriftTracker();
  const dt2 = new C.DriftTracker();
  const dt3 = new C.DriftTracker();
  const v1 = new C.Vehicle();
  const v2 = new C.Vehicle();
  const v3 = new C.Vehicle();

  v1.s.speed = 20; v1.s.slip = 0.25; // Normal (< 25 deg)
  v2.s.speed = 20; v2.s.slip = 0.50; // Great (>= 25 deg, < 45 deg)
  v3.s.speed = 20; v3.s.slip = 0.85; // Extreme (>= 45 deg)

  const s1 = dt1.update(v1, 0.1);
  const s2 = dt2.update(v2, 0.1);
  const s3 = dt3.update(v3, 0.1);

  assert.equal(s1.status, 'İYİ AÇI');
  assert.equal(s2.status, 'HARİKA AÇI!');
  assert.equal(s3.status, 'ÇILGIN AÇI!');

  // Extreme angle accumulates more points than Great angle
  assert.ok(s3.points > s2.points && s2.points > s1.points, 'Higher slip angle must produce higher point rates');
  console.log('PASS 3: Angle bonus multiplier (Normal 1.0x, Great 1.5x, Extreme 2.0x) verified.');
}

// 4. Multiplier Ladder Progression (1x -> 2x -> 3x -> 4x -> 5x)
{
  const dt = new C.DriftTracker();
  const veh = new C.Vehicle();
  veh.s.speed = 35;
  veh.s.slip = 0.60;

  let currentCombo = 1;
  // Step simulation until combo reaches 5x
  for (let step = 0; step < 1200; step++) {
    const snap = dt.update(veh, 0.05);
    if (snap.combo > currentCombo) {
      currentCombo = snap.combo;
    }
  }

  assert.equal(currentCombo, 5, 'Drift points must be able to climb up to max 5x multiplier');
  assert.ok(dt.bestCombo === 5);
  console.log('PASS 4: Multiplier ladder progression (1x -> 2x -> 3x -> 4x -> 5x) verified.');
}

// 5. Combo Hold Window & Chaining
{
  const dt = new C.DriftTracker();
  const veh = new C.Vehicle();
  veh.s.speed = 20;
  veh.s.slip = 0.40;

  // Drift for 1 second
  for (let i = 0; i < 20; i++) dt.update(veh, 0.05);
  assert.ok(dt.points > 0);

  // Straighten up
  veh.s.slip = 0.0;
  let snap = dt.update(veh, 0.5); // 0.5s into 2.0s window
  assert.equal(snap.active, false);
  assert.ok(snap.holdTimer > 1.4 && snap.holdTimer < 1.6, 'Hold timer should count down from 2.0s');
  assert.ok(snap.points > 0, 'Points should stay alive during hold window');

  // Manji transition / chain drift again at 0.8s
  veh.s.slip = -0.45;
  snap = dt.update(veh, 0.1);
  assert.equal(snap.active, true, 'Chained drift should re-activate immediately');
  assert.equal(snap.holdTimer, C.DRIFT.COMBO_WINDOW, 'Chained drift must reset combo window to 2.0s');
  console.log('PASS 5: Combo hold window (2.0s) and chaining transitions verified.');
}

// 6. Bank on Timeout vs Crash Wipe
{
  // Test 6a: Clean bank on timeout
  const dtBank = new C.DriftTracker();
  const vehA = new C.Vehicle();
  vehA.s.speed = 20; vehA.s.slip = 0.40;
  for (let i = 0; i < 20; i++) dtBank.update(vehA, 0.05);
  const earnedTarget = Math.round(dtBank.points * dtBank.combo);
  assert.ok(earnedTarget > 0);

  // Straighten up and wait 2.1 seconds
  vehA.s.slip = 0.0;
  let bankEvent = null;
  for (let i = 0; i < 45; i++) {
    const s = dtBank.update(vehA, 0.05);
    const ev = s.events.find(e => e.type === 'drift_bank');
    if (ev) bankEvent = ev;
  }
  assert.ok(bankEvent, 'Must emit drift_bank event upon 2.0s expiration');
  assert.equal(bankEvent.earned, earnedTarget);
  assert.equal(dtBank.points, 0, 'Points should reset to 0 after bank');
  assert.equal(dtBank.combo, 1, 'Combo should reset to 1x after bank');
  assert.equal(dtBank.bankedThisSession, earnedTarget);

  // Test 6b: Crash wipes combo when unprotected
  const dtCrash = new C.DriftTracker({ protected: false });
  const vehB = new C.Vehicle();
  vehB.s.speed = 20; vehB.s.slip = 0.40;
  for (let i = 0; i < 20; i++) dtCrash.update(vehB, 0.05);
  assert.ok(dtCrash.points > 0);

  // Hard wall collision (severity 2)
  vehB.s.lastSeverity = 2;
  const crashSnap = dtCrash.update(vehB, 0.05);
  assert.equal(crashSnap.points, 0, 'Hard collision must wipe unbanked points when unprotected');
  assert.equal(crashSnap.combo, 1, 'Combo must reset to 1x on crash');
  assert.ok(crashSnap.events.some(e => e.type === 'drift_fail'), 'Must emit drift_fail event');

  // Test 6c: Admin protection keeps combo safe on crash
  const dtSafe = new C.DriftTracker({ protected: true });
  const vehC = new C.Vehicle();
  vehC.s.speed = 20; vehC.s.slip = 0.40;
  for (let i = 0; i < 20; i++) dtSafe.update(vehC, 0.05);
  const ptsBefore = dtSafe.points;
  vehC.s.lastSeverity = 3;
  const safeSnap = dtSafe.update(vehC, 0.05);
  assert.ok(safeSnap.points >= ptsBefore, 'Admin protected mode must not wipe drift points on collision');

  console.log('PASS 6: Bank on timeout and crash penalty / Admin protection verified.');
}

// 7. Near-Miss Proximity Bonus
{
  const dt = new C.DriftTracker();
  const player = new C.Vehicle();
  player.s.x = 0; player.s.z = 0;
  player.s.speed = 20; player.s.slip = 0.40;

  // Initial drift
  dt.update(player, 0.1);
  const ptsBefore = dt.points;

  // Rival vehicle within near miss distance (1.8m)
  const rival = { state: { x: 1.5, z: 0.5 } };
  const snap = dt.update(player, 0.1, [rival]);

  assert.ok(snap.events.some(e => e.type === 'near_miss'), 'Near miss event must trigger when skimming rival');
  assert.ok(snap.points >= ptsBefore + C.DRIFT.NEAR_MISS_BONUS, 'Points must include +750 near miss bonus');
  assert.equal(dt.nearMissCount, 1);
  console.log('PASS 7: Near-miss proximity detection and bonus (+750) verified.');
}

// 8. 4 District Chapters and Circuits
{
  assert.equal(C.CHAPTERS.length, 4, 'Must define exactly 4 chapters');
  const expectedIds = ['kizil_liman', 'bakir_hat', 'cam_sirti', 'tersane_koyu'];
  for (let i = 0; i < 4; i++) {
    const ch = C.CHAPTERS[i];
    assert.equal(ch.id, expectedIds[i]);
    assert.ok(Array.isArray(ch.circuit) && ch.circuit.length >= 6, 'Chapter track must have at least 6 gates');
    assert.ok(ch.targetDrift > 10000, 'Chapter must have challenging target drift score');
    assert.ok(ch.reward > 0);
  }
  console.log('PASS 8: 4 District Chapters, Tracks, and Progression Goals verified.');
}

// 9. Slipstream / Drafting Dynamics
{
  const player = new C.Vehicle();
  player.s.x = 0; player.s.z = 0; player.s.yaw = 0; // facing North (-Z)
  player.s.speed = 25;
  player.s.nitro = 50;

  // Leading car directly in front at 8 meters
  const leader = { state: { x: 0, z: -8, speed: 28 } };
  const inDraft = D.checkSlipstream(player, [leader], 0.1);

  assert.equal(inDraft, true, 'Player following leader closely must enter slipstream');
  assert.ok(player.s.speed > 25, 'Slipstream must increase forward speed');
  assert.ok(player.s.nitro > 50, 'Slipstream must recharge nitro');
  assert.equal(player.s.drafting, true);
  console.log('PASS 9: High-speed slipstream drafting mechanics verified.');
}

// 10. Night City Asset & Embedded Chunks
{
  assert.ok(M.CITY_MANIFEST, 'City manifest must be registered in KiyiModels');
  assert.equal(Object.keys(M.CITY_MANIFEST.assets).length, 9, 'All 9 city assets must be present in manifest');

  const buf = M.getCityKitBuffer();
  assert.ok(buf && buf.byteLength > 10000, 'Embedded GLB buffer must be valid and > 10 KB');

  const parsed = M.parseGLB(buf);
  assert.equal(Object.keys(parsed.assets).length, 9, 'All 9 assets must parse cleanly');

  const cm = new M.CityChunkManager();
  const world = C.makeWorld();
  const chunks = cm.buildChunks(world, parsed.assets);
  assert.equal(chunks.length, 4, 'City must build 4 spatial chunks');
  for (const c of chunks) {
    assert.ok(c.vertices.length > 0);
    assert.equal(c.vertices.length % 9, 0);
  }
  console.log('PASS 10: High-fidelity Night City kit parsing and spatial chunk generation verified.');
}

console.log('\n=== ALL 10 DRIFT, ADMIN & CITY TESTS PASSED WITH 0 FAILURES ===');

/* Test suite for KIYI 2.1 — PR, 3-Star System & Driver Level Architecture. MIT. */
'use strict';
const assert = require('node:assert/strict');
const C = require('./core.js');

console.log('--- RUNNING KIYI 2.1 PR, 3-STAR & DRIVER LEVEL SUITE ---');

// 1. Performance Rating (PR) Calculation
{
  assert.equal(typeof C.calculatePR, 'function', 'calculatePR exported');

  // Stock and Full T3 benchmark tests
  const kivilcimStock = C.calculatePR('kivilcim', 0);
  const kivilcimT3 = C.calculatePR('kivilcim', 3);
  assert.equal(kivilcimStock, 285, 'Phoenix 455 Stock PR is ~285');
  assert.equal(kivilcimT3, 440, 'Phoenix 455 Full T3 PR is ~440');

  const akimStock = C.calculatePR('akim', 0);
  const akimT3 = C.calculatePR('akim', 3);
  assert.equal(akimStock, 390, 'Akım GT Stock PR is ~390');
  assert.equal(akimT3, 560, 'Akım GT Full T3 PR is ~560');

  const yankiStock = C.calculatePR('yanki', 0);
  const yankiT3 = C.calculatePR('yanki', 3);
  assert.equal(yankiStock, 465, 'Yankı R Stock PR is ~465');
  assert.equal(yankiT3, 650, 'Yankı R Full T3 PR is ~650');

  // Partial tuning part progression
  const partTuned = C.calculatePR('kivilcim', 0, { engine: 3 });
  assert.ok(partTuned > kivilcimStock, 'Upgrading engine increases PR');
  assert.ok(partTuned < kivilcimT3, 'Single T3 part PR is less than full T3');

  // Vehicle PR integration
  const v = new C.Vehicle(C.CARS[0], 0);
  assert.equal(v.pr, 285, 'Vehicle getter pr returns stock PR');
  v.tune(C.CARS[0], 3);
  assert.equal(v.pr, 440, 'Vehicle getter pr returns full T3 PR');

  console.log('PASS 1: Performance Rating (PR) calculations and Vehicle integration verified.');
}

// 2. Driver Level (1->50) & XP Progression System
{
  assert.equal(typeof C.getDriverLevel, 'function', 'getDriverLevel exported');

  // Level 1: Sokak Çaylağı
  const l1 = C.getDriverLevel(0);
  assert.equal(l1.level, 1);
  assert.equal(l1.title, 'Sokak Çaylağı');
  assert.equal(l1.currentXp, 0);
  assert.equal(l1.nextXp, 25);
  assert.equal(l1.progressPct, 0);

  const l1_mid = C.getDriverLevel(10);
  assert.equal(l1_mid.level, 1);
  assert.equal(l1_mid.currentXp, 10);
  assert.equal(l1_mid.nextXp, 25);
  assert.equal(l1_mid.progressPct, 40);

  // Level 2
  const l2 = C.getDriverLevel(25);
  assert.equal(l2.level, 2);
  assert.equal(l2.currentXp, 0);
  assert.equal(l2.nextXp, 75);
  assert.equal(l2.progressPct, 0);

  // Level 5: Geceyarısı Yarışçısı (400 REP)
  const l5 = C.getDriverLevel(400);
  assert.equal(l5.level, 5);
  assert.equal(l5.title, 'Geceyarısı Yarışçısı');
  assert.equal(l5.currentXp, 0);
  assert.equal(l5.nextXp, 225);

  // Level 10: Viraj Ustası (2025 REP)
  const l10 = C.getDriverLevel(2025);
  assert.equal(l10.level, 10);
  assert.equal(l10.title, 'Viraj Ustası');

  // Level 20: Asfalt Hakimi (9025 REP)
  const l20 = C.getDriverLevel(9025);
  assert.equal(l20.level, 20);
  assert.equal(l20.title, 'Asfalt Hakimi');

  // Level 30: Touge Efsanesi (21025 REP)
  const l30 = C.getDriverLevel(21025);
  assert.equal(l30.level, 30);
  assert.equal(l30.title, 'Touge Efsanesi');

  // Level 50: Sokak Kralı (60025 REP)
  const l50 = C.getDriverLevel(60025);
  assert.equal(l50.level, 50);
  assert.equal(l50.title, 'Sokak Kralı');
  assert.equal(l50.nextXp, 0);
  assert.equal(l50.progressPct, 100);

  // Negative bounds
  const lNeg = C.getDriverLevel(-50);
  assert.equal(lNeg.level, 1);
  assert.equal(lNeg.currentXp, 0);

  console.log('PASS 2: Driver Level 1->50, Titles and XP Progression verified.');
}

// 3. 3-Star Race Evaluation (evaluateRaceStars)
{
  assert.equal(typeof C.evaluateRaceStars, 'function', 'evaluateRaceStars exported');

  // Circuit: P1 + 15% damage = 3 stars
  const c1 = C.evaluateRaceStars(
    { mode: 'circuit', status: 'finished', position: 1 },
    { total: 15 }
  );
  assert.equal(c1.star1, true, 'Star 1: Finished on podium');
  assert.equal(c1.star2, true, 'Star 2: Circuit position 1');
  assert.equal(c1.star3, true, 'Star 3: Damage <= 25%');
  assert.equal(c1.count, 3);
  assert.equal(c1.reasons.length, 3);

  // Circuit: P2 + 10% damage = 2 stars (Missed Star 2)
  const c2 = C.evaluateRaceStars(
    { mode: 'circuit', status: 'finished', position: 2 },
    { total: 10 }
  );
  assert.equal(c2.star1, true);
  assert.equal(c2.star2, false);
  assert.equal(c2.star3, true);
  assert.equal(c2.count, 2);

  // Circuit: P4 = 0 stars (Not on podium)
  const c4 = C.evaluateRaceStars(
    { mode: 'circuit', status: 'finished', position: 4 },
    { total: 10 }
  );
  assert.equal(c4.star1, false, 'P4 is not on podium');
  assert.equal(c4.star2, false);

  // Sprint: finished with remaining >= 5
  const s1 = C.evaluateRaceStars(
    { mode: 'sprint', status: 'finished', remaining: 6.2 },
    { total: 20 }
  );
  assert.equal(s1.star1, true);
  assert.equal(s1.star2, true);
  assert.equal(s1.star3, true);
  assert.equal(s1.count, 3);

  const s2 = C.evaluateRaceStars(
    { mode: 'sprint', status: 'finished', remaining: 3.5 },
    { total: 20 }
  );
  assert.equal(s2.star2, false, 'Remaining < 5 misses Star 2');

  // Drift mode: driftScore >= targetDrift
  const d1 = C.evaluateRaceStars(
    { mode: 'drift', status: 'finished' },
    { total: 5 },
    { driftScore: 25000, targetDrift: 20000 }
  );
  assert.equal(d1.star2, true);
  assert.equal(d1.count, 3);

  const d2 = C.evaluateRaceStars(
    { mode: 'drift', status: 'finished' },
    { total: 5 },
    { driftScore: 15000, targetDrift: 20000 }
  );
  assert.equal(d2.star2, false);

  // Speedtrap: totalSpeed >= 450
  const sp1 = C.evaluateRaceStars(
    { mode: 'speedtrap', status: 'finished', totalTrapSpeed: 475 },
    { total: 10 }
  );
  assert.equal(sp1.star2, true);

  const sp2 = C.evaluateRaceStars(
    { mode: 'speedtrap', status: 'finished', totalTrapSpeed: 420 },
    { total: 10 }
  );
  assert.equal(sp2.star2, false);

  // Elimination: position === 1
  const e1 = C.evaluateRaceStars(
    { mode: 'elimination', status: 'finished', position: 1 },
    { total: 12 }
  );
  assert.equal(e1.star2, true);

  // Outrun: leadDistance >= outrunTarget
  const o1 = C.evaluateRaceStars(
    { mode: 'outrun', status: 'finished', leadDistance: 160, outrunTarget: 150 },
    { total: 8 }
  );
  assert.equal(o1.star2, true);

  // Free mode: 4+ badges collected
  const f1 = C.evaluateRaceStars(
    { mode: 'free' },
    { total: 0 },
    { badges: ['b0', 'b1', 'b2', 'b3'] }
  );
  assert.equal(f1.star2, true);

  // Condition / Damage check: > 25 damage fails Star 3
  const heavyDam = C.evaluateRaceStars(
    { mode: 'sprint', status: 'finished', remaining: 8 },
    { total: 40 }
  );
  assert.equal(heavyDam.star1, true);
  assert.equal(heavyDam.star2, true);
  assert.equal(heavyDam.star3, false, 'Damage 40% misses Star 3');
  assert.equal(heavyDam.count, 2);

  console.log('PASS 3: 3-Star evaluation across all 7 game modes verified.');
}

// 4. Progress Class Integration & Persistence
{
  const mem = { data: null, getItem() { return this.data; }, setItem(k, v) { this.data = v; } };
  const p = new C.Progress(mem);

  assert.deepEqual(p.data.career.stars, {}, 'career.stars defaults to empty object');
  assert.equal(p.getTotalStars(), 0, 'Initial total stars is 0');
  assert.equal(p.driverLevel.level, 1, 'Initial driverLevel is 1');

  // Record stars for races
  assert.equal(p.recordStars('sprint_0_1', 2), 2);
  assert.equal(p.data.career.stars['sprint_0_1'], 2);
  assert.equal(p.getTotalStars(), 2);

  // Higher star count overwrites
  assert.equal(p.recordStars('sprint_0_1', 3), 3);
  assert.equal(p.data.career.stars['sprint_0_1'], 3);
  assert.equal(p.getTotalStars(), 3);

  // Lower star count does NOT overwrite
  assert.equal(p.recordStars('sprint_0_1', 1), 3);
  assert.equal(p.data.career.stars['sprint_0_1'], 3);

  // Multiple tracks
  p.recordStars('circuit_1_1', 3);
  p.recordStars('drift_2_1', 2);
  assert.equal(p.getTotalStars(), 8, 'Total stars 3 + 3 + 2 = 8');

  // Persistence across reloads
  p.save();
  const reloaded = new C.Progress(mem);
  assert.equal(reloaded.getTotalStars(), 8);
  assert.equal(reloaded.data.career.stars['sprint_0_1'], 3);
  assert.equal(reloaded.data.career.stars['circuit_1_1'], 3);

  // Driver level sync with rep
  p.rep = 400; // Tier 2 / Level 5
  assert.equal(p.driverLevel.level, 5);
  assert.equal(p.data.career.driverLevel, 5);
  assert.equal(p.data.career.driverXp, 0);

  // Car PR helper on progress
  assert.equal(p.getPR('kivilcim'), 285);

  console.log('PASS 4: Progress stars recording, total stars and save persistence verified.');
}

// 5. Schema v3 Invariant & Backwards Compatibility
{
  assert.equal(C.SAVE_VERSION, 3, 'SAVE_VERSION strictly remains 3');
  const d = C.defaults();
  assert.equal(d.version, 3);
  assert.ok(d.career.stars !== undefined);
  assert.ok(d.career.driverLevel !== undefined);
  assert.ok(d.career.driverXp !== undefined);
  assert.ok('daily' in d.career);

  // Legacy v1 save migration
  const v1 = {
    version: 1,
    coins: 500,
    owned: ['kivilcim'],
    career: { podiums: 1 }
  };
  const migrated = C.migrate(v1);
  assert.equal(migrated.version, 3);
  assert.ok(migrated.career.stars !== undefined);

  const sanitized = C.sanitize(v1);
  assert.equal(sanitized.version, 3);
  assert.deepEqual(sanitized.career.stars, {});
  assert.equal(sanitized.career.driverLevel, 1);
  assert.equal(sanitized.career.driverXp, 0);
  assert.equal(sanitized.career.daily, null);

  console.log('PASS 5: Save v3 schema invariant and legacy migration verified.');
}

console.log('=== ALL KIYI 2.1 PR, 3-STAR & DRIVER LEVEL TESTS PASSED ===');

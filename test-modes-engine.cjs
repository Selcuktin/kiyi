/* KIYI 2.1 — Game Modes Engine Test Suite (7 Modes Verification) */
'use strict';
const assert = require('node:assert/strict');
const C = require('./core.js');

console.log('=== KIYI 2.1: GAME MODES ENGINE & 7 MODES VERIFICATION ===\n');

// 1. MODES Dictionary Verification
{
  const expectedModes = ['free', 'sprint', 'circuit', 'trial', 'drift', 'speedtrap', 'elimination', 'outrun'];
  for (const m of expectedModes) {
    assert.ok(C.MODES[m], `Mode ${m} should exist in C.MODES`);
    assert.ok(C.MODES[m].title, `Mode ${m} must have a title`);
    assert.ok(C.MODES[m].sub, `Mode ${m} must have a subtitle`);
  }
  // Verify specific titles and subs requested
  assert.equal(C.MODES.drift.title, 'Drift Saldırısı');
  assert.equal(C.MODES.drift.sub, 'Virajlarda drift puanı topla ve çarpanları katla');
  assert.equal(C.MODES.drift.laps, 2);

  assert.equal(C.MODES.speedtrap.title, 'Radar Avı');
  assert.equal(C.MODES.speedtrap.sub, 'Hız radarlarından maksimum km/h ile geç');
  assert.equal(C.MODES.speedtrap.laps, 1);

  assert.equal(C.MODES.elimination.title, 'Eleme Yarışı');
  assert.equal(C.MODES.elimination.sub, 'Her 30 saniyede son sıradaki araç elenir');
  assert.equal(C.MODES.elimination.laps, 3);

  assert.equal(C.MODES.outrun.title, 'Otoyol Kapışması');
  assert.equal(C.MODES.outrun.sub, '1v1 kapışma: Rakibe 150m fark at ve nakavt et');
  assert.equal(C.MODES.outrun.laps, 1);

  console.log('PASS 1: MODES dictionary contains all 7+ modes with verified metadata.');
}

// 2. Race Constructor & Mode Engine State Initialization
{
  const def = new C.Race();
  assert.equal(def.mode, 'free');
  assert.equal(def.status, 'running');

  // Custom gates
  const custom = [C.gate(0, 0, 0, -1), C.gate(10, 10, 1, 0)];
  const rCustom = new C.Race('circuit', 2, 1, custom);
  assert.equal(rCustom.gates, custom);
  assert.equal(rCustom.gates.length, 2);

  // Speedtrap state
  const st = new C.Race('speedtrap');
  assert.deepEqual(st.traps, []);
  assert.equal(st.totalTrapSpeed, 0);
  assert.deepEqual(st.radarReadouts, []);
  assert.equal(st.laps, 1);

  // Elimination state
  const elim = new C.Race('elimination');
  assert.equal(elim.elimTimer, 30.0);
  assert.equal(elim.elimCount, 0);
  assert.equal(elim.aliveCars, 4);
  assert.equal(elim.laps, 3);

  // Outrun state
  const out = new C.Race('outrun');
  assert.equal(out.leadDistance, 0);
  assert.equal(out.outrunTarget, 150);
  assert.equal(out.rivalCar, null);
  assert.equal(out.laps, 1);

  console.log('PASS 2: Race constructor initializes customGates and mode-specific telemetry fields.');
}

// 3. Speedtrap Engine: Radar Crossing, km/h Accumulation & Events
{
  const race = new C.Race('speedtrap');
  race.advance(3, C.START, C.START); // Finish countdown
  assert.equal(race.status, 'running');

  const g = race.target;
  const prev = { x: g.x - g.nx * 2, z: g.z - g.nz * 2, speed: 25.0 }; // 25 m/s = 90 km/h
  const curr = { x: g.x + g.nx * 2, z: g.z + g.nz * 2, speed: 25.0 };

  const events = race.advance(0.1, prev, curr);
  assert.ok(events.includes('checkpoint'), 'Crossing gate generates checkpoint event');
  assert.ok(events.includes('radar'), 'Speedtrap crossing generates radar event');
  assert.equal(race.traps.length, 1);
  assert.equal(race.traps[0], 90);
  assert.equal(race.totalTrapSpeed, 90);
  assert.equal(race.radarReadouts[0], 90);

  // Cross next gate at 30 m/s = 108 km/h
  const g2 = race.target;
  const prev2 = { x: g2.x - g2.nx * 2, z: g2.z - g2.nz * 2, speed: 30.0 };
  const curr2 = { x: g2.x + g2.nx * 2, z: g2.z + g2.nz * 2, speed: 30.0 };
  race.advance(0.1, prev2, curr2);
  assert.equal(race.traps.length, 2);
  assert.equal(race.traps[1], 108);
  assert.equal(race.totalTrapSpeed, 198);

  console.log('PASS 3: Speedtrap radar logging and totalTrapSpeed accumulation verified.');
}

// 4. Elimination Engine: Timer Countdown, Rival Knockout & Last Place Loss
{
  // Test 4A: Player in last place gets eliminated
  {
    const race = new C.Race('elimination');
    race.advance(3, C.START, C.START); // go running

    // Mock rivals where player is 4th
    const mockRivals = {
      position: () => 4
    };

    // Advance 30 seconds
    const evs = race.advance(30.0, { x: 0, z: 0 }, { x: 0, z: 0 }, mockRivals);
    assert.ok(evs.includes('fail'), 'Player in 4th place when timer expires fails the race');
    assert.equal(race.status, 'failed');
  }

  // Test 4B: Player in 1st place survives, knocks out bots down to victory
  {
    const race = new C.Race('elimination');
    race.advance(3, C.START, C.START); // go running

    const mockRivals = {
      position: () => 1,
      bots: [
        { state: { x: 0, z: 50 }, race: { status: 'running', laps: 3, index: 0, completedLaps: 0 } },
        { state: { x: 0, z: 60 }, race: { status: 'running', laps: 3, index: 0, completedLaps: 0 } },
        { state: { x: 0, z: 70 }, race: { status: 'running', laps: 3, index: 0, completedLaps: 0 } }
      ]
    };

    // First round (4 -> 3 cars)
    let evs = race.advance(30.0, { x: 0, z: 0 }, { x: 0, z: 0 }, mockRivals);
    assert.ok(evs.includes('elimination'));
    assert.equal(race.aliveCars, 3);
    assert.equal(race.elimCount, 1);
    assert.equal(race.elimTimer, 30.0);
    assert.equal(race.status, 'running');

    // Second round (3 -> 2 cars)
    evs = race.advance(30.0, { x: 0, z: 0 }, { x: 0, z: 0 }, mockRivals);
    assert.ok(evs.includes('elimination'));
    assert.equal(race.aliveCars, 2);
    assert.equal(race.elimCount, 2);
    assert.equal(race.elimTimer, 30.0);

    // Final round (2 -> 1 car): Player wins!
    evs = race.advance(30.0, { x: 0, z: 0 }, { x: 0, z: 0 }, mockRivals);
    assert.ok(evs.includes('elimination'));
    assert.ok(evs.includes('finish'), 'Last surviving player wins elimination');
    assert.equal(race.aliveCars, 1);
    assert.equal(race.status, 'finished');
  }

  console.log('PASS 4: Elimination timer countdown, bot elimination and player win/loss logic verified.');
}

// 5. Outrun Engine: 1v1 Lead Distance & 150m Knockout
{
  // Test 5A: Player pulls 150m ahead -> Knockout victory
  {
    const race = new C.Race('outrun');
    race.advance(3, C.START, C.START); // go running

    const rival = { state: { x: 0, z: 0, speed: 20 } };
    // Player is at z = -150 (150m ahead down the track)
    const evs = race.advance(0.1, { x: 0, z: -140 }, { x: 0, z: -150 }, rival);
    assert.ok(evs.includes('finish'), '150m lead awards knockout finish');
    assert.equal(race.status, 'finished');
    assert.ok(race.leadDistance >= 150);
  }

  // Test 5B: Rival pulls 150m ahead -> Player fails
  {
    const race = new C.Race('outrun');
    race.advance(3, C.START, C.START); // go running

    const rival = { state: { x: 0, z: -150, speed: 30 } };
    // Player is lagging at z = 0 (rival is 150m ahead)
    const evs = race.advance(0.1, { x: 0, z: 0 }, { x: 0, z: 0 }, rival);
    assert.ok(evs.includes('fail'), 'Falling 150m behind causes race failure');
    assert.equal(race.status, 'failed');
    assert.ok(race.leadDistance <= -150);
  }

  console.log('PASS 5: Outrun 1v1 knockout at 150m (Win and Loss) verified.');
}

// 6. Economy Rewards for All 7 Modes
{
  const prog = new C.Progress();

  // Speedtrap reward
  const stRace = new C.Race('speedtrap', 1, 1);
  stRace.status = 'finished';
  stRace.totalTrapSpeed = 500; // 500 km/h
  const stRes = prog.finish(stRace, [], { tier: 1 });
  // baseCredits: 500 * 0.8 = 400
  assert.equal(stRes.grossReward, 400);
  assert.equal(stRes.repEarned, 160 + Math.round(500 * 0.2)); // 260

  // Elimination reward (1st place)
  const elimRace = new C.Race('elimination', 3, 2);
  elimRace.status = 'finished';
  elimRace.position = 1;
  const elimRes = prog.finish(elimRace, [], { tier: 2 });
  // baseCredits: 600 * tier2 (1.75) = 1050
  assert.equal(elimRes.grossReward, Math.round(600 * 1.75));

  // Outrun reward
  const outRace = new C.Race('outrun', 1, 3);
  outRace.status = 'finished';
  const outRes = prog.finish(outRace, [], { tier: 3 });
  // baseCredits: 500 * tier3 (3.0) = 1500
  assert.equal(outRes.grossReward, 1500);

  // Drift reward
  const driftRace = new C.Race('drift', 2, 1);
  driftRace.status = 'finished';
  const driftRes = prog.finish(driftRace, [], { tier: 1, driftScore: 10000 });
  // baseCredits: 350 + 10000 * 0.05 = 850
  assert.equal(driftRes.grossReward, 850);

  console.log('PASS 6: Economy reward formulas for Speedtrap, Elimination, Outrun & Drift verified.');
}

console.log('\n=== ALL 6 GAME MODES ENGINE SCENARIOS PASSED WITH 0 FAILURES ===');

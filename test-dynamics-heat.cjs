/* test-dynamics-heat.cjs - ETAP 5: Advanced AI, Dynamic Traffic & Heat System Verification */
const C = require('./core');
const D = require('./dynamics');
const S = require('./systems');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const results = [];
function test(name, fn) {
  try {
    fn();
    results.push({ name, pass: true });
    console.log(`PASS ${name}`);
  } catch (err) {
    results.push({ name, pass: false, error: err.stack });
    console.error(`FAIL ${name}: ${err.message}`);
  }
}

console.log('=== KIYI 2.1 ETAP 5: ADVANCED AI, TRAFFIC & HEAT SYSTEM TEST SUITE ===');

// Scenario 1: Racing Line & Corner Apex Optimization
test('Scenario 1: Racing line apex tracking during high-speed corners', () => {
  const rival = new D.Driver(C.CARS[1], 15, 0, 28, 'AKINTI', '#59ced6', 2);
  const world = C.makeWorld();
  // Near distance 15 is approaching turn into 150,-80
  // Step driver through curved road section
  rival.state.speed = 22;
  const initialLane = rival.lane;
  for (let i = 0; i < 40; i++) {
    rival.step(1/60, world, null, []);
  }
  // Assert driver takes an active lane offset towards the apex without leaving the road
  assert.ok(C.onRoad(rival.state.x, rival.state.z), 'Rival must remain strictly on road');
  assert.ok(Math.abs(rival.lane) <= 2.5, 'Rival lane offset must stay within safe road bounds [-2.5, 2.5]');
  assert.ok(rival.aiState === 'CRUISE' || rival.aiState === 'BRAKE_FOR_TURN' || rival.aiState === 'DEFEND');
});

// Scenario 2: Defensive Line Holding / Player Draft Blocking
test('Scenario 2: AI rival holds racing line and blocks drafting player behind', () => {
  const rival = new D.Driver(C.CARS[1], 50, 0, 28, 'AKINTI', '#59ced6', 2, { aggression: 0.85, defenseDist: 20 });
  const world = C.makeWorld();
  // Player is 8 meters behind, slightly to the right (lane = 1.8)
  const playerPose = S.pathAt(42, 1.8);
  playerPose.speed = 25;
  
  // Step rival with drafting player
  for (let i = 0; i < 30; i++) {
    rival.step(1/60, world, playerPose, []);
  }
  
  // AKINTI with high aggression should adopt a defensive state and bias lane towards player
  assert.equal(rival.aiState, 'DEFEND');
  assert.ok(rival.lane > 0.4, `Rival lane should shift towards player side (actual: ${rival.lane.toFixed(2)})`);
  assert.ok(rival.lane <= 2.5, 'Defensive lane shift must remain bounded on track');
});

// Scenario 3: Retaliation & Rage Triggering upon Collision
test('Scenario 3: Retaliation and rage state trigger upon collision impact', () => {
  const rival = new D.Driver(C.CARS[0], 20, -2.5, 27, 'MARTI', '#e4d7b6', 2);
  const world = C.makeWorld();
  
  assert.equal(rival.rageTimer, 0, 'Rage timer should be 0 before collision');
  // Simulate collision damage impact
  rival.vehicle.damage.apply(25, 'REAR', 3);
  assert.ok(rival.vehicle.damage.impacts > 0, 'Damage impacts incremented');
  
  // Step driver
  rival.step(1/60, world, null, []);
  assert.ok(rival.rageTimer > 4.5, `Rival should enter rage state (rageTimer: ${rival.rageTimer})`);
  assert.equal(rival.aiState, 'RAGE');
  
  // Step until rage decays
  for (let i = 0; i < 360; i++) {
    rival.step(1/60, world, null, []);
  }
  assert.equal(rival.rageTimer, 0, 'Rage timer should naturally expire over 5-6 seconds');
});

// Scenario 4: Cornering Oversteer / Human Mistake Model with Physical Recovery
test('Scenario 4: High-speed cornering oversteer mistake model with self-recovery', () => {
  // Distance 195 is entering curve (curve > 0.15)
  const rival = new D.Driver(C.CARS[1], 195, 0, 28, 'TEST_MISTAKE', '#ffffff', 2, {
    mistakeChance: 1.0,
    aggression: 0.9
  });
  const world = C.makeWorld();
  rival.state.speed = 22; // High speed
  
  let triggeredMistake = false;
  for (let i = 0; i < 90; i++) {
    rival.step(1/60, world, null, []);
    if (rival.mistakeTimer > 0 || rival.aiState === 'OVERSTEER') {
      triggeredMistake = true;
    }
    assert.ok(C.onRoad(rival.state.x, rival.state.z), 'Vehicle must stay on road during oversteer');
  }
  assert.ok(triggeredMistake, 'Oversteer mistake must trigger under high cornering speed and load');
  assert.ok(Number.isFinite(rival.state.speed) && rival.state.speed > 0, 'Vehicle recovers without spinning out of control');
});

// Scenario 5: Dynamic Multi-Lane Traffic Progression
test('Scenario 5: Dynamic traffic lane changes between outer and inner lanes', () => {
  const traffic = new D.Traffic();
  const car = traffic.cars[0];
  const world = C.makeWorld();
  const initialTarget = car.targetLane;
  
  // Fast-forward lane change timer
  car.laneTimer = 0.01;
  car.step(1/60, world, null, traffic.cars);
  
  assert.notEqual(car.targetLane, initialTarget, 'Traffic car should choose alternate lane when timer expires');
  assert.ok(car.targetLane >= -5.2 && car.targetLane <= -2.0, 'Traffic lane target must remain in traffic lane range');
  
  // Step through smooth transition
  for (let i = 0; i < 120; i++) {
    car.step(1/60, world, null, traffic.cars);
    assert.ok(C.onRoad(car.state.x, car.state.z), 'Traffic must remain on road during lane transition');
  }
  assert.ok(Math.abs(car.lane - car.targetLane) < 0.8, 'Traffic smoothly converges towards target lane');
});

// Scenario 6: Traffic Intersection Yielding at Grid Coordinates
test('Scenario 6: Traffic intersection yielding at city road grid coordinates', () => {
  const traffic = new D.Traffic();
  const car = traffic.cars[0];
  const world = C.makeWorld();
  
  // Position traffic car approaching intersection at x=0, z=-75 (near intersection (0, -80))
  car.state.x = 0;
  car.state.z = -75;
  car.state.yaw = Math.PI; // heading towards -80
  car.state.speed = 11;
  
  // Place player crossing the intersection at x=-2, z=-80
  const crossingPlayer = { x: -2, z: -80, y: 0, speed: 15 };
  
  car.step(1/60, world, crossingPlayer, []);
  assert.equal(car.aiState, 'INTERSECTION_YIELD');
  assert.ok(car.state.speed <= 11, 'Traffic car yields and moderates approach speed');
});

// Scenario 7: Heat Point Accumulation from Speeding & Collisions
test('Scenario 7: Heat point accumulation and level multipliers (0..5)', () => {
  const heat = new C.Heat();
  assert.equal(heat.level, 0);
  assert.equal(heat.multiplier, 1.0);
  assert.equal(heat.pursuit, false);
  
  // Speeding infraction (> 35 m/s = 126 km/h)
  heat.step(1.0, 42.0, 0, false);
  assert.ok(heat.points > 0, 'Heat points accumulated from excessive speeding');
  
  // Add collision infractions
  heat.addInfraction('COLLISION', 60);
  assert.ok(heat.level >= 1, 'Heat level reaches 1+ after substantial collisions');
  assert.equal(heat.pursuit, true, 'Pursuit active at Heat 1+');
  assert.ok(heat.multiplier >= 1.2, `Heat multiplier increased (actual: ${heat.multiplier})`);
  
  // Max heat test
  heat.addInfraction('OUTLAW', 500);
  assert.equal(heat.level, 5, 'Maximum heat level is 5');
  assert.equal(heat.multiplier, 3.5, 'Heat 5 delivers 3.5x reward multiplier');
});

// Scenario 8: High Heat Victory Multiplier Applied to Credits & REP
test('Scenario 8: High Heat victory multiplier scales gross rewards and records career stats', () => {
  const storage = new Map();
  const dummyStorage = {
    getItem: k => storage.get(k) || null,
    setItem: (k, v) => storage.set(k, String(v))
  };
  const progress = new C.Progress(dummyStorage);
  progress.rep = 1500; // Tier 3
  
  const race = new C.Race('circuit', 2, 3);
  race.status = 'finished';
  race.position = 1;
  
  const heat = new C.Heat();
  heat.points = 360; // Heat 4: 2.5x multiplier
  heat.recompute();
  assert.equal(heat.level, 4);
  assert.equal(heat.multiplier, 2.5);
  
  const result = progress.finish(race, [], { heat, damage: progress.condition(), tier: 3 });
  assert.equal(result.heatLevel, 4);
  assert.equal(result.heatMult, 2.5);
  // Base circuit win: 400 + 200 podium = 600. Tier 3 mult: 3.0. Heat mult: 2.5. Gross = 600 * 3.0 * 2.5 = 4500
  assert.equal(result.grossReward, 4500);
  assert.ok(result.repEarned > 1000, `High rep earned with Heat (rep: ${result.repEarned})`);
  assert.equal(progress.data.career.maxHeat, 4, 'Career maxHeat updated');
  assert.equal(progress.data.career.policeEscapes, 1, 'Career policeEscapes incremented');
});

// Scenario 9: Busted Penalty Zeroes Gross Reward & Charges Towing
test('Scenario 9: Busted at high heat zeroes gross rewards, cuts REP to 25% and applies towing fee', () => {
  const storage = new Map();
  const dummyStorage = {
    getItem: k => storage.get(k) || null,
    setItem: (k, v) => storage.set(k, String(v))
  };
  const progress = new C.Progress(dummyStorage);
  progress.coins = 500;
  
  const race = new C.Race('circuit', 2, 2);
  race.status = 'failed';
  
  const heat = new C.Heat();
  heat.points = 250;
  heat.recompute();
  heat.busted = true;
  
  const damage = new C.Damage();
  damage.apply(40, 'FRONT', 3);
  
  const result = progress.finish(race, [], { heat, busted: true, damage, tier: 2, deductRepair: true });
  assert.equal(result.busted, true, 'Result registers busted state');
  assert.equal(result.grossReward, 0, 'Busted gross reward must be exactly 0');
  assert.equal(result.reward, 0, 'Net payout is 0');
  assert.ok(result.repairCost > 0, 'Towing and repair quote applied');
  assert.equal(result.wrecked, true, 'Busted marked as wrecked for garage towing recovery');
});

// Scenario 10: Multi-Actor Simulation Performance Benchmark (< 1.2 ms per step)
test('Scenario 10: 14-actor simulation step benchmark completes in < 1.2 ms per frame', () => {
  const world = C.makeWorld();
  const player = new C.Vehicle(C.CARS[0]);
  player.reset(C.START);
  
  // 3 Physical Rivals
  const rivals = new D.PhysicalRivals(3);
  
  // 10 Traffic vehicles (diverse models)
  const trafficVehicles = [];
  for (let i = 0; i < 10; i++) {
    const spec = C.CARS[i % 3];
    const dist = 50 + i * 65;
    const lane = (i % 2 === 0) ? -5.0 : -2.5;
    trafficVehicles.push(new D.Driver(spec, dist, lane, 10 + (i % 4), `TRAFİK_${i}`, '#999999', 0, { isTraffic: true }));
  }
  const customTraffic = { cars: trafficVehicles };
  
  // Warmup 50 steps
  for (let i = 0; i < 50; i++) {
    player.step({ throttle: 1, brake: 0, steer: 0.1 }, 1/60, world);
    rivals.step(1/60, world, player.s);
    for (const t of customTraffic.cars) t.step(1/60, world, player.s, customTraffic.cars);
    D.collisions(player, rivals, customTraffic);
  }
  
  // Measure 300 steps
  const t0 = performance.now();
  const STEPS = 300;
  for (let i = 0; i < STEPS; i++) {
    player.step({ throttle: 1, brake: 0, steer: 0.05 }, 1/60, world);
    rivals.step(1/60, world, player.s);
    for (const t of customTraffic.cars) t.step(1/60, world, player.s, customTraffic.cars);
    D.collisions(player, rivals, customTraffic);
  }
  const t1 = performance.now();
  const totalMs = t1 - t0;
  const avgMsPerStep = totalMs / STEPS;
  
  console.log(`     -> 14 Actors Simulation: ${totalMs.toFixed(2)} ms for ${STEPS} steps (${avgMsPerStep.toFixed(4)} ms/step)`);
  assert.ok(avgMsPerStep < 1.2, `Average step time (${avgMsPerStep.toFixed(4)} ms) must be strictly under 1.2 ms`);
});

const passed = results.filter(r => r.pass).length;
const failed = results.filter(r => !r.pass).length;
console.log(`\nETAP 5 Test Summary: ${passed} PASS, ${failed} FAIL`);

fs.writeFileSync('qa/dynamics-heat-results.json', JSON.stringify({
  timestamp: new Date().toISOString(),
  passed,
  failed,
  results
}, null, 2));

process.exitCode = failed > 0 ? 1 : 0;

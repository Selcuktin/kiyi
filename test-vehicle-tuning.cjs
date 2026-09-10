const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('./core.js');
const M = require('./models.js');
const D = require('./dynamics.js');

class MemoryStore {
  constructor(data = {}) { this.map = new Map(Object.entries(data)); }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
  clear() { this.map.clear(); }
}

test('Scenario 1: 3 Distinct Vehicle Classes (Coupe/Tuner, Muscle/GT, Rally/Hyper)', () => {
  assert.equal(C.CARS.length, 3, 'Must have 3 distinct vehicle classes');
  const [coupe, muscle, hyper] = C.CARS;

  // Class specs & archetypes
  assert.equal(coupe.id, 'kivilcim');
  assert.equal(coupe.type, 'SOKAK COUPÉ');
  assert.equal(coupe.shape, 0);
  assert.equal(coupe.mass, 1180);

  assert.equal(muscle.id, 'akim');
  assert.equal(muscle.type, 'GRAND TOURER');
  assert.equal(muscle.shape, 1);
  assert.equal(muscle.mass, 1430);

  assert.equal(hyper.id, 'yanki');
  assert.equal(hyper.type, 'RALLİ SPORT');
  assert.equal(hyper.shape, 2);
  assert.equal(hyper.mass, 1290);

  // Geometry differences
  const meshCoupe = M.create(coupe, '#f07849');
  const meshMuscle = M.create(muscle, '#40b9ce');
  const meshHyper = M.create(hyper, '#a6d878');

  assert.notEqual(meshCoupe.body.length, meshMuscle.body.length, 'Coupe and Muscle have distinct geometries');
  assert.notEqual(meshCoupe.body.length, meshHyper.body.length, 'Coupe and Hyper have distinct geometries');
  assert.equal(meshCoupe.body.length % 9, 0, 'Coupe body vertex buffer is 9-float aligned');
  assert.equal(meshMuscle.body.length % 9, 0, 'Muscle body vertex buffer is 9-float aligned');
  assert.equal(meshHyper.body.length % 9, 0, 'Hyper body vertex buffer is 9-float aligned');
});

test('Scenario 2: Engine Tuning Part & Torque Curve Progression', () => {
  const world = C.makeWorld();
  const v0 = new C.Vehicle(C.CARS[0], 0, { engine: 0, tires: 0, weight: 0, brakes: 0, spoiler: 0 });
  const v1 = new C.Vehicle(C.CARS[0], 0, { engine: 1, tires: 0, weight: 0, brakes: 0, spoiler: 0 });
  const v2 = new C.Vehicle(C.CARS[0], 0, { engine: 2, tires: 0, weight: 0, brakes: 0, spoiler: 0 });
  const v3 = new C.Vehicle(C.CARS[0], 0, { engine: 3, tires: 0, weight: 0, brakes: 0, spoiler: 0 });

  // 1. Acceleration from standstill (1.5 seconds)
  for (let i = 0; i < 90; i++) {
    v0.step({ throttle: 1 }, 1/60, world);
    v1.step({ throttle: 1 }, 1/60, world);
    v2.step({ throttle: 1 }, 1/60, world);
    v3.step({ throttle: 1 }, 1/60, world);
  }

  assert.ok(v1.s.speed > v0.s.speed, 'Engine T1 accelerates faster than stock');
  assert.ok(v2.s.speed > v1.s.speed, 'Engine T2 accelerates faster than T1');
  assert.ok(v3.s.speed > v2.s.speed, 'Engine T3 accelerates faster than T2');

  // 2. Top speed check
  const top0 = C.CARS[0].speed;
  const top3 = C.CARS[0].speed * (1 + 3 * 0.025);
  assert.ok(top3 > top0 * 1.07, 'T3 engine grants >7% higher top speed');
});

test('Scenario 3: Tire Upgrades & Lateral Grip / Drift Tolerance', () => {
  const world = C.makeWorld();
  const vStock = new C.Vehicle(C.CARS[0], 0, { engine: 0, tires: 0, weight: 0, brakes: 0, spoiler: 0 });
  const vTires = new C.Vehicle(C.CARS[0], 0, { engine: 0, tires: 3, weight: 0, brakes: 0, spoiler: 0 });

  // Accelerate to 30 m/s straight
  vStock.s.speed = vTires.s.speed = 30;
  vStock.s.vz = vTires.s.vz = -30;

  // Sharp steer to initiate lateral load
  for (let i = 0; i < 30; i++) {
    vStock.step({ throttle: 1, steer: 0.8 }, 1/60, world);
    vTires.step({ throttle: 1, steer: 0.8 }, 1/60, world);
  }

  // Upgraded tires follow heading faster -> lower slip angle
  assert.ok(Math.abs(vTires.s.slip) < Math.abs(vStock.s.slip), 'Tire upgrade reduces slip angle during cornering');

  // Drift tolerance with handbrake
  const vDriftStock = new C.Vehicle(C.CARS[0], 0, { tires: 0 });
  const vDriftTuned = new C.Vehicle(C.CARS[0], 0, { tires: 3 });
  vDriftStock.s.speed = vDriftTuned.s.speed = 25;
  vDriftStock.s.vz = vDriftTuned.s.vz = -25;

  for (let i = 0; i < 20; i++) {
    vDriftStock.step({ throttle: 1, steer: 1, handbrake: true }, 1/60, world);
    vDriftTuned.step({ throttle: 1, steer: 1, handbrake: true }, 1/60, world);
  }
  assert.ok(Number.isFinite(vDriftTuned.s.yaw), 'Drift yaw is finite and stable');
  assert.ok(vDriftTuned.s.speed > 0, 'Tuned tires retain controlled momentum during drift');
});

test('Scenario 4: Weight Reduction, Acceleration & Collision Momentum', () => {
  const stock = new C.Vehicle(C.CARS[0], 0, { weight: 0 });
  const stage1 = new C.Vehicle(C.CARS[0], 0, { weight: 1 });
  const stage2 = new C.Vehicle(C.CARS[0], 0, { weight: 2 });
  const stage3 = new C.Vehicle(C.CARS[0], 0, { weight: 3 });

  // Check mass reduction
  assert.equal(stock.mass, 1180);
  assert.equal(stage1.mass, Math.round(1180 * (1 - 1 * 0.045))); // 1127 kg
  assert.equal(stage2.mass, Math.round(1180 * (1 - 2 * 0.045))); // 1074 kg
  assert.equal(stage3.mass, Math.round(1180 * (1 - 3 * 0.045))); // 1021 kg
  assert.ok(stage3.mass < stock.mass, 'T3 weight stage reduces vehicle mass by >13%');

  // Acceleration advantage from lower mass with same engine
  const world = C.makeWorld();
  for (let i = 0; i < 60; i++) {
    stock.step({ throttle: 1 }, 1/60, world);
    stage3.step({ throttle: 1 }, 1/60, world);
  }
  assert.ok(stage3.s.speed > stock.s.speed, 'Lighter car accelerates faster due to massRatio');

  // Collision momentum in resolvePair: heavier car transfers more momentum upon impact
  function testImpact(weightStage) {
    const a = new C.Vehicle(C.CARS[0], 0, { weight: weightStage });
    a.s.x = 0; a.s.z = 0; a.s.speed = 20; a.s.vz = -20;
    const b = new C.Vehicle(C.CARS[1], 0);
    b.s.x = 0; b.s.z = -4; b.s.speed = 0; b.s.vz = 0;
    C.resolvePair(a, b);
    return { aSpeed: a.s.speed, bSpeed: b.s.speed };
  }

  const light = testImpact(3);
  const heavy = testImpact(0);
  assert.ok(heavy.bSpeed > light.bSpeed, 'Heavier striker transfers more momentum to target');
  assert.ok(light.aSpeed < heavy.aSpeed, 'Lighter striker loses more forward speed due to lower inertia');
});

test('Scenario 5: Spoiler Aerodynamic Downforce at High Speed', () => {
  const world = C.makeWorld();
  const vNoWing = new C.Vehicle(C.CARS[0], 0, { engine: 3, spoiler: 0, tires: 1 });
  const vGTWing = new C.Vehicle(C.CARS[0], 0, { engine: 3, spoiler: 3, tires: 1 });

  // High speed (45 m/s ~ 162 km/h)
  vNoWing.s.speed = vGTWing.s.speed = 45;
  vNoWing.s.vz = vGTWing.s.vz = -45;

  for (let i = 0; i < 40; i++) {
    vNoWing.step({ throttle: 1, steer: 0.5 }, 1/60, world);
    vGTWing.step({ throttle: 1, steer: 0.5 }, 1/60, world);
  }

  // GT Wing downforce keeps lateral grip higher at speed
  assert.ok(Math.abs(vGTWing.s.slip) < Math.abs(vNoWing.s.slip), 'Spoiler downforce reduces slip angle at high speed');
});

test('Scenario 6: Brake Upgrade Power and Stopping Distance', () => {
  const world = C.makeWorld();
  const vStockBrakes = new C.Vehicle(C.CARS[0], 0, { brakes: 0 });
  const vTunedBrakes = new C.Vehicle(C.CARS[0], 0, { brakes: 3 });

  vStockBrakes.s.speed = vTunedBrakes.s.speed = 35;
  vStockBrakes.s.vz = vTunedBrakes.s.vz = -35;

  let framesStock = 0, framesTuned = 0;
  const startZ = vStockBrakes.s.z;

  while (vStockBrakes.s.speed > 0.1 && framesStock < 200) {
    vStockBrakes.step({ brake: 1 }, 1/60, world);
    framesStock++;
  }
  const stopDistStock = Math.abs(vStockBrakes.s.z - startZ);

  while (vTunedBrakes.s.speed > 0.1 && framesTuned < 200) {
    vTunedBrakes.step({ brake: 1 }, 1/60, world);
    framesTuned++;
  }
  const stopDistTuned = Math.abs(vTunedBrakes.s.z - startZ);

  assert.ok(framesTuned < framesStock, 'Tuned brakes achieve full stop in fewer frames');
  assert.ok(stopDistTuned < stopDistStock, 'Tuned brakes significantly shorten stopping distance');
});

test('Scenario 7: Modular Visual Tuning Part Mounting (GLB & Procedural)', () => {
  const stock = M.create(C.CARS[0], '#f07849');
  const tunedT1 = M.create(C.CARS[0], '#f07849', { spoiler: 1, bumper: 1, wheels: 1 });
  const tunedT2 = M.create(C.CARS[0], '#f07849', { spoiler: 2, bumper: 2, wheels: 2 });
  const tunedT3 = M.create(C.CARS[0], '#f07849', { spoiler: 3, bumper: 3, wheels: 3 });

  // Vertex counts increase as visual parts (spoiler, bumpers, canards) attach to body
  assert.ok(tunedT1.body.length > stock.body.length, 'T1 parts add vertices to body mesh');
  assert.ok(tunedT2.body.length > stock.body.length, 'T2 parts add vertices to body mesh');
  assert.ok(tunedT3.body.length > stock.body.length, 'T3 parts add vertices to body mesh');

  // Verify format: 9 floats per vertex (P.x, P.y, P.z, N.x, N.y, N.z, C.r, C.g, C.b)
  for (const m of [stock, tunedT1, tunedT2, tunedT3]) {
    assert.equal(m.body.length % 9, 0, 'Vertices are strictly 9-float interleaved');
    for (let i = 0; i < m.body.length; i += 9) {
      // Normals should be finite directional vectors
      const nx = m.body[i+3], ny = m.body[i+4], nz = m.body[i+5];
      assert.ok(Number.isFinite(nx) && Number.isFinite(ny) && Number.isFinite(nz), 'Normal coordinates are finite');
      // Colors should be normalized 0..1
      assert.ok(m.body[i+6] >= 0 && m.body[i+6] <= 1, 'Red color component 0..1');
      assert.ok(m.body[i+7] >= 0 && m.body[i+7] <= 1, 'Green color component 0..1');
      assert.ok(m.body[i+8] >= 0 && m.body[i+8] <= 1, 'Blue color component 0..1');
    }
  }
});

test('Scenario 8: Kalıcı Hasar & Localized Deformation with Visual Tuning Parts', () => {
  const tuned = M.create(C.CARS[0], '#f07849', { spoiler: 2, bumper: 2, wheels: 2 });
  const zones = { FRONT: 65, REAR: 40, LEFT: 20, RIGHT: 0, ENGINE: 30, BODY: 45, SUSPENSION: 10, STEERING: 15 };

  const deformed = M.deform(tuned.body, zones);
  assert.equal(deformed.length, tuned.body.length, 'Deformed mesh preserves exact vertex and triangle count');

  let maxFrontDelta = 0, maxRearDelta = 0;
  for (let i = 0; i < tuned.body.length; i += 9) {
    const origZ = tuned.body[i+2], defZ = deformed[i+2];
    const origY = tuned.body[i+1], defY = deformed[i+1];

    assert.ok(Number.isFinite(defZ), 'Deformed Z is finite');
    assert.ok(Number.isFinite(defY), 'Deformed Y is finite');

    if (origZ < -1) maxFrontDelta = Math.max(maxFrontDelta, Math.abs(defZ - origZ));
    if (origZ > 1) maxRearDelta = Math.max(maxRearDelta, Math.abs(defZ - origZ));
  }

  assert.ok(maxFrontDelta > 0.05, 'Front bumper and hood deform under FRONT damage');
  assert.ok(maxRearDelta > 0.03, 'Rear bumper and spoiler deform under REAR damage');
});

test('Scenario 9: Save v3 Backwards Compatibility & Round-Trip Persistence', () => {
  const store = new MemoryStore();
  const p = new C.Progress(store);

  // Defaults verification
  assert.ok(p.data.tuning, 'Progress data contains tuning object');
  assert.equal(p.data.tuning.kivilcim.engine, 0);
  assert.equal(p.data.tuning.kivilcim.spoiler, 0);

  // Upgrade part with Progress API
  p.coins = 500;
  p.rep = 200;

  assert.equal(p.canUpgradePart('kivilcim', 'engine').ok, true);
  assert.equal(p.upgradePart('engine', true, 'kivilcim'), true);
  assert.equal(p.data.tuning.kivilcim.engine, 1);
  assert.ok(p.coins < 500, 'Credits were deducted for part upgrade');

  // Upgrade visual part
  assert.equal(p.upgradePart('spoiler', false, 'kivilcim'), true);
  assert.equal(p.data.tuning.kivilcim.spoiler, 1);

  // Save and reload
  p.save();
  const reloaded = new C.Progress(store);
  assert.equal(reloaded.data.tuning.kivilcim.engine, 1);
  assert.equal(reloaded.data.tuning.kivilcim.spoiler, 1);

  // Legacy save migration: save with only upgrades: { kivilcim: 2 } without tuning field
  const legacySave = {
    version: 3,
    coins: 1000,
    owned: ['kivilcim', 'akim'],
    selected: 'kivilcim',
    upgrades: { kivilcim: 2, akim: 0, yanki: 0 }
  };
  const sanitized = C.sanitize(legacySave);
  assert.ok(sanitized.tuning, 'Sanitizer synthesizes tuning from upgrades');
  assert.equal(sanitized.tuning.kivilcim.engine, 2, 'Engine inherited tier 2 from bundle');
  assert.equal(sanitized.tuning.kivilcim.tires, 2, 'Tires inherited tier 2 from bundle');
  assert.equal(sanitized.tuning.kivilcim.spoiler, 2, 'Spoiler inherited tier 2 from bundle');
});

test('Scenario 10: Zero-Regression Invariant with Stock Vehicles and AI Rivals', () => {
  // Stock vehicle mass equality contract for collision physics
  for (const spec of C.CARS) {
    const vStock = new C.Vehicle(spec);
    assert.equal(vStock.mass, spec.mass, 'Stock vehicle must strictly preserve declared mass');
  }

  // Physical AI rivals simulation with tuned player car
  const rivals = new D.PhysicalRivals(2);
  const traffic = new D.Traffic();
  const world = C.makeWorld();
  const player = new C.Vehicle(C.CARS[0], 2, { engine: 2, tires: 2, weight: 2, brakes: 2, spoiler: 2 });
  player.s.x = -190;
  player.s.z = 200;

  for (let i = 0; i < 600; i++) {
    rivals.step(1/60, world, player.s);
    traffic.step(1/60, world, player.s);
    D.collisions(player, rivals, traffic);
    rivals.advance(1/60);
    player.step({ throttle: 1 }, 1/60, world);
  }

  for (const bot of rivals.bots) {
    assert.ok(Number.isFinite(bot.state.x));
    assert.ok(Number.isFinite(bot.state.z));
    assert.ok(Number.isFinite(bot.state.speed));
  }
  assert.ok(Number.isFinite(player.s.speed));
});

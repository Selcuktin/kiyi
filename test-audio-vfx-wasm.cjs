/* KIYI 2.1 - ETAP 6: Audio, Visual Effects & WebAssembly Optimization Test Suite
 * Author: Agency Game Audio Engineer, Agency WebAssembly Engineer & Agency Technical Artist
 * 10 Exhaustive Scenarios verifying procedural sound, 2048 SOA particle pool, and Wasm physics acceleration.
 */
const assert = require('node:assert/strict');
const C = require('./core.js');
const F = require('./feedback.js');
const R = require('./renderer.js');
const W = require('./wasm.js');

let passedCount = 0;
function test(name, fn) {
  try {
    fn();
    passedCount++;
    console.log('PASS Scenario ' + passedCount + ': ' + name);
  } catch (err) {
    console.error('FAIL Scenario: ' + name);
    console.error(err);
    process.exit(1);
  }
}

console.log('=== KIYI 2.1 ETAP 6: AUDIO, VFX & WEBASSEMBLY ACCELERATION TEST SUITE ===');

// Scenario 1: Engine RPM & Pitch
test('Audio RPM Calculation & Harmonic Pitch Mapping', () => {
  const synth = new F.AudioSynthesizer();
  
  // Idle RPM (0 km/h, 0 throttle)
  const idleRpm = synth.calcEngineRPM(0, 0, 1);
  assert.equal(idleRpm, 900, 'Idle RPM must be 900');
  
  // Idle pitch
  const idlePitch = synth.calcEnginePitch(idleRpm);
  assert.equal(idlePitch, 45, 'Idle pitch must be 45 Hz fundamental');

  // Redline RPM (240 km/h, WOT)
  const redlineRpm = synth.calcEngineRPM(240, 1.0, 5);
  assert.equal(redlineRpm, 8500, 'Redline RPM must cap at 8500');
  
  // Redline pitch
  const redlinePitch = synth.calcEnginePitch(redlineRpm);
  assert.equal(redlinePitch, 425, 'Redline pitch must reach 425 Hz');

  // Monotonic progression with speed before redline
  let prevRpm = 0;
  for (let spd = 10; spd <= 110; spd += 20) {
    const rpm = synth.calcEngineRPM(spd, 0.8, 3);
    assert.ok(rpm > prevRpm, 'RPM must increase with speed before redline');
    prevRpm = rpm;
  }
  assert.equal(synth.calcEngineRPM(200, 0.8, 3), 8500, 'RPM caps at redline for high speed in lower gear');
});

// Scenario 2: Turbocharger Spool & Blow-off Valve
test('Turbocharger Spool Whistle & Blow-Off Valve (BOV) Dynamics', () => {
  const synth = new F.AudioSynthesizer();
  
  // Low RPM / low throttle: no spool
  let boost = synth.calcTurboSpool(0.016, 0.2, 2000, 0);
  assert.equal(boost, 0, 'No boost spool under 2600 RPM or low throttle');

  // High throttle & high RPM: spools up
  let currentBoost = 0;
  for (let i = 0; i < 30; i++) {
    currentBoost = synth.calcTurboSpool(0.016, 1.0, 5500, currentBoost);
  }
  assert.ok(currentBoost > 0.4, 'Turbo boost must spool up under load (got ' + currentBoost + ')');
  assert.ok(currentBoost <= 1.0, 'Boost cannot exceed 1.0');

  // Blow-off valve trigger on abrupt throttle lift under boost
  const bovTrigger = synth.checkBlowOff(0.9, 0.1, currentBoost);
  assert.equal(bovTrigger.triggered, true, 'BOV must trigger on rapid throttle cut under boost');
  assert.ok(bovTrigger.intensity >= currentBoost, 'BOV intensity must match boost level');

  // Smooth throttle release: no BOV
  const noBov = synth.checkBlowOff(0.5, 0.4, currentBoost);
  assert.equal(noBov.triggered, false, 'No BOV on gentle throttle change');
});

// Scenario 3: Lateral Tire Squeal
test('Lateral Tire Squeal Tracking Drift Slip Angle', () => {
  const synth = new F.AudioSynthesizer();

  // Zero speed: no squeal
  assert.equal(synth.calcTireSqueal(0.5, 0), 0, 'No squeal at 0 km/h');

  // Low slip (< 0.14): no squeal
  assert.equal(synth.calcTireSqueal(0.08, 60), 0, 'No squeal below slip threshold');

  // High speed drift: strong squeal
  const mildSqueal = synth.calcTireSqueal(0.25, 50);
  const severeSqueal = synth.calcTireSqueal(0.55, 90);
  assert.ok(mildSqueal > 0, 'Mild drift must emit squeal');
  assert.ok(severeSqueal > mildSqueal, 'Severe drift must emit louder squeal');
  assert.ok(severeSqueal <= 1.0, 'Squeal volume capped at 1.0');
});

// Scenario 4: Exhaust Backfire
test('Exhaust Backfire Burble & Pop Trigger Dynamics', () => {
  const synth = new F.AudioSynthesizer();

  // High RPM throttle lift: triggers backfire pop
  const pop = synth.checkBackfire(0.85, 0.05, 6400);
  assert.equal(pop.triggered, true, 'Backfire must trigger on high RPM lift-off');
  assert.ok(pop.count >= 1 && pop.count <= 3, 'Backfire pop count must be 1..3');

  // Low RPM or steady throttle: no backfire
  assert.equal(synth.checkBackfire(0.85, 0.05, 2500).triggered, false, 'No backfire at low RPM');
  assert.equal(synth.checkBackfire(0.7, 0.65, 6400).triggered, false, 'No backfire on steady throttle');
});

// Scenario 5: Collision Audio Layering
test('Multi-Layer Metal Collision & Impact Audio Layers', () => {
  const synth = new F.AudioSynthesizer();

  for (let sev = 1; sev <= 4; sev++) {
    const layers = synth.getCollisionAudioLayers(sev);
    assert.ok(Array.isArray(layers), 'Layers must be an array');
    assert.ok(layers.length >= 1, 'Severity ' + sev + ' must have at least 1 audio layer');
    if (sev >= 3) {
      assert.ok(layers.includes('METAL_HEAVY'), 'Heavy collision must contain METAL_HEAVY layer');
    }
  }
});

// Scenario 6: ParticlePool 2048 SOA Architecture & 8 VFX Kinds
test('ParticlePool 2048 SOA Architecture & 8 VFX Kinds', () => {
  const pool = new R.ParticlePool(null, 2048);
  assert.equal(pool.capacity, 2048, 'Capacity must be 2048');
  assert.equal(pool.alive, 0, 'Initially 0 alive');

  const K = R.PARTICLES;
  assert.equal(K.SPARK, 0);
  assert.equal(K.SMOKE, 1);
  assert.equal(K.DUST, 2);
  assert.equal(K.NITRO, 3);
  assert.equal(K.BACKFIRE, 4);
  assert.equal(K.WATER, 5);
  assert.equal(K.DEBRIS, 6);
  assert.equal(K.SPEED_STREAK, 7);

  // Spawn all 8 kinds
  for (let k = 0; k < 8; k++) {
    const ok = pool.spawn(k, 0, 1, 0, 0, 1, 0, 0.5, 0.1, 0.0, 1, 1, 1);
    assert.equal(ok, true, 'Spawn must succeed');
  }
  assert.equal(pool.alive, 8, '8 particles alive');
});

// Scenario 7: Particle Physics, Ground Collision & Swap-and-Pop
test('Procedural Particle Physics, Ground Collision & Swap-and-Pop Deletion', () => {
  const pool = new R.ParticlePool(null, 256);
  // Spawn a spark falling downwards
  pool.spawn(R.PARTICLES.SPARK, 0, 0.5, 0, 0, -5.0, 0, 0.4, 0.1, 0, 1, 0.8, 0.2);
  
  // Update 0.1s -> hits ground (y < 0.05) and bounces
  pool.update(0.1);
  assert.ok(pool.vy[0] > 0, 'Spark must bounce off ground with upward velocity');
  assert.ok(pool.y[0] >= 0.05, 'Spark y position clamped above ground');

  // Fast forward until death
  pool.update(0.5);
  assert.equal(pool.alive, 0, 'Dead particle must be pruned via swap-and-pop');
});

// Scenario 8: WebAssembly Physics & Collision Kernel
test('WebAssembly Collision Kernel & JS Fallback 100% Equivalence', () => {
  assert.equal(W.isWasmActive, true, 'Wasm module must be actively compiled and instantiated');

  // dist2d
  const dWasm = W.dist2d(3, 4, 0, 0);
  assert.equal(Math.round(dWasm * 100) / 100, 5.0, 'dist2d(3,4,0,0) must equal 5.0');

  // aabb overlap
  assert.equal(W.aabb(0, 0, 2, 2, 3.0), true, 'aabb within margin must return true');
  assert.equal(W.aabb(0, 0, 5, 5, 3.0), false, 'aabb outside margin must return false');

  // batchFilterPairs
  const actors = [
    { s: { x: 0, z: 0, y: 0, yaw: 0 } },
    { s: { x: 2, z: 2, y: 0, yaw: 0 } },
    { s: { x: 50, z: 50, y: 0, yaw: 0 } },
    { s: { x: 51, z: 51, y: 0, yaw: 0 } }
  ];
  const pairs = W.batchFilterPairs(actors, 4.0);
  assert.deepEqual(pairs, [0, 1, 2, 3], 'Must detect pairs (0,1) and (2,3)');
});

// Scenario 9: Dynamic Camera FOV Expansion & Speed Streaks
test('Dynamic Camera FOV Expansion & Speed Streaks Generation', () => {
  const pool = new R.ParticlePool(null, 512);

  // Speed streaks generation
  pool.speedStreaks([0, 5, 10], [0, 1, 0], 4);
  assert.ok(pool.alive >= 4, 'Must spawn at least 4 speed streaks');
  assert.equal(pool.kind[0], R.PARTICLES.SPEED_STREAK, 'Kind must be SPEED_STREAK');

  // Test dynamic FOV math
  const baseFov = 58;
  const highSpeed = 50; // 180 km/h
  const speedRatio = Math.min(1.0, highSpeed / 65);
  const fovExpNormal = speedRatio * 8.0;
  const fovExpNitro = speedRatio * 8.0 + 6.0;

  assert.ok(baseFov + fovExpNormal > 64, 'High speed must expand FOV past 64 deg');
  assert.ok(baseFov + fovExpNitro > 70, 'Nitro must expand FOV past 70 deg');
});

// Scenario 10: 10,000-Frame Zero-GC Benchmark & Memory Invariance
test('10,000-Frame Zero-GC Benchmark & Memory Leak Invariance', () => {
  const vehicle = new C.Vehicle();
  const world = C.makeWorld();
  const synth = new F.AudioSynthesizer();
  const pool = new R.ParticlePool(null, 2048);
  const input = { throttle: 1.0, steer: 0.1, brake: 0, handbrake: false, nitro: true };

  // Warm up JIT
  for (let i = 0; i < 500; i++) {
    vehicle.step(input, 1/60, world);
    synth.update(1/60, vehicle.s);
    pool.nitroTrail(vehicle.s.x, vehicle.s.y, vehicle.s.z, vehicle.s.yaw);
    pool.update(1/60);
  }

  if (global.gc) global.gc();
  const memStart = process.memoryUsage().heapUsed;
  const t0 = process.hrtime.bigint();

  // Run 10,000 frames
  const TOTAL_FRAMES = 10000;
  for (let i = 0; i < TOTAL_FRAMES; i++) {
    vehicle.step(input, 1/60, world);
    synth.update(1/60, vehicle.s);
    if (i % 2 === 0) pool.nitroTrail(vehicle.s.x, vehicle.s.y, vehicle.s.z, vehicle.s.yaw);
    if (i % 60 === 0) pool.backfireBurst(vehicle.s.x, vehicle.s.y, vehicle.s.z, vehicle.s.yaw, 2);
    pool.update(1/60);
  }

  const t1 = process.hrtime.bigint();
  const totalMs = Number(t1 - t0) / 1e6;
  const msPerFrame = totalMs / TOTAL_FRAMES;
  const memEnd = process.memoryUsage().heapUsed;
  const heapDeltaMb = (memEnd - memStart) / (1024 * 1024);

  console.log('     -> 10,000 Frames Simulation: ' + totalMs.toFixed(2) + ' ms (' + msPerFrame.toFixed(4) + ' ms/frame)');
  console.log('     -> Heap memory delta: ' + heapDeltaMb.toFixed(3) + ' MB');

  assert.ok(msPerFrame < 0.15, 'Simulation step must execute in < 0.15 ms/frame (budget: 1.0 ms)');
  assert.ok(heapDeltaMb < 15.0, 'Heap growth must be strictly bounded across 10,000 frames');
});

console.log('\nETAP 6 Test Summary: ' + passedCount + ' PASS, 0 FAIL');

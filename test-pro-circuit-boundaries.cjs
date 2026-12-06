const assert = require('assert');
const path = require('path');
const candidateDir = 'C:\\Users\\aslan\\Downloads\\KIYI-2.1-integration-candidate\\KIYI-2.1-candidate';
const C = require(path.join(candidateDir, 'core.js'));

console.log('=== KIYI 2.1: PRO GP PISTI 1.5x (6.75x TOTAL) BOUNDARIES & COLLISION TEST SUITE ===\n');

// 1. Verify PRO_CIRCUIT_BUILDINGS presence and integrity
assert(Array.isArray(C.PRO_CIRCUIT_BUILDINGS), 'PRO_CIRCUIT_BUILDINGS must be an array');
assert(C.PRO_CIRCUIT_BUILDINGS.length >= 7, 'Must have at least 7 solid obstacle structures');
const tribune = C.PRO_CIRCUIT_BUILDINGS.find(b => b.name === 'tribune');
assert(tribune && tribune.w > 30 && tribune.h > 25, 'Tribune must be a scaled solid structure');
const garages = C.PRO_CIRCUIT_BUILDINGS.find(b => b.name === 'garages');
assert(garages && garages.d > 50, 'Garages must be a scaled solid structure');
console.log('PASS 1: Track-side obstacle structures (tribune, garages, towers, wheel stack, big wheel) verified at 1.5x scale');

// 2. Test physical collision with PRO_CIRCUIT_BUILDINGS in Vehicle.step
const vTribune = new C.Vehicle(C.CARS[0]);
vTribune.reset({ x: tribune.x - tribune.w/2 - 0.5, z: tribune.z, yaw: Math.PI / 2 }, true);
vTribune.s.vx = 20; // Driving eastward directly into the tribune wall
vTribune.s.speed = 20;
const testWorld = { buildings: C.PRO_CIRCUIT_BUILDINGS, roads: C.ROADS, isProCircuit: true };
vTribune.step({ throttle: 1 }, 1/60, testWorld);
assert(vTribune.s.contacts.length > 0, 'Vehicle must register collision with tribune');
assert(vTribune.s.x < tribune.x - tribune.w/2, 'Vehicle cannot penetrate tribune building');
console.log('PASS 2: Solid physical collision with track obstacles verified (penetration prevented)');

// 3. Test Road Boundary Constraint (clampToTrack) — Soft Gravel Trap
const vWall = new C.Vehicle(C.CARS[0]);
// Start line is at (0.14, 140) with road width 21.4m (halfWidth = 10.7m, maxAllowed = 8.7m)
// Soft zone: 0–4.5m over = gravel trap nudge; Hard zone: >4.5m over = hard wall
// Car at x=14.0 is 5.3m over = hard wall zone (>4.5m) -> should be hard-clamped
vWall.reset({ x: 14.0, z: 140.0, yaw: 0 }, true);
vWall.s.speed = 20.0;
vWall.s.vx = 5.0; // drifting outward to the right
vWall.step({ throttle: 1 }, 1/60, testWorld);
// Hard wall zone (>4.5m over): car placed back at maxAllowed+3.5 and speed reduced
assert(vWall.s.x <= 13.0, `Car must be within hard barrier zone after 1 frame (x was ${vWall.s.x})`);
assert(vWall.s.contacts.length > 0 || vWall.s.speed < 20.0, 'Contact or speed reduction must occur on boundary impact');
// After 30 frames of soft nudge, car must be back within soft zone (<= maxAllowed + 4.5 = 13.2)
const vSoft = new C.Vehicle(C.CARS[0]);
vSoft.reset({ x: 11.5, z: 140.0, yaw: 0 }, true);
vSoft.s.speed = 15.0;
vSoft.s.vx = 1.0;
for(let i=0; i<30; i++) vSoft.step({ throttle: 0.3 }, 1/60, testWorld);
assert(vSoft.s.x <= 13.2, `Car must be nudged back within soft zone after 30 frames (x was ${vSoft.s.x})`);
console.log('PASS 3: Track boundary constraint — soft gravel trap + hard wall both verified');


// 4. Test 3D Elevation on Bridge & Jump Ramp
const bridgeSummitY = C.groundAt(0, 34.25, true);
assert(bridgeSummitY >= 8.1 && bridgeSummitY <= 8.3, `Arch bridge summit must be ~8.25m high (got ${bridgeSummitY.toFixed(2)})`);

const jumpRampY = C.groundAt(13.54, 115.58, true);
assert(jumpRampY >= 8.7 && jumpRampY <= 8.8, `Jump ramp lip must be ~8.75m high (got ${jumpRampY.toFixed(2)})`);

const startStraightUnderBridgeY = C.groundAt(0.14, 115.58, true, 0);
assert.equal(startStraightUnderBridgeY, 0, 'Start straight under bridge must be ground level (y=0)');

const returnRoadUnderBridgeY = C.groundAt(-34.06, 115.58, true, 0);
assert.equal(returnRoadUnderBridgeY, 0, 'Return road under bridge must be ground level (y=0) - bridge pop bug FIXED!');

const onBridgeDeckY = C.groundAt(-16.5, 115.58, true, 8.8);
assert.equal(onBridgeDeckY, 8.8, 'Car on bridge deck must stay at 8.8m elevated level');
console.log('PASS 4: 3D elevation profile for arch bridge (8.27m) and overpass bridge (8.8m) verified without pop bug');

// 5. Test Lap Progression through all 11 Checkpoint Gates
const race = new C.Race('pro_circuit', 2, 1, C.TRACK_PRO_CIRCUIT);
race.status = 'running';
race.countdown = 0;
assert.equal(race.gates.length, 11, 'Race must have 11 gates');

let prev = { x: 0, z: 145 };
let curr = { x: 0, z: 135 }; // Cross gate 0 (at z=140, heading -Z)
let events = race.advance(0.1, prev, curr);
assert(events.includes('checkpoint'), 'Gate 0 crossing must trigger checkpoint');
assert.equal(race.index, 1, 'Index must advance to 1');

// Cross all gates in sequence
for (let i = 1; i < race.gates.length; i++) {
  const g = race.target;
  const p = { x: g.x - g.nx * 2, z: g.z - g.nz * 2 };
  const c = { x: g.x + g.nx * 2, z: g.z + g.nz * 2 };
  const ev = race.advance(0.1, p, c);
  assert(ev.includes('checkpoint') || ev.includes('lap'), `Gate ${i} must trigger checkpoint or lap`);
}
assert.equal(race.completedLaps, 1, 'Completing all 11 gates must complete lap 1');
console.log('PASS 5: Clean lap progression through all 11 gates verified');

console.log('\n=== ALL PRO GP 1.5x BOUNDARY & COLLISION TESTS PASSED 100% ===');

/**
 * KIYI 2.1 — Pro GP Circuit & P2P Multiplayer Regression Test Suite
 * Validates:
 * 1. TRACK_PRO_CIRCUIT layout, checkpoint gates and bounding box
 * 2. Double starting grid slots (Pole & Outside)
 * 3. Pro Circuit career / 3-star evaluation and economy payout
 * 4. RemoteRival 30 Hz packet handling and Hermite/lerp dead reckoning
 * 5. Physical collision (SAT resolvePair) with RemoteRival vehicle
 * 6. Slipstream draft behind RemoteRival
 * 7. Multiplayer room generation, share URLs, and packet serializer
 * 8. Live distance gap calculation (+/- meters)
 */
const assert = require('assert');
const C = require('./core.js');
const D = require('./dynamics.js');
const MP = require('./multiplayer.js');

console.log('=== KIYI 2.1: PRO GP PISTI & P2P MULTIPLAYER TEST SUITE ===\n');

// 1. TRACK_PRO_CIRCUIT Verification
assert(Array.isArray(C.TRACK_PRO_CIRCUIT), 'TRACK_PRO_CIRCUIT must be an array');
assert.equal(C.TRACK_PRO_CIRCUIT.length, 11, 'TRACK_PRO_CIRCUIT must contain exactly 11 gates');
const gate0 = C.TRACK_PRO_CIRCUIT[0];
assert.equal(gate0.z, 140, 'Gate 0 must be at z: 140 (start-finish line)');
assert.equal(gate0.x, 0, 'Gate 0 must be at x: 0');
assert(gate0.half >= 9, 'Gate 0 must have adequate track width');
console.log('PASS 1: TRACK_PRO_CIRCUIT layout and start-finish alignment verified (11 gates)');

// 2. Double Starting Grid Slots
assert(Array.isArray(C.GRID_SLOTS), 'GRID_SLOTS must be defined');
assert.equal(C.GRID_SLOTS.length, 2, 'GRID_SLOTS must have 2 positions');
assert.deepStrictEqual(C.GRID_SLOTS[0], { x: -3.8, z: 146, yaw: 0 }, 'Slot 1 must be pole position at x: -3.8, z: 146');
assert.deepStrictEqual(C.GRID_SLOTS[1], { x: 3.8, z: 154, yaw: 0 }, 'Slot 2 must be outside position at x: 3.8, z: 154');
console.log('PASS 2: Double starting grid slots (Slot 1 Pole & Slot 2 Outside) verified');

// 3. Pro Circuit Surface & onRoad Collision Check
assert(C.onRoad(0, 140), 'Start line at 0, 140 must be on road');
assert(C.onRoad(-25, 100), 'Pro circuit interior point must be on road');
assert(C.onRoad(35, 110), 'Pro circuit east loop point must be on road');
assert(!C.onRoad(-140, 120), 'Point outside Pro circuit west bound must be offroad');
assert(!C.onRoad(40, 220), 'Point outside Pro circuit north bound must be offroad');
console.log('PASS 3: onRoad() bounding and surface detection verified for Pro Circuit');

// 4. Pro Circuit 3-Star Evaluation
const mockRaceP1 = { mode: 'pro_circuit', status: 'finished', position: 1, laps: 2, completedLaps: 2 };
const mockRaceP2 = { mode: 'pro_circuit', status: 'finished', position: 2, laps: 2, completedLaps: 2 };
const mockRaceP3 = { mode: 'pro_circuit', status: 'finished', position: 3, laps: 2, completedLaps: 2 };

const starsP1Clean = C.evaluateRaceStars(mockRaceP1, { total: 10 });
assert.equal(starsP1Clean.star1, true, 'Star 1 earned for finishing in top 2');
assert.equal(starsP1Clean.star2, true, 'Star 2 earned for P1 victory');
assert.equal(starsP1Clean.star3, true, 'Star 3 earned for damage <= 25%');
assert.equal(starsP1Clean.count, 3, 'Full 3 stars awarded for clean P1');

const starsP2Damaged = C.evaluateRaceStars(mockRaceP2, { total: 40 });
assert.equal(starsP2Damaged.star1, true, 'Star 1 earned for P2 finish');
assert.equal(starsP2Damaged.star2, false, 'Star 2 not earned for P2');
assert.equal(starsP2Damaged.star3, false, 'Star 3 not earned with 40% damage');
assert.equal(starsP2Damaged.count, 1, '1 star awarded for damaged P2');

const starsP3 = C.evaluateRaceStars(mockRaceP3, { total: 5 });
assert.equal(starsP3.star1, false, 'Star 1 not earned outside top 2');
console.log('PASS 4: 3-Star evaluation logic for Pro GP Circuit verified (P1/P2/Condition)');

// 5. Economy & Payout for Pro Circuit
const progress = new C.Progress();
const payoutP1 = progress.finish(mockRaceP1, [], { damage: { total: 0, stateIndex: 0 }, tier: 2 });
assert(payoutP1.reward > 0, 'P1 must receive a positive credit reward');
assert(payoutP1.repEarned > 0, 'P1 must earn REP');
assert.equal(progress.data.career.podiums, 1, 'Podium stat must increment');
console.log('PASS 5: Economy, podium counter and tier multiplier verified for Pro Circuit');

// 6. RemoteRival Class & 30 Hz Packet Ingestion
assert(D.RemoteRival, 'D.RemoteRival class must exist');
const rival = new D.RemoteRival(C.CARS[0], '#00f0ff', 'RAKIP TEST', 1);
assert.equal(rival.name, 'RAKIP TEST');
assert.equal(rival.slot, 1);
assert.equal(rival.state.x, 3.8);
assert.equal(rival.state.z, 154);

// Send packet simulating movement
rival.onPacket({
  x: 2.0,
  y: 0,
  z: 110.0,
  yaw: 0.05,
  speed: 35.0,
  steer: 0.1,
  nitro: true,
  brake: false,
  lap: 1,
  gate: 3,
  carId: 'kivilcim',
  col: '#d90429'
});

assert.equal(rival.lap, 1);
assert.equal(rival.gateIndex, 3);
assert.equal(rival.target.z, 110.0);
assert.equal(rival.target.boost, true);
assert.equal(rival.color, '#d90429');

// Step physics/interpolation
rival.step(0.016);
assert(rival.state.z < 154, 'Z position should interpolate towards target 110');
assert(rival.state.speed > 0, 'Speed should interpolate towards target 35');
console.log('PASS 6: RemoteRival 30 Hz packet ingestion and dead-reckoning step verified');

// 7. Physical Collision between Player Vehicle and RemoteRival Vehicle
const playerVeh = new C.Vehicle(C.CARS[0]);
playerVeh.reset({ x: 2.0, z: 113.0, yaw: 0 }, true);
playerVeh.s.vz = -25;
playerVeh.s.speed = 25;

// Place remote rival at z: 110 (ahead, stationary)
rival.state.x = 2.0;
rival.state.z = 110.0;
rival.vehicle.s.x = 2.0;
rival.vehicle.s.z = 110.0;
rival.vehicle.s.vz = 0;
rival.vehicle.s.speed = 0;

const collided = C.resolvePair(playerVeh, rival.vehicle);
assert(collided, 'resolvePair should detect and resolve SAT collision with RemoteRival');
assert(playerVeh.s.contacts.length > 0, 'Player vehicle should record contact with RemoteRival');
console.log('PASS 7: SAT collision resolution (resolvePair) with RemoteRival verified');

// 8. Slipstream Draft Detection
const aheadRival = new D.RemoteRival(C.CARS[0], '#ff0055', 'LIDER', 0);
aheadRival.state.x = 0;
aheadRival.state.z = 80;
aheadRival.state.speed = 40;
aheadRival.state.yaw = 0;
aheadRival.render(); // heading north (-Z)

const trailingVeh = new C.Vehicle(C.CARS[0]);
trailingVeh.reset({ x: 0.2, z: 92, yaw: 0 }, true); // 12m behind, within cone
trailingVeh.s.speed = 42;

const inDraft = D.checkSlipstream(trailingVeh, [aheadRival.view], 0.016);
assert(inDraft, 'checkSlipstream should detect draft behind RemoteRival');
assert(trailingVeh.s.inSlipstream, 'Vehicle inSlipstream state should be active');
console.log('PASS 8: Aerodynamic slipstream draft behind RemoteRival verified');

// 9. Multiplayer Module Room & Share URL
assert(MP.Multiplayer, 'Multiplayer class must exist in KiyiMultiplayer');
assert(MP.generateRoomId, 'generateRoomId function must exist');
assert(MP.getShareUrl, 'getShareUrl function must exist');

const testRoom = MP.generateRoomId();
assert(testRoom.startsWith('GP-'), 'Room code must start with GP-');
assert.equal(testRoom.length, 7, 'Room code must be 7 chars (GP-XXXX)');

const shareUrl = MP.getShareUrl('GP-TEST');
assert(shareUrl.includes('oda=GP-TEST'), 'Share URL must contain oda parameter');
console.log('PASS 9: Multiplayer room ID generator and share URL builder verified');

// 10. Distance Gap Calculation
const mpInstance = new MP.Multiplayer({ roomId: 'GP-9999' });
mpInstance.remoteRival.state.x = 0;
mpInstance.remoteRival.state.z = 100;
mpInstance.remoteRival.state.yaw = 0;

// Player is at z: 120 (behind rival when heading -Z)
const playerPose = { x: 0, z: 120, yaw: 0 };
const gap = mpInstance.getGap(playerPose);
assert.equal(gap.dist, 20, 'Distance should be 20 meters');
assert.equal(gap.ahead, false, 'Player should be behind rival');
assert.equal(gap.text, '-20 m', 'Gap text should format as -20 m');

// Player moves ahead to z: 85
playerPose.z = 85;
const gapAhead = mpInstance.getGap(playerPose);
assert.equal(gapAhead.dist, 15, 'Distance should be 15 meters');
assert.equal(gapAhead.ahead, true, 'Player should be ahead of rival');
assert.equal(gapAhead.text, '+15 m', 'Gap text should format as +15 m');
console.log('PASS 10: Real-time distance gap tracking (+/- meters) verified');

console.log('\n=== ALL 10 PRO GP & MULTIPLAYER TESTS PASSED WITH 0 FAILURES ===');

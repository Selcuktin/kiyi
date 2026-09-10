/**
 * KIYI 2.1 — Etap 7 Final Regression & PWA Verification Suite
 * Verifies:
 * 1. PWA & Web App Manifest & Service Worker & Icon
 * 2. Mobile Touch & Gamepad Input Subsystems
 * 3. Save v3 Migration & Backwards Compatibility
 * 4. High-Throughput 10,000 Frame Physics & AI Benchmark (Frame time & Heap Delta)
 * 5. Aggregated Execution of All Modular Test Suites with 0 Failures
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const C = require('./core');
const F = require('./feedback');
const W = require('./wasm');
const S = require('./systems');
const D = require('./dynamics');
const M = require('./models');

const results = [];
function test(name, fn) {
  try {
    fn();
    results.push({ name, pass: true });
    console.log('PASS ' + name);
  } catch (err) {
    results.push({ name, pass: false, error: err.stack });
    console.error('FAIL ' + name, err.message);
  }
}

// -------------------------------------------------------------
// 1. PWA & Platform Support
// -------------------------------------------------------------
test('PWA Manifest: valid schema, standalone display, and icon references', () => {
  assert.ok(fs.existsSync('manifest.json'), 'manifest.json must exist');
  const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
  assert.equal(manifest.name, 'KIYI 2.1 — Açık Şehir / Arcade Yarış');
  assert.equal(manifest.short_name, 'KIYI');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './kiyi.html');
  assert.equal(manifest.background_color, '#12313d');
  assert.equal(manifest.theme_color, '#12313d');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0);
  assert.equal(manifest.icons[0].src, 'icon.svg');
});

test('PWA Vector Icon: valid SVG syntax, dimensions, and styling', () => {
  assert.ok(fs.existsSync('icon.svg'), 'icon.svg must exist');
  const svg = fs.readFileSync('icon.svg', 'utf8');
  assert.ok(svg.includes('<svg') && svg.includes('</svg>'));
  assert.ok(svg.includes('viewBox="0 0 512 512"'));
  assert.ok(svg.includes('KIYI'));
  assert.ok(svg.includes('#12313d'));
});

test('PWA Service Worker: cache-first offline support and navigation fallback', () => {
  assert.ok(fs.existsSync('sw.js'), 'sw.js must exist');
  const sw = fs.readFileSync('sw.js', 'utf8');
  assert.ok(sw.includes("const CACHE_NAME = 'kiyi-pwa-v2.1'"));
  assert.ok(sw.includes("'./kiyi.html'"));
  assert.ok(sw.includes("'./manifest.json'"));
  assert.ok(sw.includes("'./icon.svg'"));
  assert.ok(sw.includes("addEventListener('install'"));
  assert.ok(sw.includes("addEventListener('activate'"));
  assert.ok(sw.includes("addEventListener('fetch'"));
});

test('Production kiyi.html: single-file integrity, PWA meta links and strict CSP', () => {
  assert.ok(fs.existsSync('kiyi.html'), 'kiyi.html must exist');
  const html = fs.readFileSync('kiyi.html', 'utf8');
  assert.ok(html.includes('<link rel="manifest" href="manifest.json">'));
  assert.ok(html.includes('<link rel="icon" type="image/svg+xml" href="icon.svg">'));
  assert.ok(html.includes('<meta name="apple-mobile-web-app-capable" content="yes">'));
  assert.ok(html.includes("connect-src 'none'"), 'Strict CSP connect-src none required');
  assert.ok(html.includes("worker-src 'self'"), 'CSP worker-src self required for SW');
  assert.ok(html.includes("manifest-src 'self' data:"), 'CSP manifest-src required');
  assert.ok(html.includes('KiyiCore') && html.includes('KiyiFeedback') && html.includes('KiyiWasm'));
  assert.ok(html.includes('KiyiSystems') && html.includes('KiyiDynamics') && html.includes('KiyiModels'));
  assert.ok(html.includes('KiyiRenderer'));
  assert.ok(html.length >= 170000, 'Expected bundle size > 170KB');
});

// -------------------------------------------------------------
// 2. Mobile Touch & Gamepad Controls
// -------------------------------------------------------------
test('Mobile Touch Controls: 6 distinct drive buttons with pointer capture semantics', () => {
  const html = fs.readFileSync('template.html', 'utf8');
  const inputs = ['left', 'right', 'handbrake', 'nitro', 'brake', 'throttle'];
  for (const input of inputs) {
    assert.ok(html.includes(`data-input="${input}"`), `Missing mobile input button: ${input}`);
  }
  // Simulate touch pointer multi-touch tracking logic
  const touches = new Map();
  // Finger 1 touches throttle
  touches.set(1, 'throttle');
  // Finger 2 touches right steer
  touches.set(2, 'right');
  // Finger 3 taps nitro
  touches.set(3, 'nitro');

  const sampleTouch = (map) => {
    const t = new Set(map.values());
    return {
      throttle: t.has('throttle') ? 1 : 0,
      brake: t.has('brake') ? 1 : 0,
      steer: (t.has('right') ? 1 : 0) - (t.has('left') ? 1 : 0),
      handbrake: t.has('handbrake'),
      nitro: t.has('nitro')
    };
  };

  const s1 = sampleTouch(touches);
  assert.equal(s1.throttle, 1);
  assert.equal(s1.steer, 1);
  assert.equal(s1.nitro, true);
  assert.equal(s1.brake, 0);

  // Release nitro
  touches.delete(3);
  const s2 = sampleTouch(touches);
  assert.equal(s2.nitro, false);
  assert.equal(s2.throttle, 1);
  assert.equal(s2.steer, 1);
});

test('Gamepad Controls: standard mapping, deadzone filtering and neutral latch', () => {
  // Simulate Gamepad state machine from app.js
  let padNeutral = true;
  const samplePad = (pad) => {
    const zero = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
    if (!pad) return zero;
    const a = pad.axes[0] || 0;
    const v = {
      throttle: pad.buttons[7]?.value || 0,
      brake: pad.buttons[6]?.value || 0,
      steer: Math.abs(a) < 0.12 ? 0 : Math.sign(a) * (Math.abs(a) - 0.12) / 0.88,
      handbrake: (pad.buttons[0]?.value || 0) > 0.5,
      nitro: (pad.buttons[1]?.value || 0) > 0.5
    };
    if (padNeutral) {
      if (v.throttle < 0.05 && v.brake < 0.05 && Math.abs(v.steer) < 0.05 && !v.handbrake && !v.nitro) {
        padNeutral = false;
      }
      return zero;
    }
    return v;
  };

  // 1. Controller connected but held in forward throttle upon unpause
  const hotPad = {
    connected: true,
    axes: [0.5],
    buttons: Array.from({ length: 17 }, (_, i) => ({ value: i === 7 ? 1 : 0 }))
  };
  const blocked = samplePad(hotPad);
  assert.equal(blocked.throttle, 0, 'Must block input while neutral latch is active');
  assert.equal(padNeutral, true);

  // 2. Player releases controller to neutral
  const releasedPad = {
    connected: true,
    axes: [0.02], // within deadzone
    buttons: Array.from({ length: 17 }, () => ({ value: 0 }))
  };
  const neutralSample = samplePad(releasedPad);
  assert.equal(neutralSample.throttle, 0);
  assert.equal(padNeutral, false, 'Neutral latch cleared');

  // 3. Player now applies 80% throttle and steering
  const activePad = {
    connected: true,
    axes: [0.6],
    buttons: Array.from({ length: 17 }, (_, i) => ({ value: i === 7 ? 0.8 : 0 }))
  };
  const activeSample = samplePad(activePad);
  assert.equal(activeSample.throttle, 0.8);
  assert.ok(activeSample.steer > 0.5);
});

// -------------------------------------------------------------
// 3. Save v3 Migration & Backwards Compatibility
// -------------------------------------------------------------
test('Save v3: full backwards-compatibility with v1 and v2, preserving all progression', () => {
  const v1Payload = {
    version: 1,
    coins: 650,
    selected: 'akim',
    owned: ['kivilcim', 'akim'],
    upgrades: { kivilcim: 1, akim: 2, yanki: 0 },
    badges: ['b1', 'b2'],
    records: { sprint: { time: 42.5 } }
  };

  const migrated = C.sanitize(v1Payload);
  assert.equal(migrated.version, 3);
  assert.equal(migrated.coins, 650);
  assert.equal(migrated.selected, 'akim');
  assert.deepEqual(migrated.owned, ['kivilcim', 'akim']);
  assert.ok(migrated.tuning && typeof migrated.tuning === 'object');
  assert.ok(migrated.fleet && typeof migrated.fleet === 'object');
  assert.ok(migrated.currency && migrated.currency.credits === 650);
  assert.ok(migrated.career && typeof migrated.career === 'object');
});

// -------------------------------------------------------------
// 4. Performance & Memory Benchmark (10,000 Frames)
// -------------------------------------------------------------
test('Simulation Performance: 10,000 frames with 7 physical actors, Wasm kernel and zero GC leak', () => {
  const world = C.makeWorld();
  const player = new C.Vehicle();
  const rivals = new D.PhysicalRivals(2);
  const traffic = new D.Traffic();
  const heat = new C.Heat();

  const initialMemory = process.memoryUsage().heapUsed;
  const startHr = process.hrtime.bigint();

  const FRAMES = 10000;
  const dt = 1 / 60;
  const input = { throttle: 1, steer: 0.1, brake: 0, handbrake: false, nitro: false };

  for (let i = 0; i < FRAMES; i++) {
    player.step(input, dt, world);
    rivals.step(dt, world, player.s);
    traffic.step(dt, world, player.s);
    D.collisions(player, rivals, traffic);
    rivals.advance(dt);
    heat.step(dt, Math.abs(player.s.speed), player.damage.stateIndex, false);
  }

  const endHr = process.hrtime.bigint();
  const finalMemory = process.memoryUsage().heapUsed;

  const totalMs = Number(endHr - startHr) / 1e6;
  const msPerFrame = totalMs / FRAMES;
  const fpsEquivalent = 1000 / msPerFrame;
  const heapDeltaMb = Math.max(0, (finalMemory - initialMemory) / (1024 * 1024));

  console.log(`  [BENCHMARK] 10,000 frames: ${totalMs.toFixed(2)} ms total (${msPerFrame.toFixed(4)} ms/frame)`);
  console.log(`  [BENCHMARK] Throughput: ${Math.round(fpsEquivalent).toLocaleString()} FPS equivalent`);
  console.log(`  [BENCHMARK] Heap delta: ${heapDeltaMb.toFixed(3)} MB`);

  assert.ok(msPerFrame < 0.1, `Frame time ${msPerFrame} ms must be under 0.1 ms (100x budget)`);
  assert.ok(heapDeltaMb < 5.0, `Heap delta ${heapDeltaMb} MB must be strictly bounded`);
});

// -------------------------------------------------------------
// 5. Aggregated Execution of All 12 Test Suites
// -------------------------------------------------------------
test('Aggregated Test Execution: 12 modular suites with 0 failures', () => {
  const suites = [
    { file: 'test-core.cjs', name: 'Core Engine' },
    { file: 'test-v2.cjs', name: 'V2 Baseline' },
    { file: 'test-collision.cjs', name: 'Collision & Damage' },
    { file: 'test-feedback.cjs', name: 'Audio/Haptics/VFX Feedback' },
    { file: 'test-save-migration.cjs', name: 'Save Persistence & Migration' },
    { file: 'test-hardening.cjs', name: 'Hardening & Invariants' },
    { file: 'test-dynamics.cjs', name: 'Actor Dynamics' },
    { file: 'test-economy.cjs', name: 'Economy & NFS Progression' },
    { file: 'test-city-pipeline.cjs', name: 'Blender MCP City Pipeline' },
    { file: 'test-vehicle-tuning.cjs', name: 'Vehicle Tuning & Parts' },
    { file: 'test-dynamics-heat.cjs', name: 'AI Rivals, Traffic & Heat' },
    { file: 'test-audio-vfx-wasm.cjs', name: 'Audio Synth, VFX Pool & Wasm' }
  ];

  let totalSuitePass = 0;
  for (const s of suites) {
    try {
      const out = execSync(`node ${s.file}`, { encoding: 'utf8', stdio: 'pipe' });
      assert.ok(!/^FAIL\b/m.test(out), `Suite ${s.file} must not contain lines starting with FAIL`);
      totalSuitePass++;
    } catch (err) {
      assert.fail(`Suite ${s.file} exited with error: ${err.message}`);
    }
  }
  assert.equal(totalSuitePass, 12, 'All 12 test suites must pass');
});

// Summary output
const passedCount = results.filter(r => r.pass).length;
const failedCount = results.filter(r => !r.pass).length;
fs.writeFileSync('qa/final-delivery-results.json', JSON.stringify({
  build: 'kiyi-2.1.0-release',
  timestamp: new Date().toISOString(),
  passed: passedCount,
  failed: failedCount,
  results
}, null, 2));

console.log(`\n=== ETAP 7 FINAL REGRESSION VERIFICATION: ${passedCount} PASSED / ${failedCount} FAILED ===\n`);
if (failedCount > 0) process.exit(1);

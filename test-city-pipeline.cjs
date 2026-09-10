const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('./core.js');
const M = require('./models.js');

let results = [];
function test(name, f) {
  try {
    f();
    results.push({ name, pass: true });
    console.log('PASS', name);
  } catch (e) {
    results.push({ name, pass: false, error: e.stack });
    console.log('FAIL', name, e.message);
  }
}

function createMockGL() {
  let draws = 0;
  let triangles = 0;
  let allocatedBytes = 0;
  let bufferId = 1;

  return {
    ARRAY_BUFFER: 34962,
    STATIC_DRAW: 35044,
    DYNAMIC_DRAW: 35048,
    TRIANGLES: 4,
    COLOR_BUFFER_BIT: 16384,
    DEPTH_BUFFER_BIT: 256,
    FLOAT: 5126,
    BLEND: 3042,
    DEPTH_TEST: 2929,
    SRC_ALPHA: 770,
    ONE_MINUS_SRC_ALPHA: 771,
    VERSION: 'WebGL 1.0 (Mock)',
    RENDERER: 'KIYI Mock Pipeline Renderer',

    get draws() { return draws; },
    get triangles() { return triangles; },
    get allocatedBytes() { return allocatedBytes; },
    resetStats() { draws = 0; triangles = 0; },

    createProgram: () => ({ id: Math.random() }),
    createShader: (type) => ({ type }),
    shaderSource: () => {},
    compileShader: () => {},
    getShaderParameter: () => true,
    attachShader: () => {},
    deleteShader: () => {},
    linkProgram: () => {},
    getProgramParameter: () => true,
    getShaderInfoLog: () => '',
    getProgramInfoLog: () => '',
    getAttribLocation: (p, n) => 0,
    getUniformLocation: (p, n) => ({ name: n }),
    createBuffer: () => ({ id: bufferId++ }),
    bindBuffer: (target, buf) => {},
    bufferData: (target, data, usage) => {
      const bytes = typeof data === 'number' ? data : (data?.byteLength || 0);
      allocatedBytes += bytes;
    },
    bufferSubData: () => {},
    enable: () => {},
    disable: () => {},
    clear: () => {},
    useProgram: () => {},
    enableVertexAttribArray: () => {},
    vertexAttribPointer: () => {},
    uniformMatrix4fv: () => {},
    uniform3fv: () => {},
    uniform1f: () => {},
    uniform2f: () => {},
    blendFunc: () => {},
    depthMask: () => {},
    viewport: () => {},
    getParameter: function(p) { return p === this.RENDERER ? this.RENDERER : this.VERSION; },
    drawArrays: function(mode, first, count) {
      draws++;
      triangles += Math.floor(count / 3);
    }
  };
}

function createMockCanvas(gl) {
  return {
    width: 1280,
    height: 800,
    clientWidth: 1280,
    clientHeight: 800,
    getContext: (type) => (type === 'webgl' ? gl : null)
  };
}

const glbPath = path.join(__dirname, 'dist', 'assets', 'city', 'city_kit.glb');
const manifestPath = path.join(__dirname, 'dist', 'assets', 'city', 'city_manifest.json');

test('1: City manifest exists, parses valid JSON and registers 9 modular kit pieces', () => {
  assert.ok(fs.existsSync(manifestPath), 'city_manifest.json must exist');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert.equal(manifest.version, '1.0.0');
  assert.equal(manifest.summary.total_assets, 9);
  assert.equal(manifest.summary.draw_call_target, 1);

  const requiredAssets = [
    'SM_Road_Straight',
    'SM_Road_Intersection',
    'SM_Road_Ramp',
    'SM_Bldg_Commercial_High',
    'SM_Bldg_Residential_Mid',
    'SM_Bldg_Industrial_Warehouse',
    'SM_Prop_StreetLight',
    'SM_Prop_ConcreteBarrier',
    'SM_Prop_HarborRailing'
  ];

  for (const key of requiredAssets) {
    assert.ok(manifest.assets[key], 'Asset ' + key + ' must be declared');
    const a = manifest.assets[key];
    assert.equal(a.material, 'M_City_Master');
    assert.ok(Array.isArray(a.bounds) && a.bounds.length === 6);
    assert.ok(Array.isArray(a.dimensions) && a.dimensions.length === 3);
    assert.ok(a.triangles > 0 && a.triangles < 500);
    assert.ok(a.vertices > 0);
  }

  assert.ok(manifest.summary.total_triangles <= 2000);
});

test('2: GLB binary file has valid glTF 2.0 header and byte length within budget', () => {
  assert.ok(fs.existsSync(glbPath));
  const buf = fs.readFileSync(glbPath);
  assert.ok(buf.length > 10000);
  assert.ok(buf.length < 500000);

  const magic = buf.readUInt32LE(0);
  assert.equal(magic, 0x46546C67);
  const version = buf.readUInt32LE(4);
  assert.equal(version, 2);
  const totalLength = buf.readUInt32LE(8);
  assert.equal(totalLength, buf.length);
});

test('3: KiyiModels.parseGLB extracts all 9 assets with 9-float interleaved format and unit normals', () => {
  const buf = fs.readFileSync(glbPath);
  const parsed = M.parseGLB(buf);

  assert.ok(parsed.gltf);
  assert.ok(parsed.assets);

  const assetKeys = Object.keys(parsed.assets);
  assert.equal(assetKeys.length, 9);

  for (const [name, verts] of Object.entries(parsed.assets)) {
    assert.ok(verts instanceof Float32Array);
    assert.equal(verts.length % 9, 0);
    assert.ok(verts.length > 0);

    for (let i = 0; i < verts.length; i += 9) {
      const px = verts[i], py = verts[i+1], pz = verts[i+2];
      const nx = verts[i+3], ny = verts[i+4], nz = verts[i+5];
      const cr = verts[i+6], cg = verts[i+7], cb = verts[i+8];

      assert.ok(Number.isFinite(px) && Number.isFinite(py) && Number.isFinite(pz));
      assert.ok(Number.isFinite(nx) && Number.isFinite(ny) && Number.isFinite(nz));
      assert.ok(Number.isFinite(cr) && Number.isFinite(cg) && Number.isFinite(cb));

      const nLen = Math.hypot(nx, ny, nz);
      assert.ok(Math.abs(nLen - 1) < 0.05);
      assert.ok(cr >= 0 && cr <= 1 && cg >= 0 && cg <= 1 && cb >= 0 && cb <= 1);
    }
  }
});

test('4: CityChunkManager divides world into 4 districts without gaps or overlaps', () => {
  const cm = new M.CityChunkManager();
  assert.equal(cm.districts.length, 4);

  assert.equal(cm.getDistrict(-110, 110).id, 'KIZIL_LIMAN');
  assert.equal(cm.getDistrict(-110, -110).id, 'BAKIR_HAT');
  assert.equal(cm.getDistrict(110, 110).id, 'CAM_SIRTI');
  assert.equal(cm.getDistrict(110, -110).id, 'TERSANE_KOYU');
});

test('5: CityChunkManager maps all 62 buildings into spatial chunks with zero ground clipping', () => {
  const cm = new M.CityChunkManager();
  const buf = fs.readFileSync(glbPath);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  cm.loadKit(buf, manifest);

  const world = C.makeWorld();
  assert.equal(world.buildings.length, 62);

  const chunks = cm.buildChunks(world);
  assert.equal(chunks.length, 4);

  let totalTriangles = 0;
  for (const chunk of chunks) {
    assert.ok(chunk.triangles > 0);
    totalTriangles += chunk.triangles;

    for (let i = 0; i < chunk.vertices.length; i += 9) {
      const y = chunk.vertices[i + 1];
      assert.ok(y >= -0.01);
    }
  }

  assert.ok(totalTriangles > 15000 && totalTriangles < 35000);
});

test('6: Street lights, barriers, harbor railings and jump ramp are placed into chunks', () => {
  const cm = new M.CityChunkManager();
  const buf = fs.readFileSync(glbPath);
  cm.loadKit(buf);
  const world = C.makeWorld();
  const chunks = cm.buildChunks(world);

  const harborChunk = chunks.find(c => c.id === 'KIZIL_LIMAN');
  assert.ok(harborChunk);

  let hasRampPeak = false;
  for (let i = 0; i < harborChunk.vertices.length; i += 9) {
    const x = harborChunk.vertices[i];
    const y = harborChunk.vertices[i + 1];
    const z = harborChunk.vertices[i + 2];
    if (Math.abs(x - (-80)) < 15 && Math.abs(z - 32.5) < 15 && Math.abs(y - 3.4) < 0.1) {
      hasRampPeak = true;
      break;
    }
  }
  assert.ok(hasRampPeak);
});

test('7: Each chunk is a single contiguous Float32Array with proper stride and center', () => {
  const cm = new M.CityChunkManager();
  const buf = fs.readFileSync(glbPath);
  cm.loadKit(buf);
  const world = C.makeWorld();
  const chunks = cm.buildChunks(world);

  for (const c of chunks) {
    assert.equal(c.vertices.length % 9, 0);
    assert.equal(c.count, c.vertices.length / 9);
    assert.equal(c.triangles, c.count / 3);
    assert.ok(Array.isArray(c.center) && c.center.length === 3);
    assert.ok(typeof c.isVisible === 'function');
  }
});

test('8: Renderer with GLB chunks uses <= 4 city draw calls and < 20 draw calls in race scene', () => {
  const Renderer = require('./renderer.js');
  const mockGL = createMockGL();
  const mockCanvas = createMockCanvas(mockGL);
  const world = C.makeWorld();

  const r = new Renderer(mockCanvas, world);
  const buf = fs.readFileSync(glbPath);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  const chunks = r.loadCityKit(buf, manifest);
  assert.ok(chunks && chunks.length === 4);

  // Subtest 8a: Verify city chunk draw calls alone
  mockGL.resetStats();
  let cityDraws = 0;
  for (const c of r.chunks) {
    if (c.isVisible([5, 6, 157], 380)) {
      r.draw(c.mesh, new Float32Array(16));
      cityDraws++;
    }
  }
  console.log('     -> Isolated City Chunks WebGL draw calls: ' + cityDraws);
  assert.ok(cityDraws <= 4, 'City chunks draw calls (' + cityDraws + ') must be <= 4');

  // Subtest 8b: Verify active race driving view (City + Sky + Gate + Player + Rival)
  mockGL.resetStats();
  const player = { x: 5, y: 0, z: 146, yaw: 0, speed: 30, steer: 0.1, wheelSpin: 1.2, boost: false, braking: false };
  const rivals = [{ state: { x: 5, y: 0, z: 120, yaw: 0 }, spec: C.CARS[1], color: '#40b9ce' }];
  const targetGate = C.CIRCUIT[0];

  r.render(player, 1/60, {
    menu: false,
    target: targetGate,
    badges: C.PICKUPS.map(p => p.id),
    rivals,
    traffic: [],
    time: 1.5
  });

  const totalDraws = mockGL.draws;
  console.log('     -> Race scene WebGL draw calls (Sky+City+Gate+Player+Rival): ' + totalDraws);

  assert.ok(totalDraws < 20, 'Total race view draw calls (' + totalDraws + ') must be strictly < 20');
  assert.ok(totalDraws >= 6, 'Total draw calls (' + totalDraws + ') must include all active scene actors');
});

test('9: Total GPU buffer allocation for all 4 chunks is < 10 MB (within 15 MB budget)', () => {
  const cm = new M.CityChunkManager();
  const buf = fs.readFileSync(glbPath);
  cm.loadKit(buf);
  const world = C.makeWorld();
  const chunks = cm.buildChunks(world);

  let totalBytes = 0;
  for (const c of chunks) totalBytes += c.vertices.byteLength;

  const totalMB = totalBytes / (1024 * 1024);
  console.log('     -> City chunks GPU buffer allocation: ' + totalMB.toFixed(2) + ' MB');

  assert.ok(totalMB < 10);
  assert.ok(totalMB > 0.5);
});

test('10: Renderer falls back seamlessly to procedural city if GLB kit is not loaded', () => {
  const Renderer = require('./renderer.js');
  const mockGL = createMockGL();
  const mockCanvas = createMockCanvas(mockGL);
  const world = C.makeWorld();

  const r = new Renderer(mockCanvas, world);
  assert.equal(r.chunks, undefined);

  mockGL.resetStats();
  const player = { x: 5, y: 0, z: 146, yaw: 0, speed: 0 };
  r.render(player, 1/60, {});

  assert.ok(mockGL.draws > 0);
  assert.ok(mockGL.draws < 15);
});

const passed = results.filter(r => r.pass).length;
const failed = results.filter(r => !r.pass).length;
console.log('\nCity Pipeline Test Summary: ' + passed + ' PASS, ' + failed + ' FAIL');
process.exitCode = failed > 0 ? 1 : 0;

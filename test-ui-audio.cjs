/* KIYI 2.1 — WebAudio UI & Dopamine Synthesis Test Suite
 * Verifies procedural sound generation, accurate frequency/envelope scheduling,
 * and zero-leak node lifecycle disposal.
 */
const assert = require('node:assert/strict');
const F = require('./feedback.js');

let passed = 0;
function test(name, fn) {
	try {
		fn();
		passed++;
		console.log('PASS ' + name);
	} catch (err) {
		console.error('FAIL ' + name);
		console.error(err);
		process.exit(1);
	}
}

console.log('=== KIYI 2.1: WEBAUDIO UI & DOPAMINE SYNTHESIS TEST SUITE ===');

// 1. API Surface & Prototype Verification
test('All 6 synthesis methods exist on AudioSynthesizer prototype and KiyiFeedback exports', () => {
	const synth = new F.AudioSynthesizer();
	const expectedMethods = [
		'playClick',
		'playCoin',
		'playStar',
		'playVictory',
		'playCountdown',
		'playLevelUp',
	];

	for (const m of expectedMethods) {
		assert.equal(typeof synth[m], 'function', 'AudioSynthesizer instance must have ' + m);
		assert.equal(typeof F.AudioSynthesizer.prototype[m], 'function', 'AudioSynthesizer prototype must have ' + m);
		assert.equal(typeof F.uiAudio[m], 'function', 'KiyiFeedback.uiAudio must have ' + m);
		assert.equal(typeof F.audio[m], 'function', 'KiyiFeedback.audio must have ' + m);
	}

	assert.equal(typeof F.uiAudio.setAudioContext, 'function');
	assert.equal(typeof F.uiAudio.setVolume, 'function');
	assert.equal(typeof F.uiAudio.toggleMute, 'function');
});

// 2. Headless execution safety (no AudioContext)
test('Methods execute safely without AudioContext in headless Node.js', () => {
	const synth = new F.AudioSynthesizer();
	assert.doesNotThrow(() => synth.playClick());
	assert.doesNotThrow(() => synth.playCoin());
	assert.doesNotThrow(() => synth.playStar(0));
	assert.doesNotThrow(() => synth.playStar(1));
	assert.doesNotThrow(() => synth.playStar(2));
	assert.doesNotThrow(() => synth.playVictory());
	assert.doesNotThrow(() => synth.playCountdown(3, false));
	assert.doesNotThrow(() => synth.playCountdown(0, true));
	assert.doesNotThrow(() => synth.playLevelUp());

	assert.doesNotThrow(() => F.uiAudio.playClick());
	assert.doesNotThrow(() => F.uiAudio.playCoin());
	assert.doesNotThrow(() => F.uiAudio.playStar(0));
	assert.doesNotThrow(() => F.uiAudio.playVictory());
	assert.doesNotThrow(() => F.uiAudio.playCountdown(2, false));
	assert.doesNotThrow(() => F.uiAudio.playLevelUp());
});

// 3. Mock AudioContext helper
function createMockAudioContext() {
	const createdNodes = [];
	const disconnectedNodes = new Set();

	class MockParam {
		constructor(val = 0) {
			this.value = val;
			this.events = [];
		}
		setValueAtTime(val, t) {
			this.events.push({ type: 'setValue', val, t });
			this.value = val;
		}
		exponentialRampToValueAtTime(val, t) {
			this.events.push({ type: 'exponentialRamp', val, t });
			this.value = val;
		}
		linearRampToValueAtTime(val, t) {
			this.events.push({ type: 'linearRamp', val, t });
			this.value = val;
		}
		setTargetAtTime(val, t, tc) {
			this.events.push({ type: 'setTarget', val, t, tc });
			this.value = val;
		}
	}

	class MockNode {
		constructor(type) {
			this.nodeType = type;
			this.connections = [];
			this.disconnected = false;
			createdNodes.push(this);
		}
		connect(dest) {
			this.connections.push(dest);
		}
		disconnect() {
			this.disconnected = true;
			disconnectedNodes.add(this);
		}
	}

	class MockOscillator extends MockNode {
		constructor() {
			super('oscillator');
			this.type = 'sine';
			this.frequency = new MockParam(440);
			this.onended = null;
			this.started = null;
			this.stopped = null;
		}
		start(t = 0) { this.started = t; }
		stop(t = 0) {
			this.stopped = t;
		}
		simulateEnd() {
			if (typeof this.onended === 'function') {
				this.onended();
			}
		}
	}

	class MockGain extends MockNode {
		constructor() {
			super('gain');
			this.gain = new MockParam(1.0);
		}
	}

	class MockFilter extends MockNode {
		constructor() {
			super('biquad');
			this.type = 'lowpass';
			this.frequency = new MockParam(350);
			this.Q = new MockParam(1);
		}
	}

	const destination = new MockNode('destination');

	const ctx = {
		currentTime: 10.0,
		state: 'running',
		destination,
		createOscillator() { return new MockOscillator(); },
		createGain() { return new MockGain(); },
		createBiquadFilter() { return new MockFilter(); },
		createdNodes,
		disconnectedNodes,
		triggerAllOnEnded() {
			for (const node of createdNodes) {
				if (node instanceof MockOscillator && node.onended) {
					node.simulateEnd();
				}
			}
		},
		resetTracker() {
			createdNodes.length = 0;
			disconnectedNodes.clear();
		}
	};

	return ctx;
}

// 4. Test playClick acoustics & lifecycle
test('playClick generates 800Hz->180Hz transient with bandpass and disposes nodes', () => {
	const synth = new F.AudioSynthesizer();
	const mockCtx = createMockAudioContext();
	synth.setAudioContext(mockCtx);

	mockCtx.resetTracker();
	synth.playClick();

	const osc = mockCtx.createdNodes.find(n => n.nodeType === 'oscillator');
	const filter = mockCtx.createdNodes.find(n => n.nodeType === 'biquad');
	const gain = mockCtx.createdNodes.find(n => n.nodeType === 'gain');

	assert.ok(osc, 'Must create oscillator');
	assert.ok(filter, 'Must create biquad filter');
	assert.ok(gain, 'Must create gain');

	assert.equal(osc.type, 'triangle', 'Oscillator should be triangle for punchy transient');
	assert.equal(filter.type, 'bandpass', 'Filter should be bandpass');
	assert.equal(osc.frequency.events[0].val, 800, 'Osc frequency starts at 800 Hz');
	assert.equal(osc.frequency.events[1].val, 180, 'Osc frequency drops to 180 Hz');
	assert.equal(filter.frequency.events[0].val, 800, 'Filter center starts at 800 Hz');
	assert.equal(filter.frequency.events[1].val, 200, 'Filter center drops to 200 Hz');
	assert.ok(osc.stopped <= mockCtx.currentTime + 0.035, 'Transient duration under 35ms');

	// Simulate onended and verify immediate disposal
	mockCtx.triggerAllOnEnded();
	assert.ok(osc.disconnected, 'Oscillator must be disconnected on ended');
	assert.ok(filter.disconnected, 'Filter must be disconnected on ended');
	assert.ok(gain.disconnected, 'Gain must be disconnected on ended');
});

// 5. Test playCoin dual tones (1800Hz & 2400Hz, 80ms decay)
test('playCoin generates dual 1800Hz & 2400Hz metallic clink with 80ms decay', () => {
	const synth = new F.AudioSynthesizer();
	const mockCtx = createMockAudioContext();
	synth.setAudioContext(mockCtx);

	mockCtx.resetTracker();
	synth.playCoin();

	const oscs = mockCtx.createdNodes.filter(n => n.nodeType === 'oscillator');
	const gain = mockCtx.createdNodes.find(n => n.nodeType === 'gain');

	assert.equal(oscs.length, 2, 'Must create dual oscillators');
	const freqs = oscs.map(o => o.frequency.events[0].val).sort((a, b) => a - b);
	assert.deepEqual(freqs, [1800, 2400], 'Oscillators must be 1800Hz and 2400Hz');

	// 80ms decay
	const decayEvent = gain.gain.events.find(e => e.type === 'exponentialRamp');
	assert.ok(decayEvent, 'Gain must have exponential ramp decay');
	assert.ok(Math.abs(decayEvent.t - (mockCtx.currentTime + 0.08)) < 1e-4, 'Decay time must be 80ms');

	// Cleanup
	mockCtx.triggerAllOnEnded();
	assert.ok(oscs[0].disconnected && oscs[1].disconnected && gain.disconnected, 'All nodes disconnected');
});

// 6. Test playStar bell harmonics across indices
test('playStar produces C5 (523Hz), E5 (659Hz), and G5+C6 (784Hz & 1046Hz) victory bells', () => {
	const synth = new F.AudioSynthesizer();
	const mockCtx = createMockAudioContext();
	synth.setAudioContext(mockCtx);

	// Star 0 -> C5 (523.25 Hz)
	mockCtx.resetTracker();
	synth.playStar(0);
	let oscs = mockCtx.createdNodes.filter(n => n.nodeType === 'oscillator');
	assert.equal(oscs.length, 1);
	assert.equal(oscs[0].frequency.events[0].val, 523.25);
	mockCtx.triggerAllOnEnded();
	assert.ok(oscs[0].disconnected);

	// Star 1 -> E5 (659.25 Hz)
	mockCtx.resetTracker();
	synth.playStar(1);
	oscs = mockCtx.createdNodes.filter(n => n.nodeType === 'oscillator');
	assert.equal(oscs.length, 1);
	assert.equal(oscs[0].frequency.events[0].val, 659.25);
	mockCtx.triggerAllOnEnded();
	assert.ok(oscs[0].disconnected);

	// Star 2 -> G5 (783.99 Hz) + C6 (1046.50 Hz)
	mockCtx.resetTracker();
	synth.playStar(2);
	oscs = mockCtx.createdNodes.filter(n => n.nodeType === 'oscillator');
	assert.equal(oscs.length, 2);
	const star2Freqs = oscs.map(o => o.frequency.events[0].val).sort((a, b) => a - b);
	assert.deepEqual(star2Freqs, [783.99, 1046.50]);
	mockCtx.triggerAllOnEnded();
	assert.ok(oscs[0].disconnected && oscs[1].disconnected);
});

// 7. Test playVictory synth brass arpeggio/chord (C-E-G-C)
test('playVictory generates C-E-G-C synth brass fanfare with lowpass sweep', () => {
	const synth = new F.AudioSynthesizer();
	const mockCtx = createMockAudioContext();
	synth.setAudioContext(mockCtx);

	mockCtx.resetTracker();
	synth.playVictory();

	const oscs = mockCtx.createdNodes.filter(n => n.nodeType === 'oscillator');
	const filter = mockCtx.createdNodes.find(n => n.nodeType === 'biquad');

	assert.equal(oscs.length, 4, 'Must have 4 notes in C-E-G-C chord');
	assert.ok(filter, 'Must route through lowpass filter for synth brass');
	assert.equal(filter.type, 'lowpass');

	const freqs = oscs.map(o => o.frequency.events[0].val);
	assert.deepEqual(freqs, [523.25, 659.25, 783.99, 1046.50], 'Notes must be C5, E5, G5, C6');

	mockCtx.triggerAllOnEnded();
	for (const o of oscs) assert.ok(o.disconnected, 'Oscillator disconnected');
	assert.ok(filter.disconnected, 'Filter disconnected');
});

// 8. Test playCountdown beeps (440Hz vs 880Hz GO!)
test('playCountdown generates 440Hz short beep for 3-2-1 and 880Hz double beep for GO', () => {
	const synth = new F.AudioSynthesizer();
	const mockCtx = createMockAudioContext();
	synth.setAudioContext(mockCtx);

	// 3-2-1 countdown step
	mockCtx.resetTracker();
	synth.playCountdown(3, false);
	let oscs = mockCtx.createdNodes.filter(n => n.nodeType === 'oscillator');
	assert.equal(oscs.length, 1);
	assert.equal(oscs[0].frequency.events[0].val, 440, 'Step 3 must beep at 440 Hz');
	mockCtx.triggerAllOnEnded();
	assert.ok(oscs[0].disconnected);

	// GO! green light
	mockCtx.resetTracker();
	synth.playCountdown(0, true);
	oscs = mockCtx.createdNodes.filter(n => n.nodeType === 'oscillator');
	assert.ok(oscs.length >= 2, 'GO! must generate double beep');
	const primaryOscs = oscs.filter(o => o.frequency.events[0].val === 880);
	assert.equal(primaryOscs.length, 2, 'Both beeps at 880 Hz');
	mockCtx.triggerAllOnEnded();
	for (const o of oscs) assert.ok(o.disconnected);
});

// 9. Test playLevelUp celebratory fanfare
test('playLevelUp generates celebratory ascending flourish into triumphant chord', () => {
	const synth = new F.AudioSynthesizer();
	const mockCtx = createMockAudioContext();
	synth.setAudioContext(mockCtx);

	mockCtx.resetTracker();
	synth.playLevelUp();

	const oscs = mockCtx.createdNodes.filter(n => n.nodeType === 'oscillator');
	assert.ok(oscs.length >= 8, 'Flourish (5 notes) + Climax chord (5 notes)');

	mockCtx.triggerAllOnEnded();
	for (const o of oscs) assert.ok(o.disconnected, 'All fanfare oscillators disconnected');
});

// 10. Test KiyiUiAudio integration with shared AudioContext
test('KiyiFeedback.uiAudio delegates cleanly to synthesized graph', () => {
	const mockCtx = createMockAudioContext();
	F.uiAudio.setAudioContext(mockCtx);

	mockCtx.resetTracker();
	F.uiAudio.playCoin();

	const oscs = mockCtx.createdNodes.filter(n => n.nodeType === 'oscillator');
	assert.equal(oscs.length, 2);
	mockCtx.triggerAllOnEnded();
	assert.ok(oscs[0].disconnected && oscs[1].disconnected);
});

console.log('\nAll ' + passed + ' WebAudio UI & Dopamine Tests PASSED!');

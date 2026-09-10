/* KIYI PHASE 0 — feedback bus and camera shake tests (§7.5–§7.9, §39). Owner: QA. */
const assert = require('node:assert/strict'),
	fs = require('node:fs'),
	C = require('./core.js'),
	F = require('./feedback.js')
let results = []
function test(name, f) {
	try {
		f()
		results.push({ name, pass: true })
		console.log('PASS ' + name)
	} catch (e) {
		results.push({ name, pass: false, error: e.message })
		console.log('FAIL ' + name + ' ' + e.message)
	}
}

function wallHit(kmh) {
	const v = new C.Vehicle(),
		sp = kmh / 3.6
	v.s.speed = sp
	v.s.vz = -sp
	return v.collide(C.COLLISION.VEHICLE_STATIC, 0, 1, 1)
}

test('Every severity has a complete presentation profile (§7.5)', () => {
	assert.deepEqual(F.EVENTS, [
		null,
		'COLLISION_LIGHT',
		'COLLISION_MEDIUM',
		'COLLISION_HEAVY',
		'COLLISION_TOTAL',
	])
	for (let s = 1; s <= 4; s++) {
		const p = F.profileFor(s)
		assert.equal(p.event, F.EVENTS[s])
		for (const key of ['shake', 'screen', 'haptic', 'audio', 'vfx'])
			assert.ok(p[key], 'severity ' + s + ' has no ' + key)
		assert.ok(Array.isArray(p.audio) && p.audio.length > 0)
		for (const cat of p.audio)
			assert.ok(F.AUDIO_CATEGORIES.includes(cat), 'unknown audio category ' + cat)
		assert.ok(typeof p.annotation === 'string')
	}
})

test('Shake profiles use the §7.6 tuning values', () => {
	const want = [
		[0.08, 0.08],
		[0.18, 0.2],
		[0.35, 0.45],
		[0.55, 0.7],
	]
	for (let s = 1; s <= 4; s++) {
		const p = F.SHAKE[s]
		assert.equal(p.intensity, want[s - 1][0])
		assert.equal(p.duration, want[s - 1][1])
		assert.ok(p.frequency > 0 && p.falloff > 0)
	}
	/* Heavier hits must always shake harder and longer. */
	for (let s = 2; s <= 4; s++) {
		assert.ok(F.SHAKE[s].intensity > F.SHAKE[s - 1].intensity)
		assert.ok(F.SHAKE[s].duration > F.SHAKE[s - 1].duration)
	}
})

test('Screen feedback escalates but never fully blocks the view (§7.7)', () => {
	assert.equal(F.SCREEN[1].mode, 'none', 'a light tap must not tint the screen')
	assert.equal(F.SCREEN[2].mode, 'outline')
	assert.equal(F.SCREEN[3].mode, 'flash')
	assert.equal(F.SCREEN[4].mode, 'overlay')
	for (let s = 1; s <= 4; s++)
		assert.ok(F.SCREEN[s].block <= 0.6, 'severity ' + s + ' blocks ' + F.SCREEN[s].block)
	for (let s = 3; s <= 4; s++) assert.ok(F.SCREEN[s].block > F.SCREEN[s - 1].block)
})

test('Haptic and VFX budgets escalate with severity (§7.9, §8.10)', () => {
	for (let s = 2; s <= 4; s++) {
		assert.ok(F.HAPTIC[s].strong > F.HAPTIC[s - 1].strong)
		assert.ok(F.HAPTIC[s].duration > F.HAPTIC[s - 1].duration)
		assert.ok(F.VFX[s].sparks > F.VFX[s - 1].sparks)
		assert.ok(F.VFX[s].smoke >= F.VFX[s - 1].smoke)
	}
	assert.equal(F.VFX[1].smoke, 0, 'a light tap must not emit smoke')
	assert.ok(F.HAPTIC[4].strong <= 1 && F.HAPTIC[4].weak <= 1)
	/* The whole budget has to fit the renderer pool of 384 particles. */
	assert.ok(F.VFX[4].sparks + F.VFX[4].smoke < 120)
})

test('The bus delivers a collision to typed and wildcard listeners', () => {
	const bus = new F.Bus()
	let typed = 0,
		any = 0,
		seen = null
	bus.on('COLLISION_TOTAL', (p) => {
		typed++
		seen = p
	})
	bus.on('*', () => any++)
	const ev = wallHit(220)
	assert.equal(ev.severityName, 'TOTAL')
	const payload = bus.collision(ev)
	assert.ok(payload)
	assert.equal(typed, 1)
	/* Wildcard sees both the typed event and the generic COLLISION event. */
	assert.equal(any, 2)
	assert.equal(seen.profile.event, 'COLLISION_TOTAL')
	assert.equal(seen.zone, ev.zone)
	assert.equal(seen.severity, ev.severity)
})

test('Unsubscribing stops delivery', () => {
	const bus = new F.Bus()
	let n = 0
	const off = bus.on('COLLISION', () => n++)
	bus.collision(wallHit(120))
	assert.equal(n, 1)
	off()
	bus.collision(wallHit(120))
	assert.equal(n, 1)
	assert.equal(bus.off('COLLISION', () => {}), false)
})

test('A broken listener is contained instead of killing the frame loop', () => {
	const bus = new F.Bus()
	let good = 0
	bus.on('COLLISION', () => {
		throw Error('boom')
	})
	bus.on('COLLISION', () => good++)
	assert.doesNotThrow(() => bus.collision(wallHit(120)))
	assert.equal(good, 1)
	assert.equal(bus.errors, 1)
})

test('Non-collisions are ignored and the log stays bounded', () => {
	const bus = new F.Bus(8)
	assert.equal(bus.collision(null), null)
	assert.equal(bus.collision({ severity: 0 }), null)
	for (let i = 0; i < 40; i++) bus.collision(wallHit(120))
	assert.equal(bus.log.length, 8, 'log grew to ' + bus.log.length)
	assert.ok(bus.log.every((e) => typeof e.type === 'string'))
})

test('drain turns one physics step into one payload per contact', () => {
	const bus = new F.Bus(),
		v = new C.Vehicle()
	assert.deepEqual(bus.drain(null), [])
	assert.deepEqual(bus.drain(v.s), [])
	v.s.speed = 40
	v.s.vz = -40
	v.collide(C.COLLISION.VEHICLE_STATIC, 0, 1, 1)
	assert.equal(v.s.contacts.length, 1)
	const out = bus.drain(v.s)
	assert.equal(out.length, 1)
	assert.equal(out[0].profile.event, 'COLLISION_TOTAL')
})

test('Shake is deterministic, so replays and tests reproduce exactly (§7.6)', () => {
	const run = () => {
		const s = new F.Shake(),
			track = []
		s.trigger(F.SHAKE[3], 1)
		for (let i = 0; i < 40; i++) {
			s.update(1 / 60)
			track.push([s.x, s.y])
		}
		return track
	}
	assert.deepEqual(run(), run())
})

test('Shake decays to nothing inside its own duration (§39)', () => {
	const s = new F.Shake(),
		p = F.SHAKE[3]
	assert.equal(s.active, false)
	assert.equal(s.trigger(p, 1), true)
	assert.equal(s.active, true)
	let peak = 0,
		t = 0
	while (s.active && t < 2) {
		s.update(1 / 60)
		peak = Math.max(peak, Math.abs(s.x), Math.abs(s.y))
		t += 1 / 60
	}
	assert.ok(t <= p.duration + 0.05, 'shake outlived its duration (' + t.toFixed(2) + 's)')
	assert.ok(peak <= p.intensity + 1e-9, 'shake exceeded its intensity (' + peak + ')')
	assert.equal(s.x, 0)
	assert.equal(s.y, 0)
	assert.equal(s.active, false)
})

test('A stronger hit overrides a weaker shake, never the other way round', () => {
	const s = new F.Shake()
	s.trigger(F.SHAKE[3], 1)
	s.update(1 / 60)
	assert.equal(s.trigger(F.SHAKE[1], 1), false, 'a light tap truncated a heavy shake')
	assert.equal(s.profile, F.SHAKE[3])
	assert.equal(s.trigger(F.SHAKE[4], 1), true)
	assert.equal(s.profile, F.SHAKE[4])
	assert.equal(s.t, 0)
})

test('Shake honours the accessibility scale, including zero (§15.7)', () => {
	const off = new F.Shake()
	assert.equal(off.trigger(F.SHAKE[4], 0), false)
	assert.equal(off.active, false)
	off.update(1 / 60)
	assert.equal(off.x, 0)

	const half = new F.Shake(),
		full = new F.Shake()
	half.trigger(F.SHAKE[4], 0.5)
	full.trigger(F.SHAKE[4], 1)
	let hp = 0,
		fp = 0
	for (let i = 0; i < 60; i++) {
		half.update(1 / 60)
		full.update(1 / 60)
		hp = Math.max(hp, Math.abs(half.x))
		fp = Math.max(fp, Math.abs(full.x))
	}
	assert.ok(hp > 0 && hp < fp, 'scaled shake ' + hp + ' vs full ' + fp)
	assert.ok(Math.abs(hp - fp / 2) < 1e-9)
})

test('reset clears a live shake immediately', () => {
	const s = new F.Shake()
	s.trigger(F.SHAKE[4], 1)
	s.update(1 / 60)
	assert.ok(Math.abs(s.x) > 0 || Math.abs(s.y) > 0)
	s.reset()
	assert.equal(s.active, false)
	assert.equal(s.x, 0)
	assert.equal(s.y, 0)
	s.update(1 / 60)
	assert.equal(s.x, 0)
})

fs.mkdirSync('qa', { recursive: true })
fs.writeFileSync(
	'qa/feedback-results.json',
	JSON.stringify(
		{
			passed: results.filter((r) => r.pass).length,
			failed: results.filter((r) => !r.pass).length,
			results,
		},
		null,
		2,
	),
)
process.exitCode = results.some((r) => !r.pass) ? 1 : 0

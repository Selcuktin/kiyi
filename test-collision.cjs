/* KIYI PHASE 0 — collision + damage test matrix (§25). Owner: QA.
   Every assertion here is a contract from the directive, not a snapshot of current behaviour:
   §7.3 relative velocity, §7.4 arcade impulse, §7.10 damage state machine,
   §8.1 yaw moment, §8.2 per-target coefficients, §8.4/§8.6 damage zones,
   §8.11 repair tiers and the §8.13 collision feedback matrix. */
const assert = require('node:assert/strict'),
	fs = require('node:fs'),
	C = require('./core.js')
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

const ms = (kmh) => kmh / 3.6
const TYPES = C.COLLISION
/* Every scenario starts from a clean vehicle so cooldown state never leaks between cases. */
function car(spec) {
	const v = new C.Vehicle(spec || C.CARS[0])
	v.reset()
	return v
}
/* Drives the car forward (yaw 0 => forward is -z) into a surface whose outward normal sits
   `deg` away from a square head-on hit. deg 0 = head-on, 90 = parallel, 180 = receding. */
function impact(kmh, deg, type, opts) {
	const o = opts || {},
		v = o.vehicle || car(o.spec),
		sp = ms(kmh),
		a = (deg * Math.PI) / 180
	v.s.speed = sp
	v.s.vx = 0
	v.s.vz = -sp
	v.s.contacts.length = 0
	v.s.contactCooldown = 0
	const ev = v.collide(type, -Math.sin(a), Math.cos(a), o.massRatio === undefined ? 1 : o.massRatio)
	return { v, ev, entry: sp }
}
/* Square hit against an arbitrary surface normal, used for the damage-zone cases. */
function hitNormal(kmh, nx, nz, type, opts) {
	const o = opts || {},
		v = o.vehicle || car(o.spec),
		sp = ms(kmh),
		d = Math.hypot(nx, nz) || 1
	nx /= d
	nz /= d
	v.s.speed = sp
	v.s.vx = -nx * sp
	v.s.vz = -nz * sp
	v.s.contacts.length = 0
	v.s.contactCooldown = 0
	return { v, ev: v.collide(type, nx, nz, o.massRatio === undefined ? 1 : o.massRatio), entry: sp }
}
const band = (ev) => C.RESPONSE[ev.severity]

/* ---- §8.13 feedback matrix contract -------------------------------------------------- */
test('Speed loss stays inside the §8.13 band for every severity tier', () => {
	const seen = new Set()
	for (const kmh of [12, 20, 35, 50, 70, 90, 120, 160, 220]) {
		const { ev } = impact(kmh, 0, TYPES.VEHICLE_STATIC)
		assert.ok(ev, kmh + ' km/h head-on produced no collision event')
		const R = band(ev),
			loss = 1 - ev.retention
		assert.ok(
			loss >= R.minLoss - 1e-9 && loss <= R.maxLoss + 1e-9,
			kmh + ' km/h ' + ev.severityName + ' lost ' + (loss * 100).toFixed(1) + '%',
		)
		assert.ok(Math.abs(ev.speedAfter - ev.retention * ev.speedBefore) < 1e-9)
		seen.add(ev.severityName)
	}
	/* The matrix is only meaningful if the speed sweep actually reaches every tier. */
	for (const tier of ['LIGHT', 'MEDIUM', 'HEAVY', 'TOTAL'])
		assert.ok(seen.has(tier), 'speed sweep never produced a ' + tier + ' impact')
})

test('A light tap keeps the car driveable instead of killing all speed', () => {
	const { v, ev, entry } = impact(20, 0, TYPES.VEHICLE_STATIC)
	assert.equal(ev.severityName, 'LIGHT')
	/* §7.4 / §8.1: small collisions must not feel like "I lost control". */
	assert.ok(Math.abs(v.s.speed) >= entry * 0.85, 'light tap kept only ' + v.s.speed.toFixed(2))
	assert.equal(v.s.recovery, 0)
	assert.equal(v.s.lastSeverity, 1)
	assert.ok(v.damage.stateIndex <= 1)
})

test('Severity never falls as approach speed rises', () => {
	let last = 0
	for (const kmh of [8, 12, 20, 30, 40, 50, 60, 80, 100, 140, 200]) {
		const { ev } = impact(kmh, 0, TYPES.VEHICLE_STATIC),
			s = ev ? ev.severity : 0
		assert.ok(s >= last, kmh + ' km/h dropped from severity ' + last + ' to ' + s)
		last = s
	}
	assert.equal(last, 4)
})

/* ---- §7.3 relative velocity ---------------------------------------------------------- */
test('A receding surface produces no impact, no damage and no event (§7.3)', () => {
	const v = car()
	v.s.speed = ms(90)
	v.s.vx = 0
	v.s.vz = ms(90)
	const ev = v.collide(TYPES.VEHICLE_STATIC, 0, 1, 1)
	assert.equal(ev, null)
	assert.equal(v.damage.total, 0)
	assert.equal(v.damage.impacts, 0)
	assert.equal(v.s.contacts.length, 0)
})

test('A parallel surface scrapes instead of hitting (§7.3 zero approach)', () => {
	const { v, ev } = impact(120, 90, TYPES.VEHICLE_STATIC)
	assert.equal(ev, null)
	assert.equal(v.damage.impacts, 0)
	assert.ok(v.s.scrape >= 0 && v.s.scrape <= 1)
})

test('collideWith uses relative velocity, not absolute speed (§7.3)', () => {
	/* Two cars at the same speed, side by side, must not damage each other. */
	const a = car(),
		sp = ms(160)
	a.s.x = 0
	a.s.z = 0
	a.s.speed = sp
	a.s.vx = 0
	a.s.vz = -sp
	const convoy = a.collideWith({ x: 0, z: 3.4, vx: 0, vz: -sp }, 1300)
	assert.equal(convoy, null)
	assert.equal(a.damage.impacts, 0)
	/* Same geometry, but the other car is now closing fast. */
	const b = car()
	b.s.speed = sp
	b.s.vx = 0
	b.s.vz = -sp
	const hit = b.collideWith({ x: 0, z: -3.4, vx: 0, vz: sp }, 1300)
	assert.ok(hit, 'a head-on closing rival produced no event')
	assert.ok(hit.relativeSpeed > hit.approachSpeed * 0.9)
	assert.ok(b.damage.total > 0)
})

test('Mass ratio decides how much a rival impact hurts (§8.3)', () => {
	const run = (mass) => {
		const v = car(),
			sp = ms(70)
		v.s.speed = sp
		v.s.vx = 0
		v.s.vz = -sp
		return v.collideWith({ x: 0, z: -3.4, vx: 0, vz: 0 }, mass)
	}
	const light = run(700),
		heavy = run(2600)
	assert.ok(light && heavy)
	assert.ok(heavy.massRatio > light.massRatio)
	assert.ok(heavy.impactForce > light.impactForce)
	assert.ok(heavy.damage > light.damage)
	assert.ok(heavy.severity >= light.severity)
})

/* ---- §8.2 per-target coefficients ---------------------------------------------------- */
test('Each collision type uses its own coefficient (§8.2)', () => {
	const force = (type) => impact(80, 0, type).ev.impactForce
	const wall = force(TYPES.VEHICLE_STATIC),
		barrier = force(TYPES.VEHICLE_WORLD),
		carCar = force(TYPES.VEHICLE_VEHICLE),
		traffic = force(TYPES.VEHICLE_TRAFFIC)
	assert.ok(wall > carCar, 'a wall must hit harder than another car')
	assert.ok(carCar > barrier, 'a car must hit harder than a barrier')
	assert.ok(barrier > traffic, 'a barrier must hit harder than slow traffic')
	assert.equal(C.COEFFICIENTS.CAR_WALL, 1)
	assert.ok(C.COEFFICIENTS.CAR_TRAFFIC < C.COEFFICIENTS.CAR_CAR)
})

test('Traffic contact keeps more speed than an identical wall hit (§8.2)', () => {
	const wall = impact(80, 0, TYPES.VEHICLE_STATIC),
		traffic = impact(80, 0, TYPES.VEHICLE_TRAFFIC)
	assert.ok(traffic.ev.severity <= wall.ev.severity)
	assert.ok(Math.abs(traffic.v.s.speed) >= Math.abs(wall.v.s.speed))
})

/* ---- §8.1 yaw moment ----------------------------------------------------------------- */
test('A square head-on hit adds no rotation, a glancing hit does (§8.1)', () => {
	const square = impact(90, 0, TYPES.VEHICLE_STATIC)
	assert.equal(square.v.s.yaw, 0, 'a square hit must have no lever arm')
	assert.equal(square.ev.angleFactor, 1)
	for (const deg of [15, 30, 45, 60]) {
		const g = impact(90, deg, TYPES.VEHICLE_STATIC)
		assert.ok(g.ev, deg + ' deg produced no event')
		assert.ok(Math.abs(g.v.s.yaw) > 1e-4, deg + ' deg glancing hit produced no yaw')
		assert.ok(Math.abs(g.v.s.yaw) < 0.9, deg + ' deg spun the car too far in one frame')
	}
})

test('Sustained wall contact resolves as one impact plus a scrape, not an impact per frame', () => {
	const { v, ev } = impact(120, 0, TYPES.VEHICLE_STATIC)
	assert.ok(ev)
	assert.equal(v.damage.impacts, 1)
	let extra = 0
	/* Worst case: keep re-injecting full speed straight into the same wall for a second.
	   The cooldown lets a few genuine re-hits through, but nowhere near one per frame
	   (the shipped build logged 83 identical impact frames for a single wall). */
	for (let i = 0; i < 60; i++) {
		v.s.contacts.length = 0
		v.s.vx = 0
		v.s.vz = -ms(60)
		if (v.collide(TYPES.VEHICLE_STATIC, 0, 1, 1)) extra++
		v.s.contactCooldown = Math.max(0, v.s.contactCooldown - 1 / 60)
	}
	assert.ok(extra <= 10, 'sustained contact produced ' + extra + ' extra impacts in 60 frames')
})

test('Sliding along a wall raises the scrape level without registering an impact', () => {
	const v = car(),
		sp = ms(60)
	/* Mostly tangential motion: the car rubs the wall rather than hitting it. */
	v.s.speed = sp
	v.s.vx = sp
	v.s.vz = -sp * 0.3
	const ev = v.collide(TYPES.VEHICLE_STATIC, 0, 1, 1)
	assert.equal(ev, null, 'a shallow rub must not count as an impact')
	assert.equal(v.damage.impacts, 0)
	assert.ok(v.s.scrape > 0, 'sliding along a wall must raise the scrape level')
	assert.ok(v.s.scrape <= 1)
	/* The into-wall component is cancelled, the slide is preserved. */
	assert.ok(Math.abs(v.s.vz) < 1e-9, 'the into-surface component was not cancelled')
	assert.ok(v.s.vx > sp * 0.9, 'the slide lost too much speed')
})

/* ---- §8.4 / §8.6 damage zones -------------------------------------------------------- */
test('Impact direction maps to the right damage zone (§8.4)', () => {
	const zone = (nx, nz) => hitNormal(90, nx, nz, TYPES.VEHICLE_STATIC).ev.zone
	assert.equal(zone(0, 1), 'FRONT')
	assert.equal(zone(0, -1), 'REAR')
	assert.equal(zone(-1, 0), 'RIGHT')
	assert.equal(zone(1, 0), 'LEFT')
	assert.deepEqual(C.DAMAGE_ZONES, [
		'FRONT',
		'REAR',
		'LEFT',
		'RIGHT',
		'ENGINE',
		'SUSPENSION',
		'STEERING',
		'BODY',
	])
})

test('Zone damage propagates to the mechanical components (§8.6)', () => {
	const front = hitNormal(120, 0, 1, TYPES.VEHICLE_STATIC).v.damage
	assert.ok(front.zones.FRONT > 0)
	assert.ok(front.zones.ENGINE > 0, 'a front impact must hurt the engine')
	assert.ok(front.zones.BODY > 0)
	assert.ok(front.zones.STEERING > 0, 'a heavy front impact must hurt the steering')
	const side = hitNormal(120, -1, 0, TYPES.VEHICLE_STATIC).v.damage
	assert.ok(side.zones.RIGHT > 0)
	assert.ok(side.zones.SUSPENSION > 0, 'a side impact must hurt the suspension')
	assert.equal(side.zones.FRONT, 0)
})

test('Low-speed wall scraping never totals the car (§8.5)', () => {
	for (const kmh of [15, 25, 40, 55]) {
		for (const deg of [45, 60, 75]) {
			const { v } = impact(kmh, deg, TYPES.VEHICLE_STATIC)
			assert.ok(
				v.damage.stateIndex < 4,
				kmh + ' km/h at ' + deg + ' deg totalled the car (' + v.damage.total.toFixed(1) + ')',
			)
		}
	}
	/* Repeated gentle kerb rubbing must stay survivable too. */
	const v = car()
	for (let i = 0; i < 25; i++) impact(22, 70, TYPES.VEHICLE_WORLD, { vehicle: v })
	assert.ok(v.damage.stateIndex < 4, 'kerb rubbing totalled the car')
})

/* ---- §7.10 damage state machine ------------------------------------------------------ */
test('Damage state only walks upward during a race (§7.10)', () => {
	const v = car()
	let last = 0
	impact(150, 0, TYPES.VEHICLE_STATIC, { vehicle: v })
	last = v.damage.stateIndex
	assert.ok(last >= 1)
	for (let i = 0; i < 40; i++) {
		impact(14, 0, TYPES.VEHICLE_TRAFFIC, { vehicle: v })
		assert.ok(v.damage.stateIndex >= last, 'damage state downgraded mid-race')
		last = v.damage.stateIndex
	}
	assert.ok(v.damage.total <= 100)
	assert.equal(v.damage.state, C.DAMAGE_STATES[v.damage.stateIndex])
})

test('Respawning mid-race keeps the damage, restarting clears it (§7.10)', () => {
	const v = car()
	impact(140, 0, TYPES.VEHICLE_STATIC, { vehicle: v })
	const carried = v.damage.total
	assert.ok(carried > 0)
	v.reset({ x: 5, z: 100, yaw: 0 }, true)
	assert.equal(v.damage.total, carried, 'respawn must not repair the car for free')
	assert.equal(v.s.speed, 0)
	v.reset()
	assert.equal(v.damage.total, 0)
	assert.equal(v.damage.state, 'NONE')
})

test('A totalled car cuts power until the recovery window ends (§8.8)', () => {
	const { v, ev } = impact(220, 0, TYPES.VEHICLE_STATIC)
	assert.equal(ev.severityName, 'TOTAL')
	assert.ok(v.s.recovery > 0 && v.s.recovery <= 2, 'recovery window ' + v.s.recovery)
	/* §8.8: never leave the player without control for anything like ten seconds. */
	let t = 0
	while (v.s.recovery > 0 && t < 5) {
		v.step({ throttle: 1 }, 1 / 60, { buildings: [] })
		t += 1 / 60
	}
	assert.ok(t < 3, 'control was locked for ' + t.toFixed(2) + 's')
	assert.equal(v.s.recovery, 0)
})

/* ---- §8.11 repair tiers -------------------------------------------------------------- */
test('Repair tiers behave as specified (§8.11)', () => {
	const light = impact(20, 0, TYPES.VEHICLE_STATIC).v
	assert.ok(light.damage.stateIndex <= 1)
	assert.equal(light.damage.repair('auto'), true, 'light damage must auto-repair after a race')
	assert.equal(light.damage.total, 0)

	const wrecked = car()
	for (let i = 0; i < 4; i++) impact(200, 0, TYPES.VEHICLE_STATIC, { vehicle: wrecked })
	assert.ok(wrecked.damage.stateIndex >= 3)
	assert.equal(wrecked.damage.repair('auto'), false, 'heavy damage must not auto-repair')
	const before = wrecked.damage.total
	if (wrecked.damage.stateIndex < 4) {
		assert.equal(wrecked.damage.repair('partial'), true)
		assert.ok(wrecked.damage.total < before)
	}
	assert.equal(wrecked.damage.repair('garage'), true)
	assert.equal(wrecked.damage.total, 0)
	assert.equal(wrecked.damage.impacts, 0)
})

/* ---- §25 the matrix itself ------------------------------------------------------------ */
test('§25 collision matrix leaves physics stable and the car recoverable', () => {
	const speeds = [20, 50, 100, 150, 220],
		angles = [0, 15, 30, 45, 60, 90, 135, 180],
		types = [
			TYPES.VEHICLE_STATIC,
			TYPES.VEHICLE_WORLD,
			TYPES.VEHICLE_TRAFFIC,
			TYPES.VEHICLE_VEHICLE,
		]
	let scenarios = 0,
		hits = 0
	const table = []
	for (const kmh of speeds)
		for (const deg of angles)
			for (const type of types) {
				const { v, ev, entry } = impact(kmh, deg, type)
				scenarios++
				const s = v.s,
					label = kmh + 'km/h@' + deg + 'deg/' + type
				for (const k of ['x', 'z', 'y', 'yaw', 'speed', 'vx', 'vz'])
					assert.ok(Number.isFinite(s[k]), label + ' produced a non-finite ' + k)
				assert.ok(Math.abs(s.speed) <= entry + 1e-9, label + ' gained speed from a collision')
				assert.ok(v.damage.total >= 0 && v.damage.total <= 100, label + ' damage out of range')
				assert.ok(s.recovery >= 0 && s.recovery <= 2, label + ' recovery ' + s.recovery)
				assert.ok(Math.abs(s.yaw) <= Math.PI + 1e-9, label + ' yaw left the wrapped range')
				/* Expected severity straight from the directive's formula, so the matrix checks
				   the contract rather than whatever the code happens to do today. */
				const angleFactor = Math.cos((deg * Math.PI) / 180),
					coefficient = C.COEFFICIENTS[C.TYPE_COEFFICIENT[type]],
					expected =
						angleFactor <= 0 ? 0 : C.classify(entry * angleFactor * angleFactor * coefficient)
				if (expected === 0) {
					/* Below the impact threshold this is a scrape, not a crash: no damage, no event. */
					assert.equal(ev, null, label + ' should be a scrape, not an impact')
					assert.equal(v.damage.impacts, 0, label + ' damaged the car below the threshold')
					assert.ok(s.scrape >= 0 && s.scrape <= 1, label + ' scrape ' + s.scrape)
				} else {
					assert.ok(ev, label + ' produced no event')
					hits++
					const R = band(ev),
						loss = 1 - ev.retention
					assert.equal(ev.severity, expected, label + ' severity ' + ev.severityName)
					assert.ok(loss >= R.minLoss - 1e-9 && loss <= R.maxLoss + 1e-9, label + ' loss ' + loss)
					assert.ok(ev.approachSpeed > 0 && ev.approachSpeed <= entry + 1e-9)
					assert.ok(C.DAMAGE_ZONES.includes(ev.zone), label + ' zone ' + ev.zone)
					if (ev.severity <= 2) assert.ok(!ev.totalled, label + ' totalled on a light/medium hit')
					table.push({
						speed: kmh,
						angle: deg,
						type,
						severity: ev.severityName,
						zone: ev.zone,
						lossPct: +(loss * 100).toFixed(1),
						damage: +ev.damage.toFixed(2),
					})
				}
			}
	/* Front / rear / left / right coverage from §25. */
	for (const kmh of [30, 60, 110, 170])
		for (const [nx, nz] of [
			[0, 1],
			[0, -1],
			[-1, 0],
			[1, 0],
		]) {
			const { v, ev } = hitNormal(kmh, nx, nz, TYPES.VEHICLE_STATIC)
			scenarios++
			hits++
			assert.ok(ev && C.DAMAGE_ZONES.includes(ev.zone))
			assert.ok(Number.isFinite(v.s.speed) && v.damage.total <= 100)
		}
	assert.ok(scenarios >= 20, 'the matrix must cover at least 20 scenarios, covered ' + scenarios)
	fs.mkdirSync('qa', { recursive: true })
	fs.writeFileSync(
		'qa/collision-matrix.json',
		JSON.stringify({ scenarios, impacts: hits, samples: table }, null, 2),
	)
	console.log('     matrix: ' + scenarios + ' scenarios, ' + hits + ' impacts')
})

test('Collision constants match the directive', () => {
	assert.deepEqual(Object.keys(C.COLLISION).sort(), [
		'VEHICLE_STATIC',
		'VEHICLE_TRAFFIC',
		'VEHICLE_VEHICLE',
		'VEHICLE_WORLD',
	])
	assert.deepEqual(C.SEVERITY_NAMES, ['NONE', 'LIGHT', 'MEDIUM', 'HEAVY', 'TOTAL'])
	assert.deepEqual(C.DAMAGE_STATES, ['NONE', 'LIGHT', 'MEDIUM', 'HEAVY', 'TOTALLED'])
	assert.deepEqual(Object.keys(C.COEFFICIENTS).sort(), [
		'CAR_BARRIER',
		'CAR_CAR',
		'CAR_PROP',
		'CAR_TRAFFIC',
		'CAR_WALL',
	])
	/* §8.13 tuning bands, in order LIGHT -> TOTAL. */
	assert.deepEqual(
		C.RESPONSE.slice(1).map((r) => [r.minLoss, r.maxLoss]),
		[
			[0.05, 0.15],
			[0.2, 0.4],
			[0.5, 0.8],
			[0.9, 0.95],
		],
	)
	assert.equal(C.classify(0), 0)
	assert.equal(C.classify(3), 1)
	assert.equal(C.classify(9), 2)
	assert.equal(C.classify(20), 3)
	assert.equal(C.classify(40), 4)
})

test('Every car declares a mass so rival impacts can be weighed (§7.3)', () => {
	for (const spec of C.CARS) {
		assert.ok(Number.isFinite(spec.mass), spec.id + ' has no mass')
		assert.ok(spec.mass > 800 && spec.mass < 2500, spec.id + ' mass ' + spec.mass)
		assert.equal(new C.Vehicle(spec).mass, spec.mass)
	}
})

fs.mkdirSync('qa', { recursive: true })
fs.writeFileSync(
	'qa/collision-results.json',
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

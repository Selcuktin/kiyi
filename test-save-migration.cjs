/* KIYI PHASE 0 — versioned save schema, migration and recovery (§22). Owner: QA.
   The contract: a player's save is never silently destroyed. */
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

const SAVE_KEY = 'kiyi-save-v1',
	BACKUP_KEY = 'kiyi-save-backup'
class Storage {
	constructor(seed) {
		this.map = new Map(Object.entries(seed || {}))
	}
	getItem(k) {
		return this.map.has(k) ? this.map.get(k) : null
	}
	setItem(k, v) {
		this.map.set(k, String(v))
	}
	read(k) {
		const t = this.getItem(k)
		return t === null ? null : JSON.parse(t)
	}
}
/* A realistic v1 save: the shape the shipped 2.0.0 build wrote. */
function v1(extra) {
	return Object.assign(
		{
			version: 1,
			coins: 1450,
			owned: ['kivilcim', 'akim'],
			selected: 'akim',
			paint: 2,
			upgrades: { kivilcim: 3, akim: 1, yanki: 0 },
			badges: ['badge-0', 'badge-4'],
			records: {},
			wins: 6,
			sound: false,
			quality: 'high',
			claims: ['first-finish'],
			career: { podiums: 2, cleanTrials: 1 },
		},
		extra || {},
	)
}

test('The schema declares its version and the current build is v3 (§22)', () => {
	assert.equal(C.SAVE_VERSION, 3)
	const d = C.defaults()
	assert.equal(d.version, C.SAVE_VERSION)
	assert.ok(d.settings, 'v2 must carry an accessibility settings block')
	assert.equal(d.settings.reducedVfx, false)
	assert.equal(d.settings.shake, 1)
	assert.equal(d.settings.haptics, true)
	assert.equal(d.repairs, 0)
})

test('A v1 save migrates forward without losing progress (§22)', () => {
	const raw = v1(),
		out = C.migrate(raw)
	assert.ok(out, 'v1 save was rejected')
	assert.equal(out.version, 3)
	assert.equal(out.coins, 1450)
	assert.deepEqual(out.owned, ['kivilcim', 'akim'])
	assert.ok(out.settings)
	/* Migration must not mutate the caller's object. */
	assert.equal(raw.version, 1)
	assert.equal(raw.settings, undefined)
})

test('Migration refuses saves from the future instead of corrupting them', () => {
	assert.equal(C.migrate({ version: C.SAVE_VERSION + 1, coins: 10 }), null)
	assert.equal(C.migrate({ version: 99 }), null)
	assert.equal(C.migrate(null), null)
	assert.equal(C.migrate(undefined), null)
	assert.equal(C.migrate('nope'), null)
	assert.equal(C.migrate({}), null, 'a save with no version is not a save')
	assert.equal(C.migrate({ version: 'two' }), null)
})

test('sanitize migrates first, then clamps everything (§22)', () => {
	const d = C.sanitize(v1())
	assert.equal(d.version, 3)
	assert.equal(d.coins, 1450)
	assert.equal(d.selected, 'akim')
	assert.equal(d.upgrades.kivilcim, 3)
	assert.equal(d.settings.shake, 1)
	/* Hostile or corrupt values fall back to the defaults rather than throwing. */
	const bad = C.sanitize(
		v1({
			coins: -50,
			paint: 99,
			owned: ['kivilcim', 'ferrari'],
			selected: 'ferrari',
			upgrades: { kivilcim: 12 },
			badges: ['badge-0', 'not-a-badge'],
			settings: { reducedVfx: 'yes', shake: 42, haptics: 0 },
		}),
	)
	assert.equal(bad.coins, 0)
	assert.equal(bad.paint, 3)
	assert.deepEqual(bad.owned, ['kivilcim'])
	assert.equal(bad.selected, 'kivilcim')
	assert.equal(bad.upgrades.kivilcim, 3)
	assert.deepEqual(bad.badges, ['badge-0'])
	assert.ok(bad.settings.shake >= 0 && bad.settings.shake <= 1, 'shake ' + bad.settings.shake)
	assert.equal(typeof bad.settings.reducedVfx, 'boolean')
	assert.equal(typeof bad.settings.haptics, 'boolean')
	assert.equal(C.sanitize(null).coins, 0)
	assert.equal(C.sanitize({ version: 999 }).version, 3)
})

test('Loading a v1 save upgrades it on disk and records where it came from', () => {
	const store = new Storage({ [SAVE_KEY]: JSON.stringify(v1()) }),
		p = new C.Progress(store)
	assert.equal(p.loadError, false)
	assert.equal(p.recovered, false)
	assert.equal(p.migratedFrom, 1)
	assert.equal(p.data.coins, 1450)
	assert.equal(p.data.version, 3)
	/* The upgraded payload has been written back, so the next boot is a plain current-version load. */
	assert.equal(store.read(SAVE_KEY).version, 3)
	const again = new C.Progress(store)
	assert.equal(again.migratedFrom, 0)
	assert.equal(again.data.coins, 1450)
})

test('A corrupt save is recovered from the backup, never silently wiped (§22)', () => {
	const store = new Storage({
		[SAVE_KEY]: '{not json at all',
		[BACKUP_KEY]: JSON.stringify(v1({ coins: 777 })),
	})
	const p = new C.Progress(store)
	assert.equal(p.loadError, true)
	assert.equal(p.recovered, true, 'the backup was not used')
	assert.equal(p.data.coins, 777, 'recovered coins ' + p.data.coins)
	assert.equal(p.data.version, 3)
})

test('A corrupt save with no usable backup falls back to a clean start', () => {
	const p = new C.Progress(new Storage({ [SAVE_KEY]: '###', [BACKUP_KEY]: 'also broken' }))
	assert.equal(p.loadError, true)
	assert.equal(p.recovered, false)
	assert.equal(p.data.coins, 0)
	assert.deepEqual(p.data.owned, ['kivilcim'])
	assert.equal(p.data.version, 3)
})

test('A save from a newer build is treated as unreadable, not as garbage data', () => {
	const future = JSON.stringify({ version: C.SAVE_VERSION + 1, coins: 99999 }),
		store = new Storage({ [SAVE_KEY]: future }),
		p = new C.Progress(store)
	assert.equal(p.loadError, true)
	assert.equal(p.data.coins, 0, 'a future save must not be reinterpreted as v2')
})

test('Saving keeps the previous payload as a backup (§22 backup -> validate -> recover)', () => {
	const store = new Storage(),
		p = new C.Progress(store)
	p.data.coins = 100
	assert.equal(p.save(), true)
	assert.equal(store.read(SAVE_KEY).coins, 100)
	p.data.coins = 250
	p.save()
	assert.equal(store.read(SAVE_KEY).coins, 250)
	assert.equal(store.read(BACKUP_KEY).coins, 100, 'the previous save was not backed up')
	/* An identical save must not churn the backup away. */
	p.save()
	assert.equal(store.read(BACKUP_KEY).coins, 100)
})

test('Progress still works with no storage at all', () => {
	const p = new C.Progress(null)
	assert.equal(p.persisted, false)
	assert.equal(p.loadError, false)
	assert.equal(p.data.version, 3)
	assert.equal(p.save(), false)
	assert.equal(p.persisted, false)
	/* An in-memory session must still be playable. */
	p.data.coins = 500
	assert.equal(p.data.coins, 500)
})

test('Round-tripping an exported save preserves it exactly', () => {
	const store = new Storage(),
		p = new C.Progress(store)
	p.data.coins = 3200
	p.data.settings.shake = 0.5
	p.data.settings.reducedVfx = true
	p.save()
	const exported = JSON.parse(JSON.stringify(p.data)),
		imported = C.sanitize(exported)
	assert.equal(imported.coins, 3200)
	assert.equal(imported.settings.shake, 0.5)
	assert.equal(imported.settings.reducedVfx, true)
	assert.equal(imported.version, C.SAVE_VERSION)
})

fs.mkdirSync('qa', { recursive: true })
fs.writeFileSync(
	'qa/save-results.json',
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

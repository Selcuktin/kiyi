/* KIYI PHASE 0 — central feedback bus, shake sampler and presentation profiles. MIT.
   Owner: FEEDBACK (new module, §4/§5). core.js owns physics + damage; this file owns §7.5–§7.9 presentation.
   Integration note: nothing here reads or writes vehicle state. It only maps a collision event
   (produced by core.js `contact()`) onto camera / audio / haptic / screen / VFX intents. */
(function (root) {
	'use strict'
	const C = root.KiyiCore || (typeof require !== 'undefined' ? require('./core.js') : null)
	const clamp = C.clamp

	/* §7.5 event names, indexed by core.js severity (1..4). */
	const EVENTS = [null, 'COLLISION_LIGHT', 'COLLISION_MEDIUM', 'COLLISION_HEAVY', 'COLLISION_TOTAL']
	/* §7.6 camera shake profiles. Values are the directive's starting tuning values. */
	const SHAKE = [
		null,
		{ intensity: 0.08, duration: 0.08, frequency: 26, falloff: 1.6 },
		{ intensity: 0.18, duration: 0.2, frequency: 20, falloff: 1.7 },
		{ intensity: 0.35, duration: 0.45, frequency: 15, falloff: 1.9 },
		{ intensity: 0.55, duration: 0.7, frequency: 11, falloff: 2.1 },
	]
	/* §7.7 screen feedback. `block` is the peak opacity; never allowed to fully hide the road. */
	const SCREEN = [
		null,
		{ mode: 'none', duration: 0, block: 0 },
		{ mode: 'outline', duration: 0.3, block: 0.22 },
		{ mode: 'flash', duration: 0.55, block: 0.42 },
		{ mode: 'overlay', duration: 0.9, block: 0.55 },
	]
	/* §7.9 gamepad + mobile haptic profiles. */
	const HAPTIC = [
		null,
		{ strong: 0.15, weak: 0.35, duration: 90 },
		{ strong: 0.4, weak: 0.55, duration: 170 },
		{ strong: 0.75, weak: 0.8, duration: 320 },
		{ strong: 1, weak: 1, duration: 520 },
	]
	/* §7.8 collision audio categories. */
	const AUDIO_CATEGORIES = ['METAL_LIGHT', 'METAL_HEAVY', 'GLASS', 'TIRE', 'BODY', 'SCRAPE']
	const AUDIO_LAYERS = [
		[],
		['METAL_LIGHT'],
		['METAL_LIGHT', 'GLASS'],
		['METAL_HEAVY', 'GLASS', 'BODY'],
		['METAL_HEAVY', 'BODY', 'GLASS'],
	]
	/* §8.10 damage VFX tiers. Particle counts are budgeted against the pool, not unbounded. */
	const VFX = [
		null,
		{ sparks: 7, smoke: 0 },
		{ sparks: 16, smoke: 4 },
		{ sparks: 30, smoke: 12 },
		{ sparks: 44, smoke: 22 },
	]
	/* §14.10 impact annotations. Short, readable, never stacked. */
	const ANNOTATION = [null, '', 'SMASH', 'BIG HIT', 'TOTALLED']

	const profileFor = (severity) => ({
		event: EVENTS[severity],
		shake: SHAKE[severity],
		screen: SCREEN[severity],
		haptic: HAPTIC[severity],
		audio: AUDIO_LAYERS[severity],
		vfx: VFX[severity],
		annotation: ANNOTATION[severity],
	})

	/* Minimal synchronous event bus. Handlers are called in registration order and are
	   individually guarded, so one broken listener cannot take the frame loop down. */
	class Bus {
		constructor(limit = 48) {
			this.handlers = new Map()
			this.log = []
			this.limit = limit
			this.errors = 0
		}
		on(type, fn) {
			if (!this.handlers.has(type)) this.handlers.set(type, [])
			this.handlers.get(type).push(fn)
			return () => this.off(type, fn)
		}
		off(type, fn) {
			const list = this.handlers.get(type)
			if (!list) return false
			const i = list.indexOf(fn)
			if (i < 0) return false
			list.splice(i, 1)
			return true
		}
		emit(type, payload) {
			this.log.push({ type, payload })
			if (this.log.length > this.limit) this.log.shift()
			let delivered = 0
			for (const list of [this.handlers.get(type), this.handlers.get('*')]) {
				if (!list) continue
				for (const fn of list.slice()) {
					try {
						fn(payload, type)
						delivered++
					} catch {
						this.errors++
					}
				}
			}
			return delivered
		}
		/* Turns a core.js collision event into a fully resolved feedback payload. */
		collision(event) {
			if (!event || !event.severity) return null
			const payload = { ...event, profile: profileFor(event.severity) }
			this.emit(payload.profile.event, payload)
			this.emit('COLLISION', payload)
			return payload
		}
		drain(state) {
			const out = []
			if (!state || !state.contacts) return out
			for (const c of state.contacts) {
				const p = this.collision(c)
				if (p) out.push(p)
			}
			return out
		}
	}

	/* §7.6 deterministic decaying shake. No RNG: identical inputs give identical output,
	   which is what makes the camera testable and keeps replays reproducible. */
	class Shake {
		constructor() {
			this.t = 0
			this.profile = null
			this.scale = 1
			this.x = 0
			this.y = 0
		}
		trigger(profile, scale = 1) {
			if (!profile || scale <= 0) return false
			/* A stronger hit always wins; a weaker one never truncates a bigger shake. */
			const live = this.profile && this.t < this.profile.duration
			if (live && this.profile.intensity * this.scale >= profile.intensity * scale) return false
			this.profile = profile
			this.scale = scale
			this.t = 0
			return true
		}
		get active() {
			return !!this.profile && this.t < this.profile.duration
		}
		update(dt) {
			if (!this.profile) {
				this.x = this.y = 0
				return this
			}
			this.t += clamp(dt, 0, 0.1)
			if (this.t >= this.profile.duration) {
				this.profile = null
				this.x = this.y = 0
				return this
			}
			const p = this.profile,
				k = Math.pow(1 - this.t / p.duration, p.falloff),
				w = this.t * p.frequency * Math.PI * 2
			this.x = Math.sin(w) * p.intensity * k * this.scale
			this.y = Math.sin(w * 1.37 + 1.1) * p.intensity * k * this.scale * 0.7
			return this
		}
		reset() {
			this.profile = null
			this.t = 0
			this.x = this.y = 0
		}
	}

	/* §7.8 Physical Multi-Cylinder Combustion Engine & Blur Combat Sound Synthesizer.
	   Combustion pressure pulse, crank-angle bank geometry, cycle-to-cycle COV variance, and open-pipe
	   radiation knee acoustic model adapted from MIT-licensed YigitSalihEmecen/Engine_Sim.
	   Safe for headless Node.js testing and strict offline CSP (zero blob workers, zero external assets). */
	const ENGINE_PROFILES = [
		{
			/* 0: Phoenix 455 '71 — Cross-Plane American V8 (uneven 90/270 bank spacing -> deep V8 lope!) */
			name: 'CROSS_PLANE_V8',
			refRpm: 2400,
			bankL: [0, 180, 270, 630],
			bankR: [90, 360, 450, 540],
			attack: 30,
			decay: 9.2,
			hardness: 0.72,
			jitter: 2.3,
			kneeHz: 255,
			formant1: 112,
			formant2: 285,
			drive: 2.1,
			gainBoost: 1.05,
		},
		{
			/* 1: Ford GT Heritage — 120° Twin-Turbo EcoBoost V6 (snappy balanced dual-bank snarl) */
			name: 'TWIN_TURBO_V6',
			refRpm: 2400,
			bankL: [0, 240, 480],
			bankR: [120, 360, 600],
			attack: 44,
			decay: 11.8,
			hardness: 0.84,
			jitter: 1.4,
			kneeHz: 325,
			formant1: 138,
			formant2: 345,
			drive: 2.3,
			gainBoost: 1.0,
		},
		{
			/* 2: Audi e-tron VGT — Flat-Plane V10 + Electric Drive Hybrid (tight exotic shriek + turbine) */
			name: 'FLAT_PLANE_V10_EV',
			refRpm: 2400,
			bankL: [0, 144, 288, 432, 576],
			bankR: [72, 216, 360, 504, 648],
			attack: 56,
			decay: 14.2,
			hardness: 0.78,
			jitter: 0.9,
			kneeHz: 410,
			formant1: 165,
			formant2: 430,
			drive: 1.75,
			gainBoost: 0.92,
		},
	]

	function buildCombustionSamples(sampleRate, shape = 0, load = 0.5) {
		const prof = ENGINE_PROFILES[clamp(shape | 0, 0, ENGINE_PROFILES.length - 1)]
		const sr = Math.max(11025, sampleRate || 44100)
		const cycles = 16
		const f0 = prof.refRpm / 120 /* 4-stroke cycle frequency (720°): 2400 RPM -> 20 Hz */
		const samplesPerCycle = Math.round(sr / f0)
		const totalLen = samplesPerCycle * cycles
		const rawL = new Float32Array(totalLen)
		const rawR = new Float32Array(totalLen)
		const h = clamp(load, 0.05, 1.0)
		const aBase = prof.attack * (0.42 + 1.18 * prof.hardness * h)
		const bBase = prof.decay * (1.18 - 0.22 * prof.hardness * h)
		const pulseLen = Math.min(samplesPerCycle, Math.ceil(samplesPerCycle * 0.58))

		let seed = (0x51a7b3 ^ ((shape + 1) * 7919) ^ Math.round(h * 997)) >>> 0
		const rand = () => {
			seed = (seed * 1664525 + 1013904223) >>> 0
			return seed / 2147483648 - 1
		}

		const banks = [
			{ angles: prof.bankL, main: rawL, bleed: rawR },
			{ angles: prof.bankR, main: rawR, bleed: rawL },
		]
		for (let bi = 0; bi < 2; bi++) {
			const bank = banks[bi]
			const cylCount = bank.angles.length
			const ampTrim = new Float32Array(cylCount)
			const angTrim = new Float32Array(cylCount)
			const decTrim = new Float32Array(cylCount)
			for (let k = 0; k < cylCount; k++) {
				ampTrim[k] = 1.0 + rand() * 0.08
				angTrim[k] = rand() * prof.jitter
				decTrim[k] = 1.0 + rand() * 0.06
			}
			for (let cyc = 0; cyc < cycles; cyc++) {
				const baseIdx = cyc * samplesPerCycle
				for (let k = 0; k < cylCount; k++) {
					const cov = 1.0 + rand() * (0.045 + 0.03 * (1 - h))
					const wobbleDeg = angTrim[k] + rand() * (prof.jitter * 0.45)
					const deg = ((bank.angles[k] + wobbleDeg) % 720 + 720) % 720
					const start = (baseIdx + Math.round((deg / 720) * samplesPerCycle)) % totalLen
					const amp = ampTrim[k] * cov
					const a = aBase
					const b = bBase * decTrim[k]
					for (let j = 0; j < pulseLen; j++) {
						const d = j / samplesPerCycle
						const p = amp * (1 - Math.exp(-a * d)) * Math.exp(-b * d)
						const idx = (start + j) % totalLen
						bank.main[idx] += p
						bank.bleed[idx] += p * 0.24
					}
				}
			}
		}

		/* Open-pipe tailpipe radiation: discrete pressure gradient (automatically strips DC!) + 1-pole radiation knee */
		const outL = new Float32Array(totalLen)
		const outR = new Float32Array(totalLen)
		const kneeHz = prof.kneeHz * (0.58 + 1.38 * h)
		const alpha = clamp((2 * Math.PI * kneeHz) / (sr + 2 * Math.PI * kneeHz), 0.01, 0.92)
		let yL = 0, yR = 0
		/* Pre-warm 1-pole filter across last 256 samples for 100% click-free seamless loop wrap! */
		for (let i = totalLen - 256; i < totalLen; i++) {
			const nxt = (i + 1) % totalLen
			yL += alpha * ((rawL[nxt] - rawL[i]) - yL)
			yR += alpha * ((rawR[nxt] - rawR[i]) - yR)
		}
		let sumSq = 0
		for (let i = 0; i < totalLen; i++) {
			const nxt = (i + 1) % totalLen
			yL += alpha * ((rawL[nxt] - rawL[i]) - yL)
			yR += alpha * ((rawR[nxt] - rawR[i]) - yR)
			outL[i] = yL
			outR[i] = yR
			sumSq += yL * yL + yR * yR
		}
		const rms = Math.sqrt(sumSq / (2 * totalLen)) || 1
		const targetRms = 0.28 * prof.gainBoost
		const norm = targetRms / rms
		for (let i = 0; i < totalLen; i++) {
			outL[i] = clamp(outL[i] * norm, -0.98, 0.98)
			outR[i] = clamp(outR[i] * norm, -0.98, 0.98)
		}
		return { left: outL, right: outR, length: totalLen, sampleRate: sr, refRpm: prof.refRpm }
	}

	class AudioSynthesizer {
		constructor(options = {}) {
			this.isWebAudioSupported = typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext)
			this.audioCtx = null
			this.masterGain = null
			this.compressor = null
			this.reverbNode = null
			this.reverbSend = null
			this.noiseBuf = null
			this.engineBufCache = new Map()
			this.activeShape = -1
			this.engineGain = null
			this.engSoftSrc = null
			this.engHardSrc = null
			this.engSoftGain = null
			this.engHardGain = null
			this.engSubOsc = null
			this.engSubGain = null
			this.engineShaper = null
			this.engineFilter = null
			this.enginePeak = null
			this.enginePeak2 = null
			this.turboOsc = null
			this.turboGain = null
			this.tireNoise = null
			this.tireGain = null
			this.tireFilter = null
			this.tireFilterHi = null
			this.nitroNoise = null
			this.nitroFilter = null
			this.nitroGain = null
			this.initialized = false
			this.muted = !!options.muted
			this.volume = options.volume !== undefined ? options.volume : 0.74

			// Dynamic runtime state
			this.rpm = 900
			this.smoothRpm = 900
			this.boost = 0
			this.prevThrottle = 0
			this.prevGear = 1
			this.shiftCutTimer = 0
			this.squealLevel = 0
			this.blowOffTimer = 0
			this.backfireTimer = 0
			this.idlePhase = 0
		}

		buildCombustionSamples(sampleRate, shape = 0, load = 0.5) {
			return buildCombustionSamples(sampleRate, shape, load)
		}

		// §7.8.1 Pure deterministic mathematical models
		calcEngineRPM(speedKmh, throttle = 0, gear = 1, maxSpeed = 240) {
			const minRpm = 900
			const maxRpm = 8500
			const gearRatios = [3.8, 2.2, 1.4, 1.0, 0.78]
			const g = Math.max(1, Math.min(5, Math.floor(gear)))
			const ratio = gearRatios[g - 1] || 1.0
			const speedRatio = Math.max(0, speedKmh) / maxSpeed
			let targetRpm = minRpm + (speedRatio * 4.8 * ratio * (maxRpm - minRpm)) / 3.8
			if (throttle > 0) {
				targetRpm += throttle * 1100
			}
			return Math.min(maxRpm, Math.max(minRpm, targetRpm))
		}

		calcEnginePitch(rpm) {
			// Fundamental frequency: 900 RPM = 45 Hz (rumble), 8500 RPM = 425 Hz
			return 45 + (rpm - 900) * (380 / (8500 - 900))
		}

		calcTurboSpool(dt, throttle, rpm, currentBoost = 0) {
			let targetBoost = 0
			if (throttle > 0.35 && rpm > 2600) {
				const rpmFactor = Math.min(1.0, (rpm - 2600) / 4200)
				targetBoost = throttle * rpmFactor
			}
			const spoolRate = targetBoost > currentBoost ? 2.4 : 4.2
			const step = clamp(dt, 0.001, 0.1) * spoolRate
			const nextBoost = currentBoost + (targetBoost - currentBoost) * Math.min(1.0, step)
			return Math.max(0, Math.min(1.0, nextBoost))
		}

		checkBlowOff(prevThrottle, currentThrottle, currentBoost) {
			if (prevThrottle > 0.55 && currentThrottle < 0.25 && currentBoost > 0.25) {
				return { triggered: true, intensity: currentBoost }
			}
			return { triggered: false, intensity: 0 }
		}

		calcTireSqueal(slipAngle, speedKmh) {
			if (speedKmh < 10) return 0
			const absSlip = Math.abs(slipAngle)
			if (absSlip < 0.14) return 0
			const slipFactor = Math.min(1.0, (absSlip - 0.14) * 3.8)
			const speedFactor = Math.min(1.0, speedKmh / 35)
			return slipFactor * speedFactor
		}

		checkBackfire(prevThrottle, currentThrottle, rpm) {
			if (rpm > 5200 && prevThrottle > 0.65 && currentThrottle < 0.18) {
				const count = Math.min(3, Math.floor(1 + ((rpm - 5200) / 1600) * 2))
				return { triggered: true, count }
			}
			return { triggered: false, count: 0 }
		}

		getCollisionAudioLayers(severity) {
			return AUDIO_LAYERS[severity] || []
		}

		// §7.8.2 Web Audio graph initialization (Engine_Sim Physical Combustion + Street Reverb + Compressor)
		_buildDriveCurve(amount = 2.0) {
			const n = 256
			const curve = new Float32Array(n)
			for (let i = 0; i < n; i++) {
				const x = (i * 2) / n - 1
				/* Asymmetric warm exhaust tube saturation (even + odd harmonics, zero harsh fizz!) */
				const asym = x * amount + 0.14 * x * x
				curve[i] = Math.tanh(asym) / Math.tanh(amount + 0.14)
			}
			return curve
		}

		_getEngineBuffers(ctx, shape = 0) {
			const key = clamp(shape | 0, 0, ENGINE_PROFILES.length - 1)
			if (this.engineBufCache.has(key)) return this.engineBufCache.get(key)
			const softData = buildCombustionSamples(ctx.sampleRate, key, 0.14)
			const hardData = buildCombustionSamples(ctx.sampleRate, key, 0.96)
			const makeStereoBuf = (d) => {
				const b = ctx.createBuffer(2, d.length, d.sampleRate)
				b.getChannelData(0).set(d.left)
				b.getChannelData(1).set(d.right)
				return b
			}
			const pair = { soft: makeStereoBuf(softData), hard: makeStereoBuf(hardData), refRpm: softData.refRpm }
			this.engineBufCache.set(key, pair)
			return pair
		}

		_ensureStreetImpulse(ctx) {
			/* Lightweight 0.28s stereo midnight-city early-reflection slapback impulse */
			const len = Math.max(2048, Math.floor(ctx.sampleRate * 0.28))
			const buf = ctx.createBuffer(2, len, ctx.sampleRate)
			const chL = buf.getChannelData(0), chR = buf.getChannelData(1)
			const taps = [
				[0.013, 0.62, 0.34],
				[0.027, 0.28, 0.56],
				[0.044, 0.44, 0.26],
				[0.073, 0.24, 0.38],
				[0.112, 0.22, 0.19],
				[0.165, 0.12, 0.15],
			]
			for (let t = 0; t < taps.length; t++) {
				const idx = Math.min(len - 1, Math.floor(taps[t][0] * ctx.sampleRate))
				chL[idx] += taps[t][1]
				chR[idx] += taps[t][2]
			}
			let seed = 44219, lpL = 0, lpR = 0
			for (let i = 0; i < len; i++) {
				seed = (seed * 1664525 + 1013904223) >>> 0
				const n1 = seed / 2147483648 - 1
				seed = (seed * 1664525 + 1013904223) >>> 0
				const n2 = seed / 2147483648 - 1
				const env = Math.exp((-i / len) * 6.5) * 0.12
				lpL += 0.18 * (n1 * env - lpL)
				lpR += 0.18 * (n2 * env - lpR)
				chL[i] = clamp(chL[i] + lpL, -1, 1)
				chR[i] = clamp(chR[i] + lpR, -1, 1)
			}
			return buf
		}

		_attachEngineShape(shape = 0) {
			if (!this.audioCtx || !this.engSoftGain || !this.engHardGain) return
			const key = clamp(shape | 0, 0, ENGINE_PROFILES.length - 1)
			if (this.activeShape === key && this.engSoftSrc && this.engHardSrc) return
			const ctx = this.audioCtx
			const now = ctx.currentTime
			try { if (this.engSoftSrc) { this.engSoftSrc.stop(); this.engSoftSrc.disconnect() } } catch {}
			try { if (this.engHardSrc) { this.engHardSrc.stop(); this.engHardSrc.disconnect() } } catch {}
			const bufs = this._getEngineBuffers(ctx, key)
			const prof = ENGINE_PROFILES[key]

			this.engSoftSrc = ctx.createBufferSource()
			this.engSoftSrc.buffer = bufs.soft
			this.engSoftSrc.loop = true
			this.engSoftSrc.playbackRate.setValueAtTime(clamp(this.smoothRpm / bufs.refRpm, 0.34, 3.85), now)
			this.engSoftSrc.connect(this.engSoftGain)
			this.engSoftSrc.start(now)

			this.engHardSrc = ctx.createBufferSource()
			this.engHardSrc.buffer = bufs.hard
			this.engHardSrc.loop = true
			this.engHardSrc.playbackRate.setValueAtTime(clamp(this.smoothRpm / bufs.refRpm, 0.34, 3.85), now)
			this.engHardSrc.connect(this.engHardGain)
			this.engHardSrc.start(now)

			if (this.enginePeak) this.enginePeak.frequency.setTargetAtTime(prof.formant1, now, 0.05)
			if (this.enginePeak2) this.enginePeak2.frequency.setTargetAtTime(prof.formant2, now, 0.05)
			if (this.engineShaper) this.engineShaper.curve = this._buildDriveCurve(prof.drive)
			this.activeShape = key
		}

		_ensureNoiseBuffer(ctx) {
			if (this.noiseBuf) return this.noiseBuf
			const len = Math.max(4096, Math.floor(ctx.sampleRate * 1.4))
			const buf = ctx.createBuffer(1, len, ctx.sampleRate)
			const ch = buf.getChannelData(0)
			// Deterministic pink-ish warm noise (far smoother than harsh raw white noise on phone speakers)
			let seed = 918273, b0 = 0, b1 = 0, b2 = 0
			for (let i = 0; i < len; i++) {
				seed = (seed * 1664525 + 1013904223) >>> 0
				const w = seed / 2147483648 - 1
				b0 = 0.997 * b0 + w * 0.029
				b1 = 0.985 * b1 + w * 0.032
				b2 = 0.950 * b2 + w * 0.048
				ch[i] = clamp((b0 + b1 + b2 + w * 0.22) * 1.4, -1, 1)
			}
			this.noiseBuf = buf
			return buf
		}

		initContext(externalCtx = null) {
			if (externalCtx && !this.audioCtx) {
				this.audioCtx = externalCtx
			}
			if (this.initialized) return
			if (!this.audioCtx && !this.isWebAudioSupported) return
			try {
				if (!this.audioCtx) {
					const AudioCtx = window.AudioContext || window.webkitAudioContext
					this.audioCtx = new AudioCtx()
				}
				const ctx = this.audioCtx
				const now = ctx.currentTime

				// Master Gain -> DynamicsCompressor (eliminates speaker clipping & balances loud events!)
				if (!this.masterGain) {
					this.masterGain = ctx.createGain()
					this.masterGain.gain.setValueAtTime(this.muted ? 0 : this.volume, now)
					if (typeof ctx.createDynamicsCompressor === 'function') {
						this.compressor = ctx.createDynamicsCompressor()
						this.compressor.threshold.setValueAtTime(-14, now)
						this.compressor.knee.setValueAtTime(18, now)
						this.compressor.ratio.setValueAtTime(6, now)
						this.compressor.attack.setValueAtTime(0.004, now)
						this.compressor.release.setValueAtTime(0.14, now)
						this.masterGain.connect(this.compressor)
						this.compressor.connect(ctx.destination)
					} else {
						this.masterGain.connect(ctx.destination)
					}
				}

				const noiseBuf = this._ensureNoiseBuffer(ctx)

				// 1. Engine_Sim Physical Multi-Cylinder Stereo Combustion Core + Exhaust Formants + Street Reverb
				this.engineGain = ctx.createGain()
				this.engineGain.gain.setValueAtTime(0.0001, now)

				this.engSoftGain = ctx.createGain()
				this.engSoftGain.gain.setValueAtTime(0.75, now)
				this.engHardGain = ctx.createGain()
				this.engHardGain.gain.setValueAtTime(0.25, now)

				this.engineFilter = ctx.createBiquadFilter()
				this.engineFilter.type = 'lowpass'
				this.engineFilter.frequency.setValueAtTime(420, now)
				this.engineFilter.Q.setValueAtTime(1.15, now)

				this.enginePeak = ctx.createBiquadFilter()
				this.enginePeak.type = 'peaking'
				this.enginePeak.frequency.setValueAtTime(112, now)
				this.enginePeak.Q.setValueAtTime(1.5, now)
				this.enginePeak.gain.setValueAtTime(5.2, now)

				this.enginePeak2 = ctx.createBiquadFilter()
				this.enginePeak2.type = 'peaking'
				this.enginePeak2.frequency.setValueAtTime(285, now)
				this.enginePeak2.Q.setValueAtTime(1.8, now)
				this.enginePeak2.gain.setValueAtTime(3.6, now)

				this.engineShaper = typeof ctx.createWaveShaper === 'function' ? ctx.createWaveShaper() : null
				if (this.engineShaper) {
					this.engineShaper.curve = this._buildDriveCurve(2.1)
					this.engineShaper.oversample = '2x'
				}

				/* Deep chest-resonance cylinder sub-sine (reinforces phone speaker bass below 110 Hz!) */
				this.engSubOsc = ctx.createOscillator()
				this.engSubOsc.type = 'sine'
				this.engSubOsc.frequency.setValueAtTime(42, now)
				this.engSubGain = ctx.createGain()
				this.engSubGain.gain.setValueAtTime(0.18, now)
				this.engSubOsc.connect(this.engSubGain)
				this.engSubOsc.start(now)

				const enginePre = this.engineShaper || this.enginePeak
				this.engSoftGain.connect(enginePre)
				this.engHardGain.connect(enginePre)
				this.engSubGain.connect(this.engineFilter)
				if (this.engineShaper) {
					this.engineShaper.connect(this.enginePeak)
				}
				this.enginePeak.connect(this.enginePeak2)
				this.enginePeak2.connect(this.engineFilter)
				this.engineFilter.connect(this.engineGain)
				this.engineGain.connect(this.masterGain)

				/* Subtle midnight skyscraper & tunnel stereo slapback reverb (14% wet) */
				if (typeof ctx.createConvolver === 'function') {
					try {
						this.reverbNode = ctx.createConvolver()
						this.reverbNode.buffer = this._ensureStreetImpulse(ctx)
						this.reverbSend = ctx.createGain()
						this.reverbSend.gain.setValueAtTime(0.14, now)
						this.engineGain.connect(this.reverbSend)
						this.reverbSend.connect(this.reverbNode)
						this.reverbNode.connect(this.masterGain)
					} catch {}
				}

				this._attachEngineShape(0)

				// 2. Turbocharger Spool Turbine (high harmonic whine when spooling under load)
				this.turboGain = ctx.createGain()
				this.turboGain.gain.setValueAtTime(0, now)
				this.turboOsc = ctx.createOscillator()
				this.turboOsc.type = 'sine'
				this.turboOsc.frequency.setValueAtTime(1100, now)
				this.turboOsc.connect(this.turboGain)
				this.turboGain.connect(this.masterGain)
				this.turboOsc.start()

				// 3. Real Asphalt Tire Screech (dual-band resonant filtered noise tied to slip angle!)
				this.tireGain = ctx.createGain()
				this.tireGain.gain.setValueAtTime(0, now)
				this.tireFilter = ctx.createBiquadFilter()
				this.tireFilter.type = 'bandpass'
				this.tireFilter.frequency.setValueAtTime(1180, now)
				this.tireFilter.Q.setValueAtTime(5.2, now)
				this.tireFilterHi = ctx.createBiquadFilter()
				this.tireFilterHi.type = 'bandpass'
				this.tireFilterHi.frequency.setValueAtTime(2280, now)
				this.tireFilterHi.Q.setValueAtTime(6.0, now)
				this.tireNoise = ctx.createBufferSource()
				this.tireNoise.buffer = noiseBuf
				this.tireNoise.loop = true
				this.tireNoise.connect(this.tireFilter)
				this.tireNoise.connect(this.tireFilterHi)
				this.tireFilter.connect(this.tireGain)
				this.tireFilterHi.connect(this.tireGain)
				this.tireGain.connect(this.masterGain)
				this.tireNoise.start()

				// 4. Volumetric Nitro Afterburner Jet Whoosh
				this.nitroGain = ctx.createGain()
				this.nitroGain.gain.setValueAtTime(0, now)
				this.nitroFilter = ctx.createBiquadFilter()
				this.nitroFilter.type = 'bandpass'
				this.nitroFilter.frequency.setValueAtTime(580, now)
				this.nitroFilter.Q.setValueAtTime(1.6, now)
				this.nitroNoise = ctx.createBufferSource()
				this.nitroNoise.buffer = noiseBuf
				this.nitroNoise.loop = true
				this.nitroNoise.connect(this.nitroFilter)
				this.nitroFilter.connect(this.nitroGain)
				this.nitroGain.connect(this.masterGain)
				this.nitroNoise.start()

				this.initialized = true
			} catch (e) {
				console.warn('AudioContext init deferral:', e.message)
			}
		}

		setAudioContext(ctx) {
			if (!ctx || this.audioCtx === ctx) return
			this.audioCtx = ctx
			try {
				if (!this.masterGain) {
					this.masterGain = ctx.createGain()
					this.masterGain.gain.setValueAtTime(this.muted ? 0 : this.volume, ctx.currentTime)
					this.masterGain.connect(ctx.destination)
				}
			} catch {}
			if (typeof uiAudio !== 'undefined' && uiAudio && !uiAudio.synthesizer) {
				uiAudio.synthesizer = this
			}
		}

		_getContext() {
			if (this.audioCtx && this.audioCtx.state !== 'closed') return this.audioCtx
			if (!this.initialized && this.isWebAudioSupported) {
				this.initContext()
			}
			return (this.audioCtx && this.audioCtx.state !== 'closed') ? this.audioCtx : null
		}

		_getDestination() {
			return this.masterGain || (this.audioCtx ? this.audioCtx.destination : null)
		}

		// §7.8.3 Real-time audio loop
		update(dt, vehicleState) {
			if (!vehicleState) return
			const safeDt = clamp(dt || 0.016, 0.001, 0.1)
			const rawSpeed = Math.abs(vehicleState.speed !== undefined ? vehicleState.speed : Math.hypot(vehicleState.vx || 0, vehicleState.vz || 0))
			const speedKmh = rawSpeed * 3.6
			const throttle = clamp(vehicleState.throttle !== undefined ? vehicleState.throttle : (vehicleState.thrust ? 1 : 0), 0, 1)
			const gear = vehicleState.gear || Math.min(5, Math.max(1, 1 + Math.floor(speedKmh / 42)))
			const slip = vehicleState.slip !== undefined ? vehicleState.slip : (vehicleState.driftFactor || 0)
			const shape = vehicleState.shape || 0
			const isNitro = !!vehicleState.boost
			const grounded = vehicleState.grounded !== false
			const active = vehicleState.active !== false

			// Gear-shift transient detection (realistic upshift rev-cut + sporty exhaust pop!)
			if (active && gear > this.prevGear && throttle > 0.35 && speedKmh > 28) {
				this.shiftCutTimer = 0.095
				if (this.initialized && !this.muted) this.playGearShift(gear, shape)
			}
			this.prevGear = gear
			if (this.shiftCutTimer > 0) this.shiftCutTimer = Math.max(0, this.shiftCutTimer - safeDt)

			// Update mathematical state
			this.rpm = this.calcEngineRPM(speedKmh, throttle, gear)
			const rpmRate = this.rpm > this.smoothRpm ? 14 : 8
			this.smoothRpm += (this.rpm - this.smoothRpm) * Math.min(1, safeDt * rpmRate)
			this.boost = this.calcTurboSpool(safeDt, throttle, this.rpm, this.boost)
			this.squealLevel = grounded ? this.calcTireSqueal(slip, speedKmh) : 0
			this.idlePhase = (this.idlePhase + safeDt * 13.5) % 6.28318

			// Check event triggers
			const blowOff = this.checkBlowOff(this.prevThrottle, throttle, this.boost)
			if (active && blowOff.triggered) {
				this.playBlowOff(blowOff.intensity)
			}
			const backfire = this.checkBackfire(this.prevThrottle, throttle, this.rpm)
			if (active && backfire.triggered) {
				this.playBackfire(backfire.count)
			}
			this.prevThrottle = throttle

			// Automate Web Audio graph if active
			if (this.initialized && this.audioCtx && this.audioCtx.state === 'running') {
				const now = this.audioCtx.currentTime
				if (!active || this.muted) {
					this.engineGain.gain.setTargetAtTime(0.0001, now, 0.06)
					if (this.turboGain) this.turboGain.gain.setTargetAtTime(0, now, 0.06)
					if (this.tireGain) this.tireGain.gain.setTargetAtTime(0, now, 0.05)
					if (this.nitroGain) this.nitroGain.gain.setTargetAtTime(0, now, 0.06)
					return
				}

				const shapeKey = clamp(shape | 0, 0, ENGINE_PROFILES.length - 1)
				if (this.activeShape !== shapeKey) this._attachEngineShape(shapeKey)
				const prof = ENGINE_PROFILES[shapeKey]
				const rpmNorm = clamp((this.smoothRpm - 900) / (8500 - 900), 0, 1)
				const idleBurble = speedKmh < 8 ? (1 + Math.sin(this.idlePhase) * 0.032) : 1
				const rate = clamp((this.smoothRpm / prof.refRpm) * idleBurble * (isNitro ? 1.08 : 1.0), 0.34, 3.85)

				if (this.engSoftSrc) this.engSoftSrc.playbackRate.setTargetAtTime(rate, now, 0.025)
				if (this.engHardSrc) this.engHardSrc.playbackRate.setTargetAtTime(rate, now, 0.025)

				/* Smooth Soft-Load -> Hard-Load physical combustion crossfade driven by throttle & boost */
				const loadMix = clamp(throttle * 0.78 + rpmNorm * 0.24 + (isNitro ? 0.28 : 0), 0, 1)
				if (this.engSoftGain) this.engSoftGain.gain.setTargetAtTime(Math.cos(loadMix * 1.25), now, 0.04)
				if (this.engHardGain) this.engHardGain.gain.setTargetAtTime(0.22 + Math.sin(loadMix * 1.45) * 0.95, now, 0.04)

				if (this.engSubOsc && this.engSubGain) {
					const subHz = clamp((this.smoothRpm / 60) * (shapeKey === 0 ? 1.0 : shapeKey === 1 ? 1.25 : 1.5), 26, 138)
					this.engSubOsc.frequency.setTargetAtTime(subHz, now, 0.03)
					this.engSubGain.gain.setTargetAtTime((0.12 + throttle * 0.14) * (shapeKey === 0 ? 1.25 : 0.85), now, 0.04)
				}

				/* Dynamic exhaust collector lowpass & formant sweep (muscular growl, zero harsh buzz!) */
				const cutoff = Math.min(3400, (shapeKey === 2 ? 720 : 460) + rpmNorm * 1450 + throttle * 920 + (isNitro ? 540 : 0))
				this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.035)
				if (this.enginePeak) {
					this.enginePeak.frequency.setTargetAtTime(prof.formant1 + rpmNorm * 165, now, 0.04)
				}
				if (this.enginePeak2) {
					this.enginePeak2.frequency.setTargetAtTime(prof.formant2 + rpmNorm * 340, now, 0.04)
				}

				/* Brief torque cut during upshift for crisp sequential gearbox feel */
				const shiftDip = this.shiftCutTimer > 0 ? 0.30 : 1.0
				const loadVol = (0.14 + throttle * 0.16 + rpmNorm * 0.08 + (isNitro ? 0.06 : 0)) * shiftDip
				this.engineGain.gain.setTargetAtTime(loadVol, now, 0.032)

				/* Turbocharger / EV inverter turbine whine */
				const turboFreq = (shapeKey === 2 ? 560 + rpmNorm * 1750 : 980 + this.boost * 1850 + (isNitro ? 620 : 0))
				const turboVol = shapeKey === 2
					? (0.022 + rpmNorm * 0.048) * (0.42 + throttle * 0.58)
					: Math.pow(Math.max(this.boost, isNitro ? 0.88 : 0), 1.65) * (shapeKey === 1 ? 0.042 : 0.022)
				this.turboOsc.frequency.setTargetAtTime(turboFreq, now, 0.045)
				this.turboGain.gain.setTargetAtTime(turboVol, now, 0.04)

				// Real dual-band asphalt tire screech during drift / hard braking
				if (this.tireGain && this.tireFilter && this.tireFilterHi) {
					const sq = this.squealLevel
					const tireVol = sq > 0.02 ? clamp(sq * 0.16, 0, 0.18) : 0
					const baseSq = 980 + Math.min(520, speedKmh * 2.8) + sq * 260
					this.tireFilter.frequency.setTargetAtTime(baseSq, now, 0.04)
					this.tireFilterHi.frequency.setTargetAtTime(baseSq * 1.92, now, 0.04)
					this.tireGain.gain.setTargetAtTime(tireVol, now, 0.035)
				}

				// Nitro plasma afterburner jet whoosh
				if (this.nitroGain && this.nitroFilter) {
					this.nitroFilter.frequency.setTargetAtTime(isNitro ? (620 + rpmNorm * 680) : 420, now, 0.05)
					this.nitroGain.gain.setTargetAtTime(isNitro ? 0.19 : 0, now, 0.045)
				}
			}
		}

		// §7.8.4 Event Sound Synthesis (Impacts, Gear Shifts, Boost Pads, BOV, Backfires)
		playGearShift(gear = 2, shape = 0) {
			if (!this.initialized || !this.audioCtx || this.muted) return
			try {
				const ctx = this.audioCtx, now = ctx.currentTime
				const buf = this._ensureNoiseBuffer(ctx)
				const src = ctx.createBufferSource()
				src.buffer = buf
				const flt = ctx.createBiquadFilter()
				flt.type = 'bandpass'
				flt.frequency.setValueAtTime(shape === 2 ? 900 : 280 + gear * 45, now)
				flt.Q.setValueAtTime(2.2, now)
				const g = ctx.createGain()
				g.gain.setValueAtTime(0.085, now)
				g.gain.exponentialRampToValueAtTime(0.001, now + 0.065)
				src.connect(flt); flt.connect(g); g.connect(this.masterGain)
				src.start(now); src.stop(now + 0.07)
				src.onended = () => { try { src.disconnect(); flt.disconnect(); g.disconnect() } catch {} }
			} catch {}
		}

		playBoostPad() {
			const ctx = this._getContext()
			if (!ctx || this.muted) return
			try {
				if (ctx.state === 'suspended') ctx.resume().catch(() => {})
				const now = ctx.currentTime, dest = this._getDestination()
				if (!dest) return
				/* 3-Layer Blur Warp Speed Pad: (1) Deep chest sub-drop, (2) Jet whoosh sweep, (3) Neon rising fifth chord */
				const sub = ctx.createOscillator(), subG = ctx.createGain()
				sub.type = 'sine'
				sub.frequency.setValueAtTime(118, now)
				sub.frequency.exponentialRampToValueAtTime(34, now + 0.32)
				subG.gain.setValueAtTime(0.32, now)
				subG.gain.exponentialRampToValueAtTime(0.001, now + 0.36)
				sub.connect(subG); subG.connect(dest)
				sub.start(now); sub.stop(now + 0.38)
				sub.onended = () => { try { sub.disconnect(); subG.disconnect() } catch {} }

				const ns = ctx.createBufferSource()
				ns.buffer = this._ensureNoiseBuffer(ctx)
				const nf = ctx.createBiquadFilter(), ng = ctx.createGain()
				nf.type = 'bandpass'; nf.Q.setValueAtTime(2.0, now)
				nf.frequency.setValueAtTime(380, now); nf.frequency.exponentialRampToValueAtTime(2900, now + 0.36)
				ng.gain.setValueAtTime(0.001, now); ng.gain.linearRampToValueAtTime(0.24, now + 0.05)
				ng.gain.exponentialRampToValueAtTime(0.001, now + 0.44)
				ns.connect(nf); nf.connect(ng); ng.connect(dest)
				ns.start(now); ns.stop(now + 0.46)
				ns.onended = () => { try { ns.disconnect(); nf.disconnect(); ng.disconnect() } catch {} }

				const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), flt = ctx.createBiquadFilter(), g = ctx.createGain()
				o1.type = 'triangle'; o2.type = 'sine'
				o1.frequency.setValueAtTime(293.66, now); o1.frequency.exponentialRampToValueAtTime(587.33, now + 0.30)
				o2.frequency.setValueAtTime(440.0, now); o2.frequency.exponentialRampToValueAtTime(880.0, now + 0.30)
				flt.type = 'lowpass'; flt.frequency.setValueAtTime(900, now); flt.frequency.exponentialRampToValueAtTime(4200, now + 0.28)
				g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(0.20, now + 0.03)
				g.gain.exponentialRampToValueAtTime(0.001, now + 0.44)
				o1.connect(flt); o2.connect(flt); flt.connect(g); g.connect(dest)
				if (this.reverbSend) g.connect(this.reverbSend)
				o1.start(now); o2.start(now); o1.stop(now + 0.46); o2.stop(now + 0.46)
				o1.onended = () => { try { o1.disconnect(); o2.disconnect(); flt.disconnect(); g.disconnect() } catch {} }
			} catch {}
		}

		/* §7.8.4b Blur Arcade Combat SFX Suite */
		playPowerupPickup(type = 'shunt') {
			const ctx = this._getContext()
			if (!ctx || this.muted) return
			try {
				if (ctx.state === 'suspended') ctx.resume().catch(() => {})
				const now = ctx.currentTime, dest = this._getDestination()
				if (!dest) return
				const baseMap = { shunt: 587.3, barge: 493.9, shield: 659.3, nitro: 739.9, mine: 523.3, repair: 784.0 }
				const f0 = baseMap[type] || 620
				const freqs = [f0, f0 * 1.5]
				for (let i = 0; i < 2; i++) {
					const t0 = now + i * 0.065
					const o = ctx.createOscillator(), g = ctx.createGain()
					o.type = i === 0 ? 'triangle' : 'sine'
					o.frequency.setValueAtTime(freqs[i], t0)
					o.frequency.exponentialRampToValueAtTime(freqs[i] * 1.06, t0 + 0.14)
					g.gain.setValueAtTime(0.001, t0)
					g.gain.linearRampToValueAtTime(0.18, t0 + 0.012)
					g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18)
					o.connect(g); g.connect(dest)
					if (this.reverbSend) g.connect(this.reverbSend)
					o.start(t0); o.stop(t0 + 0.20)
					o.onended = () => { try { o.disconnect(); g.disconnect() } catch {} }
				}
			} catch {}
		}

		playShuntFire() {
			const ctx = this._getContext()
			if (!ctx || this.muted) return
			try {
				if (ctx.state === 'suspended') ctx.resume().catch(() => {})
				const now = ctx.currentTime, dest = this._getDestination()
				if (!dest) return
				/* Plasma lock chirp + rocket ignition whoosh */
				const o = ctx.createOscillator(), g = ctx.createGain()
				o.type = 'sawtooth'
				o.frequency.setValueAtTime(980, now)
				o.frequency.exponentialRampToValueAtTime(160, now + 0.26)
				const flt = ctx.createBiquadFilter()
				flt.type = 'lowpass'; flt.frequency.setValueAtTime(2800, now); flt.frequency.exponentialRampToValueAtTime(420, now + 0.26)
				g.gain.setValueAtTime(0.24, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.28)
				o.connect(flt); flt.connect(g); g.connect(dest)
				o.start(now); o.stop(now + 0.30)
				o.onended = () => { try { o.disconnect(); flt.disconnect(); g.disconnect() } catch {} }

				const ns = ctx.createBufferSource(); ns.buffer = this._ensureNoiseBuffer(ctx)
				const nf = ctx.createBiquadFilter(), ng = ctx.createGain()
				nf.type = 'bandpass'; nf.frequency.setValueAtTime(1600, now); nf.frequency.exponentialRampToValueAtTime(520, now + 0.34); nf.Q.setValueAtTime(1.6, now)
				ng.gain.setValueAtTime(0.20, now); ng.gain.exponentialRampToValueAtTime(0.001, now + 0.35)
				ns.connect(nf); nf.connect(ng); ng.connect(dest)
				ns.start(now); ns.stop(now + 0.37)
				ns.onended = () => { try { ns.disconnect(); nf.disconnect(); ng.disconnect() } catch {} }
			} catch {}
		}

		playBargeBlast() {
			const ctx = this._getContext()
			if (!ctx || this.muted) return
			try {
				if (ctx.state === 'suspended') ctx.resume().catch(() => {})
				const now = ctx.currentTime, dest = this._getDestination()
				if (!dest) return
				/* 360° Kinetic Shockwave Boom + Resonant Energy Sweep */
				const sub = ctx.createOscillator(), sg = ctx.createGain()
				sub.type = 'sine'
				sub.frequency.setValueAtTime(155, now); sub.frequency.exponentialRampToValueAtTime(26, now + 0.38)
				sg.gain.setValueAtTime(0.42, now); sg.gain.exponentialRampToValueAtTime(0.001, now + 0.42)
				sub.connect(sg); sg.connect(dest)
				sub.start(now); sub.stop(now + 0.44)
				sub.onended = () => { try { sub.disconnect(); sg.disconnect() } catch {} }

				const shimmer = ctx.createOscillator(), sf = ctx.createBiquadFilter(), shg = ctx.createGain()
				shimmer.type = 'triangle'
				shimmer.frequency.setValueAtTime(1120, now); shimmer.frequency.exponentialRampToValueAtTime(165, now + 0.35)
				sf.type = 'bandpass'; sf.Q.setValueAtTime(3.2, now)
				sf.frequency.setValueAtTime(1600, now); sf.frequency.exponentialRampToValueAtTime(240, now + 0.35)
				shg.gain.setValueAtTime(0.22, now); shg.gain.exponentialRampToValueAtTime(0.001, now + 0.38)
				shimmer.connect(sf); sf.connect(shg); shg.connect(dest)
				if (this.reverbSend) shg.connect(this.reverbSend)
				shimmer.start(now); shimmer.stop(now + 0.40)
				shimmer.onended = () => { try { shimmer.disconnect(); sf.disconnect(); shg.disconnect() } catch {} }
			} catch {}
		}

		playShieldOn() {
			const ctx = this._getContext()
			if (!ctx || this.muted) return
			try {
				if (ctx.state === 'suspended') ctx.resume().catch(() => {})
				const now = ctx.currentTime, dest = this._getDestination()
				if (!dest) return
				const notes = [329.63, 493.88, 659.25]
				for (let i = 0; i < notes.length; i++) {
					const o = ctx.createOscillator(), g = ctx.createGain()
					o.type = 'sine'
					o.frequency.setValueAtTime(notes[i] * 0.78, now)
					o.frequency.exponentialRampToValueAtTime(notes[i], now + 0.22)
					g.gain.setValueAtTime(0.001, now)
					g.gain.linearRampToValueAtTime(0.11, now + 0.06)
					g.gain.exponentialRampToValueAtTime(0.001, now + 0.52)
					o.connect(g); g.connect(dest)
					if (this.reverbSend) g.connect(this.reverbSend)
					o.start(now); o.stop(now + 0.55)
					o.onended = () => { try { o.disconnect(); g.disconnect() } catch {} }
				}
			} catch {}
		}

		playMineDrop() {
			const ctx = this._getContext()
			if (!ctx || this.muted) return
			try {
				if (ctx.state === 'suspended') ctx.resume().catch(() => {})
				const now = ctx.currentTime, dest = this._getDestination()
				if (!dest) return
				const o = ctx.createOscillator(), g = ctx.createGain()
				o.type = 'triangle'
				o.frequency.setValueAtTime(220, now); o.frequency.exponentialRampToValueAtTime(880, now + 0.14)
				g.gain.setValueAtTime(0.18, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.18)
				o.connect(g); g.connect(dest)
				o.start(now); o.stop(now + 0.20)
				o.onended = () => { try { o.disconnect(); g.disconnect() } catch {} }
			} catch {}
		}

		playMineBoom() {
			const ctx = this._getContext()
			if (!ctx || this.muted) return
			try {
				if (ctx.state === 'suspended') ctx.resume().catch(() => {})
				const now = ctx.currentTime, dest = this._getDestination()
				if (!dest) return
				const sub = ctx.createOscillator(), sg = ctx.createGain()
				sub.type = 'sine'
				sub.frequency.setValueAtTime(110, now); sub.frequency.exponentialRampToValueAtTime(24, now + 0.42)
				sg.gain.setValueAtTime(0.45, now); sg.gain.exponentialRampToValueAtTime(0.001, now + 0.46)
				sub.connect(sg); sg.connect(dest)
				sub.start(now); sub.stop(now + 0.48)
				sub.onended = () => { try { sub.disconnect(); sg.disconnect() } catch {} }

				const ns = ctx.createBufferSource(); ns.buffer = this._ensureNoiseBuffer(ctx)
				const flt = ctx.createBiquadFilter(), ng = ctx.createGain()
				flt.type = 'lowpass'; flt.frequency.setValueAtTime(1400, now); flt.frequency.exponentialRampToValueAtTime(180, now + 0.42)
				ng.gain.setValueAtTime(0.32, now); ng.gain.exponentialRampToValueAtTime(0.001, now + 0.45)
				ns.connect(flt); flt.connect(ng); ng.connect(dest)
				if (this.reverbSend) ng.connect(this.reverbSend)
				ns.start(now); ns.stop(now + 0.48)
				ns.onended = () => { try { ns.disconnect(); flt.disconnect(); ng.disconnect() } catch {} }
			} catch {}
		}

		playRepair() {
			const ctx = this._getContext()
			if (!ctx || this.muted) return
			try {
				if (ctx.state === 'suspended') ctx.resume().catch(() => {})
				const now = ctx.currentTime, dest = this._getDestination()
				if (!dest) return
				const notes = [523.25, 659.25, 783.99, 1046.5]
				for (let i = 0; i < notes.length; i++) {
					const t0 = now + i * 0.055
					const o = ctx.createOscillator(), g = ctx.createGain()
					o.type = 'sine'
					o.frequency.setValueAtTime(notes[i], t0)
					g.gain.setValueAtTime(0.001, t0)
					g.gain.linearRampToValueAtTime(0.14, t0 + 0.015)
					g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24)
					o.connect(g); g.connect(dest)
					o.start(t0); o.stop(t0 + 0.26)
					o.onended = () => { try { o.disconnect(); g.disconnect() } catch {} }
				}
			} catch {}
		}

		playLockWarning(dist = 40) {
			const ctx = this._getContext()
			if (!ctx || this.muted) return
			try {
				if (ctx.state === 'suspended') ctx.resume().catch(() => {})
				const now = ctx.currentTime, dest = this._getDestination()
				if (!dest) return
				const urgency = clamp(1 - dist / 65, 0, 1)
				const freq = 1320 + urgency * 560
				const o = ctx.createOscillator(), g = ctx.createGain()
				o.type = 'square'
				o.frequency.setValueAtTime(freq, now)
				const flt = ctx.createBiquadFilter()
				flt.type = 'bandpass'; flt.frequency.setValueAtTime(freq, now); flt.Q.setValueAtTime(3.0, now)
				g.gain.setValueAtTime(0.12, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.085)
				o.connect(flt); flt.connect(g); g.connect(dest)
				o.start(now); o.stop(now + 0.095)
				o.onended = () => { try { o.disconnect(); flt.disconnect(); g.disconnect() } catch {} }
			} catch {}
		}

		playImpact(severity) {
			if (!this.initialized || !this.audioCtx || this.muted) return
			try {
				const ctx = this.audioCtx, now = ctx.currentTime
				const sev = clamp(severity || 1, 1, 4)
				// Layer 1: Deep punchy chassis sub-bass thump
				const osc = ctx.createOscillator()
				const gain = ctx.createGain()
				osc.type = 'sine'
				osc.frequency.setValueAtTime(125 - sev * 12, now)
				osc.frequency.exponentialRampToValueAtTime(28, now + 0.16 + sev * 0.03)
				gain.gain.setValueAtTime(Math.min(0.65, 0.16 + sev * 0.12), now)
				gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22 + sev * 0.09)
				osc.connect(gain); gain.connect(this.masterGain)
				osc.start(now); osc.stop(now + 0.35 + sev * 0.08)

				// Layer 2: Metallic crunch / body panel impact burst
				const buf = this._ensureNoiseBuffer(ctx)
				const ns = ctx.createBufferSource()
				ns.buffer = buf
				const flt = ctx.createBiquadFilter()
				flt.type = 'bandpass'
				flt.frequency.setValueAtTime(620 + sev * 260, now)
				flt.frequency.exponentialRampToValueAtTime(220, now + 0.18 + sev * 0.05)
				flt.Q.setValueAtTime(1.5, now)
				const ng = ctx.createGain()
				ng.gain.setValueAtTime(Math.min(0.50, 0.12 * sev), now)
				ng.gain.exponentialRampToValueAtTime(0.001, now + 0.18 + sev * 0.06)
				ns.connect(flt); flt.connect(ng); ng.connect(this.masterGain)
				ns.start(now); ns.stop(now + 0.28 + sev * 0.06)
				ns.onended = () => { try { ns.disconnect(); flt.disconnect(); ng.disconnect() } catch {} }
			} catch {}
		}

		playBlowOff(intensity = 0.5) {
			if (!this.initialized || !this.audioCtx || this.muted) return
			try {
				const ctx = this.audioCtx, now = ctx.currentTime
				// Authentic compressed air turbo flutter ("pssh-tu-tu!")
				const buf = this._ensureNoiseBuffer(ctx)
				const ns = ctx.createBufferSource()
				ns.buffer = buf
				const flt = ctx.createBiquadFilter()
				flt.type = 'bandpass'
				flt.frequency.setValueAtTime(2600, now)
				flt.frequency.exponentialRampToValueAtTime(1150, now + 0.24)
				flt.Q.setValueAtTime(3.2, now)
				const g = ctx.createGain()
				const pk = clamp(0.11 * intensity, 0.02, 0.14)
				g.gain.setValueAtTime(pk, now)
				g.gain.setValueAtTime(pk * 0.35, now + 0.055)
				g.gain.setValueAtTime(pk * 0.78, now + 0.095)
				g.gain.setValueAtTime(pk * 0.22, now + 0.15)
				g.gain.exponentialRampToValueAtTime(0.001, now + 0.26)
				ns.connect(flt); flt.connect(g); g.connect(this.masterGain)
				ns.start(now); ns.stop(now + 0.28)
				ns.onended = () => { try { ns.disconnect(); flt.disconnect(); g.disconnect() } catch {} }
			} catch {}
		}

		playBackfire(count = 1) {
			if (!this.initialized || !this.audioCtx || this.muted) return
			try {
				const ctx = this.audioCtx, buf = this._ensureNoiseBuffer(ctx)
				for (let i = 0; i < count; i++) {
					const now = ctx.currentTime + i * 0.075
					const ns = ctx.createBufferSource()
					ns.buffer = buf
					const flt = ctx.createBiquadFilter()
					flt.type = 'lowpass'
					flt.frequency.setValueAtTime(780, now)
					flt.frequency.exponentialRampToValueAtTime(140, now + 0.065)
					const g = ctx.createGain()
					g.gain.setValueAtTime(0.22, now)
					g.gain.exponentialRampToValueAtTime(0.001, now + 0.075)
					ns.connect(flt); flt.connect(g); g.connect(this.masterGain)
					ns.start(now); ns.stop(now + 0.085)
					ns.onended = () => { try { ns.disconnect(); flt.disconnect(); g.disconnect() } catch {} }
				}
			} catch {}
		}

		setVolume(v) {
			this.volume = clamp(v, 0, 1)
			if (this.masterGain && this.audioCtx) {
				this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.audioCtx.currentTime, 0.05)
			}
		}

		toggleMute() {
			this.muted = !this.muted
			this.setVolume(this.volume)
			return this.muted
		}

		// §7.8.5 Dopamine & UI Procedural Sound Synthesis
		playClick() {
			const ctx = this._getContext()
			if (!ctx || this.muted) return
			try {
				if (ctx.state === 'suspended') ctx.resume().catch(() => {})
				const now = ctx.currentTime
				const dest = this._getDestination()
				if (!dest) return

				const osc = ctx.createOscillator()
				const filter = ctx.createBiquadFilter()
				const gain = ctx.createGain()

				// Tok, dolgun mikro transient: 800 Hz -> 180 Hz pitch drop + 800 Hz -> 200 Hz bandpass
				osc.type = 'triangle'
				osc.frequency.setValueAtTime(800, now)
				osc.frequency.exponentialRampToValueAtTime(180, now + 0.024)

				filter.type = 'bandpass'
				filter.frequency.setValueAtTime(800, now)
				filter.frequency.exponentialRampToValueAtTime(200, now + 0.024)
				filter.Q.setValueAtTime(2.2, now)

				const peakGain = Math.min(1.0, 0.18 * (this.volume || 1))
				gain.gain.setValueAtTime(peakGain, now)
				gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.028)

				osc.connect(filter)
				filter.connect(gain)
				gain.connect(dest)

				osc.start(now)
				osc.stop(now + 0.030)

				osc.onended = () => {
					try {
						osc.disconnect()
						filter.disconnect()
						gain.disconnect()
					} catch {}
				}
			} catch {}
		}

		playCoin() {
			const ctx = this._getContext()
			if (!ctx || this.muted) return
			try {
				if (ctx.state === 'suspended') ctx.resume().catch(() => {})
				const now = ctx.currentTime
				const dest = this._getDestination()
				if (!dest) return

				// Dual-tone high sine: 1800 Hz & 2400 Hz (80ms decay)
				const osc1 = ctx.createOscillator()
				const osc2 = ctx.createOscillator()
				const gain = ctx.createGain()

				osc1.type = 'sine'
				osc1.frequency.setValueAtTime(1800, now)

				osc2.type = 'sine'
				osc2.frequency.setValueAtTime(2400, now)

				const peakGain = Math.min(1.0, 0.12 * (this.volume || 1))
				gain.gain.setValueAtTime(peakGain, now)
				gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.080)

				osc1.connect(gain)
				osc2.connect(gain)
				gain.connect(dest)

				osc1.start(now)
				osc2.start(now)
				osc1.stop(now + 0.082)
				osc2.stop(now + 0.082)

				osc1.onended = () => {
					try {
						osc1.disconnect()
						osc2.disconnect()
						gain.disconnect()
					} catch {}
				}
			} catch {}
		}

		playStar(index = 0) {
			const ctx = this._getContext()
			if (!ctx || this.muted) return
			try {
				if (ctx.state === 'suspended') ctx.resume().catch(() => {})
				const now = ctx.currentTime
				const dest = this._getDestination()
				if (!dest) return

				// index 0: 523.25 Hz (C5) | index 1: 659.25 Hz (E5) | index >= 2: 783.99 Hz (G5) + 1046.50 Hz (C6)
				const tones = (index <= 0)
					? [523.25]
					: (index === 1)
						? [659.25]
						: [783.99, 1046.50]

				const gain = ctx.createGain()
				const peakGain = Math.min(1.0, (tones.length > 1 ? 0.12 : 0.16) * (this.volume || 1))
				const dur = 0.50

				gain.gain.setValueAtTime(peakGain, now)
				gain.gain.exponentialRampToValueAtTime(0.0008, now + dur)
				gain.connect(dest)

				const oscs = tones.map((freq) => {
					const osc = ctx.createOscillator()
					osc.type = 'sine'
					osc.frequency.setValueAtTime(freq, now)
					osc.connect(gain)
					osc.start(now)
					osc.stop(now + dur + 0.02)
					return osc
				})

				oscs[0].onended = () => {
					try {
						for (const o of oscs) o.disconnect()
						gain.disconnect()
					} catch {}
				}
			} catch {}
		}

		playVictory() {
			const ctx = this._getContext()
			if (!ctx || this.muted) return
			try {
				if (ctx.state === 'suspended') ctx.resume().catch(() => {})
				const now = ctx.currentTime
				const dest = this._getDestination()
				if (!dest) return

				// Muzaffer arcade zafer akoru (C-E-G-C brass arpej/akor)
				const notes = [
					{ f: 523.25, d: 0.00 }, // C5
					{ f: 659.25, d: 0.08 }, // E5
					{ f: 783.99, d: 0.16 }, // G5
					{ f: 1046.50, d: 0.24 }, // C6
				]

				const filter = ctx.createBiquadFilter()
				filter.type = 'lowpass'
				filter.frequency.setValueAtTime(2800, now)
				filter.frequency.exponentialRampToValueAtTime(750, now + 0.95)
				filter.Q.setValueAtTime(1.5, now)

				const masterChordGain = ctx.createGain()
				masterChordGain.gain.setValueAtTime(1.0, now)
				filter.connect(masterChordGain)
				masterChordGain.connect(dest)

				const oscs = []
				const gains = []
				const endAt = now + 1.0

				for (let i = 0; i < notes.length; i++) {
					const { f, d } = notes[i]
					const t = now + d
					const osc = ctx.createOscillator()
					const g = ctx.createGain()

					// Synth brass: sawtooth with lowpass filter
					osc.type = 'sawtooth'
					osc.frequency.setValueAtTime(f, t)

					const peak = Math.min(1.0, 0.085 * (this.volume || 1))
					g.gain.setValueAtTime(0.0001, t)
					g.gain.linearRampToValueAtTime(peak, t + 0.02)
					g.gain.exponentialRampToValueAtTime(0.0008, endAt)

					osc.connect(g)
					g.connect(filter)

					osc.start(t)
					osc.stop(endAt + 0.02)

					oscs.push(osc)
					gains.push(g)
				}

				oscs[0].onended = () => {
					try {
						for (const o of oscs) o.disconnect()
						for (const g of gains) g.disconnect()
						filter.disconnect()
						masterChordGain.disconnect()
					} catch {}
				}
			} catch {}
		}

		playCountdown(step = 3, isGo = false) {
			const ctx = this._getContext()
			if (!ctx || this.muted) return
			try {
				if (ctx.state === 'suspended') ctx.resume().catch(() => {})
				const now = ctx.currentTime
				const dest = this._getDestination()
				if (!dest) return

				const go = isGo || step === 0 || step === 'go' || step === 'GO'

				if (!go) {
					// 3-2-1: 440 Hz kısa bip (80-100ms)
					const osc = ctx.createOscillator()
					const gain = ctx.createGain()
					osc.type = 'sine'
					osc.frequency.setValueAtTime(440, now)

					const peak = Math.min(1.0, 0.16 * (this.volume || 1))
					gain.gain.setValueAtTime(peak, now)
					gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.09)

					osc.connect(gain)
					gain.connect(dest)

					osc.start(now)
					osc.stop(now + 0.10)

					osc.onended = () => {
						try {
							osc.disconnect()
							gain.disconnect()
						} catch {}
					}
				} else {
					// GO! yeşil ışık: 880 Hz uzayan çift bip
					const osc1 = ctx.createOscillator()
					const gain1 = ctx.createGain()
					osc1.type = 'sine'
					osc1.frequency.setValueAtTime(880, now)

					const peak1 = Math.min(1.0, 0.18 * (this.volume || 1))
					gain1.gain.setValueAtTime(peak1, now)
					gain1.gain.exponentialRampToValueAtTime(0.0008, now + 0.11)

					osc1.connect(gain1)
					gain1.connect(dest)
					osc1.start(now)
					osc1.stop(now + 0.12)

					// 2. uzayan bip (now + 0.13s)
					const t2 = now + 0.13
					const osc2 = ctx.createOscillator()
					const oscOctave = ctx.createOscillator()
					const gain2 = ctx.createGain()
					const gainOctave = ctx.createGain()

					osc2.type = 'triangle'
					osc2.frequency.setValueAtTime(880, t2)

					oscOctave.type = 'sine'
					oscOctave.frequency.setValueAtTime(1760, t2)

					const peak2 = Math.min(1.0, 0.22 * (this.volume || 1))
					gain2.gain.setValueAtTime(peak2, t2)
					gain2.gain.exponentialRampToValueAtTime(0.0008, t2 + 0.42)

					gainOctave.gain.setValueAtTime(peak2 * 0.35, t2)
					gainOctave.gain.exponentialRampToValueAtTime(0.0008, t2 + 0.35)

					osc2.connect(gain2)
					oscOctave.connect(gainOctave)
					gain2.connect(dest)
					gainOctave.connect(dest)

					osc2.start(t2)
					oscOctave.start(t2)
					osc2.stop(t2 + 0.44)
					oscOctave.stop(t2 + 0.44)

					osc1.onended = () => {
						try {
							osc1.disconnect()
							gain1.disconnect()
						} catch {}
					}
					osc2.onended = () => {
						try {
							osc2.disconnect()
							oscOctave.disconnect()
							gain2.disconnect()
							gainOctave.disconnect()
						} catch {}
					}
				}
			} catch {}
		}

		playLevelUp() {
			const ctx = this._getContext()
			if (!ctx || this.muted) return
			try {
				if (ctx.state === 'suspended') ctx.resume().catch(() => {})
				const now = ctx.currentTime
				const dest = this._getDestination()
				if (!dest) return

				// Yükselen kutlama arpeji ve final zafer akoru
				const flourish = [
					{ f: 523.25, d: 0.00 }, // C5
					{ f: 659.25, d: 0.06 }, // E5
					{ f: 783.99, d: 0.12 }, // G5
					{ f: 987.77, d: 0.18 }, // B5
					{ f: 1046.50, d: 0.24 }, // C6
				]

				const chord = [
					523.25,  // C5
					659.25,  // E5
					783.99,  // G5
					1046.50, // C6
					1318.51, // E6
				]

				const allOscs = []
				const allGains = []

				for (const note of flourish) {
					const t = now + note.d
					const osc = ctx.createOscillator()
					const g = ctx.createGain()
					osc.type = 'triangle'
					osc.frequency.setValueAtTime(note.f, t)

					const p = Math.min(1.0, 0.14 * (this.volume || 1))
					g.gain.setValueAtTime(p, t)
					g.gain.exponentialRampToValueAtTime(0.0008, t + 0.10)

					osc.connect(g)
					g.connect(dest)
					osc.start(t)
					osc.stop(t + 0.11)

					allOscs.push(osc)
					allGains.push(g)
				}

				const chordStart = now + 0.24
				const chordEnd = chordStart + 0.65
				for (const freq of chord) {
					const osc = ctx.createOscillator()
					const g = ctx.createGain()
					osc.type = freq > 1000 ? 'sine' : 'triangle'
					osc.frequency.setValueAtTime(freq, chordStart)

					const p = Math.min(1.0, 0.09 * (this.volume || 1))
					g.gain.setValueAtTime(0.0001, chordStart)
					g.gain.linearRampToValueAtTime(p, chordStart + 0.015)
					g.gain.exponentialRampToValueAtTime(0.0008, chordEnd)

					osc.connect(g)
					g.connect(dest)
					osc.start(chordStart)
					osc.stop(chordEnd + 0.02)

					allOscs.push(osc)
					allGains.push(g)
				}

				if (allOscs.length > 0) {
					allOscs[allOscs.length - 1].onended = () => {
						try {
							for (const o of allOscs) o.disconnect()
							for (const g of allGains) g.disconnect()
						} catch {}
					}
				}
			} catch {}
		}

		startSiren() {
			const ctx = this._getContext()
			if (!ctx || this.sirenActive) return
			try {
				if (ctx.state === 'suspended') ctx.resume().catch(() => {})
				this.sirenActive = true
				const now = ctx.currentTime
				const dest = this._getDestination()
				if (!dest) return

				const osc = ctx.createOscillator()
				const gain = ctx.createGain()
				osc.type = 'sawtooth'
				osc.frequency.setValueAtTime(750, now)

				// LFO frequency sweep: authentic analog siren sweep between 650Hz and 950Hz
				const lfo = ctx.createOscillator()
				const lfoGain = ctx.createGain()
				lfo.frequency.setValueAtTime(1.2, now)
				lfoGain.gain.setValueAtTime(160, now)
				lfo.connect(osc.frequency)

				const filter = ctx.createBiquadFilter()
				filter.type = 'lowpass'
				filter.frequency.setValueAtTime(1400, now)

				gain.gain.setValueAtTime(0, now)
				osc.connect(filter)
				filter.connect(gain)
				gain.connect(dest)

				lfo.start(now)
				osc.start(now)

				this.sirenOsc = osc
				this.sirenLfo = lfo
				this.sirenGain = gain
			} catch {}
		}

		setSirenIntensity(intensity) {
			const level = clamp(Number.isFinite(intensity) ? intensity : 0, 0, 1)
			this.sirenIntensity = level
			if (level > 0.05 && !this.sirenActive) {
				this.startSiren()
			} else if (level <= 0.02 && this.sirenActive) {
				this.stopSiren()
				return
			}
			if (this.sirenGain && this.audioCtx && this.sirenActive) {
				const targetVol = this.muted ? 0 : Math.min(0.065, level * 0.055)
				this.sirenGain.gain.setTargetAtTime(targetVol, this.audioCtx.currentTime, 0.06)
			}
		}

		stopSiren() {
			if (!this.sirenActive) return
			this.sirenActive = false
			if (this.sirenGain && this.audioCtx) {
				try {
					this.sirenGain.gain.setTargetAtTime(0, this.audioCtx.currentTime, 0.04)
				} catch {}
			}
			const o = this.sirenOsc, l = this.sirenLfo, g = this.sirenGain
			this.sirenOsc = null
			this.sirenLfo = null
			this.sirenGain = null
			setTimeout(() => {
				try { o?.stop(); l?.stop(); o?.disconnect(); l?.disconnect(); g?.disconnect(); } catch {}
			}, 60)
		}
	}

	/* Procedural WebAudio Radio Engine (KIYI FM) — 3 Stations + Zero External Assets */
	class KiyiRadio {
		constructor(audioCtx = null) {
			this.audioCtx = audioCtx
			this.stations = [
				{ id: 'synthwave', name: 'KIYI FM — NIGHT GLOW', bpm: 124, scale: [130.81, 146.83, 155.56, 174.61, 196.00, 220.00, 246.94, 261.63], bassPattern: [0, 0, 4, 4, 3, 3, 5, 5], leadPattern: [7, 4, 2, 4, 5, 4, 3, 2] },
				{ id: 'darksynth', name: 'OUTLAW BEATS — PURSUIT', bpm: 132, scale: [110.00, 123.47, 130.81, 146.83, 164.81, 174.61, 196.00, 220.00], bassPattern: [0, 0, 0, 3, 0, 0, 5, 4], leadPattern: [0, 3, 5, 7, 6, 5, 3, 1] },
				{ id: 'chillwave', name: 'TOUGE DREAMS — MIDNIGHT MIST', bpm: 96, scale: [146.83, 164.81, 174.61, 196.00, 220.00, 246.94, 261.63, 293.66], bassPattern: [0, 2, 4, 2, 5, 4, 2, 0], leadPattern: [4, 6, 7, 6, 4, 2, 1, 0] },
				{ id: 'off', name: 'RADYO: KAPALI', bpm: 0, scale: [], bassPattern: [], leadPattern: [] }
			]
			this.currentStation = 0
			this.timer = null
			this.step = 0
			this.volume = 0.35
			this.muted = false
			this.active = false
			this.gainNode = null
		}

		setAudioContext(ctx) {
			this.audioCtx = ctx
			if (ctx && !this.gainNode) {
				try {
					this.gainNode = ctx.createGain()
					this.gainNode.gain.setValueAtTime(this.muted ? 0 : this.volume, ctx.currentTime)
					this.gainNode.connect(ctx.destination)
				} catch {}
			}
		}

		start() {
			if (this.active) return
			this.active = true
			this.step = 0
			this.scheduleNext()
		}

		stop() {
			this.active = false
			if (this.timer) {
				clearTimeout(this.timer)
				this.timer = null
			}
		}

		cycleStation() {
			this.currentStation = (this.currentStation + 1) % this.stations.length
			this.step = 0
			const st = this.stations[this.currentStation]
			if (st.id === 'off') {
				this.stop()
			} else {
				if (!this.active) this.start()
			}
			return st
		}

		getStation() {
			return this.stations[this.currentStation]
		}

		scheduleNext() {
			if (!this.active) return
			const st = this.stations[this.currentStation]
			if (!st || st.id === 'off' || !st.bpm) return
			const stepDuration = 60 / st.bpm / 4
			this.playStep(this.step, st)
			this.step = (this.step + 1) % 16
			this.timer = setTimeout(() => this.scheduleNext(), Math.max(10, stepDuration * 1000))
		}

		playStep(stepIndex, st) {
			if (this.muted || !this.audioCtx || this.audioCtx.state !== 'running' || !this.gainNode) return
			try {
				const now = this.audioCtx.currentTime
				const bassNoteIndex = st.bassPattern[Math.floor(stepIndex / 2) % st.bassPattern.length]
				const bassFreq = st.scale[bassNoteIndex] || 130.81
				if (stepIndex % 2 === 0) {
					const osc = this.audioCtx.createOscillator()
					const g = this.audioCtx.createGain()
					osc.type = st.id === 'darksynth' ? 'sawtooth' : 'triangle'
					osc.frequency.setValueAtTime(bassFreq * 0.5, now)
					g.gain.setValueAtTime(this.volume * 0.4, now)
					g.gain.exponentialRampToValueAtTime(0.001, now + 0.16)
					osc.connect(g)
					g.connect(this.gainNode)
					osc.start(now)
					osc.stop(now + 0.18)
				}
				if (stepIndex % 4 === 1 || stepIndex % 4 === 3) {
					const leadNoteIndex = st.leadPattern[stepIndex % st.leadPattern.length]
					const leadFreq = (st.scale[leadNoteIndex] || 261.63) * 2
					const osc = this.audioCtx.createOscillator()
					const g = this.audioCtx.createGain()
					osc.type = st.id === 'chillwave' ? 'sine' : 'sawtooth'
					osc.frequency.setValueAtTime(leadFreq, now)
					g.gain.setValueAtTime(this.volume * 0.22, now)
					g.gain.exponentialRampToValueAtTime(0.001, now + 0.12)
					osc.connect(g)
					g.connect(this.gainNode)
					osc.start(now)
					osc.stop(now + 0.14)
				}
			} catch {}
		}
	}

	/* §7.8.6 Standalone WebAudio UI & Dopamine Sound Interface */
	class KiyiUiAudio {
		constructor(synthesizer = null) {
			this.synthesizer = synthesizer
			this.audioCtx = null
			this.muted = false
			this.volume = 0.65
		}
		setAudioContext(ctx) {
			this.audioCtx = ctx
			if (this.synthesizer) this.synthesizer.setAudioContext(ctx)
		}
		setVolume(v) {
			this.volume = clamp(v, 0, 1)
			if (this.synthesizer) this.synthesizer.setVolume(v)
		}
		toggleMute() {
			this.muted = !this.muted
			if (this.synthesizer) this.synthesizer.toggleMute()
			return this.muted
		}
		_getSynth() {
			if (!this.synthesizer) {
				this.synthesizer = new AudioSynthesizer({ muted: this.muted, volume: this.volume })
				if (this.audioCtx) this.synthesizer.setAudioContext(this.audioCtx)
			}
			return this.synthesizer
		}
		playClick() { return this._getSynth().playClick() }
		playCoin() { return this._getSynth().playCoin() }
		playStar(index = 0) { return this._getSynth().playStar(index) }
		playVictory() { return this._getSynth().playVictory() }
		playCountdown(step = 3, isGo = false) { return this._getSynth().playCountdown(step, isGo) }
		playLevelUp() { return this._getSynth().playLevelUp() }
		startSiren() { return this._getSynth().startSiren() }
		setSirenIntensity(intensity) { return this._getSynth().setSirenIntensity(intensity) }
		stopSiren() { return this._getSynth().stopSiren() }
	}

	const uiAudio = new KiyiUiAudio()

	const api = {
		EVENTS,
		SHAKE,
		SCREEN,
		HAPTIC,
		AUDIO_CATEGORIES,
		AUDIO_LAYERS,
		VFX,
		ANNOTATION,
		ENGINE_PROFILES,
		buildCombustionSamples,
		profileFor,
		Bus,
		Shake,
		AudioSynthesizer,
		KiyiRadio,
		KiyiUiAudio,
		uiAudio,
		audio: uiAudio,
	}
	root.KiyiFeedback = api
	if (typeof module !== 'undefined') module.exports = api
})(globalThis)

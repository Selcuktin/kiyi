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

	/* §7.8 Procedural Web Audio API sound synthesizer with dual oscillator RPM harmonics,
	   turbo spool, blow-off valve flutter, tire squeal, exhaust backfires, and multi-layer collisions.
	   Safe for headless Node.js testing with deterministic mathematical models. */
	class AudioSynthesizer {
		constructor(options = {}) {
			this.isWebAudioSupported = typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext)
			this.audioCtx = null
			this.masterGain = null
			this.compressor = null
			this.noiseBuf = null
			this.engineGain = null
			this.osc1 = null
			this.osc2 = null
			this.osc3 = null
			this.osc3Gain = null
			this.engineShaper = null
			this.engineFilter = null
			this.enginePeak = null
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
			this.volume = options.volume !== undefined ? options.volume : 0.72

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

		// §7.8.2 Web Audio graph initialization (Pro multi-layer motorsport synth + DynamicsCompressor)
		_buildDriveCurve(amount = 2.6) {
			const n = 256
			const curve = new Float32Array(n)
			for (let i = 0; i < n; i++) {
				const x = (i * 2) / n - 1
				curve[i] = Math.tanh(x * amount) / Math.tanh(amount)
			}
			return curve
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

				// 1. Multi-Oscillator Motorsport Engine + Warm Exhaust WaveShaper + Resonant Intake Filter
				this.engineGain = ctx.createGain()
				this.engineGain.gain.setValueAtTime(0.0001, now)

				this.engineFilter = ctx.createBiquadFilter()
				this.engineFilter.type = 'lowpass'
				this.engineFilter.frequency.setValueAtTime(220, now)
				this.engineFilter.Q.setValueAtTime(1.8, now)

				this.enginePeak = ctx.createBiquadFilter()
				this.enginePeak.type = 'peaking'
				this.enginePeak.frequency.setValueAtTime(135, now)
				this.enginePeak.Q.setValueAtTime(1.4, now)
				this.enginePeak.gain.setValueAtTime(5.0, now)

				this.engineShaper = typeof ctx.createWaveShaper === 'function' ? ctx.createWaveShaper() : null
				if (this.engineShaper) {
					this.engineShaper.curve = this._buildDriveCurve(2.4)
					this.engineShaper.oversample = '2x'
				}

				// Primary combustion fundamental (sawtooth gives real cylinder harmonics!)
				this.osc1 = ctx.createOscillator()
				this.osc1.type = 'sawtooth'
				this.osc1.frequency.setValueAtTime(48, now)
				const g1 = ctx.createGain()
				g1.gain.setValueAtTime(0.55, now)

				// Sub-bass exhaust cylinder throb (half-order V8 rumble)
				this.osc2 = ctx.createOscillator()
				this.osc2.type = 'triangle'
				this.osc2.frequency.setValueAtTime(24, now)
				const g2 = ctx.createGain()
				g2.gain.setValueAtTime(0.70, now)

				// Upper harmonic bite (1.5x fifth / intake bark under load)
				this.osc3 = ctx.createOscillator()
				this.osc3.type = 'sawtooth'
				this.osc3.frequency.setValueAtTime(72, now)
				this.osc3Gain = ctx.createGain()
				this.osc3Gain.gain.setValueAtTime(0.22, now)

				const enginePre = this.engineShaper || this.enginePeak
				this.osc1.connect(g1); g1.connect(enginePre)
				this.osc2.connect(g2); g2.connect(enginePre)
				this.osc3.connect(this.osc3Gain); this.osc3Gain.connect(enginePre)
				if (this.engineShaper) {
					this.engineShaper.connect(this.enginePeak)
				}
				this.enginePeak.connect(this.engineFilter)
				this.engineFilter.connect(this.engineGain)
				this.engineGain.connect(this.masterGain)

				this.osc1.start()
				this.osc2.start()
				this.osc3.start()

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

				const pitch = this.calcEnginePitch(this.smoothRpm)
				const rpmNorm = clamp((this.smoothRpm - 900) / (8500 - 900), 0, 1)
				// Distinct motorsport voice per vehicle: 0=Phoenix V8, 1=Ford GT V6 TT, 2=Audi e-tron VGT
				const toneMult = shape === 1 ? 0.56 : (shape === 2 ? 0.68 : 0.44)
				const idleBurble = speedKmh < 8 ? (1 + Math.sin(this.idlePhase) * 0.035) : 1
				const basePitch = Math.max(24, pitch * toneMult * idleBurble * (isNitro ? 1.09 : 1.0))

				this.osc1.frequency.setTargetAtTime(basePitch, now, 0.028)
				this.osc2.frequency.setTargetAtTime(basePitch * (shape === 2 ? 2.0 : 0.5), now, 0.028)
				if (this.osc3) {
					const hMult = shape === 1 ? 1.5 : (shape === 2 ? 3.01 : 1.498)
					this.osc3.frequency.setTargetAtTime(basePitch * hMult, now, 0.028)
				}
				if (this.osc3Gain) {
					const bite = (shape === 2 ? 0.14 : 0.18) + throttle * 0.24 + (isNitro ? 0.12 : 0)
					this.osc3Gain.gain.setTargetAtTime(bite, now, 0.04)
				}

				// Dynamic intake lowpass opens aggressively with throttle & RPM (real growl without harsh static!)
				const cutoff = Math.min(1850, (shape === 2 ? 320 : 175) + rpmNorm * 820 + throttle * 460 + (isNitro ? 340 : 0))
				this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.035)
				if (this.enginePeak) {
					this.enginePeak.frequency.setTargetAtTime(110 + rpmNorm * 240, now, 0.04)
				}

				// Brief torque cut during upshift for crisp Forza sequential shift feel
				const shiftDip = this.shiftCutTimer > 0 ? 0.32 : 1.0
				const loadVol = (0.075 + throttle * 0.115 + rpmNorm * 0.055 + (isNitro ? 0.04 : 0)) * shiftDip
				this.engineGain.gain.setTargetAtTime(loadVol, now, 0.035)

				// Turbocharger / EV turbine whine
				const turboFreq = (shape === 2 ? 520 + rpmNorm * 1450 : 950 + this.boost * 1650 + (isNitro ? 550 : 0))
				const turboVol = shape === 2
					? (0.014 + rpmNorm * 0.032) * (0.4 + throttle * 0.6)
					: Math.pow(Math.max(this.boost, isNitro ? 0.85 : 0), 1.8) * (shape === 1 ? 0.032 : 0.018)
				this.turboOsc.frequency.setTargetAtTime(turboFreq, now, 0.05)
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
				// Rising turbine power chord + airy plasma rush
				const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain()
				o1.type = 'sawtooth'; o2.type = 'triangle'
				o1.frequency.setValueAtTime(220, now); o1.frequency.exponentialRampToValueAtTime(880, now + 0.34)
				o2.frequency.setValueAtTime(330, now); o2.frequency.exponentialRampToValueAtTime(1320, now + 0.34)
				const flt = ctx.createBiquadFilter()
				flt.type = 'lowpass'
				flt.frequency.setValueAtTime(600, now); flt.frequency.exponentialRampToValueAtTime(3600, now + 0.30)
				g.gain.setValueAtTime(0.001, now)
				g.gain.linearRampToValueAtTime(0.18, now + 0.04)
				g.gain.exponentialRampToValueAtTime(0.001, now + 0.42)
				o1.connect(flt); o2.connect(flt); flt.connect(g); g.connect(dest)
				o1.start(now); o2.start(now); o1.stop(now + 0.44); o2.stop(now + 0.44)
				o1.onended = () => { try { o1.disconnect(); o2.disconnect(); flt.disconnect(); g.disconnect() } catch {} }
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

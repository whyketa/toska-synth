import * as Tone from 'tone'
import { voiceIds, voiceNames, sceneForBar, restSnapshot, ease } from './composition.js'

const MASTER_GAIN = 1.5
const clamp = (value) => Math.max(0, Math.min(1, value))
const gainForLevel = (value) => value <= 0 ? 0 : Math.pow(10, (-30 + value * 30) / 20)
const definitions = {
  roots: { duration: '2n', velocity: 0.78 },
  mud: { duration: '16n', velocity: 0.42 },
  frost: { duration: '8n', velocity: 0.3 },
}

export default class AudioEngine {
  constructor() {
    this.voices = {}
    this.reverbs = []
    this.effects = []
    this.filters = {}
    this.sectionGains = {}
    this.windDetached = false
    this.masterGain = null
    this.initialized = false
    this.playing = false
    this.loopId = null
    this.generation = 0
    this.stepCount = 0
    this.scene = sceneForBar(0)
    this.displayScene = this.scene
    this.tracks = new Map()
    this.manual = { levels: {}, patterns: {}, controls: {}, tempo: null }
    this.onStep = () => {}
  }

  async initialize() {
    await Tone.start()
    if (this.initialized) return
    Tone.Transport.bpm.value = 72
    Tone.Transport.swing = 0.12

    const masterGain = new Tone.Gain(MASTER_GAIN)
    const masterLimiter = new Tone.Limiter(-1)
    masterGain.chain(masterLimiter, Tone.Destination)
    const masterBus = new Tone.Gain(1)
    const frostDelay = new Tone.FeedbackDelay({ delayTime: '8n.', feedback: 0, wet: 0 })
    const mistFilter = new Tone.Filter(20000, 'lowpass')
    masterBus.chain(frostDelay, mistFilter, masterGain)
    const sectionGains = {
      roots: new Tone.Gain(1),
      wind: new Tone.Gain(1),
      mud: new Tone.Gain(0),
      frost: new Tone.Gain(0)
    }

    const roots = new Tone.MonoSynth({
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.55, decay: 0.4, sustain: 0.6, release: 2.5 },
      filterEnvelope: { attack: 1, decay: 0.1, sustain: 0.15, release: 2, baseFrequency: 130, octaves: 2.2 }
    })
    const rootsFilter = new Tone.Filter(380, 'lowpass')
    const rootsReverb = new Tone.Reverb({ decay: 6.8, wet: 0.42 })
    const rootsPan = new Tone.Panner(-0.4)
    roots.chain(rootsFilter, rootsReverb, rootsPan, sectionGains.roots, masterBus)
    roots.volume.value = -8

    const frost = new Tone.FMSynth({
      harmonicity: 5.2,
      modulationIndex: 2.2,
      envelope: { attack: 0.015, decay: 0.8, sustain: 0.04, release: 2.2 },
      modulation: { type: 'sine' },
      modulationEnvelope: { attack: 0.01, decay: 0.3, sustain: 0.1, release: 0.6 }
    })
    const frostFilter = new Tone.Filter(2600, 'lowpass')
    const frostReverb = new Tone.Reverb({ decay: 4.8, wet: 0.38 })
    frost.chain(frostFilter, frostReverb, new Tone.Panner(0.82), sectionGains.frost, masterBus)
    frost.volume.value = -13

    const wind = new Tone.NoiseSynth({ noise: { type: 'pink' }, envelope: { attack: 0.2, decay: 0.45, sustain: 0.02, release: 0.7 } })
    const windFilter = new Tone.Filter(1100, 'bandpass')
    const windReverb = new Tone.Reverb({ decay: 6, wet: 0.56 })
    const windPan = new Tone.Panner(0)
    const windChorus = new Tone.Chorus(0.65, 2.2, 0.2).start()
    this.windGate = new Tone.Gain(this.windDetached ? 0 : 1)
    wind.chain(windFilter, windChorus, windReverb, windPan, sectionGains.wind, this.windGate, masterBus)
    wind.volume.value = -23

    const mud = new Tone.MembraneSynth({ pitchDecay: 0.04, octaves: 3, envelope: { attack: 0.001, decay: 0.35, sustain: 0.01, release: 0.4 } })
    const mudDrive = new Tone.Distortion(0.48)
    const mudCrusher = new Tone.BitCrusher(5)
    const mudFilter = new Tone.Filter(560, 'lowpass')
    const mudReverb = new Tone.Reverb({ decay: 1.6, wet: 0.16 })
    mud.chain(mudDrive, mudCrusher, mudFilter, mudReverb, new Tone.Panner(-0.2), sectionGains.mud, masterBus)
    mud.volume.value = -10

    this.voices = { roots, wind, mud, frost }
    this.reverbs = [rootsReverb, frostReverb, windReverb, mudReverb]
    this.delay = frostDelay
    this.mistFilter = mistFilter
    this.windFilter = windFilter
    this.windPan = windPan
    this.filters = { roots: rootsFilter, frost: frostFilter, mud: mudFilter }
    this.masterGain = masterGain
    this.sectionGains = sectionGains
    this.effects = [this.windGate, rootsFilter, rootsReverb, rootsPan, frostFilter, frostDelay, frostReverb, windFilter, windReverb, windPan, windChorus, mudDrive, mudCrusher, mudFilter, mudReverb, ...Object.values(sectionGains), masterBus, mistFilter, masterGain, masterLimiter]
    this.initialized = true
  }

  valueAt(key, time = Tone.now()) {
    const track = this.tracks.get(key)
    if (!track) return key === 'tempo' ? 72 : 0
    const progress = track.duration ? clamp((time - track.time) / track.duration) : 1
    return track.from + (track.to - track.from) * ease(progress)
  }

  automate(key, target, duration, time) {
    const previous = this.tracks.get(key)
    if (previous?.to === target) return
    const from = this.valueAt(key, time)
    this.tracks.set(key, { from, to: target, duration, time })
    const destinations = []
    if (key.startsWith('level.')) destinations.push([this.sectionGains[key.slice(6)]?.gain, gainForLevel])
    if (key === 'space') {
      this.reverbs.forEach(effect => destinations.push([effect.wet, value => value * 0.9]))
      destinations.push([this.mistFilter?.frequency, value => 20000 * Math.pow(900 / 20000, value)])
    }
    if (key === 'echo') {
      destinations.push([this.delay?.wet, value => value * 0.65], [this.delay?.feedback, value => value === 0 ? 0 : 0.18 + value * 0.5])
    }
    if (key === 'tempo') destinations.push([Tone.Transport.bpm, value => value])
    if (key.startsWith('cutoff.')) destinations.push([this.filters[key.slice(7)]?.frequency, value => value])
    destinations.forEach(([param, convert]) => {
      if (!param) return
      param.cancelAndHoldAtTime(time)
      if (!duration) param.setValueAtTime(convert(target), time)
      else param.setValueCurveAtTime(Array.from({ length: 33 }, (_, index) => convert(from + (target - from) * ease(index / 32))), time, duration)
    })
  }

  applyScene(scene, time, first = false) {
    const sectionChanged = first || scene.sectionIndex !== this.scene.sectionIndex
    if (sectionChanged) this.manual = { levels: {}, patterns: {}, controls: {}, tempo: null }
    this.scene = scene
    const duration = first ? 0.4 : 240 / this.valueAt('tempo', time)
    voiceIds.forEach(id => this.automate(`level.${id}`, this.manual.levels[id] ?? scene.levels[id], duration, time))
    Object.entries(scene.controls).forEach(([key, value]) => this.automate(key, this.manual.controls[key] ?? value, duration, time))
    this.automate('tempo', this.manual.tempo ?? scene.tempo, duration, time)
    Object.entries(scene.cutoffs).forEach(([id, value]) => this.automate(`cutoff.${id}`, value, duration, time))
  }

  getSnapshot(time = Tone.now()) {
    if (!this.playing) return restSnapshot()
    const scene = this.displayScene
    return {
      playing: true, currentSection: scene.name, sectionIndex: scene.sectionIndex, sectionBar: scene.sectionBar,
      tempo: this.valueAt('tempo', time),
      controls: Object.fromEntries(['density', 'space', 'echo'].map(key => [key, this.valueAt(key, time)])),
      voices: voiceIds.map((id, index) => ({
        id, index, name: voiceNames[index], enabled: true,
        volume: this.valueAt(`level.${id}`, time),
        pattern: this.manual.patterns[id] ?? scene.patterns[id],
      })),
    }
  }

  start(onStep) {
    if (this.playing) return
    this.onStep = onStep
    const generation = ++this.generation
    this.playing = true
    this.stepCount = 0
    this.windPlayed = false
    this.tracks.clear()
    const time = Tone.now()
    const rest = restSnapshot()
    rest.voices.forEach(voice => this.tracks.set(`level.${voice.id}`, { from: voice.volume, to: voice.volume, time, duration: 0 }))
    Object.entries(rest.controls).forEach(([key, value]) => this.tracks.set(key, { from: value, to: value, time, duration: 0 }))
    this.tracks.set('tempo', { from: rest.tempo, to: rest.tempo, time, duration: 0 })
    this.tracks.set('cutoff.roots', { from: this.filters.roots.frequency.value, to: this.filters.roots.frequency.value, time, duration: 0 })
    this.tracks.set('cutoff.frost', { from: this.filters.frost.frequency.value, to: this.filters.frost.frequency.value, time, duration: 0 })
    Object.values(this.voices).forEach(voice => { voice.volume.value = 0 })
    this.displayScene = sceneForBar(0)
    this.applyScene(this.displayScene, time, true)
    this.windGate.gain.rampTo(this.windDetached ? 0 : 1, 0.035)
    this.masterGain.gain.rampTo(MASTER_GAIN, 0.08)
    if (this.loopId !== null) Tone.Transport.clear(this.loopId)
    Tone.Transport.position = 0
    this.loopId = Tone.Transport.scheduleRepeat((scheduledTime) => {
      if (!this.playing || generation !== this.generation) return
      const step = this.stepCount % 8
      if (step === 0) {
        this.windPlayed = false
        if (this.stepCount > 0) this.applyScene(sceneForBar(this.stepCount / 8), scheduledTime)
      }
      const scene = this.scene
      const sounding = this.playStep(step, scheduledTime)
      Tone.Draw.schedule(() => {
        if (!this.playing || generation !== this.generation) return
        this.displayScene = scene
        this.onStep(step, sounding)
      }, scheduledTime)
      this.stepCount += 1
    }, '8n')
    Tone.Transport.start('+0.05')
  }

  playStep(step, time) {
    const sounding = []
    voiceIds.forEach(id => {
      const pattern = this.manual.patterns[id] ?? this.scene.patterns[id]
      if (!pattern[step] || this.valueAt(`level.${id}`, time) < 0.015) return
      if (id === 'wind') {
        if (this.windDetached) return
        const density = this.valueAt('density', time)
        const lastWindStep = pattern.lastIndexOf(true)
        if (density <= 0 || (step !== lastWindStep || this.windPlayed) && Math.random() > 0.2 + density * 0.7) return
        this.windPlayed = true
        this.windFilter.frequency.rampTo(350 + density * 1600 + Math.random() * 700, 0.18, time)
        this.windPan.pan.rampTo(Math.random() * 1.5 - 0.75, 0.28, time)
        this.voices.wind.triggerAttackRelease(density < 0.35 ? '16n' : '8n', time, 0.15 + density * 0.65)
      } else {
        this.voices[id].triggerAttackRelease(this.scene.notes[id][step], definitions[id].duration, time, definitions[id].velocity)
      }
      sounding.push(id)
    })
    return sounding
  }

  toggleStep(id, step) {
    const nextPattern = [...(this.manual.patterns[id] ?? this.scene.patterns[id])]
    nextPattern[step] = !nextPattern[step]
    this.manual.patterns[id] = nextPattern
    if (nextPattern[step] && (this.manual.levels[id] ?? this.scene.levels[id]) === 0) this.setVolume(id, 0.5)
  }

  setVolume(id, value) {
    if (!this.playing) return
    const level = Math.round(clamp(value) * 4) / 4
    this.manual.levels[id] = level
    if (level > 0 && !(this.manual.patterns[id] ?? this.scene.patterns[id]).some(Boolean)) {
      this.manual.patterns[id] = [true, false, false, false, true, false, false, false]
    }
    this.automate(`level.${id}`, level, 0.12, Tone.now())
  }

  setControl(name, value) {
    if (!this.playing) return
    this.manual.controls[name] = clamp(value)
    this.automate(name, clamp(value), 0.08, Tone.now())
  }

  setTempo(value) {
    if (!this.playing) return
    this.manual.tempo = Math.max(48, Math.min(180, value))
    this.automate('tempo', this.manual.tempo, 0.12, Tone.now())
  }

  detachWind() {
    this.windDetached = true
    this.windGate?.gain.rampTo(0, 0.035)
  }

  stop() {
    this.windDetached = false
    this.playing = false
    this.generation += 1
    Tone.Transport.stop()
    Tone.Transport.position = 0
    if (this.loopId !== null) Tone.Transport.clear(this.loopId)
    this.loopId = null
    if (this.masterGain) this.masterGain.gain.rampTo(0, 0.05)
    Object.values(this.voices).forEach(voice => voice.triggerRelease?.(Tone.now()))
  }

  dispose() {
    this.stop()
    Object.values(this.voices).forEach(voice => voice.dispose())
    this.effects.forEach(effect => effect.dispose())
    this.voices = {}
    this.effects = []
    this.initialized = false
  }
}

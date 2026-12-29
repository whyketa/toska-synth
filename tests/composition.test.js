import { afterEach, beforeEach, expect, mock, test } from 'bun:test'
import { sceneForBar, totalBars, restSnapshot, voiceIds } from '../src/javascript/composition.js'

let now = 0
let tick
let draws = []
const transport = { bpm: null, clear: mock(() => {}), start() {}, stop() {}, scheduleRepeat(callback) { tick = callback; return 1 } }
function param(value = 0) {
  return { value, cancelAndHoldAtTime() {}, setValueAtTime: mock(() => {}), setValueCurveAtTime: mock(() => {}), rampTo: mock(() => {}) }
}
mock.module('tone', () => ({ Transport: transport, now: () => now, Draw: { schedule: callback => draws.push(callback) } }))
const { default: AudioEngine } = await import('../src/javascript/audioEngine.js')

function engineWithGraph() {
  const engine = new AudioEngine()
  engine.initialized = true
  engine.masterGain = { gain: param() }
  engine.sectionGains = Object.fromEntries(voiceIds.map(id => [id, { gain: param() }]))
  engine.voices = Object.fromEntries(voiceIds.map(id => [id, { volume: param(), triggerAttackRelease: mock(() => {}), triggerRelease() {} }]))
  engine.filters = { roots: { frequency: param(380) }, frost: { frequency: param(2600) } }
  engine.windGate = { gain: param(1) }
  engine.windFilter = { frequency: param() }
  engine.windPan = { pan: param() }
  engine.reverbs = [{ wet: param() }]
  engine.delay = { wet: param(), feedback: param() }
  engine.mistFilter = { frequency: param(20000) }
  return engine
}

beforeEach(() => { now = 0; draws = []; transport.bpm = param(72) })
afterEach(() => { tick = null })

test('the idle preview keeps its previous positions and all eyes closed', () => {
  const rest = restSnapshot()
  expect(rest.controls).toEqual({ density: 0.55, space: 0.6, echo: 0.25 })
  expect(rest.voices.map(voice => voice.volume)).toEqual([1, 0.75, 0.75, 0.75])
  expect(rest.voices.every(voice => voice.pattern.every(step => !step))).toBe(true)
  expect(rest.playing).toBe(false)
})

test('six composed parts end in silence and loop back to the beginning', () => {
  const states = Array.from({ length: totalBars }, (_, bar) => sceneForBar(bar))
  expect([...new Set(states.map(scene => scene.name))]).toHaveLength(6)
  expect(new Set(states.map(scene => scene.tempo)).size).toBeGreaterThan(3)
  expect(Object.values(states.at(-1).levels)).toEqual([0, 0, 0, 0])
  expect(sceneForBar(totalBars)).toEqual(sceneForBar(0))
  expect(states[4].notes.frost).not.toEqual(states[6].notes.frost)
  states.forEach(scene => voiceIds.forEach(id => {
    expect(scene.patterns[id]).toHaveLength(8)
    expect(scene.levels[id] * 4 % 1).toBe(0)
  }))
})

test('the first scene starts a complete score without manually selected eyes', () => {
  const engine = engineWithGraph()
  engine.start(() => {})
  tick(0.05)
  now = 1
  expect(engine.getSnapshot().voices[0].pattern).toEqual(sceneForBar(0).patterns.roots)
  expect(engine.getSnapshot().voices.map(voice => voice.volume)).toEqual([0.5, 0.25, 0, 0])
  expect(engine.voices.roots.triggerAttackRelease).toHaveBeenCalledTimes(1)
})

test('manual changes survive automatic bars and reset at the next section', () => {
  const engine = engineWithGraph()
  engine.start(() => {})
  tick(0.05)
  now = 1
  engine.setVolume('frost', 1)
  engine.setControl('space', 0.1)
  engine.setTempo(100)
  for (let step = 1; step <= 8; step += 1) tick(step)
  now = 10
  expect(engine.getSnapshot().voices[3].volume).toBe(1)
  expect(engine.getSnapshot().controls.space).toBeCloseTo(0.1)
  expect(engine.getSnapshot().tempo).toBe(100)
  for (let step = 9; step <= 32; step += 1) tick(step)
  draws.forEach(callback => callback())
  now = 40
  expect(engine.getSnapshot().sectionIndex).toBe(1)
  expect(engine.getSnapshot().voices[3].volume).toBe(0.5)
  expect(engine.getSnapshot().tempo).toBe(72)
})

test('an eye can bring a voice into a part where it is normally silent', () => {
  const engine = engineWithGraph()
  engine.start(() => {})
  engine.toggleStep('mud', 2)
  now = 1
  expect(engine.getSnapshot().voices[2].pattern[2]).toBe(true)
  expect(engine.getSnapshot().voices[2].volume).toBe(0.5)
  engine.playStep(2, now)
  expect(engine.voices.mud.triggerAttackRelease).toHaveBeenCalledTimes(1)
})

test('sound gain and the displayed mushroom volume follow the same easing', () => {
  const engine = engineWithGraph()
  engine.automate('level.roots', 1, 2, 10)
  const curve = engine.sectionGains.roots.gain.setValueCurveAtTime.mock.calls[0][0]
  const visibleLevel = engine.valueAt('level.roots', 11)
  expect(visibleLevel).toBe(0.5)
  expect(curve[16]).toBeCloseTo(Math.pow(10, (-30 + visibleLevel * 30) / 20))
})

test('Escape invalidates queued drawing callbacks and restores the idle state', () => {
  const engine = engineWithGraph()
  const onStep = mock(() => {})
  engine.start(onStep)
  tick(0.05)
  engine.stop()
  draws.forEach(callback => callback())
  expect(onStep).not.toHaveBeenCalled()
  expect(engine.getSnapshot()).toEqual(restSnapshot())
  expect(transport.clear).toHaveBeenCalledWith(1)
})

test('stump and crow have clearly different dry and maximum settings', () => {
  const engine = engineWithGraph()
  engine.start(() => {})
  engine.setControl('space', 1)
  engine.setControl('echo', 1)
  expect(engine.reverbs[0].wet.setValueCurveAtTime.mock.calls.at(-1)[0].at(-1)).toBeCloseTo(0.9)
  expect(engine.mistFilter.frequency.setValueCurveAtTime.mock.calls.at(-1)[0].at(-1)).toBeCloseTo(900)
  expect(engine.delay.wet.setValueCurveAtTime.mock.calls.at(-1)[0].at(-1)).toBeCloseTo(0.65)
  now = 1
  engine.setControl('echo', 0)
  expect(engine.delay.wet.setValueCurveAtTime.mock.calls.at(-1)[0].at(-1)).toBe(0)
  expect(engine.delay.feedback.setValueCurveAtTime.mock.calls.at(-1)[0].at(-1)).toBe(0)
})

test('spider density changes the intensity of wind and can suppress gusts', () => {
  const engine = engineWithGraph()
  engine.start(() => {})
  engine.manual.patterns.wind = Array(8).fill(true)
  engine.setVolume('wind', 1)
  engine.setControl('density', 0)
  now = 1
  engine.playStep(7, now)
  expect(engine.voices.wind.triggerAttackRelease).not.toHaveBeenCalled()
  engine.setControl('density', 1)
  now = 2
  engine.playStep(7, now)
  expect(engine.voices.wind.triggerAttackRelease).toHaveBeenCalledWith('8n', 2, 0.8)
})

test('a broken thread silences wind across sections until reset', () => {
  const engine = engineWithGraph()
  engine.start(() => {})
  engine.detachWind()
  expect(engine.windGate.gain.rampTo).toHaveBeenLastCalledWith(0, 0.035)
  engine.applyScene(sceneForBar(12), 1)
  engine.manual.patterns.wind = Array(8).fill(true)
  engine.setVolume('wind', 1)
  engine.setControl('density', 1)
  now = 5
  expect(engine.playStep(7, now)).not.toContain('wind')
  expect(engine.voices.wind.triggerAttackRelease).not.toHaveBeenCalled()
  engine.stop()
  engine.start(() => {})
  expect(engine.windGate.gain.rampTo).toHaveBeenLastCalledWith(1, 0.035)
  expect(engine.windDetached).toBe(false)
})

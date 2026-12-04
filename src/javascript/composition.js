export const voiceIds = ['roots', 'wind', 'mud', 'frost']
export const voiceNames = ['КОРНИ', 'ВЕТЕР', 'ГРЯЗЬ', 'ИНЕЙ']
export const pattern = (steps) => [...steps].map(step => step === '1')

export const sections = [
  { name: 'Пробуждение', bars: 4, tempo: 62, levels: [0.5, 0.25, 0, 0], density: 0.25, space: 0.5, echo: 0,
    rootsCutoff: 280, frostCutoff: 1600, patterns: ['10001000', '00100010', '00000000', '00000000'] },
  { name: 'Тема', bars: 8, tempo: 72, levels: [0.75, 0.5, 0, 0.5], density: 0.5, space: 0.5, echo: 0.25,
    rootsCutoff: 420, frostCutoff: 2800, patterns: ['10010010', '01000101', '00000000', '10100110'] },
  { name: 'Переход', bars: 4, tempo: 66, levels: [0.5, 0.5, 0.25, 0.25], density: 0.65, space: 0.75, echo: 0.5,
    rootsCutoff: 350, frostCutoff: 2100, patterns: ['10000010', '00100100', '00010001', '10001000'] },
  { name: 'Кульминация', bars: 8, tempo: 88, levels: [0.75, 0.75, 0.75, 1], density: 0.85, space: 0.5, echo: 0.75,
    rootsCutoff: 750, frostCutoff: 6000, patterns: ['10101010', '11010111', '10011010', '11101101'] },
  { name: 'Окончание', bars: 4, tempo: 72, levels: [0.5, 0.25, 0.25, 0.5], density: 0.35, space: 0.75, echo: 1,
    rootsCutoff: 380, frostCutoff: 2400, patterns: ['10001000', '00010010', '10000000', '10010100'] },
  { name: 'Затихание', bars: 4, tempo: 56, levels: [0.5, 0.25, 0, 0.25], density: 0.2, space: 1, echo: 1,
    rootsCutoff: 240, frostCutoff: 1400, patterns: ['10000000', '00001000', '00000000', '10000000'] },
]

const phrases = [
  { bass: ['D2', 'D2', 'A2', 'D3'], melody: ['D5', 'Eb5', 'A4', 'D5', 'C5', 'Eb5', 'D5', 'A4'], drum: 'D1' },
  { bass: ['C2', 'C2', 'G2', 'C3'], melody: ['C5', 'D5', 'G4', 'A4', 'Eb5', 'D5', 'C5', 'A4'], drum: 'C1' },
  { bass: ['Eb2', 'Eb2', 'Bb2', 'Eb3'], melody: ['Eb5', 'F5', 'Bb4', 'A4', 'G5', 'F5', 'Eb5', 'D5'], drum: 'Eb1' },
  { bass: ['A1', 'A1', 'E2', 'A2'], melody: ['A4', 'Bb4', 'E5', 'D5', 'C5', 'Bb4', 'A4', 'Eb5'], drum: 'A0' },
]

export const totalBars = sections.reduce((sum, section) => sum + section.bars, 0)

export function sceneForBar(absoluteBar) {
  let sectionBar = absoluteBar % totalBars
  let sectionIndex = 0
  while (sectionBar >= sections[sectionIndex].bars) {
    sectionBar -= sections[sectionIndex].bars
    sectionIndex += 1
  }
  const section = sections[sectionIndex]
  const phraseIndex = sectionIndex === 0 || sectionIndex === 5 ? 0 : Math.floor(sectionBar / 2) % phrases.length
  const phrase = phrases[phraseIndex]
  const patterns = Object.fromEntries(voiceIds.map((id, index) => [id, pattern(section.patterns[index])]))
  if ([1, 3].includes(sectionIndex) && sectionBar % 2 === 1) {
    patterns.frost = pattern(sectionIndex === 3 ? '11011011' : '10011001')
  }
  const levels = [...section.levels]
  if (sectionIndex === 5) {
    levels[0] = [0.5, 0.25, 0.25, 0][sectionBar]
    levels[1] = sectionBar < 2 ? 0.25 : 0
    levels[3] = sectionBar === 0 ? 0.25 : 0
  }
  return {
    sectionIndex, sectionBar, name: section.name, tempo: section.tempo,
    levels: Object.fromEntries(voiceIds.map((id, index) => [id, levels[index]])),
    controls: { density: sectionIndex === 5 ? Math.max(0, 0.2 - sectionBar * 0.07) : section.density, space: section.space, echo: section.echo },
    patterns,
    notes: {
      roots: Array.from({ length: 8 }, (_, step) => phrase.bass[Math.floor(step / 2)]),
      mud: Array(8).fill(phrase.drum),
      frost: sectionIndex === 2 ? [...phrase.melody].reverse() : [...phrase.melody],
    },
    cutoffs: { roots: section.rootsCutoff, frost: section.frostCutoff },
  }
}

export const ease = (value) => value * value * (3 - 2 * value)

export function restSnapshot() {
  return {
    playing: false, sectionIndex: -1, sectionBar: -1, currentSection: '', tempo: 72,
    controls: { density: 0.55, space: 0.6, echo: 0.25 },
    voices: voiceIds.map((id, index) => ({ id, index, name: voiceNames[index], enabled: true, volume: index === 0 ? 1 : 0.75, pattern: Array(8).fill(false) })),
  }
}

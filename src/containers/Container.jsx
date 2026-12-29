import React, { PureComponent } from 'react'
import BirchVoice from '../components/BirchVoice/BirchVoice.jsx'
import ForestEffects from '../components/ForestEffects/ForestEffects.jsx'
import AudioEngine from '../javascript/audioEngine.js'
import { restSnapshot } from '../javascript/composition.js'

export default class Container extends PureComponent {
  constructor(props) {
    super(props)
    this.state = { detachedAt: null, resetId: 0, ...restSnapshot(), starting: false, currentStep: -1, soundingVoices: [] }
    this.audio = new AudioEngine()
    this.starting = false
    this.startRequest = 0
    this.frame = null
    this.lastFrame = 0
  }

  componentDidMount() { window.addEventListener('keydown', this.handleKeyDown) }
  componentWillUnmount() {
    window.removeEventListener('keydown', this.handleKeyDown)
    this.startRequest += 1
    cancelAnimationFrame(this.frame)
    this.audio.dispose()
  }

  updateFrame = (timestamp) => {
    if (!this.audio.playing) return
    if (timestamp - this.lastFrame >= 40) {
      this.lastFrame = timestamp
      this.setState(this.audio.getSnapshot())
    }
    this.frame = requestAnimationFrame(this.updateFrame)
  }

  startPlayback = async () => {
    if (this.audio.playing || this.starting) return
    const request = ++this.startRequest
    this.starting = true
    this.setState({ starting: true })
    try {
      await this.audio.initialize()
      if (request !== this.startRequest) return
      this.audio.start((currentStep, soundingVoices) => this.setState({ currentStep, soundingVoices }))
      this.setState({ ...this.audio.getSnapshot(), starting: false })
      this.frame = requestAnimationFrame(this.updateFrame)
    } catch (error) {
      if (request === this.startRequest) this.setState({ starting: false })
      console.error('Не удалось запустить звук:', error)
    } finally {
      if (request === this.startRequest) this.starting = false
    }
  }

  handleSceneClick = (event) => {
    if (this.audio.playing) return
    event.stopPropagation()
    event.preventDefault()
    this.startPlayback()
  }

  stopPlayback = () => {
    this.startRequest += 1
    this.starting = false
    cancelAnimationFrame(this.frame)
    this.audio.stop()
    this.setState(state => ({ ...restSnapshot(), detachedAt: null, resetId: state.resetId + 1,
      starting: false, currentStep: -1, soundingVoices: [] }))
  }

  handleKeyDown = (event) => {
    if (event.code === 'Escape') {
      event.preventDefault()
      this.stopPlayback()
    } else if (['Space', 'Backspace'].includes(event.code)) {
      event.preventDefault()
      if (!this.audio.playing) return
      this.audio.setTempo(this.audio.getSnapshot().tempo + (event.code === 'Space' ? 2 : -2))
    }
  }

  handleStepToggle = (voiceId, step) => {
    if (!this.audio.playing) return
    this.audio.toggleStep(voiceId, step)
    this.setState(this.audio.getSnapshot())
  }

  handleVolumeChange = (voiceId, value) => {
    if (!this.audio.playing) return
    this.audio.setVolume(voiceId, value)
    this.setState(this.audio.getSnapshot())
  }

  detachSpider = (position) => {
    this.audio.detachWind()
    this.setState({ detachedAt: position })
  }

  handleControlChange = (name, value) => {
    if (!this.audio.playing) return
    this.audio.setControl(name, value)
    this.setState(this.audio.getSnapshot())
  }

  render() {
    const { voices, controls, playing, starting, currentStep, soundingVoices, sectionIndex, sectionBar } = this.state
    return (
      <main className="Container" onClickCapture={this.handleSceneClick} aria-busy={starting}>
        <section className="ForestScene" aria-label="Берёзовая роща-секвенсор" data-playing={playing} data-section={sectionIndex} data-bar={sectionBar}>
          <ForestEffects key={this.state.resetId} controls={controls} onChange={this.handleControlChange}
            detachedAt={this.state.detachedAt} onDetach={this.detachSpider} />
          {voices.map(voice => (
            <BirchVoice
              key={voice.id} voice={voice} playing={playing} currentStep={currentStep}
              sounding={soundingVoices.includes(voice.id) && !(voice.id === 'wind' && this.state.detachedAt !== null)}
              echo={controls.echo} onEchoChange={value => this.handleControlChange('echo', value)}
              onStepToggle={this.handleStepToggle} onVolumeChange={this.handleVolumeChange}
            />
          ))}
        </section>
      </main>
    )
  }
}

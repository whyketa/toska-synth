import classnames from 'classnames'
import React, { PureComponent, useEffect, useRef, useState } from 'react'
import treeOpen1 from '../../assets/forest/tree-open-1.png'
import treeOpen2 from '../../assets/forest/tree-open-2.png'
import treeOpen4 from '../../assets/forest/tree-open-4.png'
import treeClosed1 from '../../assets/forest/tree-closed-1.png'
import treeClosed2 from '../../assets/forest/tree-closed-2.png'
import treeClosed4 from '../../assets/forest/tree-closed-4.png'
import mushroom1 from '../../assets/forest/mushroom-1.png'
import mushroom2 from '../../assets/forest/mushroom-2.png'
import mushroom3 from '../../assets/forest/mushroom-3.png'
import mushroom4 from '../../assets/forest/mushroom-4.png'
import crowBirch1 from '../../assets/forest/crow-frames/crow-open-1.png'
import crowBirch2 from '../../assets/forest/crow-frames/crow-open-2.png'
import crowBirch3 from '../../assets/forest/crow-frames/crow-open-3.png'
import crowBirch4 from '../../assets/forest/crow-frames/crow-open-4.png'
import crowBirch5 from '../../assets/forest/crow-frames/crow-open-5.png'
import crowBirchClosed1 from '../../assets/forest/crow-frames/crow-closed-1.png'
import crowOriginals from '../../assets/forest/crow-frames/originals.json'
import { eyeLayouts, crowEyes } from './eyeLayouts.js'

const openTrees = [treeOpen4, treeOpen2, null, treeOpen1]
const closedTrees = [treeClosed4, treeClosed2, null, treeClosed1]
const mushrooms = [mushroom1, mushroom3, mushroom2, mushroom4]
// Each point lies inside the trunk in the same artwork coordinates as the eyes.
// The rotation origin is inside the stem of the corresponding mushroom PNG.
const mushroomAnchors = [
  { x: 319, y: 280, originX: '48%', originY: '94%', raised: 20, lowered: 145, size: 'min(24svh, 18vw)' },
  { x: 246, y: 258, originX: '60%', originY: '90%', raised: 42, lowered: 152, size: 'min(24svh, 18vw)' },
  { x: 235, y: 970, originX: '48%', originY: '92%', raised: -55, lowered: -145, size: 'min(18svh, 14vw)' },
  { x: 47, y: 355, originX: '50%', originY: '94%', raised: -23, lowered: -150, size: 'min(20svh, 15vw)' },
]
const crowBirchOpenStates = [crowBirch1, crowBirch2, crowBirch3, crowBirch4, crowBirch5].map((src, index) => ({ src, ...crowOriginals.open[index] }))
const treeFrames = [...openTrees, ...closedTrees, ...crowBirchOpenStates.map(frame => frame.src), crowBirchClosed1].filter(Boolean)
const frameLoads = new Map()

function loadTreeFrame(src) {
  if (!frameLoads.has(src)) {
    const loading = new Promise((resolve, reject) => {
      const image = new Image()
      image.onload = async () => {
        try { await image.decode() } catch {}
        resolve(image)
      }
      image.onerror = reject
      image.src = src
    })
    frameLoads.set(src, loading)
    loading.catch(() => frameLoads.delete(src))
  }
  return frameLoads.get(src)
}

function EyeLids({ voiceIndex, eyes, closedSrc, openEyes, pulseStep }) {
  const layout = eyeLayouts[voiceIndex]
  return eyes.map(([x, y, width, height], step) => {
    const [closedX, closedY, closedWidth] = layout.closed[step]
    const scaleX = width / closedWidth
    const scaleY = scaleX
    const maskId = `tree-${voiceIndex}-lid-${step}`
    const gradientId = `${maskId}-edge`
    return (
      <g key={step} className="EyeClosedPatch" data-eye={step + 1} data-open={openEyes[step]} data-sounding={pulseStep === step && openEyes[step]}>
        <defs>
          <radialGradient id={gradientId}>
            <stop offset="0.78" stopColor="white" />
            <stop offset="1" stopColor="black" />
          </radialGradient>
          <mask id={maskId} maskUnits="userSpaceOnUse" x={x - width} y={y - height} width={width * 2} height={height * 2} style={{ maskType: 'luminance' }}>
            <ellipse cx={x} cy={y} rx={width * .6} ry={height * .75} fill={`url(#${gradientId})`} />
            <ellipse className={`EyeAperture${pulseStep === step && openEyes[step] ? ' EyeBeat' : ''}`} cx={x} cy={y} rx={width * .8} fill="black" style={{ ry: `${openEyes[step] ? height : 0}px`, '--eye-height': `${height}px` }} />
          </mask>
        </defs>
        <g mask={`url(#${maskId})`}>
          <image href={closedSrc} width={layout.closedWidth} height={layout.closedHeight}
            transform={`translate(${x - closedX * scaleX} ${y - closedY * scaleY}) scale(${scaleX} ${scaleY})`} />
        </g>
      </g>
    )
  })
}

function TreeArtwork({ voiceIndex, crowPose, openEyes, pulseStep }) {
  const crow = voiceIndex === 2
  const src = crow ? crowBirchOpenStates[crowPose] : openTrees[voiceIndex]
  const [displayedFrame, setDisplayedFrame] = useState(src)

  useEffect(() => {
    treeFrames.forEach((frame) => { loadTreeFrame(frame).catch(() => {}) })
  }, [])

  useEffect(() => {
    let active = true
    loadTreeFrame(crow ? src.src : src).then(() => {
      if (active) setDisplayedFrame(src)
    }).catch(() => {})
    return () => { active = false }
  }, [src, crow])

  const layout = eyeLayouts[voiceIndex]
  const eyes = crow ? crowEyes(displayedFrame, crowBirchOpenStates[0]) : layout.open
  const silhouetteId = `tree-${voiceIndex}-silhouette`

  if (!crow) return (
    <svg className="TreeArt" viewBox={`0 0 ${layout.width} ${layout.height}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <mask id={silhouetteId} maskUnits="userSpaceOnUse" x="0" y="0" width={layout.width} height={layout.height} style={{ maskType: 'alpha' }}>
          <image href={displayedFrame} width={layout.width} height={layout.height} />
        </mask>
      </defs>
      <image href={displayedFrame} width={layout.width} height={layout.height} />
      <g mask={`url(#${silhouetteId})`}>
        <EyeLids voiceIndex={voiceIndex} eyes={eyes} closedSrc={closedTrees[voiceIndex]} openEyes={openEyes} pulseStep={pulseStep} />
      </g>
    </svg>
  )

  return (
    <svg
      className="TreeArt TreeCrowArt"
      viewBox={`${crowOriginals.minX} 0 ${crowOriginals.width} ${crowOriginals.height}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      style={{
        '--crow-aspect': crowOriginals.width / crowOriginals.height,
        '--crow-anchor-offset': (crowOriginals.anchorX - crowOriginals.minX) / crowOriginals.height,
      }}
    >
      <defs>
        <clipPath id="crow-original-outline"><path d={displayedFrame.clip} /></clipPath>
        <mask id={silhouetteId} maskUnits="userSpaceOnUse" x="0" y="0" width={displayedFrame.width} height={displayedFrame.height} style={{ maskType: 'alpha' }}>
          <image href={displayedFrame.src} width={displayedFrame.width} height={displayedFrame.height} clipPath="url(#crow-original-outline)" />
        </mask>
      </defs>
      <g transform={displayedFrame.transform}>
        <image href={displayedFrame.src} width={displayedFrame.width} height={displayedFrame.height} clipPath="url(#crow-original-outline)" />
        <g mask={`url(#${silhouetteId})`}>
          <EyeLids voiceIndex={voiceIndex} eyes={eyes} closedSrc={crowBirchClosed1} openEyes={openEyes} pulseStep={pulseStep} />
        </g>
      </g>
    </svg>
  )
}

function MushroomLever({ voice, onChange }) {
  const drag = useRef(null)
  const anchor = mushroomAnchors[voice.index]
  const level = Math.round(voice.volume * 4)
  const setLevel = (value) => onChange(voice.id, Math.max(0, Math.min(4, value)) / 4)
  const angle = anchor.lowered + (anchor.raised - anchor.lowered) * level / 4

  return (
    <div
      className="TreeVolume"
      role="slider"
      tabIndex={0}
      aria-label={`Громкость голоса ${voice.name}, пять положений`}
      aria-valuemin={0}
      aria-valuemax={4}
      aria-valuenow={level}
      aria-valuetext={level === 0 ? 'Без звука' : `${level * 25}%`}
      aria-orientation="vertical"
      style={{
        ...treePoint(voice.index, anchor.x, anchor.y),
        '--mushroom-origin-x': anchor.originX,
        '--mushroom-origin-y': anchor.originY,
        '--mushroom-size': anchor.size,
        '--mushroom-angle': `${angle}deg`,
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { pointerId: event.pointerId, y: event.clientY, level, travel: Math.max(100, window.innerHeight * 0.2) }
      }}
      onPointerMove={(event) => {
        const active = drag.current
        if (!active || active.pointerId !== event.pointerId) return
        setLevel(Math.round(active.level + (active.y - event.clientY) / active.travel * 4))
      }}
      onPointerUp={() => { drag.current = null }}
      onPointerCancel={() => { drag.current = null }}
      onKeyDown={(event) => {
        const nextLevel = { ArrowUp: level + 1, ArrowRight: level + 1, ArrowDown: level - 1, ArrowLeft: level - 1, Home: 0, End: 4 }[event.key]
        if (nextLevel === undefined) return
        event.preventDefault()
        setLevel(nextLevel)
      }}
    >
      <img className="MushroomArt" src={mushrooms[voice.index]} alt="" draggable="false" />
    </div>
  )
}

// The crow artwork keeps its aspect ratio and is aligned to the first frame.
const [offsetX, offsetY, scale] = crowBirchOpenStates[0].transform.match(/-?\d+(?:\.\d+)?/g).map(Number)

function treePoint(voiceIndex, x, y) {
  const layout = eyeLayouts[voiceIndex]
  if (voiceIndex !== 2) return {
    left: `${x / layout.width * 100}%`, top: `${y / layout.height * 100}%`,
  }
  return {
    left: `calc(92% + 100.8svh * ${(x * scale + offsetX - crowOriginals.anchorX) / crowOriginals.height})`,
    top: `calc(-0.4% + 100.8svh * ${(y * scale + offsetY) / crowOriginals.height})`,
  }
}

function eyeHitStyle(voiceIndex, step) {
  const layout = eyeLayouts[voiceIndex]
  const [x, y, width, height] = layout.open[step]
  const position = treePoint(voiceIndex, x, y)
  if (voiceIndex !== 2) return {
    ...position,
    width: `${width / layout.width * 100}%`, height: `${height / layout.height * 100}%`,
  }
  return {
    ...position,
    width: `calc(100.8svh * ${width * scale / crowOriginals.height})`,
    height: `calc(100.8svh * ${height * scale / crowOriginals.height})`,
  }
}

export default class BirchVoice extends PureComponent {
  render() {
    const {
      voice, playing, currentStep, onStepToggle, onVolumeChange,
      onEchoChange, echo, sounding = false
    } = this.props
    const classes = classnames('BirchVoice', `voice-${voice.index + 1}`, { active: voice.enabled })
    const audible = playing && voice.enabled && voice.volume > 0 && voice.pattern.some(Boolean)
    const crowPose = Math.round(echo * 4)
    const openEyes = voice.pattern.map(enabled => audible && enabled)

    return (
      <section className={classes} aria-label={`Голос ${voice.name}`}>
        <div className="TreeTrunk">
          <TreeArtwork voiceIndex={voice.index} crowPose={crowPose} openEyes={openEyes} pulseStep={sounding ? currentStep : -1} />
          <div className="EyeColumn" aria-label={`${voice.name}: шаги секвенции`}>
            {voice.pattern.map((enabled, step) => (
              <button
                key={`${voice.id}-${step}`}
                className={`StepHit${currentStep === step ? ' current' : ''}`}
                type="button"
                style={eyeHitStyle(voice.index, step)}
                aria-label={`${voice.name}, глаз ${step + 1}, ${enabled ? 'выключить шаг' : 'включить шаг'}`}
                aria-pressed={enabled}
                onClick={() => onStepToggle(voice.id, step)}
              />
            ))}
          </div>
          {voice.index === 2 && (
            <button
              className="CrowTrigger"
              type="button"
              aria-label="Ворона: изменить эхо"
              onClick={() => onEchoChange(((crowPose + 1) % crowBirchOpenStates.length) / 4)}
            />
          )}
          <MushroomLever voice={voice} onChange={onVolumeChange} />
        </div>

      </section>
    )
  }
}

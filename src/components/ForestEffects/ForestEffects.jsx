import React, { useEffect, useRef } from 'react'
import spiderImage from '../../assets/forest/spider-hanging.png'
import stumpImage from '../../assets/forest/stump.png'

const clamp = (value) => Math.min(1, Math.max(0, value))

export default function ForestEffects({ controls, onChange, detachedAt, onDetach }) {
  const drag = useRef(null)
  const taps = useRef([])
  const detached = detachedAt !== null

  useEffect(() => {
    const move = (event) => {
      const active = drag.current
      if (!active || active.pointerId !== event.pointerId) return
      if (Math.hypot(event.clientX - active.startX, event.clientY - active.startY) > 5) active.moved = true
      if (!active.moved) return
      const direction = active.control === 'density' ? 1 : -1
      onChange(active.control, clamp(active.startValue + direction * (event.clientY - active.startY) / active.travel))
    }
    const finish = (event) => {
      const active = drag.current
      if (!active || active.pointerId !== event.pointerId) return
      drag.current = null
      if (active.control === 'density') {
        const now = event.timeStamp
        if (event.type !== 'pointerup' || active.moved || !active.onSpider ||
            Math.hypot(event.clientX - active.startX, event.clientY - active.startY) > 5 ||
            now - active.started > 500) {
          taps.current = []
          return
        }
        taps.current = taps.current.filter(time => now - time <= 1000)
        taps.current.push(now)
        if (taps.current.length === 3) {
          taps.current = []
          onDetach(active.startValue)
        }
        return
      }
      if (event.type === 'pointerup' && !active.moved) {
        const nextPosition = (Math.round(active.startValue * 4) + 1) % 5
        onChange(active.control, nextPosition / 4)
      }
    }
    const resetTaps = event => {
      if (!event.target.closest?.('.SpiderDragHandle')) taps.current = []
    }
    window.addEventListener('pointerdown', resetTaps, true)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    return () => {
      window.removeEventListener('pointerdown', resetTaps, true)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
    }
  }, [onChange, onDetach])

  const startDrag = (event, control) => {
    if (event.button !== undefined && event.button !== 0) return
    if (drag.current || event.isPrimary === false) return
    const box = event.currentTarget.getBoundingClientRect()
    event.preventDefault()
    try { event.currentTarget.setPointerCapture?.(event.pointerId) } catch {}
    const stage = event.currentTarget.closest('.EnvironmentStage')
    drag.current = {
      control,
      pointerId: event.pointerId,
      started: event.timeStamp,
      startX: event.clientX,
      startY: event.clientY,
      onSpider: event.clientY >= box.top + box.height * 0.68 &&
        Math.abs(event.clientX - box.left - box.width / 2) <= box.width * 0.35,
      startValue: controls[control],
      moved: false,
      travel: Math.max(stage?.getBoundingClientRect().height || window.innerHeight, 1) * (control === 'density' ? 0.24 : 0.4),
    }
  }

  const handleKeyDown = (event, control) => {
    const direction = control === 'density' ? -1 : 1
    let delta = 0
    if (event.key === 'ArrowUp') delta = 0.04 * direction
    if (event.key === 'ArrowDown') delta = -0.04 * direction
    if (event.key === 'ArrowRight') delta = 0.04
    if (event.key === 'ArrowLeft') delta = -0.04
    if (event.key === 'Home') delta = -controls[control]
    if (event.key === 'End') delta = 1 - controls[control]
    if (!delta) return
    event.preventDefault()
    onChange(control, clamp(controls[control] + delta))
  }

  const dragProps = (control, label, positionStyle = {}) => ({
    role: 'slider',
    tabIndex: 0,
    'aria-label': label,
    'aria-valuemin': 0,
    'aria-valuemax': 100,
    'aria-valuenow': Math.round(controls[control] * 100),
    'aria-orientation': 'vertical',
    onPointerDown: (event) => startDrag(event, control),
    onKeyDown: (event) => handleKeyDown(event, control),
    style: { '--control-value': controls[control], ...positionStyle },
  })

  return (
    <div className="EnvironmentColumn" aria-label="Лесные эффекты">
      <div className="EnvironmentStage">
        <div
          className={detached ? 'SpiderDragHandle is-detached' : 'SpiderDragHandle'}
          {...(detached
            ? { 'aria-hidden': true, style: { '--control-value': detachedAt } }
            : dragProps('density', 'Паук — сила ветра'))}
        >
          {detached && <img className="BrokenThread" src={spiderImage} alt="" draggable="false" />}
          <img className="SpiderSprite" src={spiderImage} alt="Паук на нити" draggable="false" />
        </div>
        <div
          className="StumpDragHandle"
          {...dragProps('space', 'Пень — уровень тумана')}
        >
          <img className="StumpArt" src={stumpImage} alt="Пень" draggable="false" />
        </div>
      </div>
    </div>
  )
}

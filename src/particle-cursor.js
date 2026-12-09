// ============================================================================
// Particle Cursor — 168-particle arrow with 180ms outer trail,
// 9-particle hotspot anchor while pressed, and radial click embers.
// ============================================================================

const CURSOR_SIZE = 72
const PARTICLE_COUNT = 168
const CURSOR_HOTSPOT = { x: 28, y: 22 }
const CURSOR_CENTER = { x: 35, y: 37 }
const CURSOR_OUTER_RADIUS = 15
const TRAIL_DURATION_MS = 180

const ANCHOR_OFFSETS = [
  [0, 0],
  [1.6, 0],
  [0, 1.6],
  [1.6, 1.6],
  [-1.6, 0],
  [0, -1.6],
  [3.2, 1.6],
  [1.6, 3.2],
  [-1.6, -1.6],
]

const CURSOR_OUTLINE = [
  [28, 22],
  [28, 42],
  [33, 37],
  [36, 45],
  [41, 43],
  [38, 35],
  [46, 35],
]

function isInsideOutline(x, y) {
  let inside = false
  for (let i = 0, prev = CURSOR_OUTLINE.length - 1; i < CURSOR_OUTLINE.length; prev = i++) {
    const [x1, y1] = CURSOR_OUTLINE[i]
    const [x2, y2] = CURSOR_OUTLINE[prev]
    const crosses = y1 > y !== y2 > y
    const edgeX = ((x2 - x1) * (y - y1)) / (y2 - y1) + x1
    if (crosses && x < edgeX) inside = !inside
  }
  return inside
}

const ORIGINS = (() => {
  const pts = []
  for (let y = 23; y < 46; y += 1.6) {
    for (let x = 28; x < 47; x += 1.6) {
      if (isInsideOutline(x, y)) pts.push({ x, y })
    }
  }
  return Array.from({ length: PARTICLE_COUNT }, (_, i) => pts[Math.floor((i / PARTICLE_COUNT) * pts.length)])
})()

export function mountParticleCursor(canvas) {
  const desktopPointer = window.matchMedia('(hover: hover) and (pointer: fine)')
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const ctx = canvas.getContext('2d')
  if (!ctx) return { destroy() {} }

  let frame = null
  let visible = false
  let pressed = false
  let pressOpacity = 1
  let pointer = { x: -CURSOR_SIZE, y: -CURSOR_SIZE }
  let prevFrameTime = null
  let reformProgress = 1
  let disposed = false
  const bursts = []
  const history = []

  const anchorIndices = ORIGINS.map(({ x, y }, index) => ({
    index,
    dist: Math.hypot(x - CURSOR_HOTSPOT.x, y - CURSOR_HOTSPOT.y),
  }))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, ANCHOR_OFFSETS.length)
    .map(({ index }) => index)

  const particles = ORIGINS.map(({ x, y }, index) => {
    const slot = anchorIndices.indexOf(index)
    return {
      originX: x,
      originY: y,
      x,
      y,
      vx: 0,
      vy: 0,
      size: index % 9 === 0 ? 1.75 : 1.35,
      phase: index * 0.79,
      renderX: -CURSOR_SIZE,
      renderY: -CURSOR_SIZE,
      anchor:
        slot === -1
          ? null
          : {
              x: CURSOR_HOTSPOT.x + ANCHOR_OFFSETS[slot][0],
              y: CURSOR_HOTSPOT.y + ANCHOR_OFFSETS[slot][1],
            },
    }
  })

  const isEnabled = () => desktopPointer.matches && !reducedMotion.matches

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = window.innerWidth * dpr
    canvas.height = window.innerHeight * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  const updateCapability = () => {
    const active = isEnabled()
    document.documentElement.classList.toggle('particle-cursor-active', active)
    if (!active) {
      pressed = false
      pressOpacity = 1
      reformProgress = 1
      bursts.length = 0
      canvas.style.opacity = '0'
      for (const p of particles) {
        p.x = p.originX
        p.y = p.originY
        p.vx = 0
        p.vy = 0
      }
      return
    }
    start()
  }

  const onMove = (event) => {
    const t = event.timeStamp || performance.now()
    pointer = { x: event.clientX, y: event.clientY }
    history.push({ x: pointer.x, y: pointer.y, time: t })
    while (history.length > 1 && history[0].time < t - TRAIL_DURATION_MS) {
      history.shift()
    }
    visible = true
  }

  const onDown = () => {
    if (!isEnabled()) return
    pressed = true
    for (const p of particles) {
      p.x = p.originX
      p.y = p.originY
      p.vx = 0
      p.vy = 0
      if (p.anchor) continue
      const dx = p.x - CURSOR_CENTER.x
      const dy = p.y - CURSOR_CENTER.y
      const dist = Math.hypot(dx, dy) || 1
      p.vx += (dx / dist) * 5.4
      p.vy += (dy / dist) * 5.4
    }
  }

  const onUp = () => {
    if (!isEnabled() || !pressed) return
    pressed = false
    reformProgress = 0
    if (pressOpacity > 0.01) {
      bursts.push({
        opacity: pressOpacity,
        particles: particles
          .filter((p) => !p.anchor)
          .map(({ renderX, renderY, vx, vy, size, phase }) => ({
            x: renderX,
            y: renderY,
            vx,
            vy,
            size,
            phase,
          })),
      })
    }
    for (const p of particles) {
      p.x = CURSOR_CENTER.x
      p.y = CURSOR_CENTER.y
      p.vx = 0
      p.vy = 0
    }
  }

  const pointerAt = (targetTime) => {
    if (!history.length || targetTime >= history[history.length - 1].time) return pointer
    const oldest = history[0]
    if (targetTime <= oldest.time) return oldest
    for (let i = history.length - 1; i > 0; i--) {
      const before = history[i - 1]
      const after = history[i]
      if (targetTime < before.time || targetTime > after.time) continue
      const ratio = (targetTime - before.time) / Math.max(0.001, after.time - before.time)
      return {
        x: before.x + (after.x - before.x) * ratio,
        y: before.y + (after.y - before.y) * ratio,
      }
    }
    return oldest
  }

  const render = (time) => {
    frame = null
    if (!isEnabled() || document.hidden) {
      canvas.style.opacity = '0'
      return
    }
    frame = requestAnimationFrame(render)
    const frameScale = prevFrameTime ? Math.min(2.5, Math.max(0.5, (time - prevFrameTime) / 16.67)) : 1
    prevFrameTime = time

    canvas.style.opacity = visible ? '1' : '0'
    const cursorX = pointer.x - CURSOR_HOTSPOT.x
    const cursorY = pointer.y - CURSOR_HOTSPOT.y
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)

    pressOpacity += ((pressed ? 0 : 1) - pressOpacity) * (pressed ? 0.055 : 0.09)
    if (!pressed && reformProgress < 1) {
      reformProgress = Math.min(1, reformProgress + 0.075 * frameScale)
    }

    const styles = getComputedStyle(document.documentElement)
    const inkColor = styles.getPropertyValue('--text-heading').trim() || '#f5efe4'
    const accentColor = styles.getPropertyValue('--accent').trim() || '#e8b566'

    // Residual radial click bursts in amber accent
    ctx.fillStyle = accentColor
    for (let i = bursts.length - 1; i >= 0; i--) {
      const burst = bursts[i]
      burst.opacity *= 0.95
      if (burst.opacity < 0.01) {
        bursts.splice(i, 1)
        continue
      }
      for (const p of burst.particles) {
        p.vx *= 0.88
        p.vy *= 0.88
        p.x += p.vx
        p.y += p.vy
        ctx.globalAlpha = (0.48 + (Math.sin(time * 0.004 + p.phase) + 1) * 0.2) * burst.opacity
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size)
      }
    }

    if (visible) {
      for (const p of particles) {
        const lag = Math.min(
          1,
          Math.hypot(p.originX - CURSOR_CENTER.x, p.originY - CURSOR_CENTER.y) / CURSOR_OUTER_RADIUS
        )
        const slow = Math.pow(Math.max(0, (lag - 0.25) / 0.75), 0.42)
        let drawX
        let drawY

        if (pressed && p.anchor) {
          const pull = 1 - Math.pow(0.65, frameScale)
          p.x += (p.anchor.x - p.x) * pull
          p.y += (p.anchor.y - p.y) * pull
          drawX = cursorX + p.x
          drawY = cursorY + p.y
        } else if (pressed) {
          p.vx *= Math.pow(0.78, frameScale)
          p.vy *= Math.pow(0.78, frameScale)
          p.x += p.vx * frameScale
          p.y += p.vy * frameScale
          drawX = cursorX + p.x
          drawY = cursorY + p.y
        } else if (reformProgress < 1) {
          const expand = 1 - Math.pow(1 - reformProgress, 3)
          drawX = cursorX + CURSOR_CENTER.x + (p.originX - CURSOR_CENTER.x) * expand
          drawY = cursorY + CURSOR_CENTER.y + (p.originY - CURSOR_CENTER.y) * expand
        } else {
          const trail = pointerAt(time - slow * TRAIL_DURATION_MS)
          drawX = trail.x - CURSOR_HOTSPOT.x + p.originX
          drawY = trail.y - CURSOR_HOTSPOT.y + p.originY
        }

        p.renderX = drawX
        p.renderY = drawY
        const shimmer = 0.5 + (Math.sin(time * 0.004 + p.phase) + 1) * 0.22
        ctx.fillStyle = pressed && p.anchor ? accentColor : inkColor
        ctx.globalAlpha = pressed && p.anchor ? 0.68 + shimmer * 0.32 : shimmer * pressOpacity
        ctx.fillRect(Math.round(drawX), Math.round(drawY), p.size, p.size)
      }
    }
    ctx.globalAlpha = 1
  }

  function start() {
    if (!disposed && frame === null && isEnabled() && !document.hidden) {
      prevFrameTime = null
      frame = requestAnimationFrame(render)
    }
  }

  resize()
  updateCapability()
  window.addEventListener('pointermove', onMove, { passive: true })
  window.addEventListener('pointerdown', onDown, { passive: true })
  window.addEventListener('pointerup', onUp, { passive: true })
  window.addEventListener('pointercancel', onUp, { passive: true })
  window.addEventListener('resize', resize, { passive: true })
  desktopPointer.addEventListener('change', updateCapability)
  reducedMotion.addEventListener('change', updateCapability)
  document.addEventListener('visibilitychange', start)

  return {
    destroy() {
      disposed = true
      if (frame !== null) cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      window.removeEventListener('resize', resize)
      desktopPointer.removeEventListener('change', updateCapability)
      reducedMotion.removeEventListener('change', updateCapability)
      document.removeEventListener('visibilitychange', start)
      document.documentElement.classList.remove('particle-cursor-active')
    },
  }
}

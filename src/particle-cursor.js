// ============================================================================
// Morphing Cosmic Particle Cursor (3 Live Shapes sharing 156 fine 1px grains)
//   1. 'star'    ✦  Elongated 4-point celestial star (rotates 45° on link hover)
//   2. 'reticle' ⌖  Observatory circular reticle + 4 cardinal ticks + pinpoint
//   3. 'binary'  ◌  Central primary core + live orbiting binary companion & dust
// ============================================================================

const PARTICLE_COUNT = 156
const TRAIL_MS = 155
const STORAGE_KEY = 'shiyun-cursor-shape'

export const CURSOR_SHAPES = [
  { id: 'star', glyph: '✦', label: '四芒星' },
  { id: 'reticle', glyph: '⌖', label: '天文准星' },
  { id: 'binary', glyph: '◌', label: '星轨双星' },
]

const ANCHOR_OFFSETS = [
  [0, 0],
  [1.2, 0],
  [-1.2, 0],
  [0, 1.2],
  [0, -1.2],
  [1.2, 1.2],
  [-1.2, 1.2],
  [1.2, -1.2],
  [-1.2, -1.2],
]

function hash(v) {
  let t = v >>> 0
  t = Math.imul(t ^ (t >>> 16), 2146121005)
  t = Math.imul(t ^ (t >>> 15), 2221713035)
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296
}

// 1. Sharp 4-Point Celestial Star ✦ centered at (0,0)
function buildStarOrigins() {
  const pts = []
  const R = 14.5
  for (let y = -R; y <= R; y += 1.25) {
    for (let x = -R; x <= R; x += 1.25) {
      // Astroid star inequality: |x|^0.54 + |y|^0.54 <= R^0.54
      const v = Math.pow(Math.abs(x), 0.54) + Math.pow(Math.abs(y), 0.54)
      if (v <= Math.pow(R, 0.54)) {
        pts.push({ x, y, r: Math.hypot(x, y) / R })
      }
    }
  }
  // Ensure center core points come first for crisp anchor mapping
  pts.sort((a, b) => a.r - b.r)
  return Array.from({ length: PARTICLE_COUNT }, (_, i) => {
    if (i < ANCHOR_OFFSETS.length) {
      return { x: ANCHOR_OFFSETS[i][0], y: ANCHOR_OFFSETS[i][1], r: 0.06 }
    }
    const idx = Math.floor(((i - ANCHOR_OFFSETS.length) / (PARTICLE_COUNT - ANCHOR_OFFSETS.length)) * pts.length)
    return pts[Math.min(pts.length - 1, idx)]
  })
}

// 2. Precision Astronomical Observatory Reticle ⌖ centered at (0,0)
function buildReticleOrigins() {
  const out = []
  // 9 crisp center pinpoint particles
  for (let i = 0; i < ANCHOR_OFFSETS.length; i++) {
    out.push({ x: ANCHOR_OFFSETS[i][0] * 0.85, y: ANCHOR_OFFSETS[i][1] * 0.85, r: 0.05 })
  }
  // 4 cardinal needle ticks (N/S/E/W: 9 particles each = 36)
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]
  for (const [dx, dy] of dirs) {
    for (let s = 0; s < 9; s++) {
      const dist = 12.5 + s * 1.1
      out.push({ x: dx * dist, y: dy * dist, r: Math.min(1, dist / 21) })
    }
  }
  // Remaining particles form a delicate fine circular ring (r = 11.5px)
  const ringCount = PARTICLE_COUNT - out.length
  for (let i = 0; i < ringCount; i++) {
    const ang = (i / ringCount) * Math.PI * 2
    const jitter = (hash(i * 13 + 7) - 0.5) * 1.1
    const rad = 11.5 + jitter
    out.push({ x: Math.cos(ang) * rad, y: Math.sin(ang) * rad, r: 0.72 })
  }
  return out
}

// 3. Orbiting Binary Star Metadata ◌ (positions computed dynamically each frame)
const BINARY_META = Array.from({ length: PARTICLE_COUNT }, (_, i) => {
  if (i < 22) {
    // Dense primary star core at (0,0)
    const ang = (i / 22) * Math.PI * 2
    const rad = i < 9 ? Math.hypot(ANCHOR_OFFSETS[i][0], ANCHOR_OFFSETS[i][1]) * 0.7 : 1.5 + hash(i * 7) * 1.8
    return { kind: 'core', x: Math.cos(ang) * rad, y: Math.sin(ang) * rad, r: 0.1 }
  }
  if (i < 46) {
    // Companion moonlet cluster (24 grains orbiting tightly together!)
    const ang = hash(i * 11 + 1) * Math.PI * 2
    const rad = Math.sqrt(hash(i * 11 + 2)) * 2.6
    return { kind: 'companion', ox: Math.cos(ang) * rad, oy: Math.sin(ang) * rad, r: 0.85 }
  }
  // Delicate tilted elliptical orbital dust ring (110 grains)
  const ang = ((i - 46) / (PARTICLE_COUNT - 46)) * Math.PI * 2
  const rad = 11.5 + (hash(i * 13 + 3) - 0.5) * 3.8
  return {
    kind: 'orbit',
    angle: ang,
    rad,
    speed: 0.0014 * (0.75 + 0.5 * hash(i * 13 + 4)),
    r: 0.75 + hash(i * 13 + 5) * 0.25,
  }
})

const STAR_ORIGINS = buildStarOrigins()
const RETICLE_ORIGINS = buildReticleOrigins()

export function mountFineCursor(canvas, { initialShape, onShapeChange } = {}) {
  const desktop = window.matchMedia('(hover: hover) and (pointer: fine)')
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const ctx = canvas.getContext('2d')
  if (!ctx) return { setShape() {}, cycleShape() {}, getShape: () => 'star', destroy() {} }

  const saved = localStorage.getItem(STORAGE_KEY)
  let shapeId = CURSOR_SHAPES.some((s) => s.id === (initialShape || saved)) ? initialShape || saved : 'star'

  let frame = null
  let visible = false
  let pressed = false
  let hoveringInteractive = false
  let hoverBlend = 0
  let pressOpacity = 1
  let pointer = { x: -80, y: -80 }
  let prevTime = null
  let reform = 1
  let disposed = false
  const bursts = []
  const history = []

  // Live per-particle state (smoothly morphs between star / reticle / binary!)
  const particles = Array.from({ length: PARTICLE_COUNT }, (_, i) => {
    const o = STAR_ORIGINS[i]
    return {
      x: o.x,
      y: o.y,
      vx: 0,
      vy: 0,
      size: i < 9 ? 1.35 : i % 7 === 0 ? 1.45 : 1.1,
      phase: i * 0.77,
      rx: -80,
      ry: -80,
      anchor: i < ANCHOR_OFFSETS.length ? { x: ANCHOR_OFFSETS[i][0], y: ANCHOR_OFFSETS[i][1] } : null,
    }
  })

  const enabled = () => desktop.matches && !reduced.matches

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = window.innerWidth * dpr
    canvas.height = window.innerHeight * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  const syncCap = () => {
    const active = enabled()
    document.documentElement.classList.toggle('fine-cursor-active', active)
    document.documentElement.classList.toggle('particle-cursor-active', active)
    if (!active) {
      pressed = false
      pressOpacity = 1
      reform = 1
      bursts.length = 0
      canvas.style.opacity = '0'
      return
    }
    start()
  }

  const onMove = (e) => {
    const t = e.timeStamp || performance.now()
    pointer = { x: e.clientX, y: e.clientY }
    history.push({ x: pointer.x, y: pointer.y, time: t })
    while (history.length > 1 && history[0].time < t - TRAIL_MS) history.shift()
    const el = e.target
    hoveringInteractive = Boolean(el && el.closest && el.closest('a, button, input, [role="button"]'))
    visible = true
  }

  const onDown = () => {
    if (!enabled()) return
    pressed = true
    for (const p of particles) {
      p.vx = 0
      p.vy = 0
      if (p.anchor) continue
      const d = Math.hypot(p.x, p.y) || 1
      p.vx = (p.x / d) * (3.6 + hash((p.phase * 100) | 0) * 2.4)
      p.vy = (p.y / d) * (3.6 + hash((p.phase * 130) | 0) * 2.4)
    }
  }

  const onUp = () => {
    if (!enabled() || !pressed) return
    pressed = false
    reform = 0
    if (pressOpacity > 0.01) {
      bursts.push({
        opacity: pressOpacity,
        items: particles
          .filter((p) => !p.anchor)
          .map(({ rx, ry, vx, vy, size, phase }) => ({ x: rx, y: ry, vx, vy, size, phase })),
      })
    }
    for (const p of particles) {
      p.x *= 0.25
      p.y *= 0.25
      p.vx = 0
      p.vy = 0
    }
  }

  const at = (t) => {
    if (!history.length || t >= history[history.length - 1].time) return pointer
    const first = history[0]
    if (t <= first.time) return first
    for (let i = history.length - 1; i > 0; i--) {
      const a = history[i - 1]
      const b = history[i]
      if (t < a.time || t > b.time) continue
      const k = (t - a.time) / Math.max(0.001, b.time - a.time)
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }
    }
    return first
  }

  const targetFor = (i, time, hb) => {
    if (shapeId === 'star') {
      const base = STAR_ORIGINS[i]
      // Hovering interactive element smoothly rotates star 45° and breathes outward!
      const ang = hb * (Math.PI / 4) + Math.sin(time * 0.0012) * 0.05
      const sc = 1 + hb * 0.24
      const c = Math.cos(ang) * sc
      const s = Math.sin(ang) * sc
      return { x: base.x * c - base.y * s, y: base.x * s + base.y * c, lag: base.r }
    }
    if (shapeId === 'reticle') {
      const base = RETICLE_ORIGINS[i]
      // Hovering interactive element subtly tightens the ring into a precision target lock
      const isRingOrTick = i >= ANCHOR_OFFSETS.length
      const sc = isRingOrTick ? 1 - hb * 0.16 : 1
      const ang = hb * (Math.PI / 4)
      const c = Math.cos(ang) * sc
      const s = Math.sin(ang) * sc
      return { x: base.x * c - base.y * s, y: base.x * s + base.y * c, lag: base.r }
    }
    // 'binary' — central star + live tilted elliptical companion orbit!
    const m = BINARY_META[i]
    const tilt = -0.45
    const ct = Math.cos(tilt)
    const st = Math.sin(tilt)
    const speedMult = 1 + hb * 1.4
    if (m.kind === 'core') {
      return { x: m.x, y: m.y, lag: 0.06 }
    }
    if (m.kind === 'companion') {
      const orbitA = time * 0.0022 * speedMult
      const rOrbit = 13.5 + hb * 2.5
      const ex = Math.cos(orbitA) * rOrbit
      const ey = Math.sin(orbitA) * rOrbit * 0.56
      return { x: ex * ct - ey * st + m.ox, y: ex * st + ey * ct + m.oy, lag: 0.72 }
    }
    const a = m.angle + time * m.speed * speedMult
    const rO = m.rad * (1 + hb * 0.16)
    const ex = Math.cos(a) * rO
    const ey = Math.sin(a) * rO * 0.56
    return { x: ex * ct - ey * st, y: ex * st + ey * ct, lag: m.r }
  }

  const render = (time) => {
    frame = null
    if (!enabled() || document.hidden) {
      canvas.style.opacity = '0'
      return
    }
    frame = requestAnimationFrame(render)
    const fs = prevTime ? Math.min(2.5, Math.max(0.5, (time - prevTime) / 16.67)) : 1
    prevTime = time
    canvas.style.opacity = visible ? '1' : '0'

    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)

    hoverBlend += ((hoveringInteractive ? 1 : 0) - hoverBlend) * Math.min(1, 0.14 * fs)
    pressOpacity += ((pressed ? 0 : 1) - pressOpacity) * (pressed ? 0.06 : 0.095)
    if (!pressed && reform < 1) reform = Math.min(1, reform + 0.08 * fs)

    const styles = getComputedStyle(document.documentElement)
    const ink = styles.getPropertyValue('--text-heading').trim() || '#f3f2ee'
    const accent = styles.getPropertyValue('--accent').trim() || ink

    // Click embers
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i]
      b.opacity *= 0.94
      if (b.opacity < 0.01) {
        bursts.splice(i, 1)
        continue
      }
      ctx.fillStyle = accent
      for (const p of b.items) {
        p.vx *= 0.87
        p.vy *= 0.87
        p.x += p.vx
        p.y += p.vy
        ctx.globalAlpha = 0.58 * b.opacity
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size)
      }
    }

    if (visible) {
      const morphPull = 1 - Math.pow(0.76, fs)
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i]
        const tgt = targetFor(i, time, hoverBlend)
        let drawX
        let drawY

        if (pressed && p.anchor) {
          const pull = 1 - Math.pow(0.65, fs)
          p.x += (p.anchor.x - p.x) * pull
          p.y += (p.anchor.y - p.y) * pull
          drawX = pointer.x + p.x
          drawY = pointer.y + p.y
        } else if (pressed) {
          p.vx *= Math.pow(0.79, fs)
          p.vy *= Math.pow(0.79, fs)
          p.x += p.vx * fs
          p.y += p.vy * fs
          drawX = pointer.x + p.x
          drawY = pointer.y + p.y
        } else {
          // Smoothly morph particle coordinates toward the active shape target!
          const pull = reform < 1 ? 1 - Math.pow(0.84, fs) : morphPull
          p.x += (tgt.x - p.x) * pull
          p.y += (tgt.y - p.y) * pull
          const slow = Math.pow(Math.max(0, (tgt.lag - 0.18) / 0.82), 0.55)
          const tr = at(time - slow * TRAIL_MS)
          drawX = tr.x + p.x
          drawY = tr.y + p.y
        }

        p.rx = drawX
        p.ry = drawY
        const shimmer = 0.58 + (Math.sin(time * 0.004 + p.phase) + 1) * 0.21
        const isAccent = (pressed && p.anchor) || (shapeId === 'binary' && i >= 22 && i < 46) || (hoverBlend > 0.3 && i < 9)
        ctx.fillStyle = isAccent ? accent : ink
        ctx.globalAlpha = pressed && p.anchor ? 0.96 : shimmer * pressOpacity
        ctx.fillRect(Math.round(drawX), Math.round(drawY), p.size, p.size)
      }
    }
    ctx.globalAlpha = 1
  }

  function start() {
    if (!disposed && frame === null && enabled() && !document.hidden) {
      prevTime = null
      frame = requestAnimationFrame(render)
    }
  }

  function setShape(nextId) {
    if (!CURSOR_SHAPES.some((s) => s.id === nextId)) return
    shapeId = nextId
    localStorage.setItem(STORAGE_KEY, shapeId)
    if (onShapeChange) onShapeChange(CURSOR_SHAPES.find((s) => s.id === shapeId))
  }

  function cycleShape() {
    const idx = CURSOR_SHAPES.findIndex((s) => s.id === shapeId)
    const next = CURSOR_SHAPES[(idx + 1) % CURSOR_SHAPES.length]
    setShape(next.id)
    return next
  }

  resize()
  syncCap()
  window.addEventListener('pointermove', onMove, { passive: true })
  window.addEventListener('pointerdown', onDown, { passive: true })
  window.addEventListener('pointerup', onUp, { passive: true })
  window.addEventListener('pointercancel', onUp, { passive: true })
  window.addEventListener('resize', resize, { passive: true })
  desktop.addEventListener('change', syncCap)
  reduced.addEventListener('change', syncCap)
  document.addEventListener('visibilitychange', start)

  if (onShapeChange) onShapeChange(CURSOR_SHAPES.find((s) => s.id === shapeId))

  return {
    setShape,
    cycleShape,
    getShape: () => CURSOR_SHAPES.find((s) => s.id === shapeId),
    destroy() {
      disposed = true
      if (frame !== null) cancelAnimationFrame(frame)
      document.documentElement.classList.remove('fine-cursor-active')
      document.documentElement.classList.remove('particle-cursor-active')
    },
  }
}

export const mountParticleCursor = mountFineCursor

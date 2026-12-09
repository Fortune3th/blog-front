// ============================================================================
// Ultra-Fine Hairline Cosmic Particle Cursor (3 Live Morphing Shapes)
//   1. 'droplet' ◈  Three-Body Strong-Interaction Droplet (velocity-aligned
//                   mirror teardrop with sharp needle tail & faint blue tail glow)
//   2. 'star'    ✦  Needle-thin 4-point celestial star
//   3. 'binary'  ◌  Pinpoint primary star + slender orbiting companion & dust
// ============================================================================

const PARTICLE_COUNT = 128
const TRAIL_MS = 145
const STORAGE_KEY = 'shiyun-cursor-shape-v2'

export const CURSOR_SHAPES = [
  { id: 'droplet', glyph: '◈', label: '三体水滴' },
  { id: 'star', glyph: '✦', label: '四芒星' },
  { id: 'binary', glyph: '◌', label: '星轨双星' },
]

const ANCHOR_OFFSETS = [
  [0, 0],
  [0.85, 0],
  [-0.85, 0],
  [0, 0.85],
  [0, -0.85],
]

function hash(v) {
  let t = v >>> 0
  t = Math.imul(t ^ (t >>> 16), 2146121005)
  t = Math.imul(t ^ (t >>> 15), 2221713035)
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296
}

// 1. Three-Body Strong-Interaction Droplet ◈
// Local coords: nose dome at (0, 0), sleek mirror body & razor needle tail along -X!
function buildDropletOrigins() {
  const out = []
  // 5 pinpoint nose-lock anchor grains right at the leading edge
  for (let i = 0; i < ANCHOR_OFFSETS.length; i++) {
    out.push({ x: ANCHOR_OFFSETS[i][0] * 0.7 - 1.2, y: ANCHOR_OFFSETS[i][1] * 0.7, r: 0.04, zone: 'nose' })
  }

  const L = 19.5 // sleek aerodynamic length
  const widthAt = (u) => {
    // Classic smooth teardrop profile: round parabolic dome at u=0, razor needle at u=1
    return 4.55 * Math.sqrt(Math.max(0, u)) * Math.pow(Math.max(0, 1 - u), 1.48) * 1.95
  }

  // Crisp mirror-chrome upper & lower boundary contour (56 grains)
  const rimPairs = 28
  for (let k = 0; k < rimPairs; k++) {
    const u = Math.pow((k + 0.5) / rimPairs, 1.05)
    const x = -u * L
    const hw = widthAt(u)
    out.push({ x, y: -hw, r: u, zone: u > 0.76 ? 'tail' : 'rim' })
    out.push({ x, y: hw, r: u, zone: u > 0.76 ? 'tail' : 'rim' })
  }

  // Curved mirror specular highlight streak along upper-flank (24 grains — liquid mercury feel!)
  for (let k = 0; k < 24; k++) {
    const u = 0.08 + (k / 24) * 0.62
    const x = -u * L
    const hw = widthAt(u)
    out.push({ x, y: -hw * 0.42 + (hash(k * 7) - 0.5) * 0.45, r: u * 0.85, zone: 'specular' })
  }

  // Subtle metallic interior body stipple + faint blue tail-propulsion halo
  const remaining = PARTICLE_COUNT - out.length
  for (let i = 0; i < remaining; i++) {
    if (i < 16) {
      // Faint blue strong-interaction halo right around the razor needle tail!
      const u = 0.82 + hash(i * 19 + 1) * 0.34
      const spread = (hash(i * 19 + 2) - 0.5) * (u > 1 ? 2.4 : 1.6)
      out.push({ x: -u * L, y: spread, r: Math.min(1, u), zone: 'propulsion' })
    } else {
      // Delicate interior chrome shading
      const u = 0.06 + Math.pow(hash(i * 13 + 3), 0.9) * 0.74
      const hw = widthAt(u)
      const y = (hash(i * 13 + 4) * 2 - 1) * hw * 0.82
      out.push({ x: -u * L, y, r: u, zone: 'body' })
    }
  }
  return out
}

// 2. Needle-Thin 4-Point Celestial Star ✦
function buildStarOrigins() {
  const out = []
  for (let i = 0; i < ANCHOR_OFFSETS.length; i++) {
    out.push({ x: ANCHOR_OFFSETS[i][0], y: ANCHOR_OFFSETS[i][1], r: 0.04 })
  }
  const armPoints = 22
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]
  for (let d = 0; d < 4; d++) {
    const [dx, dy] = dirs[d]
    const px = -dy
    const py = dx
    for (let s = 1; s <= armPoints; s++) {
      const t = s / armPoints
      const dist = 1.4 + Math.pow(t, 1.12) * 12.6
      const halfWidth = Math.pow(1 - t, 2.2) * 1.35
      const side = (hash(d * 100 + s * 7) - 0.5) * 2 * halfWidth
      out.push({ x: dx * dist + px * side, y: dy * dist + py * side, r: t })
    }
  }
  const remaining = PARTICLE_COUNT - out.length
  for (let i = 0; i < remaining; i++) {
    const ang = ((i % 4) * 0.5 + 0.25) * Math.PI
    const t = hash(i * 17 + 3)
    const dist = 1.2 + Math.pow(t, 1.3) * 3.4
    out.push({ x: Math.cos(ang) * dist, y: Math.sin(ang) * dist, r: 0.18 + t * 0.16 })
  }
  return out
}

// 3. Slender Orbiting Binary Star ◌
const BINARY_META = Array.from({ length: PARTICLE_COUNT }, (_, i) => {
  if (i < 12) {
    const ang = (i / 12) * Math.PI * 2
    const rad = i < 5 ? Math.hypot(ANCHOR_OFFSETS[i][0], ANCHOR_OFFSETS[i][1]) * 0.6 : 1.0 + hash(i * 7) * 0.7
    return { kind: 'core', x: Math.cos(ang) * rad, y: Math.sin(ang) * rad, r: 0.06 }
  }
  if (i < 26) {
    const ang = hash(i * 11 + 1) * Math.PI * 2
    const rad = Math.sqrt(hash(i * 11 + 2)) * 1.45
    return { kind: 'companion', ox: Math.cos(ang) * rad, oy: Math.sin(ang) * rad, r: 0.82 }
  }
  const ang = ((i - 26) / (PARTICLE_COUNT - 26)) * Math.PI * 2
  const rad = 10.6 + (hash(i * 13 + 3) - 0.5) * 1.1
  return {
    kind: 'orbit',
    angle: ang,
    rad,
    speed: 0.0014 * (0.8 + 0.4 * hash(i * 13 + 4)),
    r: 0.72 + hash(i * 13 + 5) * 0.24,
  }
})

const DROPLET_ORIGINS = buildDropletOrigins()
const STAR_ORIGINS = buildStarOrigins()

function shortestAngleDiff(from, to) {
  let d = (to - from) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return d
}

export function mountFineCursor(canvas, { initialShape, onShapeChange } = {}) {
  const desktop = window.matchMedia('(hover: hover) and (pointer: fine)')
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const ctx = canvas.getContext('2d')
  if (!ctx) return { setShape() {}, cycleShape() {}, getShape: () => CURSOR_SHAPES[0], destroy() {} }

  const saved = localStorage.getItem(STORAGE_KEY)
  let shapeId = CURSOR_SHAPES.some((s) => s.id === (initialShape || saved))
    ? initialShape || saved
    : 'droplet'

  let frame = null
  let visible = false
  let pressed = false
  let hoveringInteractive = false
  let hoverBlend = 0
  let pressOpacity = 1
  let pointer = { x: -80, y: -80 }
  let prevPtr = { x: -80, y: -80 }
  let dropletAngle = -Math.PI * 0.72 // resting top-left probe heading
  let targetAngle = dropletAngle
  let moveSpeed = 0
  let prevTime = null
  let reform = 1
  let disposed = false
  const bursts = []
  const history = []

  const particles = Array.from({ length: PARTICLE_COUNT }, (_, i) => {
    const o = DROPLET_ORIGINS[i]
    return {
      x: o.x,
      y: o.y,
      vx: 0,
      vy: 0,
      size: i < 5 ? 1.05 : i % 9 === 0 ? 1.0 : 0.82,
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
    const nx = e.clientX
    const ny = e.clientY
    if (visible) {
      const dx = nx - prevPtr.x
      const dy = ny - prevPtr.y
      const dist = Math.hypot(dx, dy)
      if (dist > 1.8) {
        // Droplet turns sharply along flight vector!
        targetAngle = Math.atan2(dy, dx)
        moveSpeed = Math.min(1, moveSpeed * 0.65 + dist * 0.04)
      }
    }
    prevPtr = { x: nx, y: ny }
    pointer = { x: nx, y: ny }
    history.push({ x: nx, y: ny, time: t })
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
      p.vx = (p.x / d) * (3.2 + hash((p.phase * 100) | 0) * 2.2)
      p.vy = (p.y / d) * (3.2 + hash((p.phase * 130) | 0) * 2.2)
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
    if (shapeId === 'droplet') {
      const base = DROPLET_ORIGINS[i]
      // Slight aerodynamic elongation when cruising fast; crisp tighten on link hover
      const stretchX = 1 + moveSpeed * 0.16 - hb * 0.08
      const stretchY = 1 - moveSpeed * 0.08 + hb * 0.06
      const lx = base.x * stretchX
      const ly = base.y * stretchY
      const c = Math.cos(dropletAngle)
      const s = Math.sin(dropletAngle)
      return { x: lx * c - ly * s, y: lx * s + ly * c, lag: base.r, zone: base.zone }
    }
    if (shapeId === 'star') {
      const base = STAR_ORIGINS[i]
      const ang = hb * (Math.PI / 4) + Math.sin(time * 0.0011) * 0.04
      const sc = 1 + hb * 0.22
      const c = Math.cos(ang) * sc
      const s = Math.sin(ang) * sc
      return { x: base.x * c - base.y * s, y: base.x * s + base.y * c, lag: base.r }
    }
    const m = BINARY_META[i]
    const tilt = -0.45
    const ct = Math.cos(tilt)
    const st = Math.sin(tilt)
    const speedMult = 1 + hb * 1.4
    if (m.kind === 'core') return { x: m.x, y: m.y, lag: 0.05 }
    if (m.kind === 'companion') {
      const orbitA = time * 0.0022 * speedMult
      const rOrbit = 12.0 + hb * 2.2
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
    moveSpeed *= Math.pow(0.9, fs)
    // Crisp strong-interaction hairpin turn response
    dropletAngle += shortestAngleDiff(dropletAngle, targetAngle) * Math.min(1, 0.24 * fs)
    pressOpacity += ((pressed ? 0 : 1) - pressOpacity) * (pressed ? 0.06 : 0.095)
    if (!pressed && reform < 1) reform = Math.min(1, reform + 0.08 * fs)

    const styles = getComputedStyle(document.documentElement)
    const ink = styles.getPropertyValue('--text-heading').trim() || '#f3f2ee'
    const accent = styles.getPropertyValue('--accent').trim() || ink
    const isLight = document.documentElement.dataset.theme === 'light'
    const blueGlow = isLight ? '#2c6aa8' : '#7ec8ff'

    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i]
      b.opacity *= 0.94
      if (b.opacity < 0.01) {
        bursts.splice(i, 1)
        continue
      }
      ctx.fillStyle = shapeId === 'droplet' ? blueGlow : accent
      for (const p of b.items) {
        p.vx *= 0.87
        p.vy *= 0.87
        p.x += p.vx
        p.y += p.vy
        ctx.globalAlpha = 0.55 * b.opacity
        ctx.fillRect(p.x, p.y, p.size, p.size)
      }
    }

    if (visible) {
      const morphPull = 1 - Math.pow(0.74, fs)
      // Sense live Black Hole Event Horizon gravity well for physical tidal stretching & tremor!
      const bh = window.__BLACKHOLE_HORIZON__
      let bhTidal = 0
      let bhDirX = 0
      let bhDirY = 0
      if (bh && bh.r > 0) {
        const bdx = bh.x - pointer.x
        const bdy = bh.y - pointer.y
        const bDist = Math.hypot(bdx, bdy)
        if (bDist < bh.r * 1.95 && bDist > 0.5) {
          bhTidal = Math.pow(Math.max(0, 1 - bDist / (bh.r * 1.95)), 1.35)
          bhDirX = bdx / bDist
          bhDirY = bdy / bDist
        }
      }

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
          const pull = reform < 1 ? 1 - Math.pow(0.84, fs) : morphPull
          p.x += (tgt.x - p.x) * pull
          p.y += (tgt.y - p.y) * pull
          const slow = Math.pow(Math.max(0, (tgt.lag - 0.16) / 0.84), 0.58)
          const tr = at(time - slow * TRAIL_MS)
          drawX = tr.x + p.x
          drawY = tr.y + p.y

          // Physical tidal spaghettification & quantum tremor when piercing the Event Horizon!
          if (bhTidal > 0.02 && !p.anchor) {
            const stretch = bhTidal * (2.5 + tgt.lag * 9.5)
            const jitter = bhTidal * 2.2
            drawX += bhDirX * stretch + Math.sin(time * 0.025 + p.phase * 7) * jitter
            drawY += bhDirY * stretch + Math.cos(time * 0.021 + p.phase * 5) * jitter
          }
        }

        p.rx = drawX
        p.ry = drawY
        const shimmer = 0.48 + (Math.sin(time * 0.004 + p.phase) + 1) * 0.22

        if (shapeId === 'droplet') {
          if (tgt.zone === 'propulsion') {
            ctx.fillStyle = blueGlow
            ctx.globalAlpha = (0.22 + moveSpeed * 0.65 + hoverBlend * 0.25) * shimmer * pressOpacity
          } else if (tgt.zone === 'specular' || tgt.zone === 'nose') {
            ctx.fillStyle = ink
            ctx.globalAlpha = Math.min(1, (0.76 + hoverBlend * 0.22) * pressOpacity)
          } else if (tgt.zone === 'body') {
            ctx.fillStyle = ink
            ctx.globalAlpha = 0.34 * shimmer * pressOpacity
          } else {
            ctx.fillStyle = tgt.zone === 'tail' && moveSpeed > 0.2 ? blueGlow : ink
            ctx.globalAlpha = 0.72 * shimmer * pressOpacity
          }
        } else {
          const isAccent = (pressed && p.anchor) || (shapeId === 'binary' && i >= 12 && i < 26) || (hoverBlend > 0.3 && i < 5)
          ctx.fillStyle = isAccent ? accent : ink
          ctx.globalAlpha = pressed && p.anchor ? 0.94 : shimmer * pressOpacity
        }

        ctx.fillRect(drawX, drawY, p.size, p.size)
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

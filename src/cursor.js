// ============================================================================
// Ultra-Fine Hairline Cosmic Particle Cursor (3 Live Morphing Shapes)
//   1. 'droplet' ◈  Three-Body Strong-Interaction Droplet (velocity-aligned
//                   mirror teardrop with sharp needle tail & faint blue tail glow)
//   2. 'star'    ✦  Needle-thin 4-point celestial star
//   3. 'binary'  ◌  Pinpoint primary star + slender orbiting companion & dust
//
// Two-Way Astrophysical Coupling (window.__COSMIC_FIELD__):
//   - Plunging through a nebula / galaxy / accretion disk subjects the cursor to
//     Roche tidal shear & gas ram-pressure stripping: its 124 hull particles
//     break out of strong-interaction lock into world-space Newtonian trajectories
//     pulled by the galaxy's gravity & orbital swirl, shedding captured stardust,
//     then self-gravitationally re-condensing once back in quiet space.
// ============================================================================

const PARTICLE_COUNT = 128
const CAPTURED_SLOTS = 140
const TRAIL_MS = 145
const MASS_TRAIL_MS = 300
const HISTORY_MS = 320
const STORAGE_KEY = 'shiyun-cursor-shape-v7'

export const CURSOR_SHAPES = [
  { id: 'arrow', glyph: '↖', label: '细像素指针' },
  { id: 'binary', glyph: '◌', label: '星轨双星' },
  { id: 'star', glyph: '✦', label: '极细星芒' },
  { id: 'craft', glyph: '▲', label: '航天器' },
  { id: 'mass', glyph: '·', label: '质点' },
  { id: 'droplet', glyph: '◈', label: '三体水滴' },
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

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x
}

// Slender Fine-Pixel Standard Pointer Arrow ↖ (blog44-inspired raster scanline fill, sleeker & finer)
const ARROW_OUTLINE = [
  [0, 0],
  [0, 15.6],
  [3.6, 12.2],
  [6.1, 18.2],
  [8.2, 17.3],
  [5.7, 11.3],
  [10.8, 11.3],
]
function insideArrow(x, y) {
  let inside = false
  for (let i = 0, j = ARROW_OUTLINE.length - 1; i < ARROW_OUTLINE.length; j = i++) {
    const [x1, y1] = ARROW_OUTLINE[i]
    const [x2, y2] = ARROW_OUTLINE[j]
    if ((y1 > y) !== (y2 > y) && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside
  }
  return inside
}
function buildArrowOrigins() {
  const step = 1.32
  const raw = []
  for (let y = 0.2; y <= 18.4; y += step) {
    for (let x = 0.1; x <= 11.0; x += step) {
      if (insideArrow(x, y)) raw.push({ x, y, dist: Math.hypot(x, y) })
    }
  }
  // Ensure tip (0,0) and leading edges are crisp
  raw.unshift({ x: 0, y: 0, dist: 0 })
  raw.sort((a, b) => a.dist - b.dist)
  const maxD = 19.5
  return Array.from({ length: PARTICLE_COUNT }, (_, i) => {
    const pt = raw[Math.min(raw.length - 1, Math.floor((i / PARTICLE_COUNT) * raw.length))]
    return {
      x: pt.x,
      y: pt.y,
      r: Math.min(1, pt.dist / maxD),
      zone: i < 5 ? 'core' : 'pixel',
      size: i % 9 === 0 ? 1.25 : 1.02,
    }
  })
}
const ARROW_ORIGINS = buildArrowOrigins()

// 0. Deep-Space Delta Spacecraft ▲ (sleek hypersonic shuttle-probe with twin ion thrusters)
// Local coords: nose cone at (0, 0), swept delta hull along -X, twin ion plumes behind stern
function buildSpacecraftOrigins() {
  const out = []
  // 5 pinpoint nose-lock anchor grains right at the leading tip
  for (let i = 0; i < ANCHOR_OFFSETS.length; i++) {
    out.push({ x: ANCHOR_OFFSETS[i][0] * 0.6 - 0.5, y: ANCHOR_OFFSETS[i][1] * 0.6, r: 0.03, zone: 'nose' })
  }

  // Swept hypersonic delta leading edges (44 grains, 22 per wing)
  const wingSteps = 22
  for (let k = 1; k <= wingSteps; k++) {
    const u = k / wingSteps
    const x = -u * 14.8
    const y = 0.55 * u + 5.85 * Math.pow(u, 1.24)
    out.push({ x, y: -y, r: u * 0.72, zone: 'wing' })
    out.push({ x, y: y, r: u * 0.72, zone: 'wing' })
  }

  // Twin swept trailing edges curving inward into the stern engine notch (24 grains)
  const trailSteps = 12
  for (let k = 1; k <= trailSteps; k++) {
    const t = k / trailSteps
    const x = -14.8 + t * 3.1 // sweeps slightly forward from -14.8 to -11.7
    const y = 6.4 * (1 - t) + 1.55 * t
    out.push({ x, y: -y, r: 0.74 - t * 0.14, zone: 'tail' })
    out.push({ x, y: y, r: 0.74 - t * 0.14, zone: 'tail' })
  }

  // Central dorsal spine & tiny cockpit canopy glint (20 grains)
  for (let k = 0; k < 12; k++) {
    const u = (k + 1) / 13
    const x = -1.8 - u * 10.2
    out.push({ x, y: 0, r: u * 0.55, zone: u < 0.42 ? 'canopy' : 'spine' })
  }
  for (let k = 0; k < 4; k++) {
    const u = k / 3
    const x = -3.8 - u * 2.8
    const y = 0.95 + Math.sin(u * Math.PI) * 0.65
    out.push({ x, y: -y, r: 0.25, zone: 'canopy' })
    out.push({ x, y: y, r: 0.25, zone: 'canopy' })
  }

  // Twin ion-thruster exhaust plumes behind stern nozzles (remaining 35 grains)
  const remaining = PARTICLE_COUNT - out.length
  for (let i = 0; i < remaining; i++) {
    const side = i % 2 === 0 ? -1 : 1
    const u = Math.pow(hash(i * 23 + 1), 0.85)
    const x = -12.1 - u * 10.5
    const nozzleY = side * (1.05 - u * 0.3)
    const spread = (hash(i * 23 + 2) - 0.5) * (0.8 + u * 2.1)
    out.push({ x, y: nozzleY + spread, r: 0.65 + u * 0.35, zone: 'thruster', k: u })
  }
  return out
}

const CRAFT_ORIGINS = buildSpacecraftOrigins()

// 1. Three-Body Strong-Interaction Droplet ◈
function buildDropletOrigins() {
  const out = []
  for (let i = 0; i < ANCHOR_OFFSETS.length; i++) {
    out.push({ x: ANCHOR_OFFSETS[i][0] * 0.7 - 1.2, y: ANCHOR_OFFSETS[i][1] * 0.7, r: 0.04, zone: 'nose' })
  }

  const L = 19.5
  const widthAt = (u) => {
    return 4.55 * Math.sqrt(Math.max(0, u)) * Math.pow(Math.max(0, 1 - u), 1.48) * 1.95
  }

  const rimPairs = 28
  for (let k = 0; k < rimPairs; k++) {
    const u = Math.pow((k + 0.5) / rimPairs, 1.05)
    const x = -u * L
    const hw = widthAt(u)
    out.push({ x, y: -hw, r: u, zone: u > 0.76 ? 'tail' : 'rim' })
    out.push({ x, y: hw, r: u, zone: u > 0.76 ? 'tail' : 'rim' })
  }

  for (let k = 0; k < 24; k++) {
    const u = 0.08 + (k / 24) * 0.62
    const x = -u * L
    const hw = widthAt(u)
    out.push({ x, y: -hw * 0.42 + (hash(k * 7) - 0.5) * 0.45, r: u * 0.85, zone: 'specular' })
  }

  const remaining = PARTICLE_COUNT - out.length
  for (let i = 0; i < remaining; i++) {
    if (i < 16) {
      const u = 0.82 + hash(i * 19 + 1) * 0.34
      const spread = (hash(i * 19 + 2) - 0.5) * (u > 1 ? 2.4 : 1.6)
      out.push({ x: -u * L, y: spread, r: Math.min(1, u), zone: 'propulsion' })
    } else {
      const u = 0.06 + Math.pow(hash(i * 13 + 3), 0.9) * 0.74
      const hw = widthAt(u)
      const y = (hash(i * 13 + 4) * 2 - 1) * hw * 0.82
      out.push({ x: -u * L, y, r: u, zone: 'body' })
    }
  }
  return out
}

// 2. Razor-Thin Hairline Celestial Starburst ✦ (zero-bloat 0.65-0.9px needle filaments)
function buildStarOrigins() {
  const out = []
  // 5 ultra-tight pinpoint core grains right at (0, 0)
  for (let i = 0; i < ANCHOR_OFFSETS.length; i++) {
    out.push({
      x: ANCHOR_OFFSETS[i][0] * 0.45,
      y: ANCHOR_OFFSETS[i][1] * 0.45,
      r: 0.02,
      zone: 'core',
      alpha: i === 0 ? 1.0 : 0.72,
      size: i === 0 ? 0.96 : 0.72,
    })
  }
  // 4 razor-thin primary cardinal needles (24 grains per arm, strictly collinear 1px hairline!)
  const armPoints = 24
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
      const dist = 0.9 + Math.pow(t, 1.08) * 11.8
      // Whisper-thin base taper only for innermost 12%, zero lateral spread along needle!
      const side = t < 0.14 ? (hash(d * 100 + s * 7) - 0.5) * 0.45 * (1 - t / 0.14) : 0
      const falloff = Math.pow(1 - t * 0.92, 1.75)
      out.push({
        x: dx * dist + px * side,
        y: dy * dist + py * side,
        r: t,
        zone: t > 0.68 ? 'tip' : 'needle',
        alpha: 0.86 * falloff,
        size: t < 0.25 ? 0.76 : 0.66,
      })
    }
  }
  // 4 ultra-fine short diagonal diffraction whiskers (remaining 27 grains)
  const remaining = PARTICLE_COUNT - out.length
  for (let i = 0; i < remaining; i++) {
    const ang = ((i % 4) * 0.5 + 0.25) * Math.PI
    const t = ((Math.floor(i / 4) + 1) / (Math.ceil(remaining / 4) + 1))
    const dist = 1.0 + Math.pow(t, 1.1) * 3.8
    out.push({
      x: Math.cos(ang) * dist,
      y: Math.sin(ang) * dist,
      r: 0.16 + t * 0.28,
      zone: 'spur',
      alpha: 0.42 * Math.pow(1 - t * 0.9, 1.6),
      size: 0.62,
    })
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

// 0. Point Mass · — the cursor is a test particle in this universe.
// No drawn silhouette: a pinpoint core, a faint Airy ring, and a trail that is
// literally its own recent trajectory (so gravity bends it, speed stretches it).
const MASS_META = Array.from({ length: PARTICLE_COUNT }, (_, i) => {
  if (i < 5) return { kind: 'core', x: ANCHOR_OFFSETS[i][0] * 0.55, y: ANCHOR_OFFSETS[i][1] * 0.55, lag: 0.02 }
  if (i < 37) {
    const a = ((i - 5) / 32) * Math.PI * 2
    return { kind: 'ring', a, lag: 0.04 }
  }
  const k = (i - 37) / (PARTICLE_COUNT - 38)
  return {
    kind: 'trail',
    k,
    jx: (hash(i * 23 + 1) - 0.5) * 0.9,
    jy: (hash(i * 23 + 2) - 0.5) * 0.9,
    lag: 0.17 + k * 0.83,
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
    : 'arrow'

  let frame = null
  let visible = false
  let worldInitialized = false
  let pressed = false
  let hoveringInteractive = false
  let hoverBlend = 0
  let pressOpacity = 1
  let pointer = { x: -80, y: -80 }
  let prevPtr = { x: -80, y: -80 }
  let ptrVelX = 0
  let ptrVelY = 0
  let dropletAngle = -Math.PI * 0.72
  let targetAngle = dropletAngle
  let moveSpeed = 0
  let disruption = 0 // [0..1] gravitational tidal & ram-pressure breakup intensity
  let prevDisrupt = 0
  let prevTime = null
  let reform = 1
  let disposed = false
  const bursts = []
  const history = []

  // Pool of stripped cursor stardust captured by the galaxy/nebula gravity well
  const capX = new Float32Array(CAPTURED_SLOTS)
  const capY = new Float32Array(CAPTURED_SLOTS)
  const capVX = new Float32Array(CAPTURED_SLOTS)
  const capVY = new Float32Array(CAPTURED_SLOTS)
  const capLife = new Float32Array(CAPTURED_SLOTS).fill(1)
  const capRate = new Float32Array(CAPTURED_SLOTS)
  const capSize = new Float32Array(CAPTURED_SLOTS)
  const capWarm = new Uint8Array(CAPTURED_SLOTS)
  let capNext = 0
  let capCarry = 0

  const particles = Array.from({ length: PARTICLE_COUNT }, (_, i) => {
    const o = DROPLET_ORIGINS[i]
    // Outer tail/rim strips first under tidal gravity; nose resists longest
    const stripBias = i < 4 ? 99 : 0.08 + (1 - o.r) * 0.42 + hash(i * 31 + 7) * 0.22
    return {
      x: o.x,
      y: o.y,
      vx: 0,
      vy: 0,
      wx: -80,
      wy: -80,
      wvx: 0,
      wvy: 0,
       detached: false,
      stripBias,
      scatterAng: hash(i * 43 + 11) * Math.PI * 2,
      size: i < 5 ? 1.05 : i % 9 === 0 ? 1.0 : 0.84,
      phase: i * 0.77,
      rx: -80,
      ry: -80,
      anchor: i < 4 ? { x: ANCHOR_OFFSETS[i][0], y: ANCHOR_OFFSETS[i][1] } : null,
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
      disruption = 0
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
      if (dist > 180) history.length = 0
      if (dist > 0.1) {
        const capped = Math.min(dist, 44)
        const ux = dx / dist
        const uy = dy / dist
        ptrVelX = ptrVelX * 0.55 + ux * capped * 0.45
        ptrVelY = ptrVelY * 0.55 + uy * capped * 0.45
      }
      if (dist > (shapeId === 'craft' ? 3.2 : 1.8)) {
        targetAngle = Math.atan2(dy, dx)
        moveSpeed = Math.min(1.4, moveSpeed * 0.68 + Math.min(dist, 44) * 0.042)
      }
    }
    prevPtr = { x: nx, y: ny }
    pointer = { x: nx, y: ny }
    history.push({ x: nx, y: ny, time: t })
    while (history.length > 1 && history[0].time < t - HISTORY_MS) history.shift()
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
    if (shapeId === 'arrow') {
      const base = ARROW_ORIGINS[i]
      return { x: base.x, y: base.y, lag: base.r, zone: base.zone, size: base.size }
    }
    if (shapeId === 'craft') {
      const base = CRAFT_ORIGINS[i]
      const thrust = Math.min(1.2, moveSpeed)
      let lx = base.x
      let ly = base.y
      if (base.zone === 'thruster') {
        // Ion plume stretches cleanly when accelerating, whispers softly at idle
        const plumeLen = 0.42 + thrust * 0.95 + hb * 0.18
        lx = -12.1 + (base.x + 12.1) * plumeLen
        ly = base.y * (0.85 + thrust * 0.25)
      } else {
        // Subtle aerodynamic tuck when focusing on interactive links
        const sc = 1 - hb * 0.06
        lx *= sc
        ly *= sc
      }
      const c = Math.cos(dropletAngle)
      const s = Math.sin(dropletAngle)
      return { x: lx * c - ly * s, y: lx * s + ly * c, lag: base.r, zone: base.zone, k: base.k || 0 }
    }
    if (shapeId === 'mass') {
      const m = MASS_META[i]
      if (m.kind === 'core') return { x: m.x, y: m.y, lag: m.lag, zone: 'core' }
      if (m.kind === 'ring') {
        // Airy ring: 3.6px at rest, opens into an 8px focus reticle over links
        const r = 3.6 + hb * 4.6 + Math.sin(time * 0.0021) * 0.25
        return { x: Math.cos(m.a) * r, y: Math.sin(m.a) * r, lag: m.lag, zone: 'ring' }
      }
      return { x: m.jx, y: m.jy, lag: m.lag, zone: 'trail', k: m.k }
    }
    if (shapeId === 'droplet') {
      const base = DROPLET_ORIGINS[i]
      const stretchX = 1 + Math.min(1, moveSpeed) * 0.16 - hb * 0.08
      const stretchY = 1 - Math.min(1, moveSpeed) * 0.08 + hb * 0.06
      const lx = base.x * stretchX
      const ly = base.y * stretchY
      const c = Math.cos(dropletAngle)
      const s = Math.sin(dropletAngle)
      return { x: lx * c - ly * s, y: lx * s + ly * c, lag: base.r, zone: base.zone }
    }
    if (shapeId === 'star') {
      const base = STAR_ORIGINS[i]
      const sc = 1 + hb * 0.12
      return { x: base.x * sc, y: base.y * sc, lag: base.r, zone: base.zone, alpha: base.alpha, size: base.size }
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
    const dt = prevTime ? Math.min(42, Math.max(8, time - prevTime)) : 16.67
    const fs = dt / 16.67
    prevTime = time
    canvas.style.opacity = visible ? '1' : '0'

    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)

    hoverBlend += ((hoveringInteractive ? 1 : 0) - hoverBlend) * Math.min(1, 0.14 * fs)
    moveSpeed *= Math.pow(0.89, fs)
    ptrVelX *= Math.pow(0.84, fs)
    ptrVelY *= Math.pow(0.84, fs)
    const turnRate = shapeId === 'craft' ? 0.16 : 0.24
    dropletAngle += shortestAngleDiff(dropletAngle, targetAngle) * Math.min(1, turnRate * fs)
    pressOpacity += ((pressed ? 0 : 1) - pressOpacity) * (pressed ? 0.06 : 0.095)
    if (!pressed && reform < 1) reform = Math.min(1, reform + 0.08 * fs)

    const styles = getComputedStyle(document.documentElement)
    const ink = styles.getPropertyValue('--text-heading').trim() || '#f3f2ee'
    const accent = styles.getPropertyValue('--accent').trim() || ink
    const isLight = document.documentElement.dataset.theme === 'light'
    const blueGlow = isLight ? '#2c6aa8' : '#7ec8ff'

    // Read unified cosmic physical field (M57 Nebula / Gargantua Black Hole / Pluto Kuiper System)
    const field = window.__COSMIC_FIELD__
    const bh = window.__BLACKHOLE_HORIZON__
    let fieldDensity = 0
    let fieldTidal = 0
    let fieldCX = window.innerWidth * 0.4
    let fieldCY = window.innerHeight * 0.45
    let fieldR = 180
    let fieldSpin = 1
    let flowX = 0
    let flowY = 0
    let fieldTint = blueGlow

    if (field && field.r > 0) {
      fieldCX = field.cx
      fieldCY = field.cy
      fieldR = field.r
      fieldDensity = field.density || 0
      fieldTidal = field.tidal || 0
      fieldSpin = field.spin || 1
      flowX = field.flowX || 0
      flowY = field.flowY || 0
      if (field.tint) fieldTint = field.tint
    } else if (bh && bh.r > 0) {
      fieldCX = bh.x
      fieldCY = bh.y
      fieldR = bh.r
      const bDist = Math.hypot(bh.x - pointer.x, bh.y - pointer.y)
      if (bDist < bh.r * 2.1) {
        fieldTidal = Math.pow(Math.max(0, 1 - bDist / (bh.r * 2.1)), 1.25)
        fieldDensity = fieldTidal * 0.85
      }
    }

    // Keep cursor shape consistently intact across all cosmic scenes (no tidal shattering)
    const ptrSpd = Math.hypot(ptrVelX, ptrVelY)
    prevDisrupt = 0
    disruption = 0
    const disruptImpulse = 0

    // Render click-release bursts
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

    // Update & render detached cursor stardust captured by the galaxy's gravitational well!
    const capDrag = Math.pow(0.976, fs)
    for (let i = 0; i < CAPTURED_SLOTS; i++) {
      const life = capLife[i]
      if (life >= 1) continue
      let cx = capX[i]
      let cy = capY[i]
      let vx = capVX[i]
      let vy = capVY[i]

      // Real Newtonian pull + orbital swirl around the celestial center of mass!
      const gdx = fieldCX - cx
      const gdy = fieldCY - cy
      const gd2 = gdx * gdx + gdy * gdy
      const gd = Math.sqrt(gd2) || 1
      const soft = fieldR * 0.35
      const gPull = ((fieldR * 2.2) / (gd2 + soft * soft)) * gd * 0.28 * fs
      const gx = gdx / gd
      const gy = gdy / gd
      // Inward gravity + tangential orbital capture
      vx = (vx + (gx * gPull - gy * gPull * 0.65 * fieldSpin) + flowX * 0.025 * fs) * capDrag
      vy = (vy + (gy * gPull + gx * gPull * 0.65 * fieldSpin) + flowY * 0.025 * fs) * capDrag

      cx += vx * fs
      cy += vy * fs
      capX[i] = cx
      capY[i] = cy
      capVX[i] = vx
      capVY[i] = vy
      capLife[i] = life + capRate[i] * dt

      const fade = Math.sin(clamp01(capLife[i]) * Math.PI)
      ctx.fillStyle = capWarm[i] ? fieldTint : ink
      ctx.globalAlpha = fade * (isLight ? 0.62 : 0.78)
      ctx.fillRect(cx, cy, capSize[i], capSize[i])
    }

    if (visible) {
      const morphPull = 1 - Math.pow(0.74, fs)
      // Vector from cursor to galaxy center of mass
      const cdx = fieldCX - pointer.x
      const cdy = fieldCY - pointer.y
      const cDist = Math.hypot(cdx, cdy) || 1
      const gDirX = cdx / cDist
      const gDirY = cdy / cDist
      const gTanX = -gDirY * fieldSpin
      const gTanY = gDirX * fieldSpin

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i]
        const tgt = targetFor(i, time, hoverBlend)

        if (!worldInitialized) {
          p.x = tgt.x
          p.y = tgt.y
          p.wx = pointer.x + tgt.x
          p.wy = pointer.y + tgt.y
          p.wvx = 0
          p.wvy = 0
        }

        let drawX
        let drawY
        let freeFactor = 0

        if (pressed && p.anchor) {
          const pull = 1 - Math.pow(0.65, fs)
          p.x += (p.anchor.x - p.x) * pull
          p.y += (p.anchor.y - p.y) * pull
          drawX = p.wx = pointer.x + p.x
          drawY = p.wy = pointer.y + p.y
        } else if (pressed) {
          p.vx *= Math.pow(0.79, fs)
          p.vy *= Math.pow(0.79, fs)
          p.x += p.vx * fs
          p.y += p.vy * fs
          drawX = p.wx = pointer.x + p.x
          drawY = p.wy = pointer.y + p.y
        } else {
          const pull = reform < 1 ? 1 - Math.pow(0.84, fs) : morphPull
          p.x += (tgt.x - p.x) * pull
          p.y += (tgt.y - p.y) * pull
          const slow = Math.pow(Math.max(0, (tgt.lag - 0.16) / 0.84), 0.58)
          const tr = at(time - slow * (shapeId === 'mass' ? MASS_TRAIL_MS : TRAIL_MS))
          const homeWX = tr.x + p.x
          const homeWY = tr.y + p.y

          // Determine how strongly this grain is stripped out of cursor lock into world space!
          freeFactor = p.anchor ? 0 : clamp01((disruption - p.stripBias * 0.38) * 1.55)
          const distFromHome = Math.hypot(homeWX - p.wx, homeWY - p.wy)

          if (freeFactor <= 0.005 && !p.detached) {
            // Crisp locked strong-interaction hull in quiet space
            drawX = p.wx = homeWX
            drawY = p.wy = homeWY
            p.wvx = ptrVelX * 0.25
            p.wvy = ptrVelY * 0.25
          } else {
            if (!p.detached) {
              p.detached = true
              p.wx = homeWX
              p.wy = homeWY
              // Initial inertial velocity as strong-interaction lock fractures
              p.wvx = ptrVelX * 0.42
              p.wvy = ptrVelY * 0.42
            }

            // 1. Weakened cursor self-gravity: shatters hull into a 45-110px gravitationally
            //    sheared particle cloud co-moving along the trajectory, then re-condenses in quiet space!
            p.wx += ptrVelX * 0.52 * freeFactor * fs
            p.wy += ptrVelY * 0.52 * freeFactor * fs
            const curDist = Math.hypot(homeWX - p.wx, homeWY - p.wy)
            const outerTether = curDist > 34 ? Math.min(0.24, (curDist - 34) * 0.0032) : 0
            const bindK = Math.min(0.52, (0.085 + outerTether + 0.38 * Math.pow(1 - freeFactor, 2.0)) * fs)
            let ax = (homeWX - p.wx) * bindK
            let ay = (homeWY - p.wy) * bindK

            // 2. Galaxy Gravitational Pull + Roche Tidal Shear + Local Orbital Gas Flow!
            if (freeFactor > 0.01) {
              const pgdx = fieldCX - p.wx
              const pgdy = fieldCY - p.wy
              const pgd = Math.hypot(pgdx, pgdy) || 1
              const pnx = pgdx / pgd
              const pny = pgdy / pgd

              // Differential Roche tidal force: pulls radial ends apart along gravity vector
              const relX = p.wx - pointer.x
              const relY = p.wy - pointer.y
              const radialProj = relX * gDirX + relY * gDirY
              const tidalForce = (0.18 + fieldTidal * 0.65) * freeFactor

              // Net pull toward galaxy + orbital swirl + local filament flow
              const gravPull = (0.28 + fieldDensity * 0.55 + fieldTidal * 0.85) * freeFactor
              ax += (pnx * gravPull + gTanX * gravPull * 0.58 + gDirX * radialProj * 0.028 * tidalForce + flowX * 0.06 * freeFactor) * fs
              ay += (pny * gravPull + gTanY * gravPull * 0.58 + gDirY * radialProj * 0.028 * tidalForce + flowY * 0.06 * freeFactor) * fs

              // 3. Turbulent gas collision scatter when ploughing through dense nebula/disk!
              const ang = p.scatterAng + Math.sin(time * 0.0032 + p.phase) * 1.4
              const burst = (disruptImpulse * 9.2 + freeFactor * (0.36 + Math.min(1.08, ptrSpd * 0.048))) * (0.58 + tgt.lag * 0.82)
              ax += Math.cos(ang) * burst * fs
              ay += Math.sin(ang) * burst * fs
            }

            const damp = Math.pow(freeFactor > 0.15 ? 0.915 : 0.78, fs)
            p.wvx = (p.wvx + ax) * damp
            p.wvy = (p.wvy + ay) * damp
            p.wx += p.wvx * fs
            p.wy += p.wvy * fs

            // Re-lock cleanly once particle has re-condensed onto its hull lattice site
            if (freeFactor <= 0.005 && distFromHome < 0.75 && Math.hypot(p.wvx, p.wvy) < 0.6) {
              p.detached = false
              p.wx = homeWX
              p.wy = homeWY
            }
            drawX = p.wx
            drawY = p.wy
          }
        }

        p.rx = drawX
        p.ry = drawY
        const shimmer = 0.48 + (Math.sin(time * 0.004 + p.phase) + 1) * 0.22

        let drawSize = p.size
        if (shapeId === 'arrow') {
          drawSize = tgt.size || 1.05
          ctx.fillStyle = pressed && p.anchor ? accent : hoverBlend > 0.35 && i < 12 ? accent : ink
          ctx.globalAlpha = pressed && p.anchor ? 0.65 + shimmer * 0.35 : (0.58 + 0.42 * shimmer) * pressOpacity
          ctx.fillRect(Math.round(drawX), Math.round(drawY), drawSize, drawSize)
          continue
        } else if (shapeId === 'star') {
          drawSize = tgt.size || 0.68
          if (freeFactor > 0.32 && i % 2 === 0) {
            ctx.fillStyle = fieldTint
            ctx.globalAlpha = Math.min(0.92, ((tgt.alpha || 0.5) + 0.28) * shimmer) * pressOpacity
          } else if (tgt.zone === 'core') {
            ctx.fillStyle = p.anchor && disruption > 0.35 ? fieldTint : ink
            ctx.globalAlpha = Math.min(1, (tgt.alpha || 0.9) * Math.max(0.35, pressOpacity))
          } else {
            ctx.fillStyle = hoverBlend > 0.3 && tgt.zone === 'spur' ? accent : tgt.zone === 'tip' ? fieldTint : ink
            ctx.globalAlpha = Math.min(1, (tgt.alpha || 0.5) * (0.78 + 0.22 * shimmer) * (1 + hoverBlend * 0.28)) * pressOpacity
          }
        } else if (shapeId === 'craft') {
          if (freeFactor > 0.32 && (i % 3 === 0 || tgt.zone === 'wing' || tgt.zone === 'thruster')) {
            ctx.fillStyle = i % 2 === 0 ? fieldTint : ink
            ctx.globalAlpha = (0.52 + 0.36 * shimmer) * pressOpacity
          } else if (tgt.zone === 'thruster') {
            const fade = Math.pow(1 - tgt.k, 1.4)
            ctx.fillStyle = moveSpeed > 0.25 ? blueGlow : fieldTint
            ctx.globalAlpha = Math.min(0.92, (0.14 + Math.min(1, moveSpeed) * 0.78 + hoverBlend * 0.2) * fade * shimmer) * pressOpacity
          } else if (tgt.zone === 'nose' || tgt.zone === 'canopy') {
            ctx.fillStyle = p.anchor && disruption > 0.35 ? fieldTint : tgt.zone === 'canopy' && hoverBlend > 0.2 ? blueGlow : ink
            ctx.globalAlpha = Math.min(1, (0.82 + hoverBlend * 0.18) * pressOpacity)
          } else if (tgt.zone === 'spine') {
            ctx.fillStyle = ink
            ctx.globalAlpha = 0.42 * shimmer * pressOpacity
          } else {
            ctx.fillStyle = ink
            ctx.globalAlpha = (0.76 + hoverBlend * 0.18) * shimmer * pressOpacity
          }
        } else if (shapeId === 'mass') {
          if (freeFactor > 0.32 && i % 2 === 0) {
            ctx.fillStyle = fieldTint
            ctx.globalAlpha = (0.5 + 0.34 * shimmer) * pressOpacity
          } else if (tgt.zone === 'core') {
            ctx.fillStyle = ink
            ctx.globalAlpha = (i === 0 ? 1 : 0.7) * Math.max(0.35, pressOpacity)
          } else if (tgt.zone === 'ring') {
            ctx.fillStyle = hoverBlend > 0.3 ? accent : ink
            ctx.globalAlpha = (0.14 + hoverBlend * 0.46 + freeFactor * 0.3) * shimmer * pressOpacity
          } else {
            // Trail only exists while moving: it is the particle's real path, fading with age
            const motion = Math.min(1, moveSpeed * 1.5) + freeFactor
            const fade = Math.pow(1 - tgt.k, 1.6)
            ctx.fillStyle = tgt.k < 0.22 ? ink : fieldTint
            ctx.globalAlpha = Math.min(0.85, motion * fade * 0.62) * shimmer * pressOpacity
          }
          if (ctx.globalAlpha < 0.01) continue
        } else if (shapeId === 'droplet') {
          if (freeFactor > 0.32 && (i % 3 === 0 || tgt.zone === 'rim' || tgt.zone === 'tail')) {
            // Ionized stardust glow while scattered inside the galaxy's gravity field!
            ctx.fillStyle = i % 2 === 0 ? fieldTint : ink
            ctx.globalAlpha = (0.52 + 0.36 * shimmer) * pressOpacity
          } else if (tgt.zone === 'propulsion') {
            ctx.fillStyle = blueGlow
            ctx.globalAlpha = (0.22 + Math.min(1, moveSpeed) * 0.65 + hoverBlend * 0.25) * shimmer * pressOpacity
          } else if (tgt.zone === 'specular' || tgt.zone === 'nose') {
            ctx.fillStyle = p.anchor && disruption > 0.35 ? fieldTint : ink
            ctx.globalAlpha = Math.min(1, (0.76 + hoverBlend * 0.22) * pressOpacity)
          } else if (tgt.zone === 'body') {
            ctx.fillStyle = ink
            ctx.globalAlpha = (0.34 + freeFactor * 0.28) * shimmer * pressOpacity
          } else {
            ctx.fillStyle = tgt.zone === 'tail' && moveSpeed > 0.2 ? blueGlow : ink
            ctx.globalAlpha = 0.72 * shimmer * pressOpacity
          }
        } else {
          const isAccent =
            freeFactor > 0.38 && i % 2 === 0
              ? true
              : (pressed && p.anchor) || (shapeId === 'binary' && i >= 12 && i < 26) || (hoverBlend > 0.3 && i < 5)
          ctx.fillStyle = isAccent ? (freeFactor > 0.38 ? fieldTint : accent) : ink
          ctx.globalAlpha = pressed && p.anchor ? 0.94 : shimmer * pressOpacity
        }

        ctx.fillRect(drawX, drawY, drawSize, drawSize)
      }

      worldInitialized = true

      // In the Black Hole gravity well, the intact cursor emits physical stardust particles captured by the horizon!
      const isBlackHole = Boolean((field && field.kind === 'blackhole') || (bh && bh.r > 0))
      const bhEmit = isBlackHole ? Math.max(fieldTidal, fieldDensity * 0.85) : 0
      if (bhEmit > 0.12 && !pressed) {
        capCarry += bhEmit * (0.95 + Math.min(2.6, ptrSpd * 0.12)) * fs
        const spawnN = Math.min(8, Math.floor(capCarry))
        capCarry -= spawnN
        for (let s = 0; s < spawnN; s++) {
          const srcIdx = 4 + (((time * 13 + s * 29 + capNext * 17) | 0) % (PARTICLE_COUNT - 4))
          const src = particles[Math.abs(srcIdx) % PARTICLE_COUNT]
          const slot = capNext
          capNext = (capNext + 1) % CAPTURED_SLOTS

          const r1 = hash((slot * 977 + (time | 0) * 19 + s * 37) >>> 0)
          const r2 = hash((slot * 1453 + (time | 0) * 23 + s * 53) >>> 0)
          const ang = r1 * Math.PI * 2
          const spd = 0.65 + r2 * 2.15

          capX[slot] = src.wx + (r1 - 0.5) * 3
          capY[slot] = src.wy + (r2 - 0.5) * 3
          capVX[slot] = ptrVelX * 0.18 + Math.cos(ang) * spd + gDirX * 0.75 + gTanX * 0.9
          capVY[slot] = ptrVelY * 0.18 + Math.sin(ang) * spd + gDirY * 0.75 + gTanY * 0.9
          capLife[slot] = 0
          capRate[slot] = 1 / (460 + r2 * 440)
          capSize[slot] = r1 > 0.62 ? 0.96 : 0.76
          capWarm[slot] = r2 > 0.3 ? 1 : 0
        }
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

// ============================================================================
// V2 · M57 Ring Nebula — True 3D Volumetric Scattered Point-Cloud Engine
//   - 16,500 scattered 3D particles forming a hollow barrel-torus nebula in 3D space
//   - Additive optical light accumulation in dark mode (natural limb brightening,
//     luminous filament knots, airy transparent cavity — zero solid flat bands!)
//   - Real 3D perspective rotation (mouse tilts 3D yaw & pitch around the barrel!)
//   - Persistent momentum (dx, dy, vx, vy) for mouse wind wakes & click shockwaves
// ============================================================================

const PALETTES = {
  dark: {
    light: false,
    bg: [6, 7, 11],
    cavityCore: [64, 156, 212],
    cavityTeal: [98, 210, 198],
    shellGold: [242, 196, 134],
    shellIvory: [252, 248, 240],
    shockCoral: [228, 108, 100],
    haloIndigo: [94, 112, 178],
    star: [224, 232, 246],
    ink: [244, 242, 236],
  },
  light: {
    light: true,
    bg: [246, 245, 242],
    cavityCore: [34, 96, 134],
    cavityTeal: [46, 132, 136],
    shellGold: [164, 104, 52],
    shellIvory: [28, 32, 40],
    shockCoral: [158, 66, 62],
    haloIndigo: [112, 122, 148],
    star: [88, 94, 108],
    ink: [22, 24, 28],
  },
}

const MAX_BUFFER_PIXELS = 1_450_000
const MAX_TITLE_PARTICLES = 24_000
const GRAV_RADIUS = 192
const SHOCK_RADIUS = 128
const SENSE_RADIUS = 54
const TAU = Math.PI * 2
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

const PULSE_SLOTS = 6
const PULSE_LIFE = 1350
const TITLE_TEXT = 'SHIYUN'

function hash(v) {
  let t = v >>> 0
  t = Math.imul(t ^ (t >>> 16), 2146121005)
  t = Math.imul(t ^ (t >>> 15), 2221713035)
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296
}

function pixelHash(x, y, seed) {
  return hash(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ seed)
}

function smoothstep(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x
}

// Additive optical light plot for dark emissive space (overlapping 3D filaments glow!)
function plotAdd(data, w, h, x, y, col, alpha) {
  const ix = Math.floor(x + 0.5)
  const iy = Math.floor(y + 0.5)
  if (ix < 0 || iy < 0 || ix >= w || iy >= h || alpha <= 0.01) return
  const idx = (iy * w + ix) * 4
  const a = alpha > 1 ? 1 : alpha
  const prevA = data[idx + 3] / 255
  // Accumulate premultiplied luminous radiance
  const r = data[idx] * prevA + col[0] * a
  const g = data[idx + 1] * prevA + col[1] * a
  const b = data[idx + 2] * prevA + col[2] * a
  const outA = Math.min(1, prevA + a * (1 - prevA * 0.45))
  const inv = outA > 0 ? 1 / outA : 0
  data[idx] = Math.min(255, r * inv)
  data[idx + 1] = Math.min(255, g * inv)
  data[idx + 2] = Math.min(255, b * inv)
  data[idx + 3] = Math.round(outA * 255)
}

// Standard alpha-over plot for light-paper ink mode
function plotOver(data, w, h, x, y, col, alpha) {
  const ix = Math.floor(x + 0.5)
  const iy = Math.floor(y + 0.5)
  if (ix < 0 || iy < 0 || ix >= w || iy >= h || alpha <= 0.015) return
  const idx = (iy * w + ix) * 4
  const a = alpha > 1 ? 1 : alpha
  const under = data[idx + 3] / 255
  const out = a + under * (1 - a)
  const k = a / out
  data[idx] += (col[0] - data[idx]) * k
  data[idx + 1] += (col[1] - data[idx + 1]) * k
  data[idx + 2] += (col[2] - data[idx + 2]) * k
  data[idx + 3] = out * 255
}

function drawNeedleStar(data, w, h, cx, cy, arm, col, strength, lightMode) {
  const fn = lightMode ? plotOver : plotAdd
  const ix = Math.round(cx)
  const iy = Math.round(cy)
  fn(data, w, h, ix, iy, col, 0.95 * strength)
  fn(data, w, h, ix + 1, iy, col, 0.5 * strength)
  fn(data, w, h, ix - 1, iy, col, 0.5 * strength)
  fn(data, w, h, ix, iy + 1, col, 0.5 * strength)
  fn(data, w, h, ix, iy - 1, col, 0.5 * strength)
  const angles = [Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6]
  for (const ang of angles) {
    const dx = Math.cos(ang)
    const dy = Math.sin(ang)
    for (let s = 1; s <= arm; s++) {
      const a = Math.pow(1 - s / (arm + 1), 1.85) * 0.72 * strength
      fn(data, w, h, ix + dx * s, iy + dy * s, col, a)
      fn(data, w, h, ix - dx * s, iy - dy * s, col, a)
    }
  }
}

// Whisper-soft continuous ambient glow (ZERO hard seams, ZERO flat bands!)
function renderAmbientHalo(ctx, size, palette, isQuiet) {
  ctx.clearRect(0, 0, size, size)
  if (palette.light) return
  const c = size / 2
  const r = size * 0.44
  // Soft central O-III blue-teal glow
  const g1 = ctx.createRadialGradient(c, c, 0, c, c, r * 0.58)
  g1.addColorStop(0, `rgba(${palette.cavityCore[0]},${palette.cavityCore[1]},${palette.cavityCore[2]},${isQuiet ? 0.14 : 0.22})`)
  g1.addColorStop(0.6, `rgba(${palette.cavityTeal[0]},${palette.cavityTeal[1]},${palette.cavityTeal[2]},${isQuiet ? 0.08 : 0.13})`)
  g1.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g1
  ctx.fillRect(0, 0, size, size)

  // Soft warm ring aura
  const g2 = ctx.createRadialGradient(c, c, r * 0.42, c, c, r)
  g2.addColorStop(0, 'rgba(0,0,0,0)')
  g2.addColorStop(0.38, `rgba(${palette.shellGold[0]},${palette.shellGold[1]},${palette.shellGold[2]},${isQuiet ? 0.06 : 0.11})`)
  g2.addColorStop(0.68, `rgba(${palette.shockCoral[0]},${palette.shockCoral[1]},${palette.shockCoral[2]},${isQuiet ? 0.05 : 0.08})`)
  g2.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g2
  ctx.fillRect(0, 0, size, size)
}

function sceneLayout(w, h, mode) {
  const minSide = Math.min(w, h)
  if (mode === 'page') {
    const mobile = w < 640
    const orb = mobile ? { x: 46, y: 46, r: 22 } : { x: 64, y: 62, r: 28 }
    return { orbFrom: orb, orbTo: orb, titleCenter: { x: 0, y: 0 }, titleSize: 0 }
  }
  if (w < 640) {
    return {
      orbFrom: { x: w * 0.5, y: h * 0.36, r: w * 0.28 },
      orbTo: { x: w * 0.78, y: h * 0.16, r: w * 0.13 },
      titleCenter: { x: w * 0.5, y: h * 0.76 },
      titleSize: w * 0.1,
    }
  }
  // Balanced monumental framing: full 3D hollow barrel visible on left-center,
  // generous quiet deep-space negative space on right for title & breathing room!
  return {
    orbFrom: { x: w * 0.37, y: h * 0.46, r: Math.min(240, Math.max(155, minSide * 0.285)) },
    orbTo: { x: w * 0.83, y: h * 0.19, r: Math.min(96, Math.max(60, minSide * 0.1)) },
    titleCenter: { x: w * 0.77, y: h * 0.75 },
    titleSize: Math.min(60, Math.max(34, Math.min(w * 0.042, h * 0.066))),
  }
}

export function createNebulaPlateScene({ layers, host, orbHost, theme = 'dark', mode = 'home', onPhaseChange }) {
  const ctx = layers.particles.getContext('2d')
  const baseCtx = layers.base.getContext('2d')
  const fromCtx = layers.orbFrom.getContext('2d')
  const toCtx = layers.orbTo.getContext('2d')
  const surfaceCtx = layers.orbSurface.getContext('2d')
  if (!ctx || !baseCtx || !fromCtx || !toCtx || !surfaceCtx) {
    return { setExcited() {}, setMode() {}, setTheme() {}, refreshScroll() {}, destroy() {} }
  }

  let currentTheme = theme
  let currentMode = mode
  let palette = PALETTES[currentTheme]
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

  let cssW = 0
  let cssH = 0
  let scale = 1
  let w = 0
  let h = 0
  let layout = sceneLayout(1, 1, currentMode)
  let base = new Uint8ClampedArray(0)
  let image = null

  let spriteSize = 0
  let spriteRadius = 1
  let lastCssOrb = ''
  let ox = 0
  let oy = 0
  let or = 1
  let phase = 0

  // 16,500 TRUE 3D SCATTERED VOLUMETRIC NEBULA PARTICLES (x3, y3, z3 in unit barrel space)
  let cloudCount = 0
  let pX3 = new Float32Array(0)
  let pY3 = new Float32Array(0)
  let pZ3 = new Float32Array(0)
  let pAng = new Float32Array(0)
  let pSpin = new Float32Array(0) // per-particle slow angular drift
  let pDX = new Float32Array(0) // inertial displacement
  let pDY = new Float32Array(0)
  let pVX = new Float32Array(0)
  let pVY = new Float32Array(0)
  let pBright = new Float32Array(0)
  let pPhase = new Float32Array(0)
  let pZone = new Uint8Array(0) // 0=cobalt core, 1=teal cavity, 2=gold knots, 3=ivory core shell, 4=coral shock, 5=indigo rays

  let starCount = 0
  let starX = new Float32Array(0)
  let starY = new Float32Array(0)
  let starZ = new Float32Array(0)
  let starPhase = new Float32Array(0)

  let titleCount = 0
  let titleHomeX = new Float32Array(0)
  let titleHomeY = new Float32Array(0)
  let titleX = new Float32Array(0)
  let titleY = new Float32Array(0)
  let titleVX = new Float32Array(0)
  let titleVY = new Float32Array(0)
  let titleSeed = new Float32Array(0)
  let titleVersion = 0

  const pulseX = new Float32Array(PULSE_SLOTS)
  const pulseY = new Float32Array(PULSE_SLOTS)
  const pulseBirth = new Float64Array(PULSE_SLOTS).fill(-1e9)
  const actPX = new Float32Array(PULSE_SLOTS)
  const actPY = new Float32Array(PULSE_SLOTS)
  const actPR = new Float32Array(PULSE_SLOTS)
  const actPAmp = new Float32Array(PULSE_SLOTS)
  let pulseNext = 0

  let scroll = 0
  let scrollTarget = 0
  let scrollVel = 0
  let excited = 0
  let excitedTarget = 0
  let pointerX = -1e5
  let pointerY = -1e5
  let prevPtrX = -1e5
  let prevPtrY = -1e5
  let ptrVX = 0
  let ptrVY = 0
  let camTargetX = 0
  let camTargetY = 0
  let camX = 0
  let camY = 0

  let frame = null
  let resizeTimer = null
  let lastTime = 0
  let lastPhaseOut = -1
  const cosmicField = {
    kind: 'nebula',
    cx: 0,
    cy: 0,
    r: 180,
    horizonR: 0,
    density: 0,
    tidal: 0,
    spin: 1,
    flowX: 0,
    flowY: 0,
    tint: '#7ee0dc',
  }

  const readScroll = () =>
    currentMode === 'home'
      ? window.scrollY / Math.max(1, cssH)
      : window.scrollY / Math.max(1, document.documentElement.scrollHeight - window.innerHeight)

  const updateOrb = () => {
    const e = currentMode === 'home' ? smoothstep(0, 1.05, scroll) : 0
    const { orbFrom: f, orbTo: t } = layout
    ox = (f.x + (t.x - f.x) * e) * scale + camX * 14 * scale
    oy = (f.y + (t.y - f.y) * e - Math.sin(Math.PI * e) * cssH * 0.05) * scale + camY * 12 * scale
    or = (f.r + (t.r - f.r) * e) * scale
    phase = currentMode === 'home' ? e : clamp01(scroll)

    if (onPhaseChange && Math.abs(phase - lastPhaseOut) > 0.004) {
      lastPhaseOut = phase
      onPhaseChange(phase, currentMode)
    }

    const key = `${(ox / scale) | 0},${(oy / scale) | 0},${(or / scale) | 0}`
    if (key === lastCssOrb) return
    lastCssOrb = key
    orbHost.style.setProperty('--orb-x', `${ox / scale}px`)
    orbHost.style.setProperty('--orb-y', `${oy / scale}px`)
    orbHost.style.setProperty('--orb-r', `${or / scale}px`)
    orbHost.style.setProperty('--orb-side', ox < w / 2 ? '1' : '-1')
  }

  const buildBase = () => {
    base = new Uint8ClampedArray(w * h * 4)
    const { bg, star } = palette
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4
        const g = (pixelHash(x, y, 0x77) - 0.5) * (palette.light ? 4.5 : 3.0)
        base[idx] = bg[0] + g
        base[idx + 1] = bg[1] + g
        base[idx + 2] = bg[2] + g
        base[idx + 3] = 255
        if (pixelHash(x, y, 0x5a) < 0.0008) {
          const s = 0.2 + pixelHash(x, y, 0x5b) * 0.52
          base[idx] += (star[0] - base[idx]) * s
          base[idx + 1] += (star[1] - base[idx + 1]) * s
          base[idx + 2] += (star[2] - base[idx + 2]) * s
        }
      }
    }
  }

  const buildSprites = () => {
    spriteRadius = layout.orbFrom.r * scale
    spriteSize = Math.ceil(spriteRadius * 4.4)
    layers.orbFrom.width = layers.orbFrom.height = spriteSize
    layers.orbTo.width = layers.orbTo.height = spriteSize
    layers.orbSurface.width = layers.orbSurface.height = 1
    surfaceCtx.clearRect(0, 0, 1, 1)

    renderAmbientHalo(fromCtx, spriteSize, palette, false)
    renderAmbientHalo(toCtx, spriteSize, palette, true)

    layers.orb.style.width = `${spriteSize / scale}px`
    layers.orb.style.height = `${spriteSize / scale}px`
  }

  // Generate 16,500 scattered 3D volumetric particles on a tilted hollow M57 barrel-torus!
  const buildCloud = () => {
    const area = Math.min(1.2, Math.max(0.5, (w * h) / 1_250_000))
    cloudCount = Math.round((currentMode === 'home' ? 16500 : 3800) * area)
    pX3 = new Float32Array(cloudCount)
    pY3 = new Float32Array(cloudCount)
    pZ3 = new Float32Array(cloudCount)
    pAng = new Float32Array(cloudCount)
    pSpin = new Float32Array(cloudCount)
    pDX = new Float32Array(cloudCount)
    pDY = new Float32Array(cloudCount)
    pVX = new Float32Array(cloudCount)
    pVY = new Float32Array(cloudCount)
    pBright = new Float32Array(cloudCount)
    pPhase = new Float32Array(cloudCount)
    pZone = new Uint8Array(cloudCount)

    // Pre-generate 44 3D filament knot attractors around an irregular scalloped M57 contour
    const scallopedShape = (a) =>
      1 +
      0.13 * Math.sin(a * 2 - 0.5) +
      0.095 * Math.cos(a * 3 + 0.8) +
      0.075 * Math.sin(a * 5 + 1.4) +
      0.055 * Math.cos(a * 7 - 0.9) +
      0.035 * Math.sin(a * 11 + 0.3)

    const knotCount = 48
    const knotAng = new Float32Array(knotCount)
    const knotZ = new Float32Array(knotCount)
    const knotR = new Float32Array(knotCount)
    for (let k = 0; k < knotCount; k++) {
      const a = (k / knotCount) * TAU + (hash(k * 9 + 1) - 0.5) * 0.14
      knotAng[k] = a
      // Bipolar 3D barrel distribution: clearly separated near mouth (z < 0) & far mouth (z > 0)
      const rimSign = k % 3 === 0 ? -1 : k % 3 === 1 ? 1 : 0
      knotZ[k] = rimSign !== 0 ? rimSign * (0.48 + hash(k * 9 + 2) * 0.42) : (hash(k * 9 + 2) - 0.5) * 0.56
      knotR[k] = (0.86 + (hash(k * 9 + 3) - 0.5) * 0.18) * scallopedShape(a)
    }

    for (let i = 0; i < cloudCount; i++) {
      const pick = hash(i * 11 + 1)
      const u1 = hash(i * 11 + 2)
      const u2 = hash(i * 11 + 3)
      const u3 = hash(i * 11 + 4)
      const u4 = hash(i * 11 + 5)

      let x3 = 0
      let y3 = 0
      let z3 = 0
      let angOut = 0
      let zone = 2
      let bright = 0.5
      let spin = 0.000038

      if (pick < 0.17) {
        // --- 3D Luminous Hollow Interior Cavity (Cobalt core -> Emerald-teal 3D tunnel) ---
        const ang = u1 * TAU
        const rad = Math.pow(u2, 0.72) * 0.78
        const lobe = scallopedShape(ang) * 0.96
        x3 = Math.cos(ang) * rad * lobe
        y3 = Math.sin(ang) * rad * 0.82 * lobe
        z3 = (u3 + u4 - 1) * 0.95
        angOut = ang
        zone = rad < 0.44 ? 0 : 1
        bright = 0.22 + 0.36 * (rad / 0.78)
        spin = -0.000028 * (0.6 + u4 * 0.8)
      } else if (pick < 0.32) {
        // --- 36 3D Radial Cometary Pillars (JWST globules pointing toward central White Dwarf!) ---
        const pillarIdx = Math.floor(u1 * 36)
        const ang = (pillarIdx / 36) * TAU + (u2 - 0.5) * 0.045
        const pillarZ = (hash(pillarIdx * 19 + 5) - 0.5) * 1.48
        const lobe = scallopedShape(ang)
        const normR = 0.66 + Math.pow(u3, 1.35) * 0.44
        const rad = normR * lobe
        x3 = Math.cos(ang) * rad
        y3 = Math.sin(ang) * rad * 0.82
        z3 = pillarZ * (0.72 + normR * 0.35) + (u4 - 0.5) * 0.12
        angOut = ang
        zone = normR < 0.78 ? 1 : normR < 0.98 ? 3 : 2
        bright = (1 - (normR - 0.66) / 0.5) * 0.85
        spin = 0.000034 * (0.75 + u4 * 0.5)
      } else if (pick < 0.81) {
        // --- 3D Sculpted Prolate Barrel-Torus Shell (near mouth + waist + far mouth!) ---
        const k = (hash(i * 11 + 6) * knotCount) | 0
        const gaussA = (u1 + u2 - 1) * 0.2
        const ang = knotAng[k] + gaussA
        const lobe = scallopedShape(ang)
        const phi = u3 * TAU
        const tubeR = (0.075 + Math.pow(u4, 1.4) * 0.22) * lobe
        const rad = knotR[k] + Math.cos(phi) * tubeR
        const normR = rad / lobe

        // Subtle hourglass waist flare toward front & rear rims
        const zRaw = knotZ[k] * 0.88 + Math.sin(phi) * 0.38
        const waist = 1 + 0.08 * zRaw * zRaw
        x3 = Math.cos(ang) * rad * waist
        y3 = Math.sin(ang) * rad * 0.82 * waist
        z3 = zRaw
        angOut = ang

        if (normR < 0.82) {
          zone = 1
          bright = 0.42 + u4 * 0.35
        } else if (normR < 1.05) {
          zone = u4 > 0.45 ? 3 : 2
          bright = 0.54 + Math.max(0, 1 - Math.abs(normR - 0.93) / 0.16) * 0.46
        } else {
          zone = 4
          bright = 0.38 + u4 * 0.42
        }
        spin = 0.000038 * (0.7 + u2 * 0.6)
      } else {
        // --- 3D Radial Outer Halo Spikes & Bipolar Plumes ---
        const rayIdx = Math.floor(u1 * 28)
        const ang = (rayIdx / 28) * TAU + (u2 - 0.5) * 0.16
        const rayLen = 0.65 + 0.65 * hash(rayIdx * 31 + 7)
        const lobe = scallopedShape(ang)
        const normR = 1.04 + Math.pow(u3, 1.45) * 0.92 * rayLen
        const rad = normR * lobe
        x3 = Math.cos(ang) * rad
        y3 = Math.sin(ang) * rad * 0.82
        z3 = (u4 - 0.5) * 1.55 * Math.max(0.22, normR - 0.8)
        angOut = ang
        zone = normR < 1.32 && u2 > 0.4 ? 4 : 5
        bright = (1 - Math.min(1, (normR - 1.04) / 1.05)) * 0.5
        spin = 0.000022 * (0.6 + u4 * 0.8)
      }

      pX3[i] = x3
      pY3[i] = y3
      pZ3[i] = z3
      pAng[i] = angOut
      pSpin[i] = spin
      pBright[i] = bright
      pPhase[i] = hash(i * 17) * TAU
      pZone[i] = zone
    }

    starCount = Math.round(380 * area)
    starX = new Float32Array(starCount)
    starY = new Float32Array(starCount)
    starZ = new Float32Array(starCount)
    starPhase = new Float32Array(starCount)
    for (let i = 0; i < starCount; i++) {
      starX[i] = hash(i * 4 + 101) * w
      starY[i] = hash(i * 4 + 102) * h
      starZ[i] = 0.2 + hash(i * 4 + 103) * 1.2
      starPhase[i] = hash(i * 4 + 104) * TAU
    }
  }

  const buildTitle = async () => {
    const version = ++titleVersion
    const family = getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() || 'sans-serif'
    const font = (px) => `500 ${px}px ${family}`
    let size = layout.titleSize * scale
    try {
      await document.fonts.load(font(size), TITLE_TEXT)
    } catch {}
    if (version !== titleVersion) return

    const off = document.createElement('canvas')
    off.width = w
    off.height = h
    const octx = off.getContext('2d', { willReadFrequently: true })
    if (!octx) return

    const measure = () => {
      octx.font = font(size)
      let total = 0
      for (const ch of TITLE_TEXT) total += octx.measureText(ch).width + size * 0.22
      return total - size * 0.22
    }

    const cx = layout.titleCenter.x * scale
    const cy = layout.titleCenter.y * scale
    let tw = 0
    for (let a = 0; a < 8; a++) {
      tw = measure()
      if (cx - tw / 2 > 16 && cx + tw / 2 < w - 16) break
      size *= 0.9
    }

    octx.fillStyle = '#fff'
    octx.textBaseline = 'middle'
    let cursor = cx - tw / 2
    for (const ch of TITLE_TEXT) {
      octx.fillText(ch, cursor, cy)
      cursor += octx.measureText(ch).width + size * 0.22
    }

    const x0 = Math.max(0, Math.floor(cx - tw / 2 - 4))
    const x1 = Math.min(w, Math.ceil(cx + tw / 2 + 4))
    const y0 = Math.max(0, Math.floor(cy - size))
    const y1 = Math.min(h, Math.ceil(cy + size))
    if (x1 <= x0 || y1 <= y0) return

    const px = octx.getImageData(x0, y0, x1 - x0, y1 - y0).data
    const hx = []
    const hy = []
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const a = px[((y - y0) * (x1 - x0) + (x - x0)) * 4 + 3]
        if (a < 130 || BAYER_4[(x & 3) + ((y & 3) << 2)] >= 0.78) continue
        hx.push(x)
        hy.push(y)
      }
    }

    const stride = Math.max(1, hx.length / MAX_TITLE_PARTICLES)
    titleCount = Math.floor(hx.length / stride)
    titleHomeX = new Float32Array(titleCount)
    titleHomeY = new Float32Array(titleCount)
    titleX = new Float32Array(titleCount)
    titleY = new Float32Array(titleCount)
    titleVX = new Float32Array(titleCount)
    titleVY = new Float32Array(titleCount)
    titleSeed = new Float32Array(titleCount)
    const ent = reduced.matches ? 0 : 1
    for (let i = 0; i < titleCount; i++) {
      const s = Math.floor(i * stride)
      titleHomeX[i] = hx[s]
      titleHomeY[i] = hy[s]
      titleSeed[i] = hash(i * 13 + 7)
      const ang = hash(i * 13 + 9) * TAU
      const d = (18 + hash(i * 13 + 10) * 60) * scale * ent
      titleX[i] = titleHomeX[i] + Math.cos(ang) * d
      titleY[i] = titleHomeY[i] + Math.sin(ang) * d
    }
    if (frame === null) draw(performance.now(), 0)
  }

  const rebuild = () => {
    cssW = document.documentElement.clientWidth || window.innerWidth
    cssH = document.documentElement.clientHeight || window.innerHeight
    scale = Math.min(Math.max(1, window.devicePixelRatio || 1), Math.sqrt(MAX_BUFFER_PIXELS / Math.max(1, cssW * cssH)))
    w = Math.max(1, Math.round(cssW * scale))
    h = Math.max(1, Math.round(cssH * scale))
    layers.base.width = layers.particles.width = w
    layers.base.height = layers.particles.height = h
    image = ctx.createImageData(w, h)
    layout = sceneLayout(cssW, cssH, currentMode)

    scroll = scrollTarget = readScroll()
    scrollVel = 0
    lastCssOrb = ''
    lastPhaseOut = -1
    updateOrb()
    buildBase()
    baseCtx.putImageData(new ImageData(base, w, h), 0, 0)
    buildSprites()
    buildCloud()
    titleCount = 0
    if (currentMode === 'home') void buildTitle()
    draw(performance.now(), 0)
  }

  const draw = (time, dt) => {
    if (!image) return
    const data = image.data
    const step = dt > 0 ? dt / 16.67 : 0
    const plotFn = palette.light ? plotOver : plotAdd

    const prevScroll = scroll
    scroll += (scrollTarget - scroll) * (dt > 0 ? Math.min(1, dt * 0.0085) : 1)
    scrollVel = dt > 0 ? scrollVel * 0.85 + ((scroll - prevScroll) / Math.max(1, dt)) * 120 : 0
    excited += (excitedTarget - excited) * (dt > 0 ? Math.min(1, dt * 0.0045) : 1)
    camX += (camTargetX - camX) * (dt > 0 ? Math.min(1, dt * 0.004) : 1)
    camY += (camTargetY - camY) * (dt > 0 ? Math.min(1, dt * 0.004) : 1)

    if (pointerX > -1e4 && prevPtrX > -1e4 && dt > 0) {
      ptrVX = ptrVX * 0.65 + ((pointerX - prevPtrX) / Math.max(0.5, step)) * 0.35
      ptrVY = ptrVY * 0.65 + ((pointerY - prevPtrY) / Math.max(0.5, step)) * 0.35
    } else {
      ptrVX *= 0.85
      ptrVY *= 0.85
    }
    prevPtrX = pointerX
    prevPtrY = pointerY

    updateOrb()

    const dim = currentMode === 'home' ? 1 - 0.66 * smoothstep(0.7, 1.4, scroll) : 0.78
    const dissolve = smoothstep(0.05, 0.75, scroll)
    const gravReach = GRAV_RADIUS * scale
    const gravReachSq = gravReach * gravReach
    const shockReach = SHOCK_RADIUS * scale
    const senseReach = SENSE_RADIUS * scale
    const senseReachSq = senseReach * senseReach
    const ptrInside = pointerX > -1e4
    const ptrActive = dt > 0 && ptrInside
    const ptrSpeed = Math.hypot(ptrVX, ptrVY)
    const uSpeed = ptrSpeed / Math.max(1, scale)
    // Smooth physical transition: slow hover = Plummer gravity well; fast plunge = slingshot bow-shock dispersion
    const impactRegime = smoothstep(2.8, 12.0, uSpeed)
    const gravWeight = 1 - impactRegime * 0.78
    const ptrUX = ptrSpeed > 0.01 ? ptrVX / ptrSpeed : 1
    const ptrUY = ptrSpeed > 0.01 ? ptrVY / ptrSpeed : 0
    const soft = 26 * scale
    const softSq = soft * soft
    const coreR = 17 * scale
    const relaxScale = 130 * scale
    let hitMass = 0
    let flowAccX = 0
    let flowAccY = 0

    let activePulses = 0
    for (let r = 0; r < PULSE_SLOTS; r++) {
      const age = time - pulseBirth[r]
      if (age < 0 || age > PULSE_LIFE) continue
      actPX[activePulses] = pulseX[r]
      actPY[activePulses] = pulseY[r]
      actPR[activePulses] = (6 + age * 0.28) * scale
      actPAmp[activePulses] = Math.exp(-age / 520)
      activePulses++
    }

    // Soft ambient radial aura synced to nebula center
    const breathe = 1 + Math.sin(time * 0.0009) * 0.02
    const ratio = (or / spriteRadius) * breathe
    const half = (spriteSize * ratio) / 2
    layers.orb.style.transform = `translate(${(ox - half) / scale}px, ${(oy - half) / scale}px) scale(${ratio.toFixed(4)})`
    layers.orb.style.opacity = (0.4 + 0.6 * dim).toFixed(3)
    layers.orbFrom.style.opacity = (1 - smoothstep(0.35, 1, phase)).toFixed(3)
    layers.orbTo.style.opacity = smoothstep(0, 0.75, phase).toFixed(3)

    data.fill(0)

    // 3D Parallax Background Starfield (far behind the nebula)
    for (let i = 0; i < starCount; i++) {
      const z = starZ[i]
      if (z > 1.18) continue // reserve top ~15% for foreground depth plane rendered after nebula!
      const sx = (starX[i] + camX * 18 * scale * z + w) % w
      const sy = (starY[i] + camY * 15 * scale * z - scroll * 75 * scale * z + h * 4) % h
      const pulse = 0.48 + 0.52 * Math.sin(time * 0.0012 + starPhase[i] * 7)
      plotFn(data, w, h, sx, sy, palette.star, pulse * pulse * (0.28 + 0.36 * z))
    }

    // Crisp JWST 6-Point Diffraction Stars
    if (currentMode === 'home') {
      const sp = 0.82 + 0.18 * Math.sin(time * 0.0022)
      drawNeedleStar(data, w, h, w * 0.85 + camX * 22 * scale, h * 0.21 + camY * 18 * scale - scroll * 40 * scale, Math.round(28 * scale), palette.star, sp * dim, palette.light)
      drawNeedleStar(data, w, h, w * 0.8 + camX * 14 * scale, h * 0.88 + camY * 12 * scale - scroll * 28 * scale, Math.round(14 * scale), palette.star, sp * 0.82 * dim, palette.light)
      drawNeedleStar(data, w, h, w * 0.11 + camX * 12 * scale, h * 0.16 + camY * 10 * scale - scroll * 24 * scale, Math.round(13 * scale), palette.star, sp * 0.76 * dim, palette.light)
    }

    // Central White Dwarf luminous core (anchored at 3D barrel center z=0)
    const wd = 0.82 + 0.18 * Math.sin(time * 0.0028)
    plotFn(data, w, h, ox, oy, palette.shellIvory, wd * dim)
    plotFn(data, w, h, ox + 1, oy, palette.cavityTeal, wd * 0.7 * dim)
    plotFn(data, w, h, ox - 1, oy, palette.cavityTeal, wd * 0.7 * dim)
    plotFn(data, w, h, ox, oy + 1, palette.cavityTeal, wd * 0.7 * dim)
    plotFn(data, w, h, ox, oy - 1, palette.cavityTeal, wd * 0.7 * dim)

    // TRUE STEREOSCOPIC 3D CAMERA MATRIX FOR THE M57 PROLATE BARREL!
    // Strong perspective (fov=2.35) + oblique 3D tilt separates near mouth & far mouth clearly;
    // ZERO boost/rotation when MENU expands!
    const yaw = 0.36 + camX * 0.54 + Math.sin(time * 0.00036) * 0.13 + phase * 0.32
    const pitch = -0.38 + camY * 0.44 + Math.cos(time * 0.00029) * 0.1
    const roll = -0.28
    const cy = Math.cos(yaw)
    const sy = Math.sin(yaw)
    const cp = Math.cos(pitch)
    const sp = Math.sin(pitch)
    const cr = Math.cos(roll)
    const sr = Math.sin(roll)
    const fov = 2.35 // Strong 3D perspective lens: front rim ~1.45x larger than rear rim!

    const drag = Math.pow(0.895, step || 1)
    const baseRestoreK = 0.042 * step
    const pulseBand = 32 * scale
    const radScale = or * breathe

    const tMorph1 = time * 0.00052
    const tMorph2 = time * 0.00034
    const tMorph3 = time * 0.00078

    for (let i = 0; i < cloudCount; i++) {
      // Gentle constant differential drift in the 3D barrel's X-Y plane (never accelerated by MENU!)
      let x0 = pX3[i]
      let y0 = pY3[i]
      let z0 = pZ3[i]
      if (dt > 0) {
        const dAng = pSpin[i] * dt
        pAng[i] += dAng
        const cd = Math.cos(dAng)
        const sd = Math.sin(dAng)
        const nx = x0 * cd - y0 * sd
        const ny = x0 * sd + y0 * cd
        pX3[i] = x0 = nx
        pY3[i] = y0 = ny
      }

      // Slow periodic boundary undulation (living multi-harmonic plasma lobes!)
      const a = pAng[i]
      const z = pZone[i]
      const amp = z >= 4 ? 1.45 : z === 0 || z === 1 ? 0.68 : 1.05
      const morph =
        1 +
        amp *
          (0.092 * Math.sin(a * 3 + tMorph1) +
            0.064 * Math.cos(a * 5 - tMorph2) +
            0.044 * Math.sin(a * 7 + tMorph3) +
            0.048 * Math.cos(a * 2 - tMorph1 * 0.62))
      const shear = 0.032 * amp * Math.sin(a * 4 - tMorph2 * 1.15)
      const mx = x0 * morph - y0 * shear
      const my = y0 * morph + x0 * shear
      x0 = mx
      y0 = my

      // 3D Roll -> Yaw -> Pitch rotation
      const xr = x0 * cr - y0 * sr
      const yr = x0 * sr + y0 * cr
      const x1 = xr * cy + z0 * sy
      const z1 = -xr * sy + z0 * cy
      const y2 = yr * cp - z1 * sp
      const z2 = yr * sp + z1 * cp

      // 3D Perspective Projection!
      const persp = fov / (fov + z2)
      const homeX = ox + x1 * radScale * persp
      const homeY = oy + y2 * radScale * persp - scrollVel * 14 * scale * persp

      let dx = pDX[i]
      let dy = pDY[i]
      let vx = pVX[i]
      let vy = pVY[i]
      let px = homeX + dx
      let py = homeY + dy

      if (dt > 0) {
        if (ptrActive) {
          // Vector FROM particle TO cursor (for softened Plummer gravity)
          const gx = pointerX - px
          const gy = pointerY - py
          if (gx > -gravReach && gx < gravReach && gy > -gravReach && gy < gravReach) {
            const d2 = gx * gx + gy * gy
            if (d2 < gravReachSq && d2 > 0.04) {
              const d = Math.sqrt(d2)
              const nx = gx / d
              const ny = gy / d
              const fall = 1 - d / gravReach
              const f2 = fall * fall

              // Measure real local nebula filament density around the cursor!
              if (d2 < senseReachSq) {
                const sw = 1 - d / senseReach
                const sw2 = sw * sw
                hitMass += sw2
                // Local rotational tangent of nebula gas
                flowAccX += -(py - oy) * 0.0045 * sw2
                flowAccY += (px - ox) * 0.0045 * sw2
              }

              // 1. Plummer Gravitational Attraction + Angular-Momentum Accretion Vortex
              const plummer = (d * soft) / (d2 + softSq)
              const corePush = d < coreR ? (1 - d / coreR) * 0.68 : 0
              const gPull = (plummer * 1.48 - corePush) * f2 * gravWeight * scale
              const gSwirl = plummer * 0.74 * f2 * (0.55 + 0.45 * gravWeight) * scale
              vx += (nx * gPull - ny * gSwirl) * step
              vy += (ny * gPull + nx * gSwirl) * step

              // 2. Hyperbolic Slingshot & Bow-Shock Dispersion when plunging through the galaxy!
              if (impactRegime > 0.01 && d < shockReach) {
                const sf = 1 - d / shockReach
                const s2 = sf * sf
                const rx = -gx
                const ry = -gy
                const along = rx * ptrUX + ry * ptrUY
                const perp = rx * -ptrUY + ry * ptrUX
                const latSign = Math.abs(perp) > 3 * scale ? (perp > 0 ? 1 : -1) : Math.sin(pPhase[i]) >= 0 ? 1 : -1
                const turb = 0.62 + 0.76 * Math.sin(pPhase[i] * 3.7)
                const shockPwr = Math.min(5.4, uSpeed * 0.24) * impactRegime * s2 * turb * scale

                if (along < -26 * scale) {
                  // Trailing Chandrasekhar gravitational wake convergence + forward drag
                  vx += (-ptrUY * -latSign * 0.32 + ptrUX * 0.52 - nx * 0.28) * shockPwr * step
                  vy += (ptrUX * -latSign * 0.32 + ptrUY * 0.52 - ny * 0.28) * shockPwr * step
                } else {
                  // Bow-shock & hyperbolic slingshot cleaving the nebula open into feathery streamers!
                  vx += (-nx * 0.72 + -ptrUY * latSign * 0.82 + ptrUX * 0.3) * shockPwr * step
                  vy += (-ny * 0.72 + ptrUX * latSign * 0.82 + ptrUY * 0.3) * shockPwr * step
                }
              }
            }
          }
        }
        for (let p = 0; p < activePulses; p++) {
          const rx = px - actPX[p]
          const ry = py - actPY[p]
          const d = Math.hypot(rx, ry) || 1
          const delta = d - actPR[p]
          if (delta > -pulseBand && delta < pulseBand) {
            const env = (1 - Math.abs(delta) / pulseBand) * actPAmp[p]
            vx += (rx / d) * env * 2.15 * step
            vy += (ry / d) * env * 2.15 * step
          }
        }
        // 3. Non-linear Self-Gravitating Orbital Relaxation:
        // Far-flung dispersed streamers coast gently, then spiral back into equilibrium over ~2.5s!
        const disp = Math.hypot(dx, dy)
        const kEff = baseRestoreK / (1 + disp / relaxScale)
        const curl = kEff * 0.24
        vx = (vx - dx * kEff + dy * curl) * drag
        vy = (vy - dy * kEff - dx * curl) * drag
        dx += vx * step
        dy += vy * step
        pDX[i] = dx
        pDY[i] = dy
        pVX[i] = vx
        pVY[i] = vy
        px = homeX + dx
        py = homeY + dy
      }

      if (px < -2 || py < -2 || px > w + 2 || py > h + 2) continue

      // Stereoscopic depth cues:
      // 1) Strong near-vs-far contrast (front mouth crisp & bright; far mouth veiled in O-III mist)
      // 2) Aerial perspective cooling on rear wall (z2 > 0.25 shifts subtly toward cobalt/teal)
      // 3) Near-field perspective kernel bloom (z2 < -0.26 pops forward as luminous 2px star-knots!)
      const nearness = clamp01((0.75 - z2) / 1.55)
      const depthShade = 0.34 + nearness * nearness * 0.94
      const twinkle = 0.74 + 0.26 * Math.sin(time * 0.0022 + pPhase[i])
      const kinetic = clamp01(Math.hypot(vx, vy) * 0.22)
      const isRearVeiled = z2 > 0.28 && (z === 2 || z === 3) && (i & 3) === 0
      const col =
        kinetic > 0.48
          ? palette.shellIvory
          : isRearVeiled
            ? palette.cavityTeal
            : z === 0
              ? palette.cavityCore
              : z === 1
                ? palette.cavityTeal
                : z === 2
                  ? palette.shellGold
                  : z === 3
                    ? palette.shellIvory
                    : z === 4
                      ? palette.shockCoral
                      : palette.haloIndigo

      const alpha = pBright[i] * depthShade * twinkle * (0.72 + kinetic * 0.38 + excited * 0.14) * dim
      plotFn(data, w, h, px, py, col, alpha)
      // Foreground knots closer to the camera get sub-pixel cross bloom for unmistakable 3D depth!
      if (z2 < -0.28 && alpha > 0.32 && (i & 1) === 0) {
        const bloom = alpha * clamp01((-0.28 - z2) * 0.85) * 0.44
        plotFn(data, w, h, px + 1, py, col, bloom)
        plotFn(data, w, h, px - 1, py, col, bloom)
        plotFn(data, w, h, px, py + 1, col, bloom)
        plotFn(data, w, h, px, py - 1, col, bloom)
      }
    }

    // Foreground Parallax Stars (closer to viewer than M57 -> stronger opposite parallax!)
    for (let i = 0; i < starCount; i++) {
      const z = starZ[i]
      if (z <= 1.18) continue
      const fg = z - 0.65
      const sx = (starX[i] + camX * 48 * scale * fg + w) % w
      const sy = (starY[i] + camY * 42 * scale * fg - scroll * 135 * scale * fg + h * 4) % h
      const pulse = 0.62 + 0.38 * Math.sin(time * 0.0018 + starPhase[i] * 7)
      const a = pulse * 0.78 * dim
      plotFn(data, w, h, sx, sy, palette.shellIvory, a)
      plotFn(data, w, h, sx + 1, sy, palette.star, a * 0.34)
      plotFn(data, w, h, sx - 1, sy, palette.star, a * 0.34)
    }

    // Publish real-time M57 gravitational & gas-density field to the particle cursor!
    const areaNorm = Math.min(1.2, Math.max(0.5, (w * h) / 1_250_000))
    cosmicField.cx = ox / scale
    cosmicField.cy = oy / scale
    cosmicField.r = or / scale
    if (ptrInside) {
      const cDist = Math.hypot(pointerX - ox, pointerY - oy)
      const densityNow = Math.min(1.35, hitMass / (78 * areaNorm))
      const tidalNow = clamp01(1 - cDist / (or * 1.55)) * (0.32 + densityNow * 0.58)
      cosmicField.density = dt > 0 ? densityNow : cosmicField.density
      cosmicField.tidal = dt > 0 ? tidalNow : cosmicField.tidal
      cosmicField.flowX = hitMass > 0.5 ? (flowAccX / hitMass) / scale : 0
      cosmicField.flowY = hitMass > 0.5 ? (flowAccY / hitMass) / scale : 0
      cosmicField.tint = palette.light ? '#2e8488' : '#7ee0dc'
    } else {
      cosmicField.density = 0
      cosmicField.tidal = 0
      cosmicField.flowX = 0
      cosmicField.flowY = 0
    }
    window.__COSMIC_FIELD__ = cosmicField

    // Unified Title particles (snappy recovery ~0.5s)
    const titleStiff = 0.055 * step
    const titleDamp = Math.pow(0.85, step || 1)
    const titleReachSq = gravReachSq * 0.58
    const titleReach = Math.sqrt(titleReachSq)
    for (let i = 0; i < titleCount; i++) {
      const s = titleSeed[i]
      const q = smoothstep(s * 0.5, s * 0.5 + 0.5, dissolve)
      const tx = titleHomeX[i] + camX * 18 * scale + (s - 0.5) * q * 75 * scale
      const ty = titleHomeY[i] + camY * 14 * scale - q * (32 + s * 95) * scale
      let x = titleX[i]
      let y = titleY[i]
      let vx = titleVX[i]
      let vy = titleVY[i]
      let flash = 0

      if (dt > 0) {
        if (ptrActive) {
          const gx = pointerX - x
          const gy = pointerY - y
          const d2 = gx * gx + gy * gy
          if (d2 < titleReachSq && d2 > 0.1) {
            const d = Math.sqrt(d2)
            const wgt = 1 - d / titleReach
            const w2 = wgt * wgt
            const nx = gx / d
            const ny = gy / d
            const pull = (d > 14 * scale ? 0.52 : -0.35) * gravWeight * w2 * scale
            const blast = Math.min(3.6, uSpeed * 0.19) * impactRegime * w2 * scale
            vx += (nx * pull - nx * blast + ptrVX * 0.12 * impactRegime * w2) * step
            vy += (ny * pull - ny * blast + ptrVY * 0.12 * impactRegime * w2) * step
            flash = wgt * (0.28 + impactRegime * 0.35)
          }
        }
        for (let p = 0; p < activePulses; p++) {
          const rx = x - actPX[p]
          const ry = y - actPY[p]
          const d = Math.hypot(rx, ry) || 1
          const delta = d - actPR[p]
          if (delta > -pulseBand && delta < pulseBand) {
            const env = (1 - Math.abs(delta) / pulseBand) * actPAmp[p]
            vx += (rx / d) * env * 1.9 * step
            vy += (ry / d) * env * 1.9 * step
            flash = Math.max(flash, env * 0.6)
          }
        }
        vx = (vx + (tx - x) * titleStiff) * titleDamp
        vy = (vy + (ty - y) * titleStiff) * titleDamp
        x += vx * step
        y += vy * step
        titleVX[i] = vx
        titleVY[i] = vy
        titleX[i] = x
        titleY[i] = y
      } else if (reduced.matches) {
        x = titleX[i] = tx
        y = titleY[i] = ty
      }

      const col = flash > 0.25 ? palette.cavityTeal : palette.ink
      plotFn(data, w, h, x, y, col, clamp01(0.92 + flash) * (1 - 0.92 * q) * dim)
    }

    ctx.putImageData(image, 0, 0)
  }

  const loop = (t) => {
    const dt = lastTime ? Math.min(50, t - lastTime) : 16
    lastTime = t
    draw(t, dt)
    frame = requestAnimationFrame(loop)
  }
  const stop = () => { if (frame !== null) cancelAnimationFrame(frame); frame = null; lastTime = 0 }
  const start = () => { if (frame !== null || reduced.matches || document.hidden) return; frame = requestAnimationFrame(loop) }
  const sync = () => { stop(); start(); if (frame === null) draw(performance.now(), 0) }

  const onScroll = () => { scrollTarget = readScroll(); if (frame === null) { scroll = scrollTarget; draw(performance.now(), 0) } }
  const onResize = () => {
    if (resizeTimer !== null) window.clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(() => {
      resizeTimer = null
      const nextW = document.documentElement.clientWidth || window.innerWidth
      const nextH = document.documentElement.clientHeight || window.innerHeight
      if (nextW !== cssW || Math.abs(nextH - cssH) > 120) rebuild()
    }, 120)
  }
  const onPointerMove = (e) => {
    pointerX = e.clientX * scale
    pointerY = e.clientY * scale
    camTargetX = (e.clientX / Math.max(1, cssW) - 0.5) * -2
    camTargetY = (e.clientY / Math.max(1, cssH) - 0.5) * -2
  }
  const onPointerDown = (e) => {
    if (frame === null) return
    pulseX[pulseNext] = e.clientX * scale
    pulseY[pulseNext] = e.clientY * scale
    pulseBirth[pulseNext] = performance.now()
    pulseNext = (pulseNext + 1) % PULSE_SLOTS
  }
  const onPointerLeave = () => {
    pointerX = prevPtrX = -1e5
    pointerY = prevPtrY = -1e5
    camTargetX = 0
    camTargetY = 0
  }

  rebuild()
  sync()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onResize, { passive: true })
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  window.addEventListener('pointerdown', onPointerDown, { passive: true })
  document.documentElement.addEventListener('pointerleave', onPointerLeave)
  document.addEventListener('visibilitychange', sync)
  reduced.addEventListener('change', sync)

  return {
    setExcited(v) { excitedTarget = v ? 1 : 0 },
    setMode(m) { if (m !== currentMode) { currentMode = m; rebuild() } },
    setTheme(t) { if (t !== currentTheme) { currentTheme = t; palette = PALETTES[t]; rebuild() } },
    refreshScroll() { scrollTarget = readScroll(); scroll = scrollTarget; updateOrb(); if (frame === null) draw(performance.now(), 0) },
    destroy() { stop(); titleVersion++ },
  }
}

// ============================================================================
// V2 · M57 Ring Nebula — Unified Cosmic Fluid & Radiation-Pressure Engine
//   - Living rotating/breathing volumetric plate + 9,500 momentum gas particles
//   - Persistent (dx, dy, vx, vy) inertia: mouse wind creates real fluid wakes
//   - Unified 3D depth parallax (camX, camY) across stars, nebula, dust & title
//   - Click launches a White Dwarf radiation pressure wave accelerating all matter
// ============================================================================

const PALETTES = {
  dark: {
    light: false,
    bg: [7, 7, 9],
    cavityDeep: [24, 44, 58],
    cavityMist: [98, 152, 162],
    shellSilver: [236, 235, 230],
    shellWarm: [206, 188, 162],
    shockRose: [158, 96, 92],
    haloAsh: [48, 56, 74],
    star: [214, 218, 228],
    ink: [240, 239, 234],
  },
  light: {
    light: true,
    bg: [246, 245, 242],
    cavityDeep: [68, 94, 108],
    cavityMist: [118, 142, 150],
    shellSilver: [26, 28, 32],
    shellWarm: [82, 74, 68],
    shockRose: [126, 74, 70],
    haloAsh: [172, 174, 178],
    star: [92, 96, 104],
    ink: [22, 22, 26],
  },
}

const MAX_BUFFER_PIXELS = 1_450_000
const MAX_TITLE_PARTICLES = 24_000
const WIND_RADIUS = 105
const TAU = Math.PI * 2
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

const TILT = -0.3
const COS_T = Math.cos(TILT)
const SIN_T = Math.sin(TILT)
const ASPECT = 0.79

const SURFACE_BUCKETS = 90
const SURFACE_TICK_MS = 1000 / 60
const SURFACE_PHASE_STEP = 0.025
const PULSE_SLOTS = 6
const PULSE_LIFE = 2400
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

function valueNoise(x, y, seed = 0x51ed) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const u = xf * xf * (3 - 2 * xf)
  const v = yf * yf * (3 - 2 * yf)
  const a = pixelHash(xi, yi, seed)
  const b = pixelHash(xi + 1, yi, seed)
  const c = pixelHash(xi, yi + 1, seed)
  const d = pixelHash(xi + 1, yi + 1, seed)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

function fbm(x, y, seed = 0x51ed) {
  return (
    valueNoise(x, y, seed) * 0.55 +
    valueNoise(x * 2.04, y * 2.04, seed + 17) * 0.3 +
    valueNoise(x * 4.12, y * 4.12, seed + 37) * 0.15
  )
}

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

function plot(data, w, h, x, y, col, alpha) {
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

function drawNeedleStar(data, w, h, cx, cy, arm, col, strength = 1) {
  const ix = Math.round(cx)
  const iy = Math.round(cy)
  plot(data, w, h, ix, iy, col, 0.92 * strength)
  const angles = [Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6]
  for (const ang of angles) {
    const dx = Math.cos(ang)
    const dy = Math.sin(ang)
    for (let s = 1; s <= arm; s++) {
      const a = Math.pow(1 - s / (arm + 1), 1.9) * 0.62 * strength
      plot(data, w, h, ix + dx * s, iy + dy * s, col, a)
      plot(data, w, h, ix - dx * s, iy - dy * s, col, a)
    }
  }
}

// Soft volumetric gas under-veil (intentionally airy so the 9,500 living fluid particles lead!)
function renderNebulaVeil(target, size, cx, cy, radius, variant, palette, energyOut, zoneOut) {
  const isQuiet = variant === 'quiet'
  for (let y = 0; y < size; y++) {
    const dy = (y + 0.5 - cy) / radius
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - cx) / radius
      const u = dx * COS_T + dy * SIN_T
      const v = (-dx * SIN_T + dy * COS_T) / ASPECT
      const r = Math.hypot(u, v)
      if (r > 2.0) continue

      const ang = Math.atan2(v, u)
      const ca = Math.cos(ang)
      const sa = Math.sin(ang)
      const noise = pixelHash(x, y, isQuiet ? 0x9b21 : 0x3c6e)
      const texel = y * size + x
      const idx = texel * 4

      const warp =
        (fbm(ca * 2.2 + 3.1, sa * 2.2 + 6.7, 0x31a) - 0.5) * 0.13 +
        (fbm(u * 4.5 + 1.2, v * 4.5 + 2.8, 0x71b) - 0.5) * 0.06
      const rw = r * (isQuiet ? 0.94 : 1.0) + warp

      const fil = fbm(ca * 8.2 + r * 3.1, sa * 8.2 + r * 3.1, 0x91c)
      const knots = fbm(u * 14 + fil * 2.0, v * 14 + fil * 2.0, 0xb2d)
      const rays = fbm(ca * 15 + 2.3, sa * 15 + 5.1, 0x45f)

      if (rw < 0.72) {
        const cloud = fbm(u * 4.2 + 5.1, v * 4.2 + 2.7, 0x22c)
        const rim = smoothstep(0.15, 0.72, rw)
        const prob = clamp01((isQuiet ? 0.1 : 0.17) + 0.28 * cloud * rim)
        if (noise < prob) {
          const col = mix(palette.cavityDeep, palette.cavityMist, clamp01(rim * 0.8 + cloud * 0.3))
          target[idx] = col[0]
          target[idx + 1] = col[1]
          target[idx + 2] = col[2]
          target[idx + 3] = Math.round((0.2 + 0.45 * prob) * 255)
          energyOut[texel] = Math.round(prob * 185)
          zoneOut[texel] = 1
        }
        continue
      }

      if (rw < 1.18) {
        const bell = Math.exp(-Math.pow((rw - 0.94) / 0.17, 2))
        const density = clamp01(bell * (0.44 + 0.68 * knots) * (isQuiet ? 0.68 : 0.88))
        if (noise < density * 0.78) {
          let col
          let zone = 2
          if (rw < 0.85) {
            col = mix(palette.cavityMist, palette.shellWarm, clamp01((rw - 0.72) / 0.13))
            zone = 1
          } else if (rw < 1.05) {
            col = mix(palette.shellWarm, palette.shellSilver, clamp01(density * 1.1))
            zone = 2
          } else {
            col = mix(palette.shellWarm, palette.shockRose, clamp01((rw - 1.05) / 0.13))
            zone = 3
          }
          target[idx] = col[0]
          target[idx + 1] = col[1]
          target[idx + 2] = col[2]
          target[idx + 3] = Math.round(clamp01(0.28 + density * 0.56) * 255)
          energyOut[texel] = Math.round(density * 225)
          zoneOut[texel] = zone
        }
        continue
      }

      const distOut = rw - 1.16
      const halo = clamp01(Math.exp(-distOut * (isQuiet ? 2.1 : 2.6)) * (0.35 + 0.65 * rays))
      if (noise < halo * 0.45) {
        const col = mix(palette.shockRose, palette.haloAsh, clamp01(distOut * 2.2))
        target[idx] = col[0]
        target[idx + 1] = col[1]
        target[idx + 2] = col[2]
        target[idx + 3] = Math.round(clamp01(0.16 + halo * 0.48) * 255)
        energyOut[texel] = Math.round(halo * 125)
        zoneOut[texel] = 3
      }
    }
  }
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
      orbFrom: { x: w * 0.18, y: h * 0.16, r: w * 0.54 },
      orbTo: { x: w * 0.78, y: h * 0.16, r: w * 0.16 },
      titleCenter: { x: w * 0.5, y: h * 0.74 },
      titleSize: w * 0.1,
    }
  }
  return {
    orbFrom: { x: w * 0.16, y: h * 0.18, r: Math.max(210, minSide * 0.43) },
    orbTo: { x: w * 0.84, y: h * 0.18, r: Math.min(110, Math.max(66, minSide * 0.11)) },
    titleCenter: { x: w * 0.76, y: h * 0.76 },
    titleSize: Math.min(62, Math.max(34, Math.min(w * 0.044, h * 0.068))),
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
  let energyFrom = new Uint8Array(0)
  let energyTo = new Uint8Array(0)
  let zoneMap = new Uint8Array(0)
  let lastCssOrb = ''
  let ox = 0
  let oy = 0
  let or = 1
  let phase = 0

  let surfaceImage = null
  let surfaceTexels = new Int32Array(0)
  let surfaceBucketStart = new Int32Array(SURFACE_BUCKETS + 1)
  let surfaceTick = 0
  let surfacePaintedPhase = -1

  // Living momentum nebula plasma particles (persistent displacement & velocity!)
  let gasCount = 0
  let gasTheta = new Float32Array(0)
  let gasRad = new Float32Array(0)
  let gasSpeed = new Float32Array(0)
  let gasDX = new Float32Array(0) // elastic perturbation offset X
  let gasDY = new Float32Array(0) // elastic perturbation offset Y
  let gasVX = new Float32Array(0) // inertial velocity X
  let gasVY = new Float32Array(0) // inertial velocity Y
  let gasPhase = new Float32Array(0)
  let gasDepth = new Float32Array(0) // 3D depth parallax factor
  let gasZone = new Uint8Array(0) // 0=cavity, 1=silver shell, 2=warm knot, 3=rose rim

  // 3D depth-layered starfield
  let starCount = 0
  let starX = new Float32Array(0)
  let starY = new Float32Array(0)
  let starZ = new Float32Array(0)
  let starPhase = new Float32Array(0)

  // Bayer-stippled title particles sharing the same momentum & radiation field
  let titleCount = 0
  let titleHomeX = new Float32Array(0)
  let titleHomeY = new Float32Array(0)
  let titleX = new Float32Array(0)
  let titleY = new Float32Array(0)
  let titleVX = new Float32Array(0)
  let titleVY = new Float32Array(0)
  let titleSeed = new Float32Array(0)
  let titleVersion = 0

  // White Dwarf / Click radiation pressure pulses
  const pulseX = new Float32Array(PULSE_SLOTS)
  const pulseY = new Float32Array(PULSE_SLOTS)
  const pulseBirth = new Float64Array(PULSE_SLOTS).fill(-1e9)
  const actPX = new Float32Array(PULSE_SLOTS)
  const actPY = new Float32Array(PULSE_SLOTS)
  const actPR = new Float32Array(PULSE_SLOTS)
  const actPAmp = new Float32Array(PULSE_SLOTS)
  let pulseNext = 0

  // Unified Camera & Pointer Momentum State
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

  const readScroll = () =>
    currentMode === 'home'
      ? window.scrollY / Math.max(1, cssH)
      : window.scrollY / Math.max(1, document.documentElement.scrollHeight - window.innerHeight)

  const updateOrb = () => {
    const e = currentMode === 'home' ? smoothstep(0, 1.05, scroll) : 0
    const { orbFrom: f, orbTo: t } = layout
    // Unified 3D camera shift applied to the nebula itself!
    const parX = camX * 16 * scale
    const parY = camY * 14 * scale
    ox = (f.x + (t.x - f.x) * e) * scale + parX
    oy = (f.y + (t.y - f.y) * e - Math.sin(Math.PI * e) * cssH * 0.05) * scale + parY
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
        const g = (pixelHash(x, y, 0x77) - 0.5) * (palette.light ? 4.5 : 3.2)
        base[idx] = bg[0] + g
        base[idx + 1] = bg[1] + g
        base[idx + 2] = bg[2] + g
        base[idx + 3] = 255
        if (pixelHash(x, y, 0x5a) < 0.00075) {
          const s = 0.18 + pixelHash(x, y, 0x5b) * 0.48
          base[idx] += (star[0] - base[idx]) * s
          base[idx + 1] += (star[1] - base[idx + 1]) * s
          base[idx + 2] += (star[2] - base[idx + 2]) * s
        }
      }
    }
  }

  const buildSprites = () => {
    spriteRadius = layout.orbFrom.r * scale
    const pad = Math.min(spriteRadius * 1.0, 200 * scale)
    spriteSize = Math.ceil(2 * (spriteRadius + pad)) + 2
    const c = spriteSize / 2
    energyFrom = new Uint8Array(spriteSize * spriteSize)
    energyTo = new Uint8Array(spriteSize * spriteSize)
    zoneMap = new Uint8Array(spriteSize * spriteSize)

    for (const [target, variant, context, energy] of [
      [layers.orbFrom, 'vivid', fromCtx, energyFrom],
      [layers.orbTo, 'quiet', toCtx, energyTo],
    ]) {
      const pixels = new Uint8ClampedArray(spriteSize * spriteSize * 4)
      renderNebulaVeil(pixels, spriteSize, c, c, spriteRadius, variant, palette, energy, zoneMap)
      target.width = spriteSize
      target.height = spriteSize
      context.putImageData(new ImageData(pixels, spriteSize, spriteSize), 0, 0)
    }

    layers.orb.style.width = `${spriteSize / scale}px`
    layers.orb.style.height = `${spriteSize / scale}px`

    layers.orbSurface.width = spriteSize
    layers.orbSurface.height = spriteSize
    surfaceImage = new ImageData(spriteSize, spriteSize)
    const bucketOf = (t) => (hash(t ^ 0x85ebca6b) * SURFACE_BUCKETS) | 0
    const counts = new Int32Array(SURFACE_BUCKETS + 1)
    const total = spriteSize * spriteSize
    for (let t = 0; t < total; t++) if (energyFrom[t] > 14 || energyTo[t] > 14) counts[bucketOf(t) + 1]++
    for (let k = 0; k < SURFACE_BUCKETS; k++) counts[k + 1] += counts[k]
    surfaceBucketStart = counts.slice()
    surfaceTexels = new Int32Array(counts[SURFACE_BUCKETS])
    for (let t = 0; t < total; t++) if (energyFrom[t] > 14 || energyTo[t] > 14) surfaceTexels[counts[bucketOf(t)]++] = t
    surfacePaintedPhase = -1
  }

  const paintBucket = (data, bucket, tick) => {
    const gen = Math.floor((tick + SURFACE_BUCKETS - bucket) / SURFACE_BUCKETS)
    const salt = Math.imul(gen, 0xc2b2ae35)
    const end = surfaceBucketStart[bucket + 1]
    for (let k = surfaceBucketStart[bucket]; k < end; k++) {
      const texel = surfaceTexels[k]
      const e = (energyFrom[texel] + (energyTo[texel] - energyFrom[texel]) * phase) / 255
      const prob = 0.03 + 0.48 * Math.pow(e, 1.1)
      const roll = hash(Math.imul(texel, 0x9e3779b1) ^ salt)
      const idx = texel * 4
      if (roll >= prob) {
        data[idx + 3] = 0
        continue
      }
      const z = zoneMap[texel]
      const col = z === 1 ? palette.cavityMist : z === 3 ? palette.shockRose : palette.shellSilver
      data[idx] = col[0]
      data[idx + 1] = col[1]
      data[idx + 2] = col[2]
      data[idx + 3] = Math.round((0.26 + 0.56 * e) * 255)
    }
  }

  const updateSurface = (time, animate) => {
    if (!surfaceImage) return
    const data = surfaceImage.data
    const tick = Math.floor(time / SURFACE_TICK_MS)
    if (surfacePaintedPhase < 0 || Math.abs(phase - surfacePaintedPhase) > SURFACE_PHASE_STEP) {
      if (animate) surfaceTick = tick
      for (let k = 0; k < SURFACE_BUCKETS; k++) paintBucket(data, k, surfaceTick)
      surfacePaintedPhase = phase
    } else {
      if (!animate || tick <= surfaceTick) return
      for (let t = Math.max(surfaceTick + 1, tick - 4); t <= tick; t++) paintBucket(data, t % SURFACE_BUCKETS, t)
      surfaceTick = tick
    }
    surfaceCtx.putImageData(surfaceImage, 0, 0)
  }

  const buildParticles = () => {
    const area = Math.min(1.2, Math.max(0.5, (w * h) / 1_300_000))
    gasCount = Math.round((currentMode === 'home' ? 9200 : 2800) * area)
    gasTheta = new Float32Array(gasCount)
    gasRad = new Float32Array(gasCount)
    gasSpeed = new Float32Array(gasCount)
    gasDX = new Float32Array(gasCount)
    gasDY = new Float32Array(gasCount)
    gasVX = new Float32Array(gasCount)
    gasVY = new Float32Array(gasCount)
    gasPhase = new Float32Array(gasCount)
    gasDepth = new Float32Array(gasCount)
    gasZone = new Uint8Array(gasCount)

    for (let i = 0; i < gasCount; i++) {
      const a = hash(i * 7 + 1) * TAU
      const band = hash(i * 7 + 2)
      let rad
      let zone
      if (band < 0.2) {
        // Inner cavity O-III mist slowly drifting
        rad = 0.14 + Math.sqrt(hash(i * 7 + 3)) * 0.56
        zone = 0
      } else if (band < 0.72) {
        // Dense main silver/warm filamental ring (Gaussian around 0.94)
        const g1 = (hash(i * 7 + 3) + hash(i * 7 + 4) - 1) * 0.16
        rad = 0.94 + g1
        zone = hash(i * 7 + 5) > 0.35 ? 1 : 2
      } else {
        // Outer rose shock rim & expanding radial filaments
        rad = 1.06 + Math.pow(hash(i * 7 + 3), 1.6) * 0.85
        zone = 3
      }
      gasTheta[i] = a
      gasRad[i] = rad
      // Differential fluid shear: inner rotates slightly faster than outer
      gasSpeed[i] = (0.00009 / Math.max(0.45, rad)) * (0.7 + 0.6 * hash(i * 7 + 6)) * (zone === 0 ? -0.6 : 1)
      gasPhase[i] = hash(i * 11) * TAU
      gasDepth[i] = 0.65 + hash(i * 13) * 0.75
      gasZone[i] = zone
    }

    starCount = Math.round(360 * area)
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
      const d = (18 + hash(i * 13 + 10) * 65) * scale * ent
      titleX[i] = titleHomeX[i] + Math.cos(ang) * d
      titleY[i] = titleHomeY[i] + Math.sin(ang) * d
    }
    if (frame === null) draw(performance.now(), 0)
  }

  const rebuild = () => {
    cssW = window.innerWidth
    cssH = window.innerHeight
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
    buildParticles()
    titleCount = 0
    if (currentMode === 'home') void buildTitle()
    draw(performance.now(), 0)
  }

  const draw = (time, dt) => {
    if (!image) return
    const data = image.data
    const step = dt > 0 ? dt / 16.67 : 0

    // Inertial scroll & camera parallax
    const prevScroll = scroll
    scroll += (scrollTarget - scroll) * (dt > 0 ? Math.min(1, dt * 0.0085) : 1)
    scrollVel = dt > 0 ? scrollVel * 0.85 + ((scroll - prevScroll) / Math.max(1, dt)) * 120 : 0
    excited += (excitedTarget - excited) * (dt > 0 ? Math.min(1, dt * 0.0045) : 1)
    camX += (camTargetX - camX) * (dt > 0 ? Math.min(1, dt * 0.0035) : 1)
    camY += (camTargetY - camY) * (dt > 0 ? Math.min(1, dt * 0.0035) : 1)

    // Smooth pointer velocity (stellar wind momentum)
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

    const dim = currentMode === 'home' ? 1 - 0.68 * smoothstep(0.7, 1.4, scroll) : 0.72
    const dissolve = smoothstep(0.05, 0.75, scroll)
    const windReach = WIND_RADIUS * scale
    const windReachSq = windReach * windReach
    const ptrActive = dt > 0 && pointerX > -1e4
    const ptrSpeed = Math.hypot(ptrVX, ptrVY)
    const boost = 1 + excited * 2.5

    // Collect active radiation pressure waves
    let activePulses = 0
    for (let r = 0; r < PULSE_SLOTS; r++) {
      const age = time - pulseBirth[r]
      if (age < 0 || age > PULSE_LIFE) continue
      actPX[activePulses] = pulseX[r]
      actPY[activePulses] = pulseY[r]
      actPR[activePulses] = (6 + age * 0.22) * scale
      actPAmp[activePulses] = Math.exp(-age / 950)
      activePulses++
    }

    // Living GPU volumetric under-layer: gentle breathing + slow continuous rotation!
    const breathe = 1 + Math.sin(time * 0.00085) * 0.014 + excited * 0.025
    const slowRot = time * 0.000018
    const ratio = (or / spriteRadius) * breathe
    const half = (spriteSize * ratio) / 2
    const orbAlpha = 0.34 + 0.66 * dim
    layers.orb.style.transform = `translate(${(ox - half) / scale}px, ${(oy - half) / scale}px) scale(${ratio.toFixed(4)}) rotate(${slowRot.toFixed(4)}rad)`
    layers.orb.style.opacity = orbAlpha.toFixed(3)
    layers.orbFrom.style.opacity = (1 - smoothstep(0.35, 1, phase)).toFixed(3)
    layers.orbTo.style.opacity = smoothstep(0, 0.75, phase).toFixed(3)

    updateSurface(time, dt > 0)
    data.fill(0)

    // 3D depth-parallax starfield + needle diffraction stars (moves smoothly with camera + scroll flight!)
    for (let i = 0; i < starCount; i++) {
      const z = starZ[i]
      let sx = (starX[i] + camX * 26 * scale * z + w) % w
      let sy = (starY[i] + camY * 22 * scale * z - scroll * 95 * scale * z + h * 4) % h
      const pulse = 0.45 + 0.55 * Math.sin(time * 0.0012 + starPhase[i] * 7)
      plot(data, w, h, sx, sy, palette.star, pulse * pulse * (0.35 + 0.45 * z))
    }

    if (currentMode === 'home') {
      const sPulse = 0.82 + 0.18 * Math.sin(time * 0.0022)
      drawNeedleStar(data, w, h, w * 0.86 + camX * 14 * scale, h * 0.22 + camY * 12 * scale - scroll * 40 * scale, Math.round(28 * scale), palette.star, sPulse * dim)
      drawNeedleStar(data, w, h, w * 0.81 + camX * 10 * scale, h * 0.88 + camY * 10 * scale - scroll * 28 * scale, Math.round(14 * scale), palette.star, sPulse * 0.85 * dim)
    }

    // Living central White Dwarf heartbeat
    const wd = 0.7 + 0.3 * Math.sin(time * 0.0026)
    plot(data, w, h, ox, oy, palette.shellSilver, wd * dim)
    plot(data, w, h, ox + 1, oy, palette.cavityMist, wd * 0.5 * dim)
    plot(data, w, h, ox - 1, oy, palette.cavityMist, wd * 0.5 * dim)
    plot(data, w, h, ox, oy + 1, palette.cavityMist, wd * 0.5 * dim)
    plot(data, w, h, ox, oy - 1, palette.cavityMist, wd * 0.5 * dim)

    // 9,200 Momentum-Coupled Fluid Nebula Gas Particles
    const gasDrag = Math.pow(0.935, step || 1)
    const restoreK = 0.016 * step
    const pulseBand = 28 * scale
    const swirlTime = time * 0.00055

    for (let i = 0; i < gasCount; i++) {
      if (dt > 0) gasTheta[i] += gasSpeed[i] * dt * boost
      const ang = gasTheta[i]
      // Organic continuous curl-wave breathing in the ring shell
      const curl = Math.sin(ang * 3 + swirlTime) * 0.032 + Math.cos(ang * 5 - swirlTime * 1.3 + gasPhase[i]) * 0.02
      const r = (gasRad[i] + curl) * or * breathe
      const eu = Math.cos(ang + slowRot) * r
      const ev = Math.sin(ang + slowRot) * r * ASPECT

      // Equilibrium target coordinate in unified 3D camera space
      const zShift = (gasDepth[i] - 1) * 14 * scale
      const homeX = ox + eu * COS_T - ev * SIN_T + camX * zShift
      const homeY = oy + eu * SIN_T + ev * COS_T + camY * zShift - scrollVel * 18 * scale * gasDepth[i]

      let dx = gasDX[i]
      let dy = gasDY[i]
      let vx = gasVX[i]
      let vy = gasVY[i]
      let px = homeX + dx
      let py = homeY + dy

      if (dt > 0) {
        // Real momentum transfer from pointer wind + vortex curl!
        if (ptrActive) {
          const rx = px - pointerX
          const ry = py - pointerY
          const d2 = rx * rx + ry * ry
          if (d2 < windReachSq && d2 > 0.1) {
            const d = Math.sqrt(d2)
            const wgt = 1 - d / windReach
            const wgt2 = wgt * wgt
            // Combine pointer drift velocity + radial repulsion + subtle tangential vortex swirl
            vx += (ptrVX * 0.14 * wgt2 + (rx / d) * wgt2 * 0.55 - (ry / d) * wgt2 * Math.min(2.2, ptrSpeed * 0.08)) * step
            vy += (ptrVY * 0.14 * wgt2 + (ry / d) * wgt2 * 0.55 + (rx / d) * wgt2 * Math.min(2.2, ptrSpeed * 0.08)) * step
          }
        }

        // Physical radiation shockwave acceleration on click!
        for (let p = 0; p < activePulses; p++) {
          const rx = px - actPX[p]
          const ry = py - actPY[p]
          const d = Math.hypot(rx, ry) || 1
          const delta = d - actPR[p]
          if (delta > -pulseBand && delta < pulseBand) {
            const env = (1 - Math.abs(delta) / pulseBand) * actPAmp[p]
            vx += (rx / d) * env * 1.45 * step
            vy += (ry / d) * env * 1.45 * step
          }
        }

        // Elastic restoring force back toward the nebula's equilibrium shell + cosmic drag
        vx = (vx - dx * restoreK) * gasDrag
        vy = (vy - dy * restoreK) * gasDrag
        dx += vx * step
        dy += vy * step
        gasDX[i] = dx
        gasDY[i] = dy
        gasVX[i] = vx
        gasVY[i] = vy
        px = homeX + dx
        py = homeY + dy
      }

      if (px < -2 || py < -2 || px > w + 2 || py > h + 2) continue

      const z = gasZone[i]
      const excitedEnergy = clamp01(Math.hypot(vx, vy) * 0.25)
      const col =
        excitedEnergy > 0.45
          ? palette.shellSilver
          : z === 0
            ? palette.cavityMist
            : z === 1
              ? palette.shellSilver
              : z === 2
                ? palette.shellWarm
                : palette.shockRose
      const tw = 0.58 + 0.42 * Math.sin(time * 0.002 + gasPhase[i])
      plot(data, w, h, px, py, col, tw * (0.46 + excitedEnergy * 0.45 + excited * 0.28) * dim)
    }

    // Title particles sharing the EXACT same unified wind, parallax & shockwave physics!
    const titleStiff = 0.036 * step
    const titleDamp = Math.pow(0.86, step || 1)
    for (let i = 0; i < titleCount; i++) {
      const s = titleSeed[i]
      const q = smoothstep(s * 0.5, s * 0.5 + 0.5, dissolve)
      const tx = titleHomeX[i] + camX * 18 * scale + (s - 0.5) * q * 75 * scale
      const ty = titleHomeY[i] + camY * 14 * scale - q * (32 + s * 95) * scale
      let x = titleX[i]
      let y = titleY[i]
      let vx = titleVX[i]
      let vy = titleVY[i]
      let boostAlpha = 0

      if (dt > 0) {
        if (ptrActive) {
          const rx = x - pointerX
          const ry = y - pointerY
          const d2 = rx * rx + ry * ry
          if (d2 < windReachSq * 0.72 && d2 > 0.1) {
            const d = Math.sqrt(d2)
            const wgt = 1 - d / (windReach * 0.85)
            vx += (ptrVX * 0.12 + (rx / d) * 0.85) * wgt * wgt * step
            vy += (ptrVY * 0.12 + (ry / d) * 0.85) * wgt * wgt * step
            boostAlpha = wgt * 0.35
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
            boostAlpha = Math.max(boostAlpha, env * 0.6)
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

      const col = boostAlpha > 0.25 ? palette.cavityMist : palette.ink
      plot(data, w, h, x, y, col, clamp01(0.9 + boostAlpha) * (1 - 0.92 * q) * dim)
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
      if (window.innerWidth !== cssW || Math.abs(window.innerHeight - cssH) > 120) rebuild()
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

// ============================================================================
// V4 · PLUTO — Live 3D Rotating New Horizons Planetary Physics Engine
//   - Genuine slow 3D planetary spin evaluated live inside the 90-bucket updater
//   - True 3D Charon companion orbit with front/back occlusion around Pluto
//   - Escaping sapphire nitrogen-haze solar wind plume + 5,500 momentum Kuiper dust
//   - Unified 3D camera parallax, mouse fluid wakes, and click shockwaves
// ============================================================================

const PALETTES = {
  dark: {
    light: false,
    bg: [7, 7, 10],
    disc: [10, 11, 16],
    umber: [58, 46, 44],
    pewter: [134, 126, 120],
    bone: [208, 202, 194],
    frost: [240, 242, 246],
    hazeBright: [164, 210, 248],
    hazeDeep: [66, 104, 152],
    star: [214, 220, 232],
    ink: [240, 240, 236],
  },
  light: {
    light: true,
    bg: [246, 245, 242],
    disc: [236, 235, 231],
    umber: [46, 42, 42],
    pewter: [108, 104, 100],
    bone: [176, 172, 166],
    frost: [228, 230, 234],
    hazeBright: [44, 82, 122],
    hazeDeep: [128, 154, 182],
    star: [96, 102, 112],
    ink: [24, 26, 30],
  },
}

const MAX_BUFFER_PIXELS = 1_450_000
const MAX_TITLE_PARTICLES = 24_000
const GRAV_RADIUS = 186
const SHOCK_RADIUS = 122
const SENSE_RADIUS = 56
const TAU = Math.PI * 2
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

const SURFACE_BUCKETS = 90
const SURFACE_TICK_MS = 1000 / 60
const SURFACE_PHASE_STEP = 0.025
const PULSE_SLOTS = 6
const PULSE_LIFE = 2400
const TITLE_TEXT = 'PLUTO'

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

function normalize(x, y, z) {
  const l = Math.hypot(x, y, z) || 1
  return [x / l, y / l, z / l]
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
    valueNoise(x * 2.05, y * 2.05, seed + 17) * 0.3 +
    valueNoise(x * 4.14, y * 4.14, seed + 37) * 0.15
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

const LIGHT_DAY = normalize(0.46, 0.36, 0.81)
const LIGHT_BACK = normalize(-0.1, -0.1, -0.98)

// Static outer blue nitrogen haze + solid disc silhouette (the 3D rotating geology is
// computed live per-bucket in `paintBucket` so Pluto genuinely rotates in 3D!)
function renderPlutoShell(target, size, cx, cy, radius, isBacklit, palette) {
  const light = isBacklit ? LIGHT_BACK : LIGHT_DAY
  const [lx, ly] = light
  const haloScale = Math.min(radius, 180)

  for (let y = 0; y < size; y++) {
    const dy = (y + 0.5 - cy) / radius
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - cx) / radius
      const d2 = dx * dx + dy * dy
      const dist = Math.sqrt(d2)
      if (dist > 1.42) continue

      const noise = pixelHash(x, y, isBacklit ? 0x9b21 : 0x3c6e)
      const idx = (y * size + x) * 4

      if (d2 > 1.0) {
        const gap = (dist - 1.0) * radius
        const litSide = isBacklit ? 0.92 : clamp01(0.35 + ((dx * lx + dy * ly) / dist) * 0.65)
        const haze =
          litSide *
          (0.68 * Math.exp(-gap / (isBacklit ? 3.2 : 2.2)) +
            0.2 * Math.exp(-gap / (haloScale * 0.08)) +
            0.05 * Math.exp(-gap / (haloScale * 0.24)))
        if (noise < haze) {
          const col = noise < haze * 0.45 ? palette.hazeBright : palette.hazeDeep
          target[idx] = col[0]
          target[idx + 1] = col[1]
          target[idx + 2] = col[2]
          target[idx + 3] = Math.round(clamp01(0.3 + 0.62 * litSide) * 255)
        }
        continue
      }

      const edgePx = (1 - dist) * radius
      if (edgePx < 1.5 && (isBacklit || dx * lx + dy * ly > 0.04)) {
        target[idx] = palette.hazeBright[0]
        target[idx + 1] = palette.hazeBright[1]
        target[idx + 2] = palette.hazeBright[2]
        target[idx + 3] = 255
        continue
      }

      target[idx] = palette.disc[0]
      target[idx + 1] = palette.disc[1]
      target[idx + 2] = palette.disc[2]
      target[idx + 3] = 255
    }
  }
}

function sceneLayout(w, h, mode) {
  const minSide = Math.min(w, h)
  if (mode === 'page') {
    const mobile = w < 640
    const orb = mobile ? { x: 46, y: 46, r: 24 } : { x: 64, y: 62, r: 32 }
    return { orbFrom: orb, orbTo: orb, titleCenter: { x: 0, y: 0 }, titleSize: 0 }
  }
  if (w < 640) {
    return {
      orbFrom: { x: w * 0.14, y: h * 0.12, r: w * 0.56 },
      orbTo: { x: w * 0.76, y: h * 0.16, r: w * 0.16 },
      titleCenter: { x: w * 0.5, y: h * 0.76 },
      titleSize: w * 0.1,
    }
  }
  return {
    orbFrom: { x: w * 0.33, y: h * 0.44, r: Math.min(220, Math.max(145, minSide * 0.285)) },
    orbTo: { x: w * 0.82, y: h * 0.19, r: Math.min(100, Math.max(62, minSide * 0.105)) },
    titleCenter: { x: w * 0.77, y: h * 0.76 },
    titleSize: Math.min(60, Math.max(36, Math.min(w * 0.042, h * 0.066))),
  }
}

export function createPlutoPlateScene({ layers, host, orbHost, theme = 'dark', mode = 'home', onPhaseChange }) {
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
  let spriteCenter = 0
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

  // Momentum Kuiper Belt dust + Escaping Nitrogen Atmosphere Plume
  let dustCount = 0
  let dustTheta = new Float32Array(0)
  let dustFrac = new Float32Array(0)
  let dustSpeed = new Float32Array(0)
  let dustDX = new Float32Array(0)
  let dustDY = new Float32Array(0)
  let dustVX = new Float32Array(0)
  let dustVY = new Float32Array(0)
  let dustPhase = new Float32Array(0)

  // Escaping blue nitrogen solar-wind tail streaming off Pluto's limb
  let plumeCount = 0
  let plumeAng = new Float32Array(0)
  let plumeDist = new Float32Array(0)
  let plumeSpeed = new Float32Array(0)
  let plumeLife = new Float32Array(0)
  let plumeRate = new Float32Array(0)

  // 3D Starfield
  let starCount = 0
  let starX = new Float32Array(0)
  let starY = new Float32Array(0)
  let starZ = new Float32Array(0)
  let starPhase = new Float32Array(0)

  // Bayer Title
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
  let charonAngle = -0.35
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

  const respawnPlume = (i, now, initial) => {
    const s = (i * 2654435761 + Math.floor(now)) >>> 0
    const a = hash(s ^ 0x9e37)
    const b = hash(s ^ 0x85eb)
    const c = hash(s ^ 0xc2b2)
    // Lift off the sunlit sapphire limb and stream away into space
    plumeAng[i] = 0.65 + (a - 0.5) * 2.4
    plumeSpeed[i] = 0.015 * (0.45 + b) * scale
    plumeLife[i] = initial ? c : 0
    plumeRate[i] = 1 / (4800 + 8200 * c)
    plumeDist[i] = initial ? plumeLife[i] * (plumeSpeed[i] / plumeRate[i]) : 0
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
    const pad = Math.min(spriteRadius * 0.44, 90 * scale)
    spriteSize = Math.ceil(2 * (spriteRadius + pad)) + 2
    spriteCenter = spriteSize / 2

    for (const [target, isBacklit, context] of [
      [layers.orbFrom, false, fromCtx],
      [layers.orbTo, true, toCtx],
    ]) {
      const pixels = new Uint8ClampedArray(spriteSize * spriteSize * 4)
      renderPlutoShell(pixels, spriteSize, spriteCenter, spriteCenter, spriteRadius, isBacklit, palette)
      target.width = spriteSize
      target.height = spriteSize
      context.putImageData(new ImageData(pixels, spriteSize, spriteSize), 0, 0)
    }

    layers.orb.style.width = `${spriteSize / scale}px`
    layers.orb.style.height = `${spriteSize / scale}px`

    // Bucket every interior disc pixel for LIVE 3D planetary spin sampling!
    layers.orbSurface.width = spriteSize
    layers.orbSurface.height = spriteSize
    surfaceImage = new ImageData(spriteSize, spriteSize)
    const innerR2 = (spriteRadius - 1.5) * (spriteRadius - 1.5)
    const bucketOf = (t) => (hash(t ^ 0x85ebca6b) * SURFACE_BUCKETS) | 0
    const counts = new Int32Array(SURFACE_BUCKETS + 1)
    const x0 = Math.max(0, Math.floor(spriteCenter - spriteRadius))
    const x1 = Math.min(spriteSize, Math.ceil(spriteCenter + spriteRadius))

    for (let y = x0; y < x1; y++) {
      for (let x = x0; x < x1; x++) {
        const dx = x + 0.5 - spriteCenter
        const dy = y + 0.5 - spriteCenter
        if (dx * dx + dy * dy < innerR2) counts[bucketOf(y * spriteSize + x) + 1]++
      }
    }
    for (let k = 0; k < SURFACE_BUCKETS; k++) counts[k + 1] += counts[k]
    surfaceBucketStart = counts.slice()
    surfaceTexels = new Int32Array(counts[SURFACE_BUCKETS])
    for (let y = x0; y < x1; y++) {
      for (let x = x0; x < x1; x++) {
        const dx = x + 0.5 - spriteCenter
        const dy = y + 0.5 - spriteCenter
        if (dx * dx + dy * dy < innerR2) {
          const texel = y * spriteSize + x
          surfaceTexels[counts[bucketOf(texel)]++] = texel
        }
      }
    }
    surfacePaintedPhase = -1
  }

  // LIVE 3D ROTATING PLUTO SURFACE: evaluates rotated 3D longitude for 1/90 of pixels per frame!
  const paintBucket = (data, bucket, tick, spin) => {
    const gen = Math.floor((tick + SURFACE_BUCKETS - bucket) / SURFACE_BUCKETS)
    const salt = Math.imul(gen, 0xc2b2ae35)
    const cosS = Math.cos(spin)
    const sinS = Math.sin(spin)
    const lx = LIGHT_DAY[0] + (LIGHT_BACK[0] - LIGHT_DAY[0]) * phase
    const ly = LIGHT_DAY[1] + (LIGHT_BACK[1] - LIGHT_DAY[1]) * phase
    const lz = LIGHT_DAY[2] + (LIGHT_BACK[2] - LIGHT_DAY[2]) * phase
    const invR = 1 / spriteRadius
    const end = surfaceBucketStart[bucket + 1]

    for (let k = surfaceBucketStart[bucket]; k < end; k++) {
      const texel = surfaceTexels[k]
      const y = (texel / spriteSize) | 0
      const x = texel - y * spriteSize
      const dx = (x + 0.5 - spriteCenter) * invR
      const dy = (y + 0.5 - spriteCenter) * invR
      const nz = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy))

      // Rotate 3D point (dx, dy, nz) slowly around Pluto's spin axis!
      const rx = dx * cosS + nz * sinS
      const rz = -dx * sinS + nz * cosS
      const ry = dy

      // Evaluate Tombaugh Heart & Cthulhu Macula in rotating planet-fixed 3D coordinates!
      const onFrontHemi = rz > 0.05
      const hx = (rx - 0.18) * 2.75 + (ry - 0.12) * 0.35
      const hy = -(ry - 0.08) * 2.85 + (rx - 0.18) * 0.32
      const a = hx * hx + hy * hy - 0.6
      const inHeart = onFrontHemi && a * a * a - hx * hx * hy * hy * hy * 1.15 < 0

      const geo = valueNoise(rx * 4.5 + 8.1, ry * 4.5 + rz * 3.2, 0x71b)
      const inCthulhu = !inHeart && geo < 0.44 && ry > 0.08 && rx < 0.35

      const lambert = dx * lx + dy * ly + nz * lz
      const rimScatter = Math.pow(1 - nz, 3.4) * (0.34 + 0.66 * phase)
      const albedo = inHeart ? 1.0 : inCthulhu ? 0.36 : 0.74 * (0.85 + 0.3 * geo)
      const dayLit = lambert > 0 ? albedo * Math.pow(lambert, 0.68) : 0
      const b = clamp01(Math.max(dayLit * (1 - phase * 0.88), rimScatter, albedo * 0.09))

      const prob = palette.light ? 0.04 + 0.82 * (1 - b) : 0.07 + 0.84 * Math.pow(b, 0.82)
      const roll = hash(Math.imul(texel, 0x9e3779b1) ^ salt)
      const idx = texel * 4
      if (roll >= prob) {
        data[idx + 3] = 0
        continue
      }

      const band = roll / prob
      const t = clamp01(b + (band < 0.35 ? 0.2 : band < 0.7 ? 0 : -0.2))
      let col
      if (rimScatter > dayLit * 0.9 || phase > 0.68) {
        col = mix(palette.hazeDeep, palette.hazeBright, t)
      } else if (inHeart) {
        col = mix(palette.bone, palette.frost, t)
      } else if (inCthulhu) {
        col = mix(palette.umber, palette.pewter, t)
      } else {
        col = mix(palette.pewter, palette.bone, t)
      }
      const tone = palette.light ? 1 : 0.45 + 0.55 * t
      data[idx] = col[0] * tone
      data[idx + 1] = col[1] * tone
      data[idx + 2] = col[2] * tone
      data[idx + 3] = 255
    }
  }

  const updateSurface = (time, animate) => {
    if (!surfaceImage) return
    const data = surfaceImage.data
    const tick = Math.floor(time / SURFACE_TICK_MS)
    // Gentle oscillating/slow continuous 3D spin keeping Tombaugh Heart gracefully visible
    const spin = Math.sin(time * 0.00008) * 0.32
    if (surfacePaintedPhase < 0 || Math.abs(phase - surfacePaintedPhase) > SURFACE_PHASE_STEP) {
      if (animate) surfaceTick = tick
      for (let k = 0; k < SURFACE_BUCKETS; k++) paintBucket(data, k, surfaceTick, spin)
      surfacePaintedPhase = phase
    } else {
      if (!animate || tick <= surfaceTick) return
      for (let t = Math.max(surfaceTick + 1, tick - 4); t <= tick; t++) paintBucket(data, t % SURFACE_BUCKETS, t, spin)
      surfaceTick = tick
    }
    surfaceCtx.putImageData(surfaceImage, 0, 0)
  }

  const buildParticles = () => {
    const area = Math.min(1.2, Math.max(0.5, (w * h) / 1_300_000))
    dustCount = Math.round((currentMode === 'home' ? 5400 : 1800) * area)
    dustTheta = new Float32Array(dustCount)
    dustFrac = new Float32Array(dustCount)
    dustSpeed = new Float32Array(dustCount)
    dustDX = new Float32Array(dustCount)
    dustDY = new Float32Array(dustCount)
    dustVX = new Float32Array(dustCount)
    dustVY = new Float32Array(dustCount)
    dustPhase = new Float32Array(dustCount)
    for (let i = 0; i < dustCount; i++) {
      dustTheta[i] = hash(i * 5 + 1) * TAU
      dustFrac[i] = Math.pow(hash(i * 5 + 2), 2.0)
      dustSpeed[i] = 0.000065 * (0.7 + 0.6 * hash(i * 5 + 3))
      dustPhase[i] = hash(i * 11) * TAU
    }

    plumeCount = Math.round((currentMode === 'home' ? 2200 : 750) * area)
    plumeAng = new Float32Array(plumeCount)
    plumeDist = new Float32Array(plumeCount)
    plumeSpeed = new Float32Array(plumeCount)
    plumeLife = new Float32Array(plumeCount)
    plumeRate = new Float32Array(plumeCount)
    for (let i = 0; i < plumeCount; i++) respawnPlume(i, 0, true)

    starCount = Math.round(360 * area)
    starX = new Float32Array(starCount)
    starY = new Float32Array(starCount)
    starZ = new Float32Array(starCount)
    starPhase = new Float32Array(starCount)
    for (let i = 0; i < starCount; i++) {
      starX[i] = hash(i * 4 + 101) * w
      starY[i] = hash(i * 4 + 102) * h
      starZ[i] = 0.2 + hash(i * 4 + 103) * 1.15
      starPhase[i] = hash(i * 4 + 104) * TAU
    }
  }

  // Real 3D Tilted Binary Orbit for Charon (with front/back occlusion behind Pluto!)
  const drawCharon = (data, dt, dim) => {
    if (currentMode !== 'home') return
    if (dt > 0) charonAngle += 0.000095 * dt * (1 + excited * 0.35)
    const ang = charonAngle
    const orbitR = or * 1.95
    const eu = Math.cos(ang) * orbitR
    const ev = Math.sin(ang) * orbitR * 0.42
    // Tilted 3D binary plane
    const cosO = Math.cos(-0.42)
    const sinO = Math.sin(-0.42)
    const cx = ox + eu * cosO - ev * sinO + camX * 6 * scale
    const cy = oy + eu * sinO + ev * cosO + camY * 5 * scale
    const inFront = Math.sin(ang) >= 0
    // Perspective size breathing as Charon swings closer/farther in 3D!
    const cr = Math.round((11 + Math.sin(ang) * 3.2) * scale)
    if (cx < -cr || cy < -cr || cx > w + cr || cy > h + cr) return

    for (let dy = -cr; dy <= cr; dy++) {
      for (let dx = -cr; dx <= cr; dx++) {
        const px = cx + dx
        const py = cy + dy
        // True 3D occlusion: hide Charon pixels behind Pluto when on rear half of orbit!
        if (!inFront && (px - ox) * (px - ox) + (py - oy) * (py - oy) < or * or) continue
        const nx = dx / cr
        const ny = dy / cr
        const d2 = nx * nx + ny * ny
        if (d2 > 1) continue
        const nz = Math.sqrt(1 - d2)
        const lit = clamp01(nx * 0.46 + ny * 0.36 + nz * 0.81)
        const n = pixelHash(px | 0, py | 0, 0x41a)
        const col = lit < 0.08 ? palette.disc : n < lit ? palette.bone : palette.pewter
        plot(data, w, h, px, py, col, dim * 0.94)
      }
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
      for (const ch of TITLE_TEXT) total += octx.measureText(ch).width + size * 0.24
      return total - size * 0.24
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
      cursor += octx.measureText(ch).width + size * 0.24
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
      titleX[i] = titleHomeX[i] + (hash(i * 13 + 9) - 0.5) * 44 * scale * ent
      titleY[i] = titleHomeY[i] + (16 + hash(i * 13 + 10) * 52) * scale * ent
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

    const dim = currentMode === 'home' ? 1 - 0.68 * smoothstep(0.7, 1.4, scroll) : 0.72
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
    const impactRegime = smoothstep(2.8, 12.0, uSpeed)
    const gravWeight = 1 - impactRegime * 0.78
    const ptrUX = ptrSpeed > 0.01 ? ptrVX / ptrSpeed : 1
    const ptrUY = ptrSpeed > 0.01 ? ptrVY / ptrSpeed : 0
    const soft = 26 * scale
    const softSq = soft * soft
    const coreR = 16 * scale
    const relaxScale = 44 * scale
    const boost = 1 + excited * 2.5
    let hitMass = 0

    let activePulses = 0
    for (let r = 0; r < PULSE_SLOTS; r++) {
      const age = time - pulseBirth[r]
      if (age < 0 || age > PULSE_LIFE) continue
      actPX[activePulses] = pulseX[r]
      actPY[activePulses] = pulseY[r]
      actPR[activePulses] = (6 + age * 0.22) * scale
      actPAmp[activePulses] = Math.exp(-age / 940)
      activePulses++
    }

    const orbAlpha = 0.36 + 0.64 * dim
    const ratio = or / spriteRadius
    const half = (spriteSize * ratio) / 2
    layers.orb.style.transform = `translate(${(ox - half) / scale}px, ${(oy - half) / scale}px) scale(${ratio.toFixed(4)})`
    layers.orb.style.opacity = orbAlpha.toFixed(3)
    layers.orbFrom.style.opacity = (1 - smoothstep(0.35, 1, phase)).toFixed(3)
    layers.orbTo.style.opacity = smoothstep(0, 0.75, phase).toFixed(3)

    updateSurface(time, dt > 0)
    data.fill(0)

    // 3D depth-parallax starfield
    for (let i = 0; i < starCount; i++) {
      const z = starZ[i]
      const sx = (starX[i] + camX * 26 * scale * z + w) % w
      const sy = (starY[i] + camY * 22 * scale * z - scroll * 95 * scale * z + h * 4) % h
      const dx = sx - ox
      const dy = sy - oy
      if (dx * dx + dy * dy < or * or * 1.03) continue
      const pulse = 0.45 + 0.55 * Math.sin(time * 0.0012 + starPhase[i] * 7)
      plot(data, w, h, sx, sy, palette.star, pulse * pulse * (0.35 + 0.45 * z))
    }

    // Real 3D Charon companion orbit
    drawCharon(data, dt, dim)

    // Escaping blue nitrogen atmospheric solar-wind plume
    for (let i = 0; i < plumeCount; i++) {
      if (dt > 0) {
        plumeDist[i] += plumeSpeed[i] * dt * boost
        plumeLife[i] += plumeRate[i] * dt
        if (plumeLife[i] >= 1) respawnPlume(i, time, false)
      }
      const r = or * 1.01 + plumeDist[i]
      // Gently bend particles diagonally along anti-solar wind
      const drift = plumeLife[i] * plumeLife[i] * 48 * scale
      const px = ox + Math.cos(plumeAng[i]) * r + drift * 0.85
      const py = oy + Math.sin(plumeAng[i]) * r + drift * 0.52
      if (px < -2 || py < -2 || px > w + 2 || py > h + 2) continue
      const col = plumeLife[i] < 0.42 ? palette.hazeBright : palette.hazeDeep
      plot(data, w, h, px, py, col, Math.sin(plumeLife[i] * Math.PI) * 0.62 * dim)
    }

    // 5,400 Momentum Kuiper Ice Dust Particles
    const drag = Math.pow(0.966, step || 1)
    const baseRestoreK = 0.0108 * step
    const pulseBand = 30 * scale
    const spread = Math.min(1.8, (240 * scale) / Math.max(1, or))

    for (let i = 0; i < dustCount; i++) {
      if (dt > 0) dustTheta[i] += dustSpeed[i] * dt * boost
      const r = or * (1.03 + dustFrac[i] * spread)
      const homeX = ox + Math.cos(dustTheta[i]) * r
      const homeY = oy + Math.sin(dustTheta[i]) * r - scrollVel * 14 * scale

      let dx = dustDX[i]
      let dy = dustDY[i]
      let vx = dustVX[i]
      let vy = dustVY[i]
      let px = homeX + dx
      let py = homeY + dy

      if (dt > 0) {
        if (ptrActive) {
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

              if (d2 < senseReachSq) {
                const sw = 1 - d / senseReach
                hitMass += sw * sw
              }

              const plummer = (d * soft) / (d2 + softSq)
              const corePush = d < coreR ? (1 - d / coreR) * 0.65 : 0
              const gPull = (plummer * 1.42 - corePush) * f2 * gravWeight * scale
              const gSwirl = plummer * 0.72 * f2 * (0.55 + 0.45 * gravWeight) * scale
              vx += (nx * gPull - ny * gSwirl) * step
              vy += (ny * gPull + nx * gSwirl) * step

              if (impactRegime > 0.01 && d < shockReach) {
                const sf = 1 - d / shockReach
                const s2 = sf * sf
                const rx = -gx
                const ry = -gy
                const along = rx * ptrUX + ry * ptrUY
                const perp = rx * -ptrUY + ry * ptrUX
                const latSign = Math.abs(perp) > 3 * scale ? (perp > 0 ? 1 : -1) : (i & 1) === 0 ? 1 : -1
                const turb = 0.65 + 0.72 * Math.sin(i * 1.73)
                const shockPwr = Math.min(5.0, uSpeed * 0.23) * impactRegime * s2 * turb * scale
                if (along < -26 * scale) {
                  vx += (-ptrUY * -latSign * 0.32 + ptrUX * 0.5 - nx * 0.26) * shockPwr * step
                  vy += (ptrUX * -latSign * 0.32 + ptrUY * 0.5 - ny * 0.26) * shockPwr * step
                } else {
                  vx += (-nx * 0.7 + -ptrUY * latSign * 0.8 + ptrUX * 0.28) * shockPwr * step
                  vy += (-ny * 0.7 + ptrUX * latSign * 0.8 + ptrUY * 0.28) * shockPwr * step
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
            vx += (rx / d) * env * 2.0 * step
            vy += (ry / d) * env * 2.0 * step
          }
        }
        const disp = Math.hypot(dx, dy)
        const kEff = baseRestoreK / (1 + disp / relaxScale)
        const curl = kEff * 0.22
        vx = (vx - dx * kEff + dy * curl) * drag
        vy = (vy - dy * kEff - dx * curl) * drag
        dx += vx * step
        dy += vy * step
        dustDX[i] = dx
        dustDY[i] = dy
        dustVX[i] = vx
        dustVY[i] = vy
        px = homeX + dx
        py = homeY + dy
      }

      if (px < -2 || py < -2 || px > w + 2 || py > h + 2) continue
      const fade = Math.pow(clamp01(1 - dustFrac[i]), 1.6)
      const col = dustFrac[i] < 0.3 ? palette.hazeBright : palette.frost
      plot(data, w, h, px, py, col, fade * (0.46 + excited * 0.44) * dim)
    }

    // Publish live Pluto & Kuiper Dust gravity field to the particle cursor
    const cDistPluto = ptrInside ? Math.hypot(pointerX - ox, pointerY - oy) : 1e6
    const bodyTidal = cDistPluto < or * 1.55 ? Math.pow(clamp01(1 - cDistPluto / (or * 1.55)), 1.15) * 0.78 : 0
    const dustDensity = Math.min(1.15, hitMass / 26)
    window.__COSMIC_FIELD__ = {
      kind: 'pluto',
      cx: ox / scale,
      cy: oy / scale,
      r: or / scale,
      horizonR: 0,
      density: ptrInside ? Math.max(dustDensity, bodyTidal) : 0,
      tidal: ptrInside ? Math.max(bodyTidal, dustDensity * 0.45) : 0,
      spin: 1,
      flowX: 0,
      flowY: 0,
      tint: palette.light ? '#5c82ac' : '#8ec6f8',
    }

    // Unified Title particles
    const titleStiff = 0.026 * step
    const titleDamp = Math.pow(0.91, step || 1)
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

      const col = flash > 0.25 ? palette.hazeBright : palette.ink
      plot(data, w, h, x, y, col, clamp01(0.9 + flash) * (1 - 0.92 * q) * dim)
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

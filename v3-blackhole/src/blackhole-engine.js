// ============================================================================
// HORIZON / 黑洞 — Fine-Grain 2px Pixel-Art Gargantua Black Hole Engine
//   - Relativistic Doppler-beamed accretion disk (hot white-gold left -> red right)
//   - Gravitational lensing upper & lower light arches bending around the shadow
//   - Razor-sharp photon ring + lensed background Einstein stars
//   - 90-bucket in-place plasma shimmer + spiraling infall particles
// ============================================================================

const PALETTES = {
  dark: {
    light: false,
    bg: [4, 3, 5],
    shadow: [3, 2, 4],
    photonWhite: [255, 248, 234],
    hotGold: [252, 206, 124],
    amber: [236, 140, 58],
    ember: [184, 66, 36],
    deepRed: [92, 24, 24],
    bluePhoton: [164, 204, 255],
    star: [216, 222, 238],
    ink: [242, 236, 226],
  },
  light: {
    light: true,
    bg: [242, 239, 232],
    shadow: [18, 16, 18],
    photonWhite: [248, 242, 230],
    hotGold: [198, 112, 42],
    amber: [168, 76, 32],
    ember: [128, 44, 28],
    deepRed: [72, 28, 26],
    bluePhoton: [62, 92, 146],
    star: [108, 102, 94],
    ink: [24, 21, 19],
  },
}

const PIXEL_SIZE_DESKTOP = 2
const PIXEL_SIZE_MOBILE = 1.75
const MAX_TITLE_PARTICLES = 16_000
const POINTER_RADIUS = 38
const TAU = Math.PI * 2
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

// Gargantua disk tilt (-13 deg)
const TILT = -0.23
const COS_T = Math.cos(TILT)
const SIN_T = Math.sin(TILT)

const SURFACE_BUCKETS = 90
const SURFACE_TICK_MS = 1000 / 60
const SURFACE_PHASE_STEP = 0.025
const WAVE_SLOTS = 8
const WAVE_LIFE = 2000
const TITLE_TEXT = 'HORIZON'

function hash(value) {
  let t = value >>> 0
  t = Math.imul(t ^ (t >>> 16), 2146121005)
  t = Math.imul(t ^ (t >>> 15), 2221713035)
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296
}

function pixelHash(x, y, seed) {
  return hash(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ seed)
}

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)))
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
    valueNoise(x, y, seed) * 0.56 +
    valueNoise(x * 2.08, y * 2.08, seed + 19) * 0.29 +
    valueNoise(x * 4.15, y * 4.15, seed + 41) * 0.15
  )
}

function ditherPick(a, b, t, bayer) {
  return clamp01(t) > bayer ? b : a
}

function writePixel(data, idx, color, alpha = 1) {
  data[idx] = color[0]
  data[idx + 1] = color[1]
  data[idx + 2] = color[2]
  data[idx + 3] = Math.round(clamp01(alpha) * 255)
}

function plot(data, width, height, x, y, color, alpha) {
  const ix = Math.floor(x + 0.5)
  const iy = Math.floor(y + 0.5)
  if (ix < 0 || iy < 0 || ix >= width || iy >= height || alpha <= 0.02) return
  const idx = (iy * width + ix) * 4
  const a = alpha > 1 ? 1 : alpha
  const under = data[idx + 3] / 255
  const out = a + under * (1 - a)
  const k = a / out
  data[idx] += (color[0] - data[idx]) * k
  data[idx + 1] += (color[1] - data[idx + 1]) * k
  data[idx + 2] += (color[2] - data[idx + 2]) * k
  data[idx + 3] = out * 255
}

// ============================================================================
// Gargantua Black Hole Procedural Pixel Renderer
//   variant = 'active': Blazing Doppler-beamed accretion disk + double lensing arches
//   variant = 'quiescent': Deep shadow with razor photon ring & subtle cool rim
// ============================================================================
function renderBlackHole(target, size, cx, cy, shadowR, variant, palette, energyOut, dopplerOut) {
  const isQuiet = variant === 'quiescent'

  const samplePlasmaColor = (energy, doppler, bayer) => {
    // Doppler > 0 (left approaching side): hotter white/gold; < 0 (right receding): redshifted ember
    const temp = clamp01(energy * (0.85 + 0.35 * doppler))
    if (isQuiet && energy > 0.65 && doppler > 0.1) {
      return ditherPick(palette.hotGold, palette.bluePhoton, (energy - 0.65) / 0.35, bayer)
    }
    if (temp > 0.78) return ditherPick(palette.hotGold, palette.photonWhite, (temp - 0.78) / 0.22, bayer)
    if (temp > 0.52) return ditherPick(palette.amber, palette.hotGold, (temp - 0.52) / 0.26, bayer)
    if (temp > 0.28) return ditherPick(palette.ember, palette.amber, (temp - 0.28) / 0.24, bayer)
    return ditherPick(palette.deepRed, palette.ember, temp / 0.28, bayer)
  }

  for (let y = 0; y < size; y++) {
    const dy = (y + 0.5 - cy) / shadowR
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - cx) / shadowR
      const bayer = BAYER_4[(x & 3) + ((y & 3) << 2)]
      const idx = (y * size + x) * 4
      const texel = y * size + x

      // Rotate into Gargantua tilted frame
      const u = dx * COS_T + dy * SIN_T
      const v = -dx * SIN_T + dy * COS_T
      const r = Math.hypot(u, v)
      if (r > 3.65) continue

      // Relativistic Doppler factor: approaching on left (u < 0), receding on right (u > 0)
      const doppler = clamp01(0.5 - u * 0.28) * 2 - 1

      // 1. Front Horizontal Accretion Disk (flat thin ellipse slicing across the front!)
      const diskR = Math.hypot(u, v / 0.21)
      const isFrontDisk = v >= -0.14 && diskR >= 1.05 && diskR <= 3.45
      let frontEnergy = 0
      if (isFrontDisk) {
        const radialProfile =
          smoothstep(1.05, 1.32, diskR) * Math.exp(-Math.max(0, diskR - 1.32) * (isQuiet ? 1.55 : 0.98))
        const rings = 0.62 + 0.38 * Math.sin(diskR * 13.5 + fbm(u * 2.5, v * 8, 0x31a) * 4.2)
        const streaks = 0.55 + 0.45 * fbm(diskR * 5.2, Math.atan2(v / 0.21, u) * 3.1, 0x71b)
        const dopplerBoost = 0.68 + 0.52 * (0.5 + 0.5 * doppler)
        frontEnergy = clamp01(radialProfile * rings * streaks * dopplerBoost * (isQuiet ? 0.65 : 1.18))
      }

      // 2. Gravitationally Lensed Upper & Lower Arches (back of disk bent over/under shadow)
      const archUpperR = Math.hypot(u, (v + 0.06) * 0.94)
      const archLowerR = Math.hypot(u, (v - 0.06) * 0.98)
      let archEnergy = 0
      if (r >= 0.98 && r <= 2.35) {
        // Upper primary lensed arch (brighter) + lower secondary lensed arch
        const upperMask = v < 0.08 ? Math.exp(-Math.pow((archUpperR - 1.12) / (isQuiet ? 0.14 : 0.24), 2)) : 0
        const lowerMask = v > -0.02 ? Math.exp(-Math.pow((archLowerR - 1.09) / (isQuiet ? 0.11 : 0.18), 2)) * 0.72 : 0
        const bandNoise = 0.6 + 0.4 * fbm(Math.atan2(v, u) * 5.2, r * 8.5, 0x91c)
        const dopplerBoost = 0.7 + 0.42 * (0.5 + 0.5 * doppler)
        archEnergy = clamp01(Math.max(upperMask, lowerMask) * bandNoise * dopplerBoost * (isQuiet ? 0.75 : 1.12))
      }

      // 3. Razor-Sharp Photon Ring right at r = 1.00..1.06
      const photonRing = Math.exp(-Math.pow((r - 1.015) / 0.032, 2)) * (0.85 + 0.25 * (0.5 + 0.5 * doppler))

      // Inside the Event Horizon Shadow (unless crossed by the front accretion disk!)
      if (r < 0.995) {
        if (frontEnergy > 0.14 && frontEnergy > bayer * 0.45) {
          const col = samplePlasmaColor(frontEnergy, doppler, bayer)
          writePixel(target, idx, col, 1)
          energyOut[texel] = Math.round(frontEnergy * 250)
          dopplerOut[texel] = Math.round((doppler * 0.5 + 0.5) * 255)
        } else {
          writePixel(target, idx, palette.shadow, 1)
        }
        continue
      }

      // Combine exterior energy (front disk + lensed arches + photon ring)
      const total = clamp01(Math.max(frontEnergy, archEnergy * 0.94, photonRing))
      if (total > 0.04 && total > bayer * 0.48) {
        const col = samplePlasmaColor(total, doppler, bayer)
        const alpha = palette.light ? clamp01(total * 0.92) : clamp01(0.28 + total * 0.72)
        writePixel(target, idx, col, alpha)
        energyOut[texel] = Math.round(total * 245)
        dopplerOut[texel] = Math.round((doppler * 0.5 + 0.5) * 255)
      }
    }
  }
}

function sceneLayout(cssWidth, cssHeight, mode) {
  const minSide = Math.min(cssWidth, cssHeight)
  if (mode === 'page') {
    const mobile = cssWidth < 640
    const orb = mobile ? { x: 48, y: 46, r: 16 } : { x: 68, y: 62, r: 21 }
    return { orbFrom: orb, orbTo: orb, titleCenter: { x: 0, y: 0 }, titleSize: 0 }
  }
  if (cssWidth < 640) {
    return {
      orbFrom: { x: cssWidth * 0.5, y: cssHeight * 0.35, r: cssWidth * 0.15 },
      orbTo: { x: cssWidth * 0.78, y: cssHeight * 0.15, r: cssWidth * 0.08 },
      titleCenter: { x: cssWidth * 0.5, y: cssHeight * 0.74 },
      titleSize: cssWidth * 0.1,
    }
  }
  return {
    orbFrom: {
      x: cssWidth * 0.36,
      y: cssHeight * 0.43,
      r: Math.min(118, Math.max(76, minSide * 0.145)),
    },
    orbTo: {
      x: cssWidth * 0.82,
      y: cssHeight * 0.19,
      r: Math.min(54, Math.max(36, minSide * 0.06)),
    },
    titleCenter: { x: cssWidth * 0.76, y: cssHeight * 0.76 },
    titleSize: Math.min(64, Math.max(36, Math.min(cssWidth * 0.048, cssHeight * 0.072))),
  }
}

export function createBlackHoleScene({ layers, host, orbHost, theme = 'dark', mode = 'home', onPhaseChange }) {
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
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

  let cssWidth = 0
  let cssHeight = 0
  let pixelSize = PIXEL_SIZE_DESKTOP
  let width = 0
  let height = 0
  let layout = sceneLayout(1, 1, currentMode)
  let base = new Uint8ClampedArray(0)
  let image = null

  let spriteSize = 0
  let spriteRadius = 1
  let energyFrom = new Uint8Array(0)
  let energyTo = new Uint8Array(0)
  let dopplerMap = new Uint8Array(0)
  let lastOrbLayer = ''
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

  // Spiraling accretion disk particles
  let diskCount = 0
  let diskAngle = new Float32Array(0)
  let diskR = new Float32Array(0)
  let diskSpeed = new Float32Array(0)
  let diskPhase = new Float32Array(0)

  // Starfield
  let starCount = 0
  let starX = new Float32Array(0)
  let starY = new Float32Array(0)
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
  let titleSeed2 = new Float32Array(0)
  let titleVersion = 0

  const waveX = new Float32Array(WAVE_SLOTS)
  const waveY = new Float32Array(WAVE_SLOTS)
  const waveBirth = new Float64Array(WAVE_SLOTS).fill(-1e9)
  const activeX = new Float32Array(WAVE_SLOTS)
  const activeY = new Float32Array(WAVE_SLOTS)
  const activeFront = new Float32Array(WAVE_SLOTS)
  const activeAmp = new Float32Array(WAVE_SLOTS)
  let waveNext = 0

  let scroll = 0
  let scrollTarget = 0
  let excited = 0
  let excitedTarget = 0
  let pointerX = -1e5
  let pointerY = -1e5
  let frame = null
  let resizeTimer = null
  let lastTime = 0
  let lastReportedPhase = -1

  const readScroll = () =>
    currentMode === 'home'
      ? window.scrollY / Math.max(1, cssHeight)
      : window.scrollY / Math.max(1, document.documentElement.scrollHeight - window.innerHeight)

  const updateOrb = () => {
    const e = currentMode === 'home' ? smoothstep(0, 1.05, scroll) : 0
    const { orbFrom: from, orbTo: to } = layout
    ox = (from.x + (to.x - from.x) * e) / pixelSize
    oy = (from.y + (to.y - from.y) * e - Math.sin(Math.PI * e) * cssHeight * 0.05) / pixelSize
    or = (from.r + (to.r - from.r) * e) / pixelSize
    phase = currentMode === 'home' ? e : clamp01(scroll)

    if (onPhaseChange && Math.abs(phase - lastReportedPhase) > 0.004) {
      lastReportedPhase = phase
      onPhaseChange(phase, currentMode)
    }

    const key = `${ox | 0},${oy | 0},${or | 0}`
    if (key === lastCssOrb) return
    lastCssOrb = key
    orbHost.style.setProperty('--orb-x', `${ox * pixelSize}px`)
    orbHost.style.setProperty('--orb-y', `${oy * pixelSize}px`)
    orbHost.style.setProperty('--orb-r', `${or * pixelSize * 1.45}px`)
    orbHost.style.setProperty('--orb-side', ox < width / 2 ? '1' : '-1')
  }

  const buildParticles = () => {
    const area = Math.min(1.2, Math.max(0.5, (cssWidth * cssHeight) / 1_100_000))
    diskCount = Math.round((currentMode === 'home' ? 2600 : 850) * area)
    diskAngle = new Float32Array(diskCount)
    diskR = new Float32Array(diskCount)
    diskSpeed = new Float32Array(diskCount)
    diskPhase = new Float32Array(diskCount)
    for (let i = 0; i < diskCount; i++) {
      diskAngle[i] = hash(i * 5 + 1) * TAU
      const rad = 1.12 + Math.pow(hash(i * 5 + 2), 1.65) * 2.35
      diskR[i] = rad
      // Keplerian velocity: inner orbits spin much faster!
      diskSpeed[i] = (0.00055 / Math.pow(rad, 1.35)) * (0.8 + 0.4 * hash(i * 5 + 3))
      diskPhase[i] = hash(i * 11) * TAU
    }

    starCount = Math.round(300 * area)
    starX = new Float32Array(starCount)
    starY = new Float32Array(starCount)
    starPhase = new Float32Array(starCount)
    for (let i = 0; i < starCount; i++) {
      starX[i] = hash(i * 3 + 101) * width
      starY[i] = hash(i * 3 + 102) * height
      starPhase[i] = hash(i * 3 + 103) * TAU
    }
  }

  const buildBase = () => {
    base = new Uint8ClampedArray(width * height * 4)
    const { bg, star } = palette
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4
        const grain = (pixelHash(x, y, 0x77) - 0.5) * (palette.light ? 5 : 3)
        base[idx] = clamp01((bg[0] + grain) / 255) * 255
        base[idx + 1] = clamp01((bg[1] + grain) / 255) * 255
        base[idx + 2] = clamp01((bg[2] + grain) / 255) * 255
        base[idx + 3] = 255

        if (pixelHash(x, y, 0x5a) < 0.0018) {
          const s = 0.25 + pixelHash(x, y, 0x5b) * 0.65
          base[idx] += (star[0] - base[idx]) * s
          base[idx + 1] += (star[1] - base[idx + 1]) * s
          base[idx + 2] += (star[2] - base[idx + 2]) * s
        }
      }
    }
  }

  const buildSprites = () => {
    spriteRadius = layout.orbFrom.r / pixelSize
    spriteSize = Math.ceil(spriteRadius * 7.4) + 2
    const center = spriteSize / 2
    energyFrom = new Uint8Array(spriteSize * spriteSize)
    energyTo = new Uint8Array(spriteSize * spriteSize)
    dopplerMap = new Uint8Array(spriteSize * spriteSize)

    for (const [target, variant, context, energy] of [
      [layers.orbFrom, 'active', fromCtx, energyFrom],
      [layers.orbTo, 'quiescent', toCtx, energyTo],
    ]) {
      const pixels = new Uint8ClampedArray(spriteSize * spriteSize * 4)
      renderBlackHole(pixels, spriteSize, center, center, spriteRadius, variant, palette, energy, dopplerMap)
      target.width = spriteSize
      target.height = spriteSize
      context.putImageData(new ImageData(pixels, spriteSize, spriteSize), 0, 0)
    }

    layers.orb.style.width = `${spriteSize * pixelSize}px`
    layers.orb.style.height = `${spriteSize * pixelSize}px`
    lastOrbLayer = ''

    layers.orbSurface.width = spriteSize
    layers.orbSurface.height = spriteSize
    surfaceImage = new ImageData(spriteSize, spriteSize)
    const bucketOf = (t) => (hash(t ^ 0x85ebca6b) * SURFACE_BUCKETS) | 0
    const counts = new Int32Array(SURFACE_BUCKETS + 1)
    const total = spriteSize * spriteSize
    for (let t = 0; t < total; t++) {
      if (energyFrom[t] > 10 || energyTo[t] > 10) counts[bucketOf(t) + 1]++
    }
    for (let k = 0; k < SURFACE_BUCKETS; k++) counts[k + 1] += counts[k]
    surfaceBucketStart = counts.slice()
    surfaceTexels = new Int32Array(counts[SURFACE_BUCKETS])
    for (let t = 0; t < total; t++) {
      if (energyFrom[t] > 10 || energyTo[t] > 10) surfaceTexels[counts[bucketOf(t)]++] = t
    }
    surfacePaintedPhase = -1
  }

  const paintSurfaceBucket = (data, bucket, tick) => {
    const generation = Math.floor((tick + SURFACE_BUCKETS - bucket) / SURFACE_BUCKETS)
    const salt = Math.imul(generation, 0xc2b2ae35)
    const end = surfaceBucketStart[bucket + 1]
    for (let k = surfaceBucketStart[bucket]; k < end; k++) {
      const texel = surfaceTexels[k]
      const e = (energyFrom[texel] + (energyTo[texel] - energyFrom[texel]) * phase) / 255
      const prob = 0.04 + 0.58 * Math.pow(e, 1.05)
      const roll = hash(Math.imul(texel, 0x9e3779b1) ^ salt)
      const idx = texel * 4
      if (roll >= prob) {
        data[idx + 3] = 0
        continue
      }
      const dop = dopplerMap[texel] / 255
      const band = roll / prob
      const col =
        dop > 0.58
          ? band < 0.45
            ? palette.photonWhite
            : palette.hotGold
          : band < 0.5
            ? palette.amber
            : palette.ember
      data[idx] = col[0]
      data[idx + 1] = col[1]
      data[idx + 2] = col[2]
      data[idx + 3] = Math.round((0.36 + 0.64 * e) * 255)
    }
  }

  const updateSurface = (time, animate) => {
    if (!surfaceImage) return
    const data = surfaceImage.data
    const tick = Math.floor(time / SURFACE_TICK_MS)
    if (surfacePaintedPhase < 0 || Math.abs(phase - surfacePaintedPhase) > SURFACE_PHASE_STEP) {
      if (animate) surfaceTick = tick
      for (let k = 0; k < SURFACE_BUCKETS; k++) paintSurfaceBucket(data, k, surfaceTick)
      surfacePaintedPhase = phase
    } else {
      if (!animate || tick <= surfaceTick) return
      for (let t = Math.max(surfaceTick + 1, tick - 4); t <= tick; t++) {
        paintSurfaceBucket(data, t % SURFACE_BUCKETS, t)
      }
      surfaceTick = tick
    }
    surfaceCtx.putImageData(surfaceImage, 0, 0)
  }

  const buildTitle = async () => {
    const version = ++titleVersion
    const family =
      getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim() || 'sans-serif'
    const font = (px) => `600 ${px}px ${family}`
    let size = layout.titleSize / pixelSize
    try {
      await document.fonts.load(font(size * pixelSize), TITLE_TEXT)
    } catch {}
    if (version !== titleVersion) return

    const offscreen = document.createElement('canvas')
    offscreen.width = width
    offscreen.height = height
    const offCtx = offscreen.getContext('2d', { willReadFrequently: true })
    if (!offCtx) return

    const measure = () => {
      offCtx.font = font(size)
      let total = 0
      for (const ch of TITLE_TEXT) total += offCtx.measureText(ch).width + size * 0.16
      return total - size * 0.16
    }

    const cx = layout.titleCenter.x / pixelSize
    const cy = layout.titleCenter.y / pixelSize
    let textWidth = 0
    for (let a = 0; a < 8; a++) {
      textWidth = measure()
      if (cx - textWidth / 2 > 14 && cx + textWidth / 2 < width - 14) break
      size *= 0.9
    }

    offCtx.fillStyle = '#fff'
    offCtx.textBaseline = 'middle'
    let cursor = cx - textWidth / 2
    for (const ch of TITLE_TEXT) {
      offCtx.fillText(ch, cursor, cy)
      cursor += offCtx.measureText(ch).width + size * 0.16
    }

    host.style.setProperty('--sub-x', `${cx * pixelSize}px`)
    host.style.setProperty('--sub-y', `${cy * pixelSize + (size * 0.85 + 12) * pixelSize}px`)
    host.dataset.sceneReady = 'true'

    const x0 = Math.max(0, Math.floor(cx - textWidth / 2 - 4))
    const x1 = Math.min(width, Math.ceil(cx + textWidth / 2 + 4))
    const y0 = Math.max(0, Math.floor(cy - size))
    const y1 = Math.min(height, Math.ceil(cy + size))
    if (x1 <= x0 || y1 <= y0) return

    const pixels = offCtx.getImageData(x0, y0, x1 - x0, y1 - y0).data
    const homesX = []
    const homesY = []
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const a = pixels[((y - y0) * (x1 - x0) + (x - x0)) * 4 + 3]
        if (a < 118 || BAYER_4[(x & 3) + ((y & 3) << 2)] >= 0.84) continue
        homesX.push(x)
        homesY.push(y)
      }
    }

    const stride = Math.max(1, homesX.length / MAX_TITLE_PARTICLES)
    titleCount = Math.floor(homesX.length / stride)
    titleHomeX = new Float32Array(titleCount)
    titleHomeY = new Float32Array(titleCount)
    titleX = new Float32Array(titleCount)
    titleY = new Float32Array(titleCount)
    titleVX = new Float32Array(titleCount)
    titleVY = new Float32Array(titleCount)
    titleSeed = new Float32Array(titleCount)
    titleSeed2 = new Float32Array(titleCount)
    const entrance = reducedMotion.matches ? 0 : 1

    for (let i = 0; i < titleCount; i++) {
      const src = Math.floor(i * stride)
      titleHomeX[i] = homesX[src]
      titleHomeY[i] = homesY[src]
      titleSeed[i] = hash(i * 13 + 7)
      titleSeed2[i] = hash(i * 13 + 8)
      // Pull from black hole gravity on initial reveal
      const dx = ox - titleHomeX[i]
      const dy = oy - titleHomeY[i]
      const pull = (0.12 + hash(i * 13 + 9) * 0.28) * entrance
      titleX[i] = titleHomeX[i] + dx * pull
      titleY[i] = titleHomeY[i] + dy * pull
    }
    if (frame === null) draw(performance.now(), 0)
  }

  const rebuild = () => {
    cssWidth = window.innerWidth
    cssHeight = window.innerHeight
    pixelSize = cssWidth < 640 ? PIXEL_SIZE_MOBILE : PIXEL_SIZE_DESKTOP
    width = Math.max(1, Math.round(cssWidth / pixelSize))
    height = Math.max(1, Math.round(cssHeight / pixelSize))
    layers.base.width = layers.particles.width = width
    layers.base.height = layers.particles.height = height
    image = ctx.createImageData(width, height)
    layout = sceneLayout(cssWidth, cssHeight, currentMode)

    scroll = scrollTarget = readScroll()
    lastCssOrb = ''
    lastReportedPhase = -1
    updateOrb()
    buildBase()
    baseCtx.putImageData(new ImageData(base, width, height), 0, 0)
    buildSprites()
    buildParticles()
    titleCount = 0
    if (currentMode === 'home') void buildTitle()
    draw(performance.now(), 0)
  }

  const draw = (time, dt) => {
    if (!image) return
    const data = image.data

    scroll += (scrollTarget - scroll) * (dt > 0 ? Math.min(1, dt * 0.008) : 1)
    excited += (excitedTarget - excited) * (dt > 0 ? Math.min(1, dt * 0.005) : 1)
    updateOrb()

    const dim = currentMode === 'home' ? 1 - 0.66 * smoothstep(0.68, 1.38, scroll) : 0.78
    const dissolve = smoothstep(0.04, 0.78, scroll)
    const pointerActive = dt > 0 && pointerX > -1e4
    const speedBoost = 1 + excited * 2.8

    let activeCount = 0
    for (let r = 0; r < WAVE_SLOTS; r++) {
      const age = time - waveBirth[r]
      if (age < 0 || age > WAVE_LIFE) continue
      activeX[activeCount] = waveX[r]
      activeY[activeCount] = waveY[r]
      activeFront[activeCount] = 3 + age * 0.065
      activeAmp[activeCount] = 5.2 * Math.exp(-age / 820)
      activeCount++
    }

    const orbAlpha = 0.46 + 0.54 * dim
    const ratio = or / spriteRadius
    const orbKey = `${ox.toFixed(1)},${oy.toFixed(1)},${ratio.toFixed(4)},${phase.toFixed(3)},${orbAlpha.toFixed(3)}`
    if (orbKey !== lastOrbLayer) {
      lastOrbLayer = orbKey
      const half = (spriteSize * ratio) / 2
      const fromOpacity = 1 - smoothstep(0.35, 1, phase)
      const toOpacity = smoothstep(0, 0.75, phase)
      layers.orb.style.transform = `translate(${(ox - half) * pixelSize}px, ${(oy - half) * pixelSize}px) scale(${ratio})`
      layers.orb.style.opacity = orbAlpha.toFixed(3)
      layers.orbFrom.style.opacity = fromOpacity.toFixed(3)
      layers.orbTo.style.opacity = toOpacity.toFixed(3)
    }

    updateSurface(time, dt > 0)
    data.fill(0)

    // Gravitational shockwaves on click
    for (let r = 0; r < activeCount; r++) {
      const front = activeFront[r]
      const fade = activeAmp[r] / 5.2
      const count = Math.min(180, Math.floor((TAU * front) / 2.2))
      for (let k = 0; k < count; k++) {
        if (hash(k * 29 + r * 977 + (front | 0)) > 0.6) continue
        const ang = ((k + 0.5) / count) * TAU
        plot(data, width, height, activeX[r] + Math.cos(ang) * front, activeY[r] + Math.sin(ang) * front, palette.hotGold, 0.6 * fade * dim)
      }
    }

    // Gravitationally lensed stars (deflected radially away from the black shadow!)
    for (let i = 0; i < starCount; i++) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.0013 + starPhase[i] * 6)
      if (pulse < 0.52) continue
      let sx = starX[i]
      let sy = starY[i]
      const dx = sx - ox
      const dy = sy - oy
      const dist = Math.hypot(dx, dy)
      if (dist < or * 1.05) continue
      // Einstein ring radial deflection near the event horizon
      if (dist < or * 3.8) {
        const deflect = (or * or * 0.55) / Math.max(1, dist)
        sx += (dx / dist) * deflect
        sy += (dy / dist) * deflect
      }
      plot(data, width, height, sx, sy, palette.star, Math.pow(pulse, 3) * 0.82)
    }

    // Keplerian relativistic accretion disk particles
    for (let i = 0; i < diskCount; i++) {
      if (dt > 0) diskAngle[i] += diskSpeed[i] * dt * speedBoost
      const r = diskR[i] * or
      const c = Math.cos(diskAngle[i])
      const s = Math.sin(diskAngle[i])
      const eu = c * r
      const ev = s * r * 0.21
      // Hide back-half particles occulted directly behind the black shadow
      if (s < 0 && Math.hypot(eu, ev) < or * 0.98) continue

      let px = ox + eu * COS_T - ev * SIN_T
      let py = oy + eu * SIN_T + ev * COS_T
      if (px < -2 || py < -2 || px > width + 2 || py > height + 2) continue

      if (pointerActive) {
        const pdx = px - pointerX
        const pdy = py - pointerY
        const pdist = Math.hypot(pdx, pdy)
        if (pdist < POINTER_RADIUS && pdist > 0.01) {
          const push = (1 - pdist / POINTER_RADIUS) * 8
          px += (pdx / pdist) * push
          py += (pdy / pdist) * push
        }
      }

      const doppler = -c // left approaching (+1), right receding (-1)
      const col =
        doppler > 0.35
          ? palette.photonWhite
          : doppler > -0.1
            ? palette.hotGold
            : doppler > -0.55
              ? palette.amber
              : palette.ember
      const alpha = (0.42 + 0.48 * (0.5 + 0.5 * doppler)) * (0.62 + excited * 0.38) * dim
      plot(data, width, height, px, py, col, alpha)
    }

    // Bayer Title pulled toward the singularity as you scroll!
    const step = dt / 16.67
    const stiffness = 0.045 * step
    const damping = Math.pow(0.84, step)
    const waveWidth = 14
    for (let i = 0; i < titleCount; i++) {
      const seed = titleSeed[i]
      const q = smoothstep(seed * 0.5, seed * 0.5 + 0.5, dissolve)
      // Spaghettification / infall drift toward the event horizon on scroll
      const tx = titleHomeX[i] + (ox - titleHomeX[i]) * q * (0.35 + seed * 0.45)
      const ty = titleHomeY[i] + (oy - titleHomeY[i]) * q * (0.35 + titleSeed2[i] * 0.45)
      let x = titleX[i]
      let y = titleY[i]

      if (dt > 0) {
        let vx = (titleVX[i] + (tx - x) * stiffness) * damping
        let vy = (titleVY[i] + (ty - y) * stiffness) * damping
        x += vx * step
        y += vy * step
        titleVX[i] = vx
        titleVY[i] = vy
        titleX[i] = x
        titleY[i] = y
      } else if (reducedMotion.matches) {
        x = titleX[i] = tx
        y = titleY[i] = ty
      }

      let oxOff = 0
      let oyOff = 0
      let crest = 0
      if (pointerActive) {
        const pdx = x - pointerX
        const pdy = y - pointerY
        const pdist = Math.hypot(pdx, pdy)
        if (pdist < POINTER_RADIUS * 0.72 && pdist > 0.01) {
          const push = (1 - pdist / (POINTER_RADIUS * 0.72)) * 5
          oxOff += (pdx / pdist) * push
          oyOff += (pdy / pdist) * push
          crest += 0.45
        }
      }
      for (let r = 0; r < activeCount; r++) {
        const wdx = x - activeX[r]
        const wdy = y - activeY[r]
        const dist = Math.hypot(wdx, wdy) || 1
        const delta = dist - activeFront[r]
        if (delta <= -waveWidth || delta >= waveWidth) continue
        const env = 1 - Math.abs(delta) / waveWidth
        const push = Math.sin((delta / waveWidth) * Math.PI) * env * activeAmp[r]
        oxOff += (wdx / dist) * push
        oyOff += (wdy / dist) * push
        crest += env
      }

      const alpha = 0.94 * (1 - 0.92 * q) * dim
      const col = crest > 0.25 ? palette.hotGold : palette.ink
      plot(data, width, height, x + oxOff, y + oyOff, col, alpha)
    }

    ctx.putImageData(image, 0, 0)
  }

  const loop = (time) => {
    const dt = lastTime ? Math.min(50, time - lastTime) : 16
    lastTime = time
    draw(time, dt)
    frame = requestAnimationFrame(loop)
  }

  const stop = () => {
    if (frame !== null) cancelAnimationFrame(frame)
    frame = null
    lastTime = 0
  }

  const start = () => {
    if (frame !== null || reducedMotion.matches || document.hidden) return
    frame = requestAnimationFrame(loop)
  }

  const sync = () => {
    stop()
    start()
    if (frame === null) draw(performance.now(), 0)
  }

  const onScroll = () => {
    scrollTarget = readScroll()
    if (frame === null) {
      scroll = scrollTarget
      draw(performance.now(), 0)
    }
  }

  const onResize = () => {
    if (resizeTimer !== null) window.clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(() => {
      resizeTimer = null
      if (window.innerWidth !== cssWidth || Math.abs(window.innerHeight - cssHeight) > 120) rebuild()
    }, 120)
  }

  const onPointerMove = (e) => {
    pointerX = e.clientX / pixelSize
    pointerY = e.clientY / pixelSize
  }

  const onPointerDown = (e) => {
    if (frame === null) return
    waveX[waveNext] = e.clientX / pixelSize
    waveY[waveNext] = e.clientY / pixelSize
    waveBirth[waveNext] = performance.now()
    waveNext = (waveNext + 1) % WAVE_SLOTS
  }

  const onPointerLeave = () => {
    pointerX = -1e5
    pointerY = -1e5
  }

  rebuild()
  sync()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onResize, { passive: true })
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  window.addEventListener('pointerdown', onPointerDown, { passive: true })
  document.documentElement.addEventListener('pointerleave', onPointerLeave)
  document.addEventListener('visibilitychange', sync)
  reducedMotion.addEventListener('change', sync)

  return {
    setExcited(v) {
      excitedTarget = v ? 1 : 0
    },
    setMode(m) {
      if (m === currentMode) return
      currentMode = m
      rebuild()
    },
    setTheme(t) {
      if (t === currentTheme) return
      currentTheme = t
      palette = PALETTES[currentTheme]
      rebuild()
    },
    refreshScroll() {
      scrollTarget = readScroll()
      scroll = scrollTarget
      updateOrb()
      if (frame === null) draw(performance.now(), 0)
    },
    destroy() {
      stop()
      titleVersion++
      delete host.dataset.sceneReady
      if (resizeTimer !== null) window.clearTimeout(resizeTimer)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerdown', onPointerDown)
      document.documentElement.removeEventListener('pointerleave', onPointerLeave)
      document.removeEventListener('visibilitychange', sync)
      reducedMotion.removeEventListener('change', sync)
    },
  }
}

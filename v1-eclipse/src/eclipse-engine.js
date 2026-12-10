// ============================================================================
// UMBRA / 日蚀与沙海 — Three-Layer Pixel Buffer Eclipse & Dune Engine
// Architecture distilled from blog44:
//   Layer 1 (base): static sky, stars, diagonal dune ridge & sand striations
//   Layer 2 (eclipse): GPU CSS-transformed dual sprites + 90-bucket grain layer
//   Layer 3 (particles): per-frame ImageData for solar wind, embers, sand glint,
//                        pointer wind-waves, and Bayer-dithered title particles
// ============================================================================

const PALETTES = {
  dark: {
    light: false,
    bg: [9, 8, 10],
    umbra: [8, 7, 10],
    coronaHot: [244, 236, 222],
    coronaGold: [224, 204, 170],
    coronaDust: [148, 130, 108],
    ink: [238, 229, 214],
    star: [198, 188, 170],
    dune: [14, 12, 13],
    duneRidge: [178, 166, 148],
  },
  light: {
    light: true,
    bg: [244, 241, 234],
    umbra: [24, 22, 20],
    coronaHot: [168, 128, 92],
    coronaGold: [162, 140, 114],
    coronaDust: [188, 178, 162],
    ink: [26, 24, 21],
    star: [128, 118, 104],
    dune: [232, 226, 214],
    duneRidge: [146, 134, 118],
  },
}

const MAX_BUFFER_PIXELS = 1_500_000
const MAX_TITLE_PARTICLES = 36_000
const POINTER_RADIUS = 68
const TAU = Math.PI * 2
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

// 90 staggered buckets: 1 bucket re-rolls per 60fps tick (~1.5s full refresh)
const SURFACE_BUCKETS = 90
const SURFACE_TICK_MS = 1000 / 60
const SURFACE_PHASE_STEP = 0.02

const WAVE_SLOTS = 12
const WAVE_LIFE = 2400
const WAVE_SQUASH = 0.46
const TITLE_TEXT = 'UMBRA LOG'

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

function valueNoise(x, y) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const u = xf * xf * (3 - 2 * xf)
  const v = yf * yf * (3 - 2 * yf)
  const a = pixelHash(xi, yi, 0x51ed)
  const b = pixelHash(xi + 1, yi, 0x51ed)
  const c = pixelHash(xi, yi + 1, 0x51ed)
  const d = pixelHash(xi + 1, yi + 1, 0x51ed)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

function fbm(x, y) {
  return (
    valueNoise(x, y) * 0.56 +
    valueNoise(x * 2.04, y * 2.04) * 0.29 +
    valueNoise(x * 4.12, y * 4.12) * 0.15
  )
}

function mixColor(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

function writePixel(data, index, color, alpha, tone = 1) {
  data[index] = color[0] * tone
  data[index + 1] = color[1] * tone
  data[index + 2] = color[2] * tone
  data[index + 3] = alpha * 255
}

function blendPixel(data, index, color, alpha) {
  const existing = data[index + 3] / 255
  const out = alpha + existing * (1 - alpha)
  if (out <= 0) return
  const keep = (existing * (1 - alpha)) / out
  const add = alpha / out
  data[index] = data[index] * keep + color[0] * add
  data[index + 1] = data[index + 1] * keep + color[1] * add
  data[index + 2] = data[index + 2] * keep + color[2] * add
  data[index + 3] = out * 255
}

function plot(data, width, height, x, y, color, alpha) {
  const ix = Math.floor(x + 0.5)
  const iy = Math.floor(y + 0.5)
  if (ix < 0 || iy < 0 || ix >= width || iy >= height || alpha <= 0.015) return
  const index = (iy * width + ix) * 4
  const a = alpha > 1 ? 1 : alpha
  const under = data[index + 3] / 255
  const out = a + under * (1 - a)
  const k = a / out
  data[index] += (color[0] - data[index]) * k
  data[index + 1] += (color[1] - data[index + 1]) * k
  data[index + 2] += (color[2] - data[index + 2]) * k
  data[index + 3] = out * 255
}

// ============================================================================
// Solar Eclipse Sprite Renderer
//   state = 'crescent': dramatic diamond-ring partial eclipse aimed at the dunes
//   state = 'totality': centered black umbra with symmetrical golden corona
// ============================================================================
function renderEclipse(target, size, cx, cy, radius, state, palette, energyOut) {
  const isTotality = state === 'totality'
  // Occulting disc offset creates a blazing solar crescent on the bottom-right limb
  const occOffsetX = isTotality ? 0 : -0.17
  const occOffsetY = isTotality ? 0 : -0.15
  const diamondAngle = 0.68 // aimed toward the diagonal dune slope
  const dCos = Math.cos(diamondAngle)
  const dSin = Math.sin(diamondAngle)
  const haloScale = Math.min(radius, 185)

  for (let y = 0; y < size; y++) {
    const dy = (y + 0.5 - cy) / radius
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - cx) / radius
      const dist = Math.hypot(dx, dy)
      if (dist > 2.05) continue

      const idx = (y * size + x) * 4
      const texel = y * size + x
      const noise = pixelHash(x, y, isTotality ? 0x9b21 : 0x3c6e)
      const angle = Math.atan2(dy, dx)

      // Distance from occulting moon disc center
      const ox = dx - occOffsetX
      const oy = dy - occOffsetY
      const occDist = Math.hypot(ox, oy)

      // Inside the occulting dark disc (umbra)
      if (occDist < 0.995) {
        writePixel(target, idx, palette.umbra, 1)
        // Subtle earthshine / rim bleed near the inner edge
        const innerRim = smoothstep(0.72, 0.995, occDist)
        const earthshine = 0.04 + 0.14 * innerRim * (0.65 + 0.35 * fbm(dx * 3.1 + 7, dy * 3.1 + 3))
        energyOut[texel] = Math.max(1, Math.min(255, Math.round(earthshine * 255)))
        continue
      }

      // Exposed photosphere crescent (inside solar disc dist <= 1.0, outside occulting disc)
      if (dist <= 1.015) {
        const limb = clamp01(1 - (dist - 0.92) / 0.1)
        const edgeBoost = 1 - smoothstep(0.995, 1.08, occDist)
        const gran = 0.85 + 0.25 * fbm(dx * 10 + 2.3, dy * 10 + 5.1)
        const intensity = clamp01((0.75 + 0.35 * edgeBoost) * gran * (0.6 + 0.4 * limb))
        const col = mixColor(palette.coronaGold, palette.coronaHot, smoothstep(0.35, 0.92, intensity))
        writePixel(target, idx, col, 1)
        energyOut[texel] = Math.max(1, Math.min(255, Math.round((0.55 + 0.45 * intensity) * 255)))
        continue
      }

      // Exterior Solar Corona + Streamers + Diamond Ring Flare
      const outside = dist - 1.0
      const gapPx = outside * radius

      // Fibrous coronal streamers (equatorial wings + radial filaments)
      const radialRays =
        0.55 +
        0.45 *
          fbm(Math.cos(angle) * 2.4 + 4.1, Math.sin(angle) * 2.4 + 9.2) *
          (0.65 + 0.35 * Math.cos(angle * 2 - 0.85))

      // Directional focus: stronger toward diamond-ring side in crescent state, balanced in totality
      const align = (dx * dCos + dy * dSin) / (dist || 1)
      const dirWeight = isTotality
        ? 0.78 + 0.28 * Math.pow(Math.abs(Math.cos(angle - 0.65)), 1.6)
        : clamp01(0.28 + align * 0.88)

      // Sharp inner chromosphere ring + exponential coronal falloff
      const ringGlow = Math.exp(-gapPx / 2.8) * (isTotality ? 0.95 : 0.75)
      const midCorona = Math.exp(-gapPx / (haloScale * 0.12)) * 0.44 * radialRays
      const outerPlume = Math.exp(-gapPx / (haloScale * 0.36)) * 0.16 * radialRays

      // Concentrated Diamond Ring / Baily's Bead sparkle at the active limb
      const beadDist = Math.hypot(dx - dCos * 1.01, dy - dSin * 1.01)
      const diamond = isTotality
        ? Math.exp(-beadDist * 14) * 0.35
        : Math.exp(-beadDist * 9.5) * 0.92

      const glow = clamp01(dirWeight * (ringGlow + midCorona + outerPlume) + diamond)

      if (glow > 0.02) {
        // Record coronal energy for the 90-bucket flickering grain overlay
        energyOut[texel] = Math.max(1, Math.min(255, Math.round(glow * 220)))
      }

      // Crisp inner chromosphere border pixel
      if (gapPx < 1.65 && (isTotality || align > -0.1)) {
        const rimCol = mixColor(palette.coronaGold, palette.coronaHot, clamp01(0.45 + align * 0.5))
        writePixel(target, idx, rimCol, isTotality ? 0.92 : clamp01(0.55 + align * 0.5))
        continue
      }

      // Dithered pixel corona halo
      if (noise < glow * 0.88) {
        const hotMix = smoothstep(0.18, 0.72, glow)
        const c =
          noise < glow * 0.28
            ? mixColor(palette.coronaGold, palette.coronaHot, hotMix)
            : mixColor(palette.coronaDust, palette.coronaGold, hotMix)
        blendPixel(target, idx, c, clamp01(0.26 + 0.68 * glow))
      }
    }
  }
}

function sceneLayout(width, height, mode) {
  const minSide = Math.min(width, height)
  if (mode === 'page') {
    const mobile = width < 640
    const orb = mobile ? { x: 46, y: 46, r: 24 } : { x: 66, y: 64, r: 32 }
    return {
      horizonStart: { x: width * (mobile ? 0.48 : 0.65), y: height },
      horizonEnd: { x: width, y: height * (mobile ? 0.84 : 0.64) },
      orbFrom: orb,
      orbTo: orb,
      titleSize: 0,
      titleAlong: 0,
    }
  }
  if (width < 640) {
    return {
      horizonStart: { x: 0, y: height * 0.88 },
      horizonEnd: { x: width, y: height * 0.56 },
      orbFrom: { x: width * 0.14, y: height * 0.08, r: width * 0.54 },
      orbTo: { x: width * 0.74, y: height * 0.16, r: width * 0.17 },
      titleSize: width * 0.09,
      titleAlong: 0.54,
    }
  }
  return {
    horizonStart: { x: width * 0.26, y: height },
    horizonEnd: { x: width, y: height * 0.35 },
    orbFrom: { x: width * 0.11, y: height * 0.11, r: Math.max(190, minSide * 0.42) },
    orbTo: { x: width * 0.82, y: height * 0.19, r: Math.min(155, Math.max(74, minSide * 0.135)) },
    titleSize: Math.min(78, Math.max(38, Math.min(width * 0.056, height * 0.082))),
    titleAlong: 0.56,
  }
}

export function createEclipseScene({
  layers,
  host,
  orbHost,
  theme = 'dark',
  mode = 'home',
  onPhaseChange,
}) {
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
  let scale = 1
  let width = 0
  let height = 0
  let layout = sceneLayout(1, 1, currentMode)
  let base = new Uint8ClampedArray(0)
  let image = null

  // Diagonal dune coordinate frame
  let duneX = 0
  let duneY = 0
  let ux = 1
  let uy = 0
  let nx = 0
  let ny = 1
  let duneAngle = 0
  let duneMaxDepth = 1

  // Sprite cache & 90-bucket surface grain
  let spriteSize = 0
  let spriteRadius = 1
  let energyFrom = new Uint8Array(0)
  let energyTo = new Uint8Array(0)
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

  // Orbital solar wind dust (SoA typed arrays — zero GC)
  let dustCount = 0
  let dustTheta = new Float32Array(0)
  let dustFrac = new Float32Array(0)
  let dustSpeed = new Float32Array(0)
  let dustCosI = new Float32Array(0)
  let dustCosN = new Float32Array(0)
  let dustSinN = new Float32Array(0)
  let dustPhase = new Float32Array(0)

  // Prominence embers
  let emberCount = 0
  let emberAngle = new Float32Array(0)
  let emberDist = new Float32Array(0)
  let emberSpeed = new Float32Array(0)
  let emberCurl = new Float32Array(0)
  let emberLife = new Float32Array(0)
  let emberRate = new Float32Array(0)

  // Twinkling sky stars
  let starCount = 0
  let starX = new Float32Array(0)
  let starY = new Float32Array(0)
  let starPhase = new Float32Array(0)

  // Bayer-dithered title particles embedded in the dune plane
  let titleCount = 0
  let titleHomeX = new Float32Array(0)
  let titleHomeY = new Float32Array(0)
  let titleX = new Float32Array(0)
  let titleY = new Float32Array(0)
  let titleVX = new Float32Array(0)
  let titleVY = new Float32Array(0)
  let titleSeed = new Float32Array(0)
  let titleSeed2 = new Float32Array(0)
  let titleCenterX = 0
  let titleCenterY = 0
  let titleVersion = 0

  // Pointer wind-waves (12-slot ring buffer)
  const waveX = new Float32Array(WAVE_SLOTS)
  const waveY = new Float32Array(WAVE_SLOTS)
  const waveBirth = new Float64Array(WAVE_SLOTS).fill(-1e9)
  const activeX = new Float32Array(WAVE_SLOTS)
  const activeY = new Float32Array(WAVE_SLOTS)
  const activeFront = new Float32Array(WAVE_SLOTS)
  const activeAmp = new Float32Array(WAVE_SLOTS)
  let waveNext = 0
  let lastWaveX = -1e5
  let lastWaveY = -1e5
  let lastWaveTime = 0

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

  // Gentle organic dune crest curve along the diagonal horizon
  const duneAlong = (x, y) => (x - duneX) * ux + (y - duneY) * uy
  const ridgeCurve = (along) =>
    (Math.sin(along * 0.0055 / scale) * 7 + Math.cos(along * 0.013 / scale) * 2.5) * scale
  const duneDepth = (x, y) => {
    const along = duneAlong(x, y)
    return (x - duneX) * nx + (y - duneY) * ny - ridgeCurve(along)
  }

  const readScroll = () =>
    currentMode === 'home'
      ? window.scrollY / Math.max(1, cssHeight)
      : window.scrollY / Math.max(1, document.documentElement.scrollHeight - window.innerHeight)

  const updateOrb = () => {
    const e = currentMode === 'home' ? smoothstep(0, 1.05, scroll) : 0
    const { orbFrom: from, orbTo: to } = layout
    ox = (from.x + (to.x - from.x) * e) * scale
    oy = (from.y + (to.y - from.y) * e - Math.sin(Math.PI * e) * cssHeight * 0.065) * scale
    or = (from.r + (to.r - from.r) * e) * scale
    phase = currentMode === 'home' ? e : clamp01(scroll)

    if (onPhaseChange && Math.abs(phase - lastReportedPhase) > 0.004) {
      lastReportedPhase = phase
      onPhaseChange(phase, currentMode)
    }

    const key = `${ox | 0},${oy | 0},${or | 0}`
    if (key === lastCssOrb) return
    lastCssOrb = key
    orbHost.style.setProperty('--orb-x', `${ox / scale}px`)
    orbHost.style.setProperty('--orb-y', `${oy / scale}px`)
    orbHost.style.setProperty('--orb-r', `${or / scale}px`)
    orbHost.style.setProperty('--orb-side', ox < width / 2 ? '1' : '-1')
  }

  const respawnEmber = (i, now, initial) => {
    const seed = (i * 2654435761 + Math.floor(now)) >>> 0
    const a = hash(seed ^ 0x9e37)
    const b = hash(seed ^ 0x85eb)
    const c = hash(seed ^ 0xc2b2)
    // Erupt near the golden diamond-ring arc in crescent mode, all around in totality
    const spread = phase > 0.55 ? Math.PI : 1.45
    emberAngle[i] = 0.68 + (a - 0.5) * 2 * spread
    emberSpeed[i] = 0.014 * (0.4 + b) * scale
    emberCurl[i] = (c - 0.42) * 0.00007
    emberLife[i] = initial ? c : 0
    emberRate[i] = 1 / (4400 + 8200 * c)
    emberDist[i] = initial ? emberLife[i] * (emberSpeed[i] / emberRate[i]) : 0
  }

  const buildParticles = () => {
    const area = Math.min(1.25, Math.max(0.45, (width * height) / 1_300_000))
    dustCount = Math.round((currentMode === 'home' ? 11500 : 4200) * area)
    dustTheta = new Float32Array(dustCount)
    dustFrac = new Float32Array(dustCount)
    dustSpeed = new Float32Array(dustCount)
    dustCosI = new Float32Array(dustCount)
    dustCosN = new Float32Array(dustCount)
    dustSinN = new Float32Array(dustCount)
    dustPhase = new Float32Array(dustCount)
    for (let i = 0; i < dustCount; i++) {
      const inclination = 1.18 + (hash(i * 5 + 2) - 0.5) * 0.72
      const node = -0.45 + (hash(i * 5 + 3) - 0.5) * 0.52
      dustFrac[i] = Math.pow(hash(i * 5 + 1), 2.3)
      dustTheta[i] = hash(i * 5 + 4) * TAU
      dustSpeed[i] = 0.00014 * (0.72 + 0.55 * hash(i * 5 + 5))
      dustCosI[i] = Math.cos(inclination)
      dustCosN[i] = Math.cos(node)
      dustSinN[i] = Math.sin(node)
      dustPhase[i] = hash(i * 11) * TAU
    }

    emberCount = Math.round((currentMode === 'home' ? 2400 : 1100) * area)
    emberAngle = new Float32Array(emberCount)
    emberDist = new Float32Array(emberCount)
    emberSpeed = new Float32Array(emberCount)
    emberCurl = new Float32Array(emberCount)
    emberLife = new Float32Array(emberCount)
    emberRate = new Float32Array(emberCount)
    for (let i = 0; i < emberCount; i++) respawnEmber(i, 0, true)

    const stars = []
    for (let i = 0; stars.length < 440 * area && i < 3600; i++) {
      const x = hash(i * 3 + 101) * width
      const y = hash(i * 3 + 102) * height
      if (duneDepth(x, y) < -4) stars.push(x, y)
    }
    starCount = stars.length / 2
    starX = new Float32Array(starCount)
    starY = new Float32Array(starCount)
    starPhase = new Float32Array(starCount)
    for (let i = 0; i < starCount; i++) {
      starX[i] = stars[i * 2]
      starY[i] = stars[i * 2 + 1]
      starPhase[i] = hash(i * 3 + 103) * TAU
    }
  }

  const buildBase = () => {
    base = new Uint8ClampedArray(width * height * 4)
    const tint = (index, color, amount) => {
      base[index] += (color[0] - base[index]) * amount
      base[index + 1] += (color[1] - base[index + 1]) * amount
      base[index + 2] += (color[2] - base[index + 2]) * amount
    }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4
        const depth = duneDepth(x + 0.5, y + 0.5)
        const isDune = depth > 0
        const color = isDune ? palette.dune : palette.bg
        const grain = (pixelHash(x, y, 0x77) - 0.5) * (palette.light ? 8 : 5.5)
        base[idx] = color[0] + grain
        base[idx + 1] = color[1] + grain
        base[idx + 2] = color[2] + grain
        base[idx + 3] = 255

        if (!isDune) {
          if (pixelHash(x, y, 0x5a) < 0.001) {
            tint(idx, palette.star, 0.24 + pixelHash(x, y, 0x5b) * 0.58)
          }
          continue
        }

        // Sunlit golden crest along the dune ridge
        if (depth < 1.65) {
          if (pixelHash(x, y, 0x1f) < 0.72) {
            tint(idx, palette.duneRidge, palette.light ? 0.34 : 0.36)
          }
          continue
        }

        // Wind-carved horizontal sand striations thinning with slope depth
        const fraction = depth / duneMaxDepth
        const along = duneAlong(x + 0.5, y + 0.5)
        const rippleRow = Math.floor(depth / (2.2 + fraction * 2.4))
        const dash = pixelHash(Math.floor(along / (7 + fraction * 16)), rippleRow, 0x9d)
        if (dash < 0.055 * (1 - fraction * 0.58)) {
          tint(idx, palette.duneRidge, palette.light ? 0.14 : 0.11)
        }
      }
    }
  }

  const buildSprites = () => {
    spriteRadius = layout.orbFrom.r * scale
    const pad = Math.min(spriteRadius * 0.95, 165)
    spriteSize = Math.ceil(2 * (spriteRadius + pad)) + 2
    const center = spriteSize / 2
    energyFrom = new Uint8Array(spriteSize * spriteSize)
    energyTo = new Uint8Array(spriteSize * spriteSize)

    for (const [target, state, context, energy] of [
      [layers.orbFrom, 'crescent', fromCtx, energyFrom],
      [layers.orbTo, 'totality', toCtx, energyTo],
    ]) {
      const pixels = new Uint8ClampedArray(spriteSize * spriteSize * 4)
      renderEclipse(pixels, spriteSize, center, center, spriteRadius, state, palette, energy)
      target.width = spriteSize
      target.height = spriteSize
      context.putImageData(new ImageData(pixels, spriteSize, spriteSize), 0, 0)
    }

    layers.orb.style.width = `${spriteSize / scale}px`
    layers.orb.style.height = `${spriteSize / scale}px`
    lastOrbLayer = ''

    // Build 90 staggered buckets over all active coronal/umbra pixels
    layers.orbSurface.width = spriteSize
    layers.orbSurface.height = spriteSize
    surfaceImage = new ImageData(spriteSize, spriteSize)
    const bucketOf = (texel) => (hash(texel ^ 0x85ebca6b) * SURFACE_BUCKETS) | 0
    const counts = new Int32Array(SURFACE_BUCKETS + 1)
    const totalTexels = spriteSize * spriteSize
    for (let t = 0; t < totalTexels; t++) {
      if (energyFrom[t] > 4 || energyTo[t] > 4) {
        counts[bucketOf(t) + 1]++
      }
    }
    for (let k = 0; k < SURFACE_BUCKETS; k++) counts[k + 1] += counts[k]
    surfaceBucketStart = counts.slice()
    surfaceTexels = new Int32Array(counts[SURFACE_BUCKETS])
    for (let t = 0; t < totalTexels; t++) {
      if (energyFrom[t] > 4 || energyTo[t] > 4) {
        surfaceTexels[counts[bucketOf(t)]++] = t
      }
    }
    surfacePaintedPhase = -1
  }

  // Re-roll one bucket of fixed pixels per 60fps tick (shimmering corona grain)
  const paintSurfaceBucket = (data, bucket, tick) => {
    const generation = Math.floor((tick + SURFACE_BUCKETS - bucket) / SURFACE_BUCKETS)
    const salt = Math.imul(generation, 0xc2b2ae35)
    const { coronaDust, coronaGold, coronaHot } = palette
    const end = surfaceBucketStart[bucket + 1]
    for (let k = surfaceBucketStart[bucket]; k < end; k++) {
      const texel = surfaceTexels[k]
      const e = (energyFrom[texel] + (energyTo[texel] - energyFrom[texel]) * phase) / 255
      const probability = 0.04 + 0.72 * Math.pow(e, 1.05)
      const roll = hash(Math.imul(texel, 0x9e3779b1) ^ salt)
      const idx = texel * 4
      if (roll >= probability) {
        data[idx + 3] = 0
        continue
      }
      const band = roll / probability
      const t = clamp01(e + (band < 0.3 ? 0.22 : band < 0.7 ? 0 : -0.22))
      const col =
        t > 0.62
          ? mixColor(coronaGold, coronaHot, (t - 0.62) / 0.38)
          : mixColor(coronaDust, coronaGold, t / 0.62)
      data[idx] = col[0]
      data[idx + 1] = col[1]
      data[idx + 2] = col[2]
      data[idx + 3] = Math.round((0.35 + 0.65 * t) * 255)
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
      getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim() ||
      'sans-serif'
    const font = (px) => `600 ${px}px ${family}`
    let size = layout.titleSize * scale
    try {
      await document.fonts.load(font(size), TITLE_TEXT)
    } catch {
      // Fallback safely
    }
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

    const { horizonStart: start, horizonEnd: end } = layout
    let textWidth = 0
    for (let attempt = 0; attempt < 10; attempt++) {
      textWidth = measure()
      const anchorX = (start.x + (end.x - start.x) * layout.titleAlong) * scale
      const anchorY = (start.y + (end.y - start.y) * layout.titleAlong) * scale
      titleCenterX = anchorX + nx * size * 1.28
      titleCenterY = anchorY + ny * size * 1.28
      let fits = true
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        const px = titleCenterX + (ux * (a * textWidth)) / 2 + nx * (b * size) * 0.56
        const py = titleCenterY + (uy * (a * textWidth)) / 2 + ny * (b * size) * 0.56
        if (px < 14 || py < 14 || px > width - 14 || py > height - 14 || duneDepth(px, py) < size * 0.34) {
          fits = false
        }
      }
      if (fits) break
      size *= 0.9
    }

    offCtx.fillStyle = '#fff'
    offCtx.textBaseline = 'alphabetic'
    offCtx.translate(titleCenterX, titleCenterY)
    offCtx.rotate(duneAngle)
    let cursor = -textWidth / 2
    for (const ch of TITLE_TEXT) {
      offCtx.fillText(ch, cursor, size * 0.35)
      cursor += offCtx.measureText(ch).width + size * 0.16
    }
    offCtx.setTransform(1, 0, 0, 1, 0, 0)

    const subtitleOffset = size * 0.78 + 16 * scale
    host.style.setProperty('--dune-angle', `${duneAngle}rad`)
    host.style.setProperty('--sub-x', `${(titleCenterX + nx * subtitleOffset) / scale}px`)
    host.style.setProperty('--sub-y', `${(titleCenterY + ny * subtitleOffset) / scale}px`)
    host.dataset.sceneReady = 'true'

    const reach = textWidth / 2 + size
    const x0 = Math.max(0, Math.floor(titleCenterX - reach))
    const x1 = Math.min(width, Math.ceil(titleCenterX + reach))
    const y0 = Math.max(0, Math.floor(titleCenterY - reach))
    const y1 = Math.min(height, Math.ceil(titleCenterY + reach))
    if (x1 <= x0 || y1 <= y0) return

    const pixels = offCtx.getImageData(x0, y0, x1 - x0, y1 - y0).data
    const homesX = []
    const homesY = []
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const alpha = pixels[((y - y0) * (x1 - x0) + (x - x0)) * 4 + 3]
        // Ordered 4x4 Bayer dithering keeps the title crisp & editorial
        if (alpha < 126 || BAYER_4[(x & 3) + ((y & 3) << 2)] >= 0.82) continue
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
      // Emerge from wind-blown sand on first paint
      const sink = (18 + hash(i * 13 + 9) * 135) * scale * entrance
      const drift = (hash(i * 13 + 10) - 0.5) * 115 * scale * entrance
      titleX[i] = titleHomeX[i] + nx * sink + ux * drift
      titleY[i] = titleHomeY[i] + ny * sink + uy * drift
    }
    if (frame === null) draw(performance.now(), 0)
  }

  const rebuild = () => {
    cssWidth = document.documentElement.clientWidth || window.innerWidth
    cssHeight = document.documentElement.clientHeight || window.innerHeight
    scale = Math.min(
      Math.max(1, window.devicePixelRatio || 1),
      Math.sqrt(MAX_BUFFER_PIXELS / Math.max(1, cssWidth * cssHeight))
    )
    width = Math.max(1, Math.round(cssWidth * scale))
    height = Math.max(1, Math.round(cssHeight * scale))
    layers.base.width = layers.particles.width = width
    layers.base.height = layers.particles.height = height
    image = ctx.createImageData(width, height)
    layout = sceneLayout(cssWidth, cssHeight, currentMode)

    duneX = layout.horizonStart.x * scale
    duneY = layout.horizonStart.y * scale
    const dx = (layout.horizonEnd.x - layout.horizonStart.x) * scale
    const dy = (layout.horizonEnd.y - layout.horizonStart.y) * scale
    const len = Math.hypot(dx, dy) || 1
    ux = dx / len
    uy = dy / len
    nx = -uy
    ny = ux
    duneAngle = Math.atan2(uy, ux)
    duneMaxDepth = Math.max(1, duneDepth(width, height), duneDepth(0, height), duneDepth(width, 0))

    scroll = scrollTarget = readScroll()
    lastCssOrb = ''
    lastReportedPhase = -1
    updateOrb()
    buildBase()
    baseCtx.putImageData(new ImageData(base, width, height), 0, 0)
    buildSprites()
    buildParticles()
    titleCount = 0
    if (currentMode === 'home') {
      void buildTitle()
    } else {
      titleCenterX = width * 0.91
      titleCenterY = height * 0.94
    }
    draw(performance.now(), 0)
  }

  // Golden sand glint cast from the eclipse down the diagonal dune slope
  const drawDuneGlint = (data, time, dim) => {
    let vx = titleCenterX - ox
    let vy = titleCenterY - oy
    const axisLen = Math.hypot(vx, vy) || 1
    vx /= axisLen
    vy /= axisLen
    const rate = vx * nx + vy * ny
    if (rate <= 0.05) return

    const orbDepth = duneDepth(ox, oy)
    const color = palette.light ? palette.coronaHot : palette.duneRidge
    const maxSpread = Math.min(or * 0.95, 165 * scale)

    for (let depth = 2; depth < duneMaxDepth; depth += 1.2) {
      const s = (depth - orbDepth) / rate
      const cx = ox + vx * s
      const cy = oy + vy * s
      if (cx < -maxSpread || cy < -maxSpread || cx > width + maxSpread || cy > height + maxSpread) {
        break
      }
      const progress = depth / duneMaxDepth
      const spread = Math.min(maxSpread, 10 * scale + depth * 0.36)
      const centerAlong = duneAlong(cx, cy)
      const windDrift =
        (Math.sin(depth * 0.31 + time * 0.0014) * 7 + Math.sin(depth * 0.09 - time * 0.0009) * 11) *
        scale
      const row = Math.imul(depth | 0, 7919)
      const baseX = duneX + nx * depth
      const baseY = duneY + ny * depth

      for (let w = -spread; w < spread; w += 1.2) {
        const falloff = 1 - Math.abs(w) / spread
        const prob = falloff * falloff * 0.34 * (1 - progress * 0.52)
        if (hash(Math.floor((w + windDrift) / (3.2 + progress * 6.5) / scale) ^ row) >= prob) {
          continue
        }
        const along = centerAlong + w
        const px = baseX + ux * along + nx * ridgeCurve(along)
        const py = baseY + uy * along + ny * ridgeCurve(along)
        plot(data, width, height, px, py, color, (0.12 + 0.24 * falloff) * dim)
      }
    }
  }

  // Elliptical sand wind-waves radiating from pointer movement on the dune plane
  const drawSandWaves = (data, activeCount, dim) => {
    for (let r = 0; r < activeCount; r++) {
      const front = activeFront[r]
      const fade = activeAmp[r] / (6 * scale)
      for (let ring = 0; ring < 2; ring++) {
        const radius = ring === 0 ? front : front * 0.62
        const strength = ring === 0 ? 0.34 : 0.14
        const count = Math.min(320, Math.floor((TAU * radius) / (2.3 * scale)))
        for (let k = 0; k < count; k++) {
          if (hash(k * 31 + r * 977 + (radius | 0)) > 0.68) continue
          const angle = ((k + 0.5) / count) * TAU
          const along = Math.cos(angle) * radius
          const normal = Math.sin(angle) * radius * WAVE_SQUASH
          const x = activeX[r] + ux * along + nx * normal
          const y = activeY[r] + uy * along + ny * normal
          if (duneDepth(x, y) <= 1.5) continue
          plot(data, width, height, x, y, palette.duneRidge, strength * fade * dim)
        }
      }
    }
  }

  const draw = (time, dt) => {
    if (!image) return
    const data = image.data

    scroll += (scrollTarget - scroll) * (dt > 0 ? Math.min(1, dt * 0.008) : 1)
    excited += (excitedTarget - excited) * (dt > 0 ? Math.min(1, dt * 0.0045) : 1)
    updateOrb()

    const dim = currentMode === 'home' ? 1 - 0.68 * smoothstep(0.68, 1.38, scroll) : 0.76
    const dissolve = smoothstep(0.04, 0.78, scroll)
    const pointerReach = POINTER_RADIUS * scale
    const pointerActive = dt > 0 && pointerX > -1e4
    const speedBoost = 1

    // Collect live wind waves
    let activeCount = 0
    for (let r = 0; r < WAVE_SLOTS; r++) {
      const age = time - waveBirth[r]
      if (age < 0 || age > WAVE_LIFE) continue
      activeX[activeCount] = waveX[r]
      activeY[activeCount] = waveY[r]
      activeFront[activeCount] = (4 + age * 0.115) * scale
      activeAmp[activeCount] = 6 * scale * Math.exp(-age / 980)
      activeCount++
    }

    // GPU-composited eclipse sprite transform & cross-fade
    const orbAlpha = 0.42 + 0.58 * dim
    const ratio = or / spriteRadius
    const orbKey = `${ox.toFixed(1)},${oy.toFixed(1)},${ratio.toFixed(4)},${phase.toFixed(3)},${orbAlpha.toFixed(3)}`
    if (orbKey !== lastOrbLayer) {
      lastOrbLayer = orbKey
      const half = (spriteSize * ratio) / 2
      const fromOpacity = 1 - smoothstep(0.35, 1, phase)
      const toOpacity = smoothstep(0, 0.75, phase)
      layers.orb.style.transform = `translate(${(ox - half) / scale}px, ${(oy - half) / scale}px) scale(${ratio})`
      layers.orb.style.opacity = orbAlpha.toFixed(3)
      layers.orbFrom.style.opacity = fromOpacity.toFixed(3)
      layers.orbTo.style.opacity = toOpacity.toFixed(3)
    }

    updateSurface(time, dt > 0)
    data.fill(0)

    drawDuneGlint(data, time, dim)
    drawSandWaves(data, activeCount, dim)

    // Sky stars pulsing gently
    for (let i = 0; i < starCount; i++) {
      const dx = starX[i] - ox
      const dy = starY[i] - oy
      if (dx * dx + dy * dy < or * or * 1.35) continue
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.001 + starPhase[i] * 7)
      plot(data, width, height, starX[i], starY[i], palette.star, pulse * pulse * pulse * 0.85)
    }

    // Orbital solar-wind coronal dust
    const spread = Math.min(2.15, (290 * scale) / Math.max(1, or))
    const linearCap = Math.min(1, (165 * scale) / Math.max(1, or))
    const dCos = Math.cos(0.68)
    const dSin = Math.sin(0.68)
    for (let i = 0; i < dustCount; i++) {
      if (dt > 0) dustTheta[i] += dustSpeed[i] * dt * speedBoost * linearCap
      const rad = 1.03 + dustFrac[i] * spread
      const c = Math.cos(dustTheta[i])
      const s = Math.sin(dustTheta[i])
      const x0 = rad * c
      const y0 = rad * s * dustCosI[i]
      const x = x0 * dustCosN[i] - y0 * dustSinN[i]
      const y = x0 * dustSinN[i] + y0 * dustCosN[i]
      if (x * x + y * y < 1.0) continue

      let px = ox + x * or
      let py = oy + y * or
      if (px < -2 || py < -2 || px > width + 2 || py > height + 2 || duneDepth(px, py) > 0) {
        continue
      }

      const fade = Math.pow(clamp01(1 - dustFrac[i]), 1.65)
      const dir = clamp01(((x * dCos + y * dSin) / rad) * 0.65 + 0.5 + phase * 0.35)
      const alpha = fade * (0.28 + 0.72 * dir) * (0.68 + 0.32 * Math.sin(time * 0.0021 + dustPhase[i])) * dim

      if (pointerActive) {
        const pdx = px - pointerX
        const pdy = py - pointerY
        const pdist = Math.hypot(pdx, pdy)
        if (pdist < pointerReach && pdist > 0.01) {
          const push = (1 - pdist / pointerReach) * 15 * scale
          px += (pdx / pdist) * push
          py += (pdy / pdist) * push
        }
      }
      const col = dustFrac[i] < 0.24 ? palette.coronaGold : palette.ink
      plot(data, width, height, px, py, col, alpha * (0.42 + excited * 0.24))
    }

    // Coronal prominence embers drifting off the sunlit rim
    for (let i = 0; i < emberCount; i++) {
      if (dt > 0) {
        emberDist[i] += emberSpeed[i] * dt * speedBoost
        emberAngle[i] += emberCurl[i] * dt
        emberLife[i] += emberRate[i] * dt
        if (emberLife[i] >= 1) respawnEmber(i, time, false)
      }
      const r = or * 1.02 + emberDist[i]
      const px = ox + Math.cos(emberAngle[i]) * r
      const py = oy + Math.sin(emberAngle[i]) * r
      if (duneDepth(px, py) > 0) continue
      const col = emberLife[i] < 0.45 ? palette.coronaHot : palette.coronaGold
      plot(data, width, height, px, py, col, Math.sin(emberLife[i] * Math.PI) * 0.48 * dim)
    }

    // Bayer-dithered title grains resting in the diagonal dune plane
    const step = dt / 16.67
    const stiffness = 0.042 * step
    const damping = Math.pow(0.85, step)
    const waveWidth = 24 * scale
    for (let i = 0; i < titleCount; i++) {
      const seed = titleSeed[i]
      const q = smoothstep(seed * 0.54, seed * 0.54 + 0.46, dissolve)
      // On scroll, grains blow sideways with the desert wind & sink into the dunes
      const sink = q * (26 + seed * 145) * scale
      const windBlow = q * (45 + titleSeed2[i] * 140) * scale
      const tx = titleHomeX[i] + nx * sink + ux * windBlow
      const ty = titleHomeY[i] + ny * sink + uy * windBlow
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

      const depth = duneDepth(x, y)
      const shimmerWave =
        (Math.sin(depth * 0.21 + time * 0.002) * 0.8 +
          Math.sin(duneAlong(x, y) * 0.045 - time * 0.0012) * 0.45) *
        scale
      let oxOff = ux * shimmerWave
      let oyOff = uy * shimmerWave
      let crest = 0

      for (let r = 0; r < activeCount; r++) {
        const wdx = x - activeX[r]
        const wdy = y - activeY[r]
        const along = wdx * ux + wdy * uy
        const normal = (wdx * nx + wdy * ny) / WAVE_SQUASH
        const delta = Math.hypot(along, normal) - activeFront[r]
        if (delta <= -waveWidth || delta >= waveWidth) continue
        const env = 1 - Math.abs(delta) / waveWidth
        const push = Math.sin((delta / waveWidth) * Math.PI) * env * activeAmp[r]
        const dist = Math.hypot(wdx, wdy) || 1
        oxOff += (wdx / dist) * push
        oyOff += (wdy / dist) * push
        crest += env * (activeAmp[r] / (6 * scale))
      }

      const shimmer = 0.84 + 0.16 * Math.sin(time * 0.0018 + seed * 20)
      const alpha = 0.9 * shimmer * (1 - 0.88 * q) * dim * (1 + Math.min(1, crest) * 0.5)
      const grainColor = crest > 0.28 ? palette.coronaGold : palette.ink
      plot(data, width, height, x + oxOff, y + oyOff, grainColor, alpha)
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
      // Ignore mobile address-bar jitter
      const nextW = document.documentElement.clientWidth || window.innerWidth
      const nextH = document.documentElement.clientHeight || window.innerHeight
      if (nextW !== cssWidth || Math.abs(nextH - cssHeight) > 120) {
        rebuild()
      }
    }, 120)
  }

  const onPointerMove = (event) => {
    pointerX = event.clientX * scale
    pointerY = event.clientY * scale
    if (frame === null || duneDepth(pointerX, pointerY) <= 2 * scale) return
    const now = performance.now()
    const moved = Math.hypot(pointerX - lastWaveX, pointerY - lastWaveY)
    if (now - lastWaveTime < 72 || (moved < 18 * scale && now - lastWaveTime < 440)) return
    waveX[waveNext] = pointerX
    waveY[waveNext] = pointerY
    waveBirth[waveNext] = now
    waveNext = (waveNext + 1) % WAVE_SLOTS
    lastWaveX = pointerX
    lastWaveY = pointerY
    lastWaveTime = now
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
  document.documentElement.addEventListener('pointerleave', onPointerLeave)
  document.addEventListener('visibilitychange', sync)
  reducedMotion.addEventListener('change', sync)

  return {
    setExcited(value) {
      excitedTarget = value ? 1 : 0
    },
    setMode(nextMode) {
      if (nextMode === currentMode) return
      currentMode = nextMode
      rebuild()
    },
    setTheme(nextTheme) {
      if (nextTheme === currentTheme) return
      currentTheme = nextTheme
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
      document.documentElement.removeEventListener('pointerleave', onPointerLeave)
      document.removeEventListener('visibilitychange', sync)
      reducedMotion.removeEventListener('change', sync)
    },
  }
}

// ============================================================================
// PLUTO / 冥王星 — Fine-Grain 2px Pixel-Art New Horizons Engine
//   - Tombaugh Regio (Heart-shaped bright nitrogen-ice basin, Sputnik Planitia)
//   - Cthulhu Macula (Deep rusty-brown tholin equatorial dark terrain)
//   - Sapphire-blue thin nitrogen atmosphere haze rim around the limb
//   - State A (Daylight Portrait) -> State B (Backlit Blue-Ring Departure Shot!)
//   - Live orbiting Charon companion moon + Kuiper Belt ice dust
// ============================================================================

const PALETTES = {
  dark: {
    light: false,
    bg: [5, 7, 12],
    nightSide: [10, 13, 22],
    tholinDark: [68, 30, 24],
    tholinRust: [128, 58, 40],
    ochreMid: [188, 126, 86],
    creamTan: [224, 190, 154],
    nitrogenIce: [244, 240, 232],
    iceTint: [204, 220, 236],
    hazeBright: [122, 198, 255],
    hazeDeep: [44, 104, 188],
    charonBody: [158, 152, 148],
    charonPole: [124, 62, 46],
    star: [208, 220, 242],
    ink: [242, 238, 230],
  },
  light: {
    light: true,
    bg: [239, 242, 245],
    nightSide: [32, 40, 56],
    tholinDark: [96, 40, 32],
    tholinRust: [148, 72, 48],
    ochreMid: [192, 136, 94],
    creamTan: [222, 196, 166],
    nitrogenIce: [248, 246, 240],
    iceTint: [186, 206, 228],
    hazeBright: [42, 114, 188],
    hazeDeep: [96, 156, 214],
    charonBody: [112, 114, 122],
    charonPole: [132, 62, 46],
    star: [88, 102, 124],
    ink: [24, 32, 44],
  },
}

const PIXEL_SIZE_DESKTOP = 2
const PIXEL_SIZE_MOBILE = 1.75
const MAX_TITLE_PARTICLES = 15_000
const POINTER_RADIUS = 38
const TAU = Math.PI * 2
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

const SURFACE_BUCKETS = 90
const SURFACE_TICK_MS = 1000 / 60
const SURFACE_PHASE_STEP = 0.025
const WAVE_SLOTS = 8
const WAVE_LIFE = 2000
const TITLE_TEXT = 'PLUTO'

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
    valueNoise(x, y, seed) * 0.56 +
    valueNoise(x * 2.06, y * 2.06, seed + 17) * 0.29 +
    valueNoise(x * 4.18, y * 4.18, seed + 37) * 0.15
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
// Procedural New Horizons Pluto Pixel Renderer
//   variant = 'daylight': Full sunlit face showing Tombaugh Heart + Cthulhu Rust + Blue Haze
//   variant = 'backlit':  Iconic departure eclipse — dark disc rimmed by glowing blue N2 haze!
// ============================================================================
function renderPluto(target, size, cx, cy, radius, variant, palette, energyOut, zoneOut) {
  const isBacklit = variant === 'backlit'
  const light = isBacklit ? normalize(-0.12, -0.08, -0.96) : normalize(0.36, -0.22, 0.9)
  const [lx, ly, lz] = light

  for (let y = 0; y < size; y++) {
    const dy = (y + 0.5 - cy) / radius
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - cx) / radius
      const d2 = dx * dx + dy * dy
      const dist = Math.sqrt(d2)
      if (dist > 1.38) continue

      const bayer = BAYER_4[(x & 3) + ((y & 3) << 2)]
      const idx = (y * size + x) * 4
      const texel = y * size + x

      // --- Exterior Electric-Blue Nitrogen Atmosphere Haze Ring ---
      if (d2 > 1.0) {
        const outPx = (dist - 1.0) * radius
        const limbStrength = isBacklit ? 1.18 : 0.68
        const innerRing = Math.exp(-outPx / (isBacklit ? 3.2 : 1.9)) * limbStrength
        const outerHaze = Math.exp(-outPx / (isBacklit ? 11.5 : 6.5)) * (isBacklit ? 0.45 : 0.18)
        const haze = clamp01(innerRing + outerHaze)
        if (haze > bayer * 0.62 + 0.04) {
          const col = ditherPick(palette.hazeDeep, palette.hazeBright, smoothstep(0.18, 0.85, haze), bayer)
          writePixel(target, idx, col, clamp01(0.35 + haze * 0.65))
          energyOut[texel] = Math.round(haze * 225)
          zoneOut[texel] = 3 // sapphire haze zone
        }
        continue
      }

      // --- Inside Pluto's Sphere ---
      const nz = Math.sqrt(Math.max(0, 1 - d2))
      const lambert = dx * lx + dy * ly + nz * lz
      const edgeLimb = 1 - nz // 0 at center, 1 at limb

      // 1. Tombaugh Regio (Iconic Heart-Shaped Bright Nitrogen Ice Basin, slightly lower-right!)
      // Map tilted heart coordinates on front hemisphere
      const hx = (dx - 0.16) * 2.45 + (dy - 0.08) * 0.35
      const hy = -(dy - 0.04) * 2.55 + (dx - 0.16) * 0.32
      const warp = (fbm(dx * 5.2 + 3.1, dy * 5.2 + 7.4, 0x31a) - 0.5) * 0.24
      // Classic implicit heart equation: (x^2 + y^2 - 1)^3 - x^2 * y^3 <= 0
      const a = hx * hx + hy * hy - 0.62
      const heartField = a * a * a - hx * hx * hy * hy * hy * 1.15 + warp * 0.18
      const inHeart = heartField < 0

      // 2. Cthulhu Macula (Dark Rusty-Red Tholin Whale Band sweeping lower-left equator!)
      const bandNoise = fbm(dx * 3.4 + 8.2, dy * 3.4 + 1.9, 0x71b)
      const whaleShape =
        Math.exp(-Math.pow((dy - 0.24 - (bandNoise - 0.5) * 0.28) / 0.27, 2)) *
        smoothstep(0.32, -0.38, dx + (bandNoise - 0.5) * 0.3)
      const inCthulhu = !inHeart && whaleShape > 0.36

      // 3. Fine surface geology noise (nitrogen convection cells + craters)
      const geo = fbm(dx * 7.5 + 4.4, dy * 7.5 + 9.1, 0x91c)
      const micro = valueNoise(dx * 20, dy * 20, 0xb2d)

      // Backlit departure shot: dark silhouette with strong blue scattering on the limb
      if (isBacklit) {
        const rimGlow = Math.pow(edgeLimb, 3.6) * (0.75 + 0.25 * geo)
        if (rimGlow > bayer * 0.45 + 0.12) {
          const col = ditherPick(palette.hazeDeep, palette.hazeBright, rimGlow, bayer)
          writePixel(target, idx, col, 1)
          energyOut[texel] = Math.round(rimGlow * 230)
          zoneOut[texel] = 3
        } else {
          // Subtle ghost trace of Tombaugh heart in earthshine/starlight
          const ghost = inHeart ? 0.16 : 0.04
          const col = ditherPick(palette.nightSide, palette.hazeDeep, ghost * (0.6 + 0.4 * geo), bayer)
          writePixel(target, idx, col, 1)
          energyOut[texel] = inHeart ? 42 : 16
          zoneOut[texel] = 3
        }
        continue
      }

      // Daylight New Horizons Portrait Shading
      const shade = clamp01(lambert > 0 ? Math.pow(lambert, 0.72) : 0)
      if (shade < 0.06) {
        // Dark terminator nightside + faint blue limb scatter
        const limbBlue = Math.pow(edgeLimb, 4.5) * 0.55
        const col = ditherPick(palette.nightSide, palette.hazeDeep, limbBlue, bayer)
        writePixel(target, idx, col, 1)
        energyOut[texel] = Math.round(limbBlue * 120)
        zoneOut[texel] = 3
        continue
      }

      // Thin blue atmospheric scattering right along the sunlit limb
      if (edgeLimb > 0.88 && edgeLimb * shade > bayer * 0.65 + 0.22) {
        writePixel(target, idx, palette.hazeBright, 1)
        energyOut[texel] = 210
        zoneOut[texel] = 3
        continue
      }

      let col
      let zone = 2
      if (inHeart) {
        // Sputnik Planitia (left lobe: brighter smooth ice) vs eastern rough lobe (creamy tan)
        const lobeBright = clamp01(shade * (hx < 0.05 ? 1.12 : 0.92) + (micro - 0.5) * 0.18)
        if (lobeBright > 0.72) {
          col = ditherPick(palette.iceTint, palette.nitrogenIce, (lobeBright - 0.72) / 0.28, bayer)
        } else {
          col = ditherPick(palette.creamTan, palette.nitrogenIce, lobeBright / 0.72, bayer)
        }
        zone = 1 // nitrogen ice heart
      } else if (inCthulhu) {
        const rustT = clamp01(shade * (0.72 + 0.45 * geo) - (whaleShape - 0.36) * 0.45)
        if (rustT < 0.45) {
          col = ditherPick(palette.nightSide, palette.tholinDark, rustT / 0.45, bayer)
        } else {
          col = ditherPick(palette.tholinDark, palette.tholinRust, (rustT - 0.45) / 0.55, bayer)
        }
        zone = 2 // rust tholin
      } else {
        // Warm northern & polar ochre-cream plains
        const t = clamp01(shade * (0.78 + 0.38 * geo) + (micro - 0.5) * 0.14)
        if (t > 0.72) {
          col = ditherPick(palette.ochreMid, palette.creamTan, (t - 0.72) / 0.28, bayer)
        } else if (t > 0.38) {
          col = ditherPick(palette.tholinRust, palette.ochreMid, (t - 0.38) / 0.34, bayer)
        } else {
          col = ditherPick(palette.tholinDark, palette.tholinRust, t / 0.38, bayer)
        }
        zone = 2
      }

      writePixel(target, idx, col, 1)
      energyOut[texel] = Math.round(clamp01(0.28 + shade * 0.72) * 235)
      zoneOut[texel] = zone
    }
  }
}

function sceneLayout(cssWidth, cssHeight, mode) {
  const minSide = Math.min(cssWidth, cssHeight)
  if (mode === 'page') {
    const mobile = cssWidth < 640
    const orb = mobile ? { x: 48, y: 46, r: 22 } : { x: 68, y: 62, r: 30 }
    return { orbFrom: orb, orbTo: orb, titleCenter: { x: 0, y: 0 }, titleSize: 0 }
  }
  if (cssWidth < 640) {
    return {
      orbFrom: { x: cssWidth * 0.5, y: cssHeight * 0.36, r: cssWidth * 0.28 },
      orbTo: { x: cssWidth * 0.78, y: cssHeight * 0.16, r: cssWidth * 0.13 },
      titleCenter: { x: cssWidth * 0.5, y: cssHeight * 0.75 },
      titleSize: cssWidth * 0.11,
    }
  }
  return {
    orbFrom: {
      x: cssWidth * 0.34,
      y: cssHeight * 0.43,
      r: Math.min(220, Math.max(145, minSide * 0.265)),
    },
    orbTo: {
      x: cssWidth * 0.82,
      y: cssHeight * 0.19,
      r: Math.min(92, Math.max(58, minSide * 0.095)),
    },
    titleCenter: { x: cssWidth * 0.75, y: cssHeight * 0.75 },
    titleSize: Math.min(68, Math.max(38, Math.min(cssWidth * 0.052, cssHeight * 0.076))),
  }
}

export function createPlutoScene({ layers, host, orbHost, theme = 'dark', mode = 'home', onPhaseChange }) {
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
  let zoneMap = new Uint8Array(0)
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

  // Kuiper Belt ice dust particles
  let dustCount = 0
  let dustTheta = new Float32Array(0)
  let dustFrac = new Float32Array(0)
  let dustSpeed = new Float32Array(0)
  let dustPhase = new Float32Array(0)

  let starCount = 0
  let starX = new Float32Array(0)
  let starY = new Float32Array(0)
  let starPhase = new Float32Array(0)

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
    orbHost.style.setProperty('--orb-r', `${or * pixelSize}px`)
    orbHost.style.setProperty('--orb-side', ox < width / 2 ? '1' : '-1')
  }

  const buildParticles = () => {
    const area = Math.min(1.2, Math.max(0.5, (cssWidth * cssHeight) / 1_100_000))
    dustCount = Math.round((currentMode === 'home' ? 1800 : 620) * area)
    dustTheta = new Float32Array(dustCount)
    dustFrac = new Float32Array(dustCount)
    dustSpeed = new Float32Array(dustCount)
    dustPhase = new Float32Array(dustCount)
    for (let i = 0; i < dustCount; i++) {
      dustTheta[i] = hash(i * 5 + 1) * TAU
      dustFrac[i] = Math.pow(hash(i * 5 + 2), 1.9)
      dustSpeed[i] = 0.00006 * (0.7 + 0.6 * hash(i * 5 + 3))
      dustPhase[i] = hash(i * 11) * TAU
    }

    starCount = Math.round(310 * area)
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

        if (pixelHash(x, y, 0x5a) < 0.002) {
          const s = 0.22 + pixelHash(x, y, 0x5b) * 0.68
          base[idx] += (star[0] - base[idx]) * s
          base[idx + 1] += (star[1] - base[idx + 1]) * s
          base[idx + 2] += (star[2] - base[idx + 2]) * s
        }
      }
    }
  }

  const buildSprites = () => {
    spriteRadius = layout.orbFrom.r / pixelSize
    const pad = Math.ceil(spriteRadius * 0.42)
    spriteSize = Math.ceil(2 * (spriteRadius + pad)) + 2
    const center = spriteSize / 2
    energyFrom = new Uint8Array(spriteSize * spriteSize)
    energyTo = new Uint8Array(spriteSize * spriteSize)
    zoneMap = new Uint8Array(spriteSize * spriteSize)

    for (const [target, variant, context, energy] of [
      [layers.orbFrom, 'daylight', fromCtx, energyFrom],
      [layers.orbTo, 'backlit', toCtx, energyTo],
    ]) {
      const pixels = new Uint8ClampedArray(spriteSize * spriteSize * 4)
      renderPluto(pixels, spriteSize, center, center, spriteRadius, variant, palette, energy, zoneMap)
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
      if (energyFrom[t] > 14 || energyTo[t] > 14) counts[bucketOf(t) + 1]++
    }
    for (let k = 0; k < SURFACE_BUCKETS; k++) counts[k + 1] += counts[k]
    surfaceBucketStart = counts.slice()
    surfaceTexels = new Int32Array(counts[SURFACE_BUCKETS])
    for (let t = 0; t < total; t++) {
      if (energyFrom[t] > 14 || energyTo[t] > 14) surfaceTexels[counts[bucketOf(t)]++] = t
    }
    surfacePaintedPhase = -1
  }

  // 90-bucket frost & nitrogen-haze in-place shimmer
  const paintSurfaceBucket = (data, bucket, tick) => {
    const generation = Math.floor((tick + SURFACE_BUCKETS - bucket) / SURFACE_BUCKETS)
    const salt = Math.imul(generation, 0xc2b2ae35)
    const end = surfaceBucketStart[bucket + 1]
    for (let k = surfaceBucketStart[bucket]; k < end; k++) {
      const texel = surfaceTexels[k]
      const e = (energyFrom[texel] + (energyTo[texel] - energyFrom[texel]) * phase) / 255
      const prob = 0.03 + 0.44 * Math.pow(e, 1.15)
      const roll = hash(Math.imul(texel, 0x9e3779b1) ^ salt)
      const idx = texel * 4
      if (roll >= prob) {
        data[idx + 3] = 0
        continue
      }
      const zone = zoneMap[texel]
      const band = roll / prob
      let col
      if (zone === 3) {
        col = band < 0.55 ? palette.hazeBright : palette.hazeDeep
      } else if (zone === 1) {
        col = band < 0.5 ? palette.nitrogenIce : palette.iceTint
      } else {
        col = band < 0.5 ? palette.creamTan : palette.ochreMid
      }
      data[idx] = col[0]
      data[idx + 1] = col[1]
      data[idx + 2] = col[2]
      data[idx + 3] = Math.round((0.28 + 0.58 * e) * 255)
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

  // Draw crisp miniature Charon (Pluto's companion moon with rusty Mordor Macula pole!)
  const drawCharon = (data, time, dim) => {
    if (currentMode !== 'home' && or < 18) return
    const orbitAngle = -0.68 + time * 0.000045 * (1 + excited * 2.2)
    const cx = ox + Math.cos(orbitAngle) * or * 1.92
    const cy = oy + Math.sin(orbitAngle) * or * 1.12
    const cr = Math.max(5, Math.round(or * 0.17))
    if (cx < -cr || cy < -cr || cx > width + cr || cy > height + cr) return

    for (let dy = -cr; dy <= cr; dy++) {
      for (let dx = -cr; dx <= cr; dx++) {
        const nx = dx / cr
        const ny = dy / cr
        const d2 = nx * nx + ny * ny
        if (d2 > 1) continue
        const nz = Math.sqrt(1 - d2)
        const lambert = nx * 0.36 - ny * 0.22 + nz * 0.9
        const bayer = BAYER_4[((cx + dx) & 3) + (((cy + dy) & 3) << 2)]
        const isMordorPole = ny < -0.32
        const col =
          lambert < 0.08
            ? palette.nightSide
            : isMordorPole
              ? ditherPick(palette.tholinDark, palette.charonPole, lambert, bayer)
              : ditherPick(palette.nightSide, palette.charonBody, lambert, bayer)
        plot(data, width, height, cx + dx, cy + dy, col, dim)
      }
    }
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
      for (const ch of TITLE_TEXT) total += offCtx.measureText(ch).width + size * 0.18
      return total - size * 0.18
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
      cursor += offCtx.measureText(ch).width + size * 0.18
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
      const ang = hash(i * 13 + 9) * TAU
      const dist = (14 + hash(i * 13 + 10) * 58) * entrance
      titleX[i] = titleHomeX[i] + Math.cos(ang) * dist
      titleY[i] = titleHomeY[i] + Math.sin(ang) * dist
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
    const speedBoost = 1 + excited * 2.5

    let activeCount = 0
    for (let r = 0; r < WAVE_SLOTS; r++) {
      const age = time - waveBirth[r]
      if (age < 0 || age > WAVE_LIFE) continue
      activeX[activeCount] = waveX[r]
      activeY[activeCount] = waveY[r]
      activeFront[activeCount] = 3 + age * 0.062
      activeAmp[activeCount] = 5 * Math.exp(-age / 820)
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

    // Click nitrogen shockwaves
    for (let r = 0; r < activeCount; r++) {
      const front = activeFront[r]
      const fade = activeAmp[r] / 5
      const count = Math.min(180, Math.floor((TAU * front) / 2.2))
      for (let k = 0; k < count; k++) {
        if (hash(k * 29 + r * 977 + (front | 0)) > 0.6) continue
        const ang = ((k + 0.5) / count) * TAU
        plot(data, width, height, activeX[r] + Math.cos(ang) * front, activeY[r] + Math.sin(ang) * front, palette.hazeBright, 0.62 * fade * dim)
      }
    }

    // Distant Kuiper starfield
    for (let i = 0; i < starCount; i++) {
      const dx = starX[i] - ox
      const dy = starY[i] - oy
      if (dx * dx + dy * dy < or * or * 1.15) continue
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.0012 + starPhase[i] * 6)
      if (pulse < 0.52) continue
      plot(data, width, height, starX[i], starY[i], palette.star, Math.pow(pulse, 3) * 0.84)
    }

    // Charon companion moon
    drawCharon(data, time, dim)

    // Kuiper Belt icy dust halo
    for (let i = 0; i < dustCount; i++) {
      if (dt > 0) dustTheta[i] += dustSpeed[i] * dt * speedBoost
      const r = or * (1.1 + dustFrac[i] * 1.65)
      let px = ox + Math.cos(dustTheta[i]) * r
      let py = oy + Math.sin(dustTheta[i]) * r * 0.66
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
      const col = dustFrac[i] < 0.25 ? palette.hazeBright : palette.iceTint
      const alpha = (1 - dustFrac[i] * 0.72) * (0.48 + excited * 0.45) * dim
      plot(data, width, height, px, py, col, alpha)
    }

    // Bayer Title
    const step = dt / 16.67
    const stiffness = 0.045 * step
    const damping = Math.pow(0.84, step)
    const waveWidth = 14
    for (let i = 0; i < titleCount; i++) {
      const seed = titleSeed[i]
      const q = smoothstep(seed * 0.52, seed * 0.52 + 0.48, dissolve)
      const tx = titleHomeX[i] + (titleSeed2[i] - 0.5) * q * 95
      const ty = titleHomeY[i] - q * (22 + seed * 80)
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
      const col = crest > 0.25 ? palette.hazeBright : palette.ink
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

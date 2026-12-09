// ============================================================================
// LYRA / M57 Ring Nebula — Fine-Grain 2px Pixel-Art Three-Layer Engine
// Inspired by JWST NIRCam/MIRI imagery + blog44 three-layer architecture:
//   - Logical grid: 2x2 CSS px crisp fine pixels (image-rendering: pixelated)
//   - Layer 1 (base): Deep space void, fine starfield, JWST 6-point spike stars
//   - Layer 2 (orb): Dual GPU-transformed M57 sprites + 90-bucket ionized shimmer
//   - Layer 3 (particles): Per-frame ImageData for orbital nebula dust, radial
//                          ion wisps, pointer/click shockwaves, and title pixels
// ============================================================================

const PALETTES = {
  dark: {
    light: false,
    bg: [5, 6, 10],
    void: [5, 6, 10],
    deepCobalt: [20, 74, 156],
    cerulean: [34, 138, 178],
    turquoise: [78, 206, 180],
    oliveGold: [176, 152, 82],
    goldKnot: [232, 166, 76],
    peachCream: [248, 214, 170],
    shellWhite: [252, 248, 242],
    coral: [232, 88, 78],
    crimson: [168, 40, 54],
    haloRust: [82, 28, 38],
    haloIndigo: [44, 54, 104],
    starCool: [198, 224, 255],
    starWarm: [248, 214, 148],
    ink: [242, 239, 232],
    cyan: [92, 214, 194],
  },
  light: {
    light: true,
    bg: [243, 241, 233],
    void: [243, 241, 233],
    deepCobalt: [34, 92, 138],
    cerulean: [44, 136, 152],
    turquoise: [94, 168, 152],
    oliveGold: [158, 126, 66],
    goldKnot: [194, 114, 46],
    peachCream: [166, 74, 54],
    shellWhite: [30, 38, 52],
    coral: [184, 58, 54],
    crimson: [138, 42, 48],
    haloRust: [186, 152, 132],
    haloIndigo: [148, 162, 188],
    starCool: [34, 72, 122],
    starWarm: [164, 104, 42],
    ink: [26, 32, 42],
    cyan: [24, 107, 122],
  },
}

// Fine-grain pixel art grid: 2 CSS px per pixel grain on desktop
const PIXEL_SIZE_DESKTOP = 2
const PIXEL_SIZE_MOBILE = 1.75
const MAX_TITLE_PARTICLES = 18_000
const POINTER_RADIUS = 38 // in logical 2px cells (~76 CSS px)
const TAU = Math.PI * 2
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

// M57 Ring Nebula natural orientation (matches JWST photo)
const NEBULA_TILT = -0.27
const COS_T = Math.cos(NEBULA_TILT)
const SIN_T = Math.sin(NEBULA_TILT)
const NEBULA_ASPECT = 0.78

// 90 staggered buckets: 1 bucket re-rolls per 60fps tick (~1.5s full refresh)
const SURFACE_BUCKETS = 90
const SURFACE_TICK_MS = 1000 / 60
const SURFACE_PHASE_STEP = 0.025

const WAVE_SLOTS = 10
const WAVE_LIFE = 2200
const TITLE_TEXT = 'LYRA M57'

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
    valueNoise(x, y, seed) * 0.54 +
    valueNoise(x * 2.05, y * 2.05, seed + 17) * 0.3 +
    valueNoise(x * 4.17, y * 4.17, seed + 37) * 0.16
  )
}

// Ordered Bayer dithering between two discrete palette colors (crisp pixel art look!)
function ditherPick(colorA, colorB, t, bayer) {
  return clamp01(t) > bayer ? colorB : colorA
}

function writePixel(data, index, color, alpha = 1) {
  data[index] = color[0]
  data[index + 1] = color[1]
  data[index + 2] = color[2]
  data[index + 3] = Math.round(clamp01(alpha) * 255)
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

// Crisp pixelated JWST 6-point diffraction spike star (60-degree hex symmetry)
function drawJWSTStar(data, width, height, cx, cy, armLen, coreColor, haloColor, lightMode) {
  const ix = Math.round(cx)
  const iy = Math.round(cy)
  // Core 3x3 cross
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const d = Math.hypot(dx, dy)
      if (d > 2.2) continue
      const a = d < 0.8 ? 1 : d < 1.5 ? 0.78 : 0.35
      plot(data, width, height, ix + dx, iy + dy, d < 1.1 ? coreColor : haloColor, a)
    }
  }
  // 6 diffraction arms at 0°, 60°, 120° (JWST hexagonal mirror signature)
  const angles = [Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6]
  for (const ang of angles) {
    const dx = Math.cos(ang)
    const dy = Math.sin(ang)
    for (let s = 1; s <= armLen; s++) {
      const falloff = Math.pow(1 - s / (armLen + 1), 1.55)
      if (s > armLen * 0.55 && s % 2 === 1) continue // crisp pixel stipple tail
      const alpha = falloff * (lightMode ? 0.72 : 0.88)
      const col = s < armLen * 0.32 ? coreColor : haloColor
      plot(data, width, height, ix + dx * s, iy + dy * s, col, alpha)
      plot(data, width, height, ix - dx * s, iy - dy * s, col, alpha)
    }
  }
}

// ============================================================================
// Procedural Fine-Grain Pixel Art M57 Ring Nebula Renderer
//   variant = 'nircam': Vivid full-color ionized shell (cobalt -> teal -> gold/white -> coral/crimson)
//   variant = 'miri':   Deep-space expanded concentric halo + deeper calm cavity
// ============================================================================
function renderNebula(target, size, cx, cy, radius, variant, palette, energyOut, zoneOut) {
  const isMiri = variant === 'miri'
  const seedShift = isMiri ? 4.2 : 0

  for (let y = 0; y < size; y++) {
    const dy = (y + 0.5 - cy) / radius
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - cx) / radius

      // Rotate into tilted M57 ellipse coordinate frame
      const u = dx * COS_T + dy * SIN_T
      const v = (-dx * SIN_T + dy * COS_T) / NEBULA_ASPECT
      const r = Math.hypot(u, v)
      if (r > 2.25) continue

      const angle = Math.atan2(v, u)
      const cosA = Math.cos(angle)
      const sinA = Math.sin(angle)
      const bayer = BAYER_4[(x & 3) + ((y & 3) << 2)]
      const idx = (y * size + x) * 4
      const texel = y * size + x

      // Organic scalloped nebula outline + radial cometary knots
      const lobeWarp =
        (fbm(cosA * 2.1 + 3.4, sinA * 2.1 + 7.1, 0x31a) - 0.5) * 0.14 +
        (fbm(u * 4.2 + 1.3, v * 4.2 + 2.9, 0x71b) - 0.5) * 0.075
      const rExpand = isMiri ? 0.94 : 1.0
      const rw = r * rExpand + lobeWarp

      // Fine clumpy lace & cometary globules inside the bright shell
      const filament = fbm(cosA * 7.8 + r * 3.1 + seedShift, sinA * 7.8 + r * 3.1, 0x91c)
      const knots = fbm(u * 14.5 + filament * 2.4, v * 14.5 + filament * 2.4, 0xb2d)
      const fineClump = valueNoise(u * 28 + knots * 2.5, v * 28 + knots * 2.5, 0xd4e)

      // Radial outer rays shooting straight outward from the shell
      const rayNoise = fbm(cosA * 13.5 + 2.1, sinA * 13.5 + 5.7, 0x45f)
      const rayFine = valueNoise(cosA * 32 + 1.2, sinA * 32 + 3.4, 0x67a)
      const arcs = 0.5 + 0.5 * Math.sin(rw * 24 - 1.2) // JWST concentric outer dust arcs

      // --- Zone 0: Pinpoint Central White Dwarf ---
      if (r < 0.045) {
        const core = 1 - r / 0.045
        if (core > bayer * 0.65) {
          writePixel(target, idx, palette.shellWhite, 1)
          energyOut[texel] = 240
          zoneOut[texel] = 2
          continue
        }
      }

      // --- Zone 1: Inner Ionized Cavity (Cobalt Blue -> Cerulean -> Emerald Teal) ---
      if (rw < 0.7) {
        const cavityCloud = fbm(u * 4.6 + 6.2, v * 4.6 + 2.1, 0x22c)
        const goldWisp = smoothstep(0.62, 0.88, fbm(u * 7.2 + 9.1, v * 7.2 + 4.4, 0x88f))
        const radialMix = smoothstep(0.08, 0.68, rw)

        // Inner cavity density (slightly translucent near deepest center, richer toward rim)
        const density = clamp01((isMiri ? 0.42 : 0.58) + 0.34 * cavityCloud + 0.22 * radialMix)
        if (density < bayer * 0.42) continue

        let col
        if (goldWisp > 0.35 && rw > 0.28) {
          col = ditherPick(palette.turquoise, palette.oliveGold, goldWisp * 0.9, bayer)
        } else if (radialMix < 0.48) {
          col = ditherPick(
            palette.deepCobalt,
            palette.cerulean,
            radialMix / 0.48 + (cavityCloud - 0.5) * 0.5,
            bayer
          )
        } else {
          col = ditherPick(
            palette.cerulean,
            palette.turquoise,
            (radialMix - 0.48) / 0.24 + (cavityCloud - 0.45) * 0.65,
            bayer
          )
        }

        const alpha = clamp01(0.45 + 0.5 * density)
        if (alpha > bayer * 0.55) {
          writePixel(target, idx, col, palette.light ? alpha * 0.72 : alpha * 0.9)
          energyOut[texel] = Math.round(clamp01(0.32 + 0.55 * cavityCloud) * 200)
          zoneOut[texel] = 1
        }
        continue
      }

      // --- Zone 2 & 3: Main Filamental Shell (Teal-Gold Bridge -> Incandescent White/Gold -> Coral) ---
      if (rw < 1.18) {
        // Bell profile centered around rw = 0.93
        const shellProfile = Math.exp(-Math.pow((rw - 0.93) / 0.19, 2))
        const clumpBoost = 0.55 + 0.65 * knots + 0.3 * (fineClump - 0.5)
        const intensity = clamp01(shellProfile * clumpBoost * (isMiri ? 0.88 : 1.06))

        // Inner bridge (0.70 -> 0.85): turquoise meeting gold knots
        let col
        let zone = 2
        if (rw < 0.84) {
          const bridgeT = clamp01((rw - 0.7) / 0.14 + (knots - 0.5) * 0.55)
          if (bridgeT < 0.45) {
            col = ditherPick(palette.turquoise, palette.oliveGold, bridgeT / 0.45, bayer)
            zone = 1
          } else {
            col = ditherPick(palette.oliveGold, palette.goldKnot, (bridgeT - 0.45) / 0.55, bayer)
            zone = 2
          }
        } else if (rw < 1.03) {
          // Incandescent braided shell core: gold knots -> peach-cream -> pure ivory white
          const hot = clamp01(intensity * 1.15 + (fineClump - 0.5) * 0.35)
          if (hot > 0.76) {
            col = ditherPick(palette.peachCream, palette.shellWhite, (hot - 0.76) / 0.24, bayer)
          } else if (hot > 0.44) {
            col = ditherPick(palette.goldKnot, palette.peachCream, (hot - 0.44) / 0.32, bayer)
          } else {
            col = ditherPick(palette.turquoise, palette.goldKnot, hot / 0.44, bayer)
          }
          zone = 2
        } else {
          // Outer H-alpha fiery crimson/coral shock boundary (1.03 -> 1.18)
          const rimT = clamp01((rw - 1.03) / 0.15 + (0.5 - knots) * 0.35)
          if (rimT < 0.48) {
            col = ditherPick(palette.peachCream, palette.coral, rimT / 0.48, bayer)
          } else {
            col = ditherPick(palette.coral, palette.crimson, (rimT - 0.48) / 0.52, bayer)
          }
          zone = 3
        }

        const alpha = clamp01(intensity * 1.15)
        if (alpha > bayer * 0.32) {
          writePixel(target, idx, col, 1)
          energyOut[texel] = Math.round(clamp01(0.45 + 0.55 * intensity) * 250)
          zoneOut[texel] = zone
        }
        continue
      }

      // --- Zone 4: Outer Radial Spikes, Indigo/Rust Halo & Concentric Arcs (1.18 -> 2.2) ---
      const distOut = rw - 1.16
      const radialDecay = Math.exp(-distOut * (isMiri ? 1.85 : 2.35))
      const spikeStrength = (0.45 + 0.55 * rayNoise) * (0.68 + 0.32 * rayFine)
      const arcBoost = isMiri ? 0.72 + 0.38 * arcs : 0.85 + 0.18 * arcs
      const haloGlow = clamp01(radialDecay * spikeStrength * arcBoost * 1.12)

      if (haloGlow > bayer * 0.72 + 0.04) {
        const innerHalo = smoothstep(0.0, 0.35, distOut)
        let col
        if (innerHalo < 0.42 && rayNoise > 0.46) {
          col = ditherPick(palette.crimson, palette.haloRust, innerHalo / 0.42, bayer)
        } else {
          // Alternate deep burgundy-rust and cool indigo rays just like JWST photo
          const indigoBias = clamp01((0.55 - rayNoise) * 1.8 + innerHalo * 0.45)
          col = ditherPick(palette.haloRust, palette.haloIndigo, indigoBias, bayer)
        }
        writePixel(target, idx, col, palette.light ? clamp01(haloGlow * 0.65) : clamp01(0.38 + haloGlow * 0.62))
        energyOut[texel] = Math.round(haloGlow * 145)
        zoneOut[texel] = 4
      }
    }
  }
}

function sceneLayout(cssWidth, cssHeight, mode) {
  const minSide = Math.min(cssWidth, cssHeight)
  if (mode === 'page') {
    const mobile = cssWidth < 640
    const orb = mobile ? { x: 48, y: 46, r: 22 } : { x: 68, y: 62, r: 29 }
    return {
      orbFrom: orb,
      orbTo: orb,
      titleCenter: { x: 0, y: 0 },
      titleSize: 0,
    }
  }
  if (cssWidth < 640) {
    return {
      orbFrom: { x: cssWidth * 0.5, y: cssHeight * 0.34, r: cssWidth * 0.28 },
      orbTo: { x: cssWidth * 0.76, y: cssHeight * 0.15, r: cssWidth * 0.13 },
      titleCenter: { x: cssWidth * 0.5, y: cssHeight * 0.74 },
      titleSize: cssWidth * 0.1,
    }
  }
  // Desktop Hero: Full unmistakable M57 Ring Nebula in upper-left/center-left,
  // crisp pixel title resting cleanly in the calm lower-right deep-space void.
  return {
    orbFrom: {
      x: cssWidth * 0.33,
      y: cssHeight * 0.41,
      r: Math.min(245, Math.max(150, minSide * 0.285)),
    },
    orbTo: {
      x: cssWidth * 0.82,
      y: cssHeight * 0.19,
      r: Math.min(105, Math.max(62, minSide * 0.105)),
    },
    titleCenter: { x: cssWidth * 0.74, y: cssHeight * 0.74 },
    titleSize: Math.min(68, Math.max(36, Math.min(cssWidth * 0.05, cssHeight * 0.075))),
  }
}

export function createNebulaScene({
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
  let pixelSize = PIXEL_SIZE_DESKTOP
  let width = 0
  let height = 0
  let layout = sceneLayout(1, 1, currentMode)
  let base = new Uint8ClampedArray(0)
  let image = null

  // Dual sprite & 90-bucket ionized surface grain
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

  // Orbital ionized nebula dust (SoA typed arrays)
  let dustCount = 0
  let dustTheta = new Float32Array(0)
  let dustRadius = new Float32Array(0)
  let dustSpeed = new Float32Array(0)
  let dustPhase = new Float32Array(0)
  let dustKind = new Uint8Array(0) // 0=teal, 1=gold, 2=coral, 3=white

  // Outward ion wisps drifting from outer ring
  let wispCount = 0
  let wispAngle = new Float32Array(0)
  let wispDist = new Float32Array(0)
  let wispSpeed = new Float32Array(0)
  let wispLife = new Float32Array(0)
  let wispRate = new Float32Array(0)

  // Twinkling background stars
  let starCount = 0
  let starX = new Float32Array(0)
  let starY = new Float32Array(0)
  let starPhase = new Float32Array(0)
  let starWarm = new Uint8Array(0)

  // Bayer-dithered title particles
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

  // Expanding cosmic shockwaves on click / swift drag
  const waveX = new Float32Array(WAVE_SLOTS)
  const waveY = new Float32Array(WAVE_SLOTS)
  const waveBirth = new Float64Array(WAVE_SLOTS).fill(-1e9)
  const activeX = new Float32Array(WAVE_SLOTS)
  const activeY = new Float32Array(WAVE_SLOTS)
  const activeFront = new Float32Array(WAVE_SLOTS)
  const activeAmp = new Float32Array(WAVE_SLOTS)
  let waveNext = 0
  let lastTrailWaveTime = 0
  let lastTrailX = -1e5
  let lastTrailY = -1e5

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

  const respawnWisp = (i, now, initial) => {
    const seed = (i * 2654435761 + Math.floor(now)) >>> 0
    const a = hash(seed ^ 0x9e37)
    const b = hash(seed ^ 0x85eb)
    const c = hash(seed ^ 0xc2b2)
    wispAngle[i] = a * TAU
    wispSpeed[i] = 0.0065 * (0.45 + b)
    wispLife[i] = initial ? c : 0
    wispRate[i] = 1 / (5200 + 8800 * c)
    wispDist[i] = initial ? wispLife[i] * (wispSpeed[i] / wispRate[i]) : 0
  }

  const buildParticles = () => {
    const area = Math.min(1.2, Math.max(0.5, (cssWidth * cssHeight) / 1_100_000))
    dustCount = Math.round((currentMode === 'home' ? 2800 : 950) * area)
    dustTheta = new Float32Array(dustCount)
    dustRadius = new Float32Array(dustCount)
    dustSpeed = new Float32Array(dustCount)
    dustPhase = new Float32Array(dustCount)
    dustKind = new Uint8Array(dustCount)

    for (let i = 0; i < dustCount; i++) {
      dustTheta[i] = hash(i * 5 + 1) * TAU
      // Concentrate around the ring shell (0.7..1.45) with sparse inner/outer dust
      const band = hash(i * 5 + 2)
      dustRadius[i] = band < 0.2 ? 0.15 + band * 2.8 : 0.74 + Math.pow(hash(i * 5 + 3), 1.45) * 0.85
      dustSpeed[i] = (0.00005 + 0.00009 * hash(i * 5 + 4)) * (band < 0.2 ? -1 : 1)
      dustPhase[i] = hash(i * 11) * TAU
      dustKind[i] = dustRadius[i] < 0.72 ? 0 : dustRadius[i] < 1.05 ? (i % 3 === 0 ? 3 : 1) : 2
    }

    wispCount = Math.round((currentMode === 'home' ? 620 : 260) * area)
    wispAngle = new Float32Array(wispCount)
    wispDist = new Float32Array(wispCount)
    wispSpeed = new Float32Array(wispCount)
    wispLife = new Float32Array(wispCount)
    wispRate = new Float32Array(wispCount)
    for (let i = 0; i < wispCount; i++) respawnWisp(i, 0, true)

    starCount = Math.round(320 * area)
    starX = new Float32Array(starCount)
    starY = new Float32Array(starCount)
    starPhase = new Float32Array(starCount)
    starWarm = new Uint8Array(starCount)
    for (let i = 0; i < starCount; i++) {
      starX[i] = hash(i * 3 + 101) * width
      starY[i] = hash(i * 3 + 102) * height
      starPhase[i] = hash(i * 3 + 103) * TAU
      starWarm[i] = hash(i * 3 + 104) > 0.72 ? 1 : 0
    }
  }

  const buildBase = () => {
    base = new Uint8ClampedArray(width * height * 4)
    const { bg, starCool, starWarm, haloIndigo, haloRust } = palette

    // Subtle deep-field background micro-grain + faint cosmic dust veil + pinpoint distant stars
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4
        const bayer = BAYER_4[(x & 3) + ((y & 3) << 2)]
        const grain = (pixelHash(x, y, 0x77) - 0.5) * (palette.light ? 6 : 3.5)
        base[idx] = clamp01((bg[0] + grain) / 255) * 255
        base[idx + 1] = clamp01((bg[1] + grain) / 255) * 255
        base[idx + 2] = clamp01((bg[2] + grain) / 255) * 255
        base[idx + 3] = 255

        // Ultra-subtle distant galactic nebula wisps in deep corners
        const veil = fbm(x * 0.008 + 4.1, y * 0.008 + 8.3, 0x12e)
        if (veil > 0.68 && (veil - 0.68) * 1.4 > bayer * 0.85) {
          const tint = veil > 0.76 ? haloRust : haloIndigo
          const mix = palette.light ? 0.14 : 0.22
          base[idx] += (tint[0] - base[idx]) * mix
          base[idx + 1] += (tint[1] - base[idx + 1]) * mix
          base[idx + 2] += (tint[2] - base[idx + 2]) * mix
        }

        // Static deep-field micro stars & tiny yellow-gold background galaxies
        const rStar = pixelHash(x, y, 0x5a)
        if (rStar < 0.0022) {
          const warm = pixelHash(x, y, 0x5b) > 0.68
          const col = warm ? starWarm : starCool
          const strength = 0.25 + pixelHash(x, y, 0x5c) * 0.62
          base[idx] += (col[0] - base[idx]) * strength
          base[idx + 1] += (col[1] - base[idx + 1]) * strength
          base[idx + 2] += (col[2] - base[idx + 2]) * strength
        }
      }
    }

    // Iconic JWST 6-point diffraction spike stars (echoing the uploaded photo!)
    const heroStars =
      currentMode === 'home'
        ? [
            { fx: 0.86, fy: 0.21, arm: 26, warm: false }, // Hero blazing star upper-right!
            { fx: 0.13, fy: 0.14, arm: 15, warm: false }, // Upper-left star
            { fx: 0.8, fy: 0.89, arm: 16, warm: false }, // Lower-right pair
            { fx: 0.76, fy: 0.92, arm: 11, warm: true },
            { fx: 0.17, fy: 0.82, arm: 13, warm: false }, // Lower-left star
            { fx: 0.59, fy: 0.13, arm: 9, warm: true },
          ]
        : [
            { fx: 0.9, fy: 0.18, arm: 18, warm: false },
            { fx: 0.84, fy: 0.86, arm: 13, warm: false },
            { fx: 0.14, fy: 0.84, arm: 10, warm: true },
          ]

    for (const s of heroStars) {
      drawJWSTStar(
        base,
        width,
        height,
        width * s.fx,
        height * s.fy,
        Math.max(8, Math.round(s.arm * (width / 640))),
        palette.shellWhite,
        s.warm ? palette.starWarm : palette.starCool,
        palette.light
      )
    }
  }

  const buildSprites = () => {
    spriteRadius = layout.orbFrom.r / pixelSize
    const pad = Math.min(spriteRadius * 1.22, 165)
    spriteSize = Math.ceil(2 * (spriteRadius + pad)) + 2
    const center = spriteSize / 2
    energyFrom = new Uint8Array(spriteSize * spriteSize)
    energyTo = new Uint8Array(spriteSize * spriteSize)
    zoneMap = new Uint8Array(spriteSize * spriteSize)

    for (const [target, variant, context, energy] of [
      [layers.orbFrom, 'nircam', fromCtx, energyFrom],
      [layers.orbTo, 'miri', toCtx, energyTo],
    ]) {
      const pixels = new Uint8ClampedArray(spriteSize * spriteSize * 4)
      renderNebula(pixels, spriteSize, center, center, spriteRadius, variant, palette, energy, zoneMap)
      target.width = spriteSize
      target.height = spriteSize
      context.putImageData(new ImageData(pixels, spriteSize, spriteSize), 0, 0)
    }

    layers.orb.style.width = `${spriteSize * pixelSize}px`
    layers.orb.style.height = `${spriteSize * pixelSize}px`
    lastOrbLayer = ''

    // 90 staggered buckets over all active nebula pixels
    layers.orbSurface.width = spriteSize
    layers.orbSurface.height = spriteSize
    surfaceImage = new ImageData(spriteSize, spriteSize)
    const bucketOf = (texel) => (hash(texel ^ 0x85ebca6b) * SURFACE_BUCKETS) | 0
    const counts = new Int32Array(SURFACE_BUCKETS + 1)
    const total = spriteSize * spriteSize
    for (let t = 0; t < total; t++) {
      if (energyFrom[t] > 8 || energyTo[t] > 8) counts[bucketOf(t) + 1]++
    }
    for (let k = 0; k < SURFACE_BUCKETS; k++) counts[k + 1] += counts[k]
    surfaceBucketStart = counts.slice()
    surfaceTexels = new Int32Array(counts[SURFACE_BUCKETS])
    for (let t = 0; t < total; t++) {
      if (energyFrom[t] > 8 || energyTo[t] > 8) {
        surfaceTexels[counts[bucketOf(t)]++] = t
      }
    }
    surfacePaintedPhase = -1
  }

  // Re-roll one bucket per 60fps tick — zone-aware ionized pixel shimmer!
  const paintSurfaceBucket = (data, bucket, tick) => {
    const generation = Math.floor((tick + SURFACE_BUCKETS - bucket) / SURFACE_BUCKETS)
    const salt = Math.imul(generation, 0xc2b2ae35)
    const end = surfaceBucketStart[bucket + 1]
    for (let k = surfaceBucketStart[bucket]; k < end; k++) {
      const texel = surfaceTexels[k]
      const e = (energyFrom[texel] + (energyTo[texel] - energyFrom[texel]) * phase) / 255
      const prob = 0.04 + 0.56 * Math.pow(e, 1.1)
      const roll = hash(Math.imul(texel, 0x9e3779b1) ^ salt)
      const idx = texel * 4
      if (roll >= prob) {
        data[idx + 3] = 0
        continue
      }
      const band = roll / prob
      const zone = zoneMap[texel]
      let col
      if (zone === 1) {
        col = band < 0.45 ? palette.turquoise : palette.cerulean
      } else if (zone === 2) {
        col = band < 0.38 ? palette.shellWhite : band < 0.76 ? palette.goldKnot : palette.peachCream
      } else if (zone === 3) {
        col = band < 0.5 ? palette.coral : palette.crimson
      } else {
        col = band < 0.5 ? palette.haloIndigo : palette.haloRust
      }
      data[idx] = col[0]
      data[idx + 1] = col[1]
      data[idx + 2] = col[2]
      data[idx + 3] = Math.round((0.35 + 0.65 * e) * 255)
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
    let size = layout.titleSize / pixelSize
    try {
      await document.fonts.load(font(size * pixelSize), TITLE_TEXT)
    } catch {
      // Fallback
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
      for (const ch of TITLE_TEXT) total += offCtx.measureText(ch).width + size * 0.14
      return total - size * 0.14
    }

    const cx = layout.titleCenter.x / pixelSize
    const cy = layout.titleCenter.y / pixelSize
    let textWidth = 0
    for (let attempt = 0; attempt < 8; attempt++) {
      textWidth = measure()
      if (cx - textWidth / 2 > 14 && cx + textWidth / 2 < width - 14) break
      size *= 0.9
    }

    offCtx.fillStyle = '#fff'
    offCtx.textBaseline = 'middle'
    let cursor = cx - textWidth / 2
    for (const ch of TITLE_TEXT) {
      offCtx.fillText(ch, cursor, cy)
      cursor += offCtx.measureText(ch).width + size * 0.14
    }

    const subOffsetPx = (size * 0.85 + 14) * pixelSize
    host.style.setProperty('--sub-x', `${cx * pixelSize}px`)
    host.style.setProperty('--sub-y', `${cy * pixelSize + subOffsetPx}px`)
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
      // Condense gently from surrounding cosmic nebula dust on first paint
      const ang = hash(i * 13 + 9) * TAU
      const dist = (14 + hash(i * 13 + 10) * 65) * entrance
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
    if (currentMode === 'home') {
      void buildTitle()
    }
    draw(performance.now(), 0)
  }

  const drawShockwaves = (data, activeCount, dim) => {
    for (let r = 0; r < activeCount; r++) {
      const front = activeFront[r]
      const fade = activeAmp[r] / 5.5
      for (let ring = 0; ring < 2; ring++) {
        const rad = ring === 0 ? front : front * 0.65
        const col = ring === 0 ? palette.cyan : palette.goldKnot
        const count = Math.min(200, Math.floor((TAU * rad) / 2.2))
        for (let k = 0; k < count; k++) {
          if (hash(k * 29 + r * 977 + (rad | 0)) > 0.62) continue
          const ang = ((k + 0.5) / count) * TAU
          const x = activeX[r] + Math.cos(ang) * rad
          const y = activeY[r] + Math.sin(ang) * rad
          plot(data, width, height, x, y, col, (ring === 0 ? 0.62 : 0.34) * fade * dim)
        }
      }
    }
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
      activeFront[activeCount] = 3 + age * 0.068
      activeAmp[activeCount] = 5.5 * Math.exp(-age / 850)
      activeCount++
    }

    // GPU-composited nebula sprite transform & NIRCam <-> MIRI cross-fade
    const orbAlpha = 0.44 + 0.56 * dim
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

    drawShockwaves(data, activeCount, dim)

    // Twinkling starfield dots
    for (let i = 0; i < starCount; i++) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.0014 + starPhase[i] * 6)
      if (pulse < 0.55) continue
      const col = starWarm[i] ? palette.starWarm : palette.starCool
      plot(data, width, height, starX[i], starY[i], col, Math.pow(pulse, 3) * 0.85)
    }

    // Orbital ionized nebula particles following the tilted M57 ellipse
    for (let i = 0; i < dustCount; i++) {
      if (dt > 0) dustTheta[i] += dustSpeed[i] * dt * speedBoost
      const r = dustRadius[i] * or
      const eu = Math.cos(dustTheta[i]) * r
      const ev = Math.sin(dustTheta[i]) * r * NEBULA_ASPECT
      let px = ox + eu * COS_T - ev * SIN_T
      let py = oy + eu * SIN_T + ev * COS_T
      if (px < -2 || py < -2 || px > width + 2 || py > height + 2) continue

      if (pointerActive) {
        const pdx = px - pointerX
        const pdy = py - pointerY
        const pdist = Math.hypot(pdx, pdy)
        if (pdist < POINTER_RADIUS && pdist > 0.01) {
          const push = (1 - pdist / POINTER_RADIUS) * 9
          px += (pdx / pdist) * push
          py += (pdy / pdist) * push
        }
      }

      const kind = dustKind[i]
      const col =
        kind === 0
          ? palette.turquoise
          : kind === 1
            ? palette.goldKnot
            : kind === 2
              ? palette.coral
              : palette.shellWhite
      const twinkle = 0.55 + 0.45 * Math.sin(time * 0.0022 + dustPhase[i])
      plot(data, width, height, px, py, col, twinkle * (0.52 + excited * 0.44) * dim)
    }

    // Outward ion wisps streaming from outer crimson shock shell
    for (let i = 0; i < wispCount; i++) {
      if (dt > 0) {
        wispDist[i] += wispSpeed[i] * dt * speedBoost
        wispLife[i] += wispRate[i] * dt
        if (wispLife[i] >= 1) respawnWisp(i, time, false)
      }
      const r = or * 1.12 + wispDist[i]
      const eu = Math.cos(wispAngle[i]) * r
      const ev = Math.sin(wispAngle[i]) * r * NEBULA_ASPECT
      const px = ox + eu * COS_T - ev * SIN_T
      const py = oy + eu * SIN_T + ev * COS_T
      const col = wispLife[i] < 0.45 ? palette.coral : palette.haloIndigo
      plot(data, width, height, px, py, col, Math.sin(wispLife[i] * Math.PI) * 0.72 * dim)
    }

    // Central White Dwarf pulse
    if (currentMode === 'home' || or > 16) {
      const wdPulse = 0.72 + 0.28 * Math.sin(time * 0.003)
      plot(data, width, height, ox, oy, palette.shellWhite, wdPulse * dim)
      plot(data, width, height, ox + 1, oy, palette.cyan, wdPulse * 0.55 * dim)
      plot(data, width, height, ox - 1, oy, palette.cyan, wdPulse * 0.55 * dim)
      plot(data, width, height, ox, oy + 1, palette.cyan, wdPulse * 0.55 * dim)
      plot(data, width, height, ox, oy - 1, palette.cyan, wdPulse * 0.55 * dim)
    }

    // Bayer-dithered pixel title in lower-right deep space
    const step = dt / 16.67
    const stiffness = 0.045 * step
    const damping = Math.pow(0.84, step)
    const waveWidth = 14
    for (let i = 0; i < titleCount; i++) {
      const seed = titleSeed[i]
      const q = smoothstep(seed * 0.54, seed * 0.54 + 0.46, dissolve)
      // Scatter upward-right into stardust on scroll
      const driftX = q * (titleSeed2[i] - 0.35) * 95
      const driftY = -q * (20 + seed * 85)
      const tx = titleHomeX[i] + driftX
      const ty = titleHomeY[i] + driftY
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
      let oyOff = Math.sin(x * 0.08 + time * 0.0018) * 0.35
      let crest = 0

      if (pointerActive) {
        const pdx = x - pointerX
        const pdy = y - pointerY
        const pdist = Math.hypot(pdx, pdy)
        if (pdist < POINTER_RADIUS * 0.72 && pdist > 0.01) {
          const push = (1 - pdist / (POINTER_RADIUS * 0.72)) * 5.5
          oxOff += (pdx / pdist) * push
          oyOff += (pdy / pdist) * push
          crest += 0.45 * (1 - pdist / (POINTER_RADIUS * 0.72))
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
        crest += env * (activeAmp[r] / 5.5)
      }

      const shimmer = 0.85 + 0.15 * Math.sin(time * 0.002 + seed * 18)
      const alpha = 0.94 * shimmer * (1 - 0.9 * q) * dim
      const col = crest > 0.32 ? palette.cyan : crest > 0.15 ? palette.goldKnot : palette.ink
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

  const spawnWave = (lx, ly, now) => {
    waveX[waveNext] = lx
    waveY[waveNext] = ly
    waveBirth[waveNext] = now
    waveNext = (waveNext + 1) % WAVE_SLOTS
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
      if (window.innerWidth !== cssWidth || Math.abs(window.innerHeight - cssHeight) > 120) {
        rebuild()
      }
    }, 120)
  }

  const onPointerMove = (event) => {
    pointerX = event.clientX / pixelSize
    pointerY = event.clientY / pixelSize
    if (frame === null) return
    const now = performance.now()
    const moved = Math.hypot(pointerX - lastTrailX, pointerY - lastTrailY)
    if (moved > 38 && now - lastTrailWaveTime > 360) {
      spawnWave(pointerX, pointerY, now)
      lastTrailX = pointerX
      lastTrailY = pointerY
      lastTrailWaveTime = now
    }
  }

  const onPointerDown = (event) => {
    if (frame === null) return
    spawnWave(event.clientX / pixelSize, event.clientY / pixelSize, performance.now())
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
      window.removeEventListener('pointerdown', onPointerDown)
      document.documentElement.removeEventListener('pointerleave', onPointerLeave)
      document.removeEventListener('visibilitychange', sync)
      reducedMotion.removeEventListener('change', sync)
    },
  }
}

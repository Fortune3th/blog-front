// ============================================================================
// V3 · HORIZON — Real-Time 3D Relativistic Kerr Black Hole Engine
//   - 10,000 Keplerian plasma streams obeying omega ~ r^(-3/2)
//   - Live 3D gravitational lensing: rear-orbit plasma physically bends UP over
//     the upper Einstein arch and DOWN under the lower arch in real time!
//   - Mouse tilts the 3D viewing inclination + imparts real tidal inertia (vx, vy)
//   - Einstein-deflected 3D starfield + unified gravitational wave pulses on click
// ============================================================================

const PALETTES = {
  dark: {
    light: false,
    bg: [6, 6, 8],
    shadow: [3, 3, 5],
    photon: [250, 247, 240],
    champagne: [216, 194, 164],
    pewter: [126, 122, 118],
    ash: [58, 58, 64],
    star: [216, 220, 228],
    ink: [242, 240, 234],
  },
  light: {
    light: true,
    bg: [246, 245, 242],
    shadow: [14, 14, 16],
    photon: [248, 246, 240],
    champagne: [118, 98, 76],
    pewter: [74, 72, 70],
    ash: [168, 166, 162],
    star: [96, 98, 104],
    ink: [22, 22, 26],
  },
}

const MAX_BUFFER_PIXELS = 1_450_000
const MAX_TITLE_PARTICLES = 24_000
const WIND_RADIUS = 105
const TAU = Math.PI * 2
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

const TILT = -0.32
const COS_T = Math.cos(TILT)
const SIN_T = Math.sin(TILT)

const SURFACE_BUCKETS = 90
const SURFACE_TICK_MS = 1000 / 60
const SURFACE_PHASE_STEP = 0.025
const PULSE_SLOTS = 6
const PULSE_LIFE = 2400
const TITLE_TEXT = 'HORIZON'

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
    valueNoise(x * 2.05, y * 2.05, seed + 19) * 0.3 +
    valueNoise(x * 4.12, y * 4.12, seed + 41) * 0.15
  )
}

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

function plotAdd(data, w, h, x, y, col, alpha) {
  const ix = Math.floor(x + 0.5)
  const iy = Math.floor(y + 0.5)
  if (ix < 0 || iy < 0 || ix >= w || iy >= h || alpha <= 0.01) return
  const idx = (iy * w + ix) * 4
  const a = alpha > 1 ? 1 : alpha
  const prevA = data[idx + 3] / 255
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

// Event Horizon core shadow + delicate photon ring + faint volumetric arch bed
// (Intentionally restrained so the 10,000 live lensed Keplerian streams drive the visual life!)
function renderHorizonCore(target, size, cx, cy, shadowR, variant, palette, energyOut) {
  const isQuiet = variant === 'quiet'
  const colorOf = (e, dop) => {
    const t = clamp01(e * (0.88 + 0.22 * dop))
    if (t > 0.72) return mix(palette.champagne, palette.photon, (t - 0.72) / 0.28)
    if (t > 0.38) return mix(palette.pewter, palette.champagne, (t - 0.38) / 0.34)
    return mix(palette.ash, palette.pewter, t / 0.38)
  }

  for (let y = 0; y < size; y++) {
    const dy = (y + 0.5 - cy) / shadowR
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - cx) / shadowR
      const u = dx * COS_T + dy * SIN_T
      const v = -dx * SIN_T + dy * COS_T
      const r = Math.hypot(u, v)
      if (r > 3.6) continue

      const noise = pixelHash(x, y, isQuiet ? 0x8a11 : 0x3c6e)
      const texel = y * size + x
      const idx = texel * 4
      const dop = clamp01(0.5 - u * 0.22) * 2 - 1

      // Pure pitch-black Event Horizon Shadow
      if (r < 0.995) {
        target[idx] = palette.shadow[0]
        target[idx + 1] = palette.shadow[1]
        target[idx + 2] = palette.shadow[2]
        target[idx + 3] = 255
        continue
      }

      // Razor-sharp 1px Photon Sphere Ring
      const photon = Math.exp(-Math.pow((r - 1.01) / 0.022, 2)) * (0.9 + 0.15 * dop)

      // Soft gravitational lensing halo bed (the real streams flow right over this!)
      const archGlow =
        r < 2.05
          ? Math.exp(-Math.pow((r - 1.08) / (isQuiet ? 0.1 : 0.18), 2)) *
            (0.32 + 0.3 * fbm(Math.atan2(v, u) * 5, r * 8, 0x91c))
          : 0

      // Soft atmospheric accretion glow bed
      const diskR = Math.hypot(u, v / 0.16)
      const diskBed =
        v >= -0.08 && diskR >= 1.05 && diskR <= 3.5
          ? smoothstep(1.05, 1.25, diskR) * Math.exp(-Math.max(0, diskR - 1.25) * 1.1) * (isQuiet ? 0.25 : 0.42)
          : 0

      const total = clamp01(Math.max(photon, archGlow, diskBed))
      if (total > 0.03 && noise < total * 0.85) {
        const col = colorOf(total, dop)
        target[idx] = col[0]
        target[idx + 1] = col[1]
        target[idx + 2] = col[2]
        target[idx + 3] = Math.round(clamp01(0.25 + total * 0.75) * 255)
        energyOut[texel] = Math.round(total * 230)
      }
    }
  }
}

function sceneLayout(w, h, mode) {
  const minSide = Math.min(w, h)
  if (mode === 'page') {
    const mobile = w < 640
    const orb = mobile ? { x: 46, y: 46, r: 15 } : { x: 64, y: 62, r: 19 }
    return { orbFrom: orb, orbTo: orb, titleCenter: { x: 0, y: 0 }, titleSize: 0 }
  }
  if (w < 640) {
    return {
      orbFrom: { x: w * 0.24, y: h * 0.24, r: w * 0.22 },
      orbTo: { x: w * 0.78, y: h * 0.16, r: w * 0.09 },
      titleCenter: { x: w * 0.5, y: h * 0.75 },
      titleSize: w * 0.1,
    }
  }
  return {
    orbFrom: { x: w * 0.36, y: h * 0.45, r: Math.min(126, Math.max(82, minSide * 0.155)) },
    orbTo: { x: w * 0.82, y: h * 0.19, r: Math.min(54, Math.max(36, minSide * 0.056)) },
    titleCenter: { x: w * 0.77, y: h * 0.77 },
    titleSize: Math.min(60, Math.max(34, Math.min(w * 0.042, h * 0.066))),
  }
}

export function createBlackHolePlateScene({ layers, host, orbHost, theme = 'dark', mode = 'home', onPhaseChange }) {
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

  // 10,000 Live 3D Relativistic Keplerian Plasma Streamers (with momentum + lensing!)
  let diskCount = 0
  let diskAngle = new Float32Array(0)
  let diskRad = new Float32Array(0)
  let diskSpeed = new Float32Array(0)
  let diskYOff = new Float32Array(0) // vertical thickness scatter
  let diskLensSign = new Int8Array(0) // +1 bends over upper arch, -1 bends under lower arch
  let diskDX = new Float32Array(0)
  let diskDY = new Float32Array(0)
  let diskVX = new Float32Array(0)
  let diskVY = new Float32Array(0)
  let diskPhase = new Float32Array(0)

  // 3D Starfield (gravitationally deflected by live black hole!)
  let starCount = 0
  let starX = new Float32Array(0)
  let starY = new Float32Array(0)
  let starZ = new Float32Array(0)
  let starPhase = new Float32Array(0)

  // Bayer-stippled title
  let titleCount = 0
  let titleHomeX = new Float32Array(0)
  let titleHomeY = new Float32Array(0)
  let titleX = new Float32Array(0)
  let titleY = new Float32Array(0)
  let titleVX = new Float32Array(0)
  let titleVY = new Float32Array(0)
  let titleSeed = new Float32Array(0)
  let titleVersion = 0

  // Gravitational wave pulses on click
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
    orbHost.style.setProperty('--orb-r', `${(or / scale) * 1.45}px`)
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
        if (pixelHash(x, y, 0x5a) < 0.0007) {
          const s = 0.18 + pixelHash(x, y, 0x5b) * 0.45
          base[idx] += (star[0] - base[idx]) * s
          base[idx + 1] += (star[1] - base[idx + 1]) * s
          base[idx + 2] += (star[2] - base[idx + 2]) * s
        }
      }
    }
  }

  const buildSprites = () => {
    spriteRadius = layout.orbFrom.r * scale
    spriteSize = Math.ceil(Math.min(spriteRadius * 7.2, 1300)) + 2
    const c = spriteSize / 2
    energyFrom = new Uint8Array(spriteSize * spriteSize)
    energyTo = new Uint8Array(spriteSize * spriteSize)

    for (const [target, variant, context, energy] of [
      [layers.orbFrom, 'active', fromCtx, energyFrom],
      [layers.orbTo, 'quiet', toCtx, energyTo],
    ]) {
      const pixels = new Uint8ClampedArray(spriteSize * spriteSize * 4)
      renderHorizonCore(pixels, spriteSize, c, c, spriteRadius, variant, palette, energy)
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
      const prob = 0.03 + 0.5 * Math.pow(e, 1.05)
      const roll = hash(Math.imul(texel, 0x9e3779b1) ^ salt)
      const idx = texel * 4
      if (roll >= prob) {
        data[idx + 3] = 0
        continue
      }
      const col = roll / prob < 0.45 ? palette.photon : palette.champagne
      data[idx] = col[0]
      data[idx + 1] = col[1]
      data[idx + 2] = col[2]
      data[idx + 3] = Math.round((0.3 + 0.62 * e) * 255)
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
    diskCount = Math.round((currentMode === 'home' ? 10200 : 3000) * area)
    diskAngle = new Float32Array(diskCount)
    diskRad = new Float32Array(diskCount)
    diskSpeed = new Float32Array(diskCount)
    diskYOff = new Float32Array(diskCount)
    diskLensSign = new Int8Array(diskCount)
    diskDX = new Float32Array(diskCount)
    diskDY = new Float32Array(diskCount)
    diskVX = new Float32Array(diskCount)
    diskVY = new Float32Array(diskCount)
    diskPhase = new Float32Array(diskCount)

    for (let i = 0; i < diskCount; i++) {
      diskAngle[i] = hash(i * 7 + 1) * TAU
      // Dense near photon sphere (1.06..1.8), sweeping far out along the diagonal (up to 4.4)
      const rad = 1.05 + Math.pow(hash(i * 7 + 2), 2.15) * 3.35
      diskRad[i] = rad
      // Real Kepler's Third Law: omega ~ r^(-3/2)
      diskSpeed[i] = (0.00072 / Math.pow(rad, 1.45)) * (0.85 + 0.3 * hash(i * 7 + 3))
      diskYOff[i] = (hash(i * 7 + 4) - 0.5) * 0.055 * rad
      // 65% of rear-orbit light bends over the upper arch, 35% under the lower secondary arch
      diskLensSign[i] = hash(i * 7 + 5) < 0.65 ? -1 : 1
      diskPhase[i] = hash(i * 11) * TAU
    }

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
      titleX[i] = titleHomeX[i] + (ox - titleHomeX[i]) * (0.08 + hash(i * 13 + 9) * 0.16) * ent
      titleY[i] = titleHomeY[i] + (oy - titleHomeY[i]) * (0.08 + hash(i * 13 + 10) * 0.16) * ent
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
    const windReach = WIND_RADIUS * scale
    const windReachSq = windReach * windReach
    const ptrActive = dt > 0 && pointerX > -1e4
    const ptrSpeed = Math.hypot(ptrVX, ptrVY)
    const boost = 1 + excited * 2.8

    let activePulses = 0
    for (let r = 0; r < PULSE_SLOTS; r++) {
      const age = time - pulseBirth[r]
      if (age < 0 || age > PULSE_LIFE) continue
      actPX[activePulses] = pulseX[r]
      actPY[activePulses] = pulseY[r]
      actPR[activePulses] = (6 + age * 0.24) * scale
      actPAmp[activePulses] = Math.exp(-age / 920)
      activePulses++
    }

    // Dynamic 3D viewing inclination responds subtly to mouse Y + gentle tilt breathing!
    const viewInclination = 0.165 + camY * 0.042 + Math.sin(time * 0.0006) * 0.008
    const liveTilt = TILT + camX * 0.025
    const cosLT = Math.cos(liveTilt)
    const sinLT = Math.sin(liveTilt)

    const orbAlpha = 0.36 + 0.64 * dim
    const ratio = or / spriteRadius
    const half = (spriteSize * ratio) / 2
    layers.orb.style.transform = `translate(${(ox - half) / scale}px, ${(oy - half) / scale}px) scale(${ratio.toFixed(4)}) rotate(${(camX * 0.025).toFixed(4)}rad)`
    layers.orb.style.opacity = orbAlpha.toFixed(3)
    layers.orbFrom.style.opacity = (1 - smoothstep(0.35, 1, phase)).toFixed(3)
    layers.orbTo.style.opacity = smoothstep(0, 0.75, phase).toFixed(3)

    updateSurface(time, dt > 0)
    data.fill(0)

    // 3D Parallax + Live Einstein-Ring Deflected Starfield!
    for (let i = 0; i < starCount; i++) {
      const z = starZ[i]
      let sx = (starX[i] + camX * 26 * scale * z + w) % w
      let sy = (starY[i] + camY * 22 * scale * z - scroll * 95 * scale * z + h * 4) % h
      const dx = sx - ox
      const dy = sy - oy
      const d = Math.hypot(dx, dy)
      if (d < or * 1.03) continue
      // Real radial Einstein lens deflection
      if (d < or * 3.8) {
        const def = (or * or * 0.62) / Math.max(1, d)
        sx += (dx / d) * def
        sy += (dy / d) * def
      }
      const pulse = 0.45 + 0.55 * Math.sin(time * 0.0012 + starPhase[i] * 7)
      plot(data, w, h, sx, sy, palette.star, pulse * pulse * (0.35 + 0.45 * z))
    }

    // 10,200 Real-Time 3D Keplerian Plasma Streamers with Live Gravitational Lensing!
    const drag = Math.pow(0.93, step || 1)
    const restoreK = 0.02 * step
    const pulseBand = 28 * scale

    for (let i = 0; i < diskCount; i++) {
      if (dt > 0) diskAngle[i] += diskSpeed[i] * dt * boost
      const ang = diskAngle[i]
      const rNorm = diskRad[i]
      const c = Math.cos(ang)
      const s = Math.sin(ang)

      // 3D disk local coordinates (u = horizontal, s > 0 = front of hole, s < 0 = behind hole)
      let u = c * rNorm
      let v = s * rNorm * viewInclination + diskYOff[i]
      let lensedBoost = 0

      // REAL-TIME GRAVITATIONAL LENSING:
      // Light from the back half of the accretion disk (s < 0) bends UP over the top
      // and DOWN beneath the bottom of the Schwarzschild shadow!
      if (s < 0) {
        const rearDist = Math.hypot(u, s * rNorm)
        const lensArchY = Math.sqrt(Math.max(0, 1.12 * 1.12 - (u * u) / (1.06 + (rNorm - 1.05) * 0.55)))
        if (lensArchY > 0.02) {
          const bendWeight = smoothstep(0, -0.35, s) * Math.exp(-Math.max(0, rNorm - 1.05) * 0.65)
          const sign = diskLensSign[i] // -1 upper primary arch, +1 lower secondary arch
          const archScale = sign < 0 ? 1.08 + (rNorm - 1.05) * 0.22 : 1.04 + (rNorm - 1.05) * 0.14
          const targetV = sign * lensArchY * archScale
          v = v * (1 - bendWeight) + targetV * bendWeight
          lensedBoost = bendWeight * (sign < 0 ? 0.35 : 0.15)
        } else if (Math.hypot(u, v) < 1.0) {
          continue
        }
      }

      const homeX = ox + (u * cosLT - v * sinLT) * or
      const homeY = oy + (u * sinLT + v * cosLT) * or - scrollVel * 12 * scale

      let dx = diskDX[i]
      let dy = diskDY[i]
      let vx = diskVX[i]
      let vy = diskVY[i]
      let px = homeX + dx
      let py = homeY + dy

      if (dt > 0) {
        if (ptrActive) {
          const rx = px - pointerX
          const ry = py - pointerY
          const d2 = rx * rx + ry * ry
          if (d2 < windReachSq && d2 > 0.1) {
            const d = Math.sqrt(d2)
            const wgt = 1 - d / windReach
            const w2 = wgt * wgt
            vx += (ptrVX * 0.14 * w2 + (rx / d) * w2 * 0.5 - (ry / d) * w2 * Math.min(2.4, ptrSpeed * 0.09)) * step
            vy += (ptrVY * 0.14 * w2 + (ry / d) * w2 * 0.5 + (rx / d) * w2 * Math.min(2.4, ptrSpeed * 0.09)) * step
          }
        }
        for (let p = 0; p < activePulses; p++) {
          const rx = px - actPX[p]
          const ry = py - actPY[p]
          const d = Math.hypot(rx, ry) || 1
          const delta = d - actPR[p]
          if (delta > -pulseBand && delta < pulseBand) {
            const env = (1 - Math.abs(delta) / pulseBand) * actPAmp[p]
            vx += (rx / d) * env * 1.5 * step
            vy += (ry / d) * env * 1.5 * step
          }
        }
        vx = (vx - dx * restoreK) * drag
        vy = (vy - dy * restoreK) * drag
        dx += vx * step
        dy += vy * step
        diskDX[i] = dx
        diskDY[i] = dy
        diskVX[i] = vx
        diskVY[i] = vy
        px = homeX + dx
        py = homeY + dy
      }

      if (px < -2 || py < -2 || px > w + 2 || py > h + 2) continue

      // Relativistic Doppler beaming: left side approaching blazes bright, right side dims
      const doppler = clamp01(0.5 - c * 0.45 + lensedBoost)
      const radialFade = Math.exp(-Math.max(0, rNorm - 1.15) * 0.62)
      const hotness = clamp01(doppler * 0.72 + (1 - Math.min(1, (rNorm - 1.05) / 1.4)) * 0.35 + Math.hypot(vx, vy) * 0.12)
      const col = hotness > 0.7 ? palette.photon : hotness > 0.4 ? palette.champagne : palette.pewter
      const alpha = (0.34 + 0.62 * doppler) * radialFade * (0.72 + excited * 0.28) * dim
      const drawPx = palette.light ? plot : plotAdd
      drawPx(data, w, h, px, py, col, alpha)
    }

    // Unified Title particles (affected by pointer wind, click gravity waves, and scroll infall!)
    const titleStiff = 0.036 * step
    const titleDamp = Math.pow(0.86, step || 1)
    for (let i = 0; i < titleCount; i++) {
      const s = titleSeed[i]
      const q = smoothstep(s * 0.5, s * 0.5 + 0.5, dissolve)
      const tx = titleHomeX[i] + camX * 18 * scale + (ox - titleHomeX[i]) * q * (0.35 + s * 0.42)
      const ty = titleHomeY[i] + camY * 14 * scale + (oy - titleHomeY[i]) * q * (0.35 + s * 0.42)
      let x = titleX[i]
      let y = titleY[i]
      let vx = titleVX[i]
      let vy = titleVY[i]
      let flash = 0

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
            flash = wgt * 0.35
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

      const col = flash > 0.25 ? palette.champagne : palette.ink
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

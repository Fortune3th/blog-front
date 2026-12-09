// ============================================================================
// V3 · HORIZON — Monumental 1px Silver-Champagne Black Hole Engine
//   - 70mm monochrome/champagne palette (zero cartoon orange/red!)
//   - Cropped upper-left singularity with sweeping diagonal accretion sheet
//   - Razor-sharp 1px photon ring + double gravitational lensing arches
//   - 90-bucket in-place stipple shimmer + Einstein-deflected starfield
// ============================================================================

const PALETTES = {
  dark: {
    light: false,
    bg: [6, 6, 8],
    shadow: [4, 4, 6],
    photon: [248, 245, 238],
    champagne: [212, 192, 164],
    pewter: [122, 118, 114],
    ash: [56, 56, 62],
    star: [216, 218, 224],
    ink: [240, 238, 232],
  },
  light: {
    light: true,
    bg: [246, 245, 242],
    shadow: [16, 16, 18],
    photon: [246, 244, 238],
    champagne: [116, 98, 78],
    pewter: [74, 72, 70],
    ash: [168, 166, 162],
    star: [96, 96, 102],
    ink: [22, 22, 26],
  },
}

const MAX_BUFFER_PIXELS = 1_500_000
const MAX_TITLE_PARTICLES = 28_000
const POINTER_RADIUS = 64
const TAU = Math.PI * 2
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

// Sweeping architectural diagonal disk angle
const TILT = -0.32
const COS_T = Math.cos(TILT)
const SIN_T = Math.sin(TILT)

const SURFACE_BUCKETS = 90
const SURFACE_TICK_MS = 1000 / 60
const SURFACE_PHASE_STEP = 0.02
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

// 1px fine silver-halide Gargantua renderer
function renderBlackHole(target, size, cx, cy, shadowR, variant, palette, energyOut) {
  const isQuiet = variant === 'quiet'
  const colorOf = (e, doppler) => {
    const t = clamp01(e * (0.88 + 0.24 * doppler))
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
      if (r > 4.6) continue

      const noise = pixelHash(x, y, isQuiet ? 0x8a11 : 0x3c6e)
      const texel = y * size + x
      const idx = texel * 4
      const doppler = clamp01(0.5 - u * 0.22) * 2 - 1

      // Razor-thin sweeping diagonal accretion plane
      const diskR = Math.hypot(u, v / 0.16)
      let front = 0
      if (v >= -0.1 && diskR >= 1.04 && diskR <= 4.45) {
        const radial =
          smoothstep(1.04, 1.24, diskR) * Math.exp(-Math.max(0, diskR - 1.24) * (isQuiet ? 1.4 : 0.78))
        const rings = 0.65 + 0.35 * Math.sin(diskR * 18 + fbm(u * 2.2, v * 10, 0x31a) * 3.5)
        const streak = 0.55 + 0.45 * fbm(diskR * 6, Math.atan2(v / 0.16, u) * 3.4, 0x71b)
        front = clamp01(radial * rings * streak * (0.76 + 0.38 * (0.5 + 0.5 * doppler)) * (isQuiet ? 0.58 : 1.08))
      }

      // Upper & lower gravitational lensing light arches
      const upperR = Math.hypot(u, (v + 0.05) * 0.95)
      const lowerR = Math.hypot(u, (v - 0.05) * 0.98)
      let arch = 0
      if (r >= 0.98 && r <= 2.3) {
        const up = v < 0.06 ? Math.exp(-Math.pow((upperR - 1.09) / (isQuiet ? 0.11 : 0.2), 2)) : 0
        const lo = v > -0.02 ? Math.exp(-Math.pow((lowerR - 1.07) / (isQuiet ? 0.09 : 0.15), 2)) * 0.68 : 0
        const grain = 0.62 + 0.38 * fbm(Math.atan2(v, u) * 5.8, r * 9.5, 0x91c)
        arch = clamp01(Math.max(up, lo) * grain * (0.78 + 0.32 * (0.5 + 0.5 * doppler)) * (isQuiet ? 0.68 : 1.0))
      }

      // Razor-sharp 1px photon ring
      const photon = Math.exp(-Math.pow((r - 1.01) / 0.024, 2)) * 0.95

      if (r < 0.995) {
        if (front > 0.1 && noise < front * 0.95) {
          const col = colorOf(front, doppler)
          target[idx] = col[0]
          target[idx + 1] = col[1]
          target[idx + 2] = col[2]
          target[idx + 3] = 255
          energyOut[texel] = Math.round(front * 245)
        } else {
          target[idx] = palette.shadow[0]
          target[idx + 1] = palette.shadow[1]
          target[idx + 2] = palette.shadow[2]
          target[idx + 3] = 255
        }
        continue
      }

      const total = clamp01(Math.max(front, arch * 0.92, photon))
      if (total > 0.03 && noise < total * 0.86) {
        const col = colorOf(total, doppler)
        target[idx] = col[0]
        target[idx + 1] = col[1]
        target[idx + 2] = col[2]
        target[idx + 3] = Math.round(clamp01(0.28 + total * 0.72) * 255)
        energyOut[texel] = Math.round(total * 240)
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
  // Monumental cropped singularity upper-left, diagonal disk slicing across the canvas!
  return {
    orbFrom: { x: w * 0.22, y: h * 0.26, r: Math.max(115, minSide * 0.22) },
    orbTo: { x: w * 0.82, y: h * 0.19, r: Math.min(54, Math.max(36, minSide * 0.056)) },
    titleCenter: { x: w * 0.75, y: h * 0.77 },
    titleSize: Math.min(62, Math.max(34, Math.min(w * 0.044, h * 0.068))),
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

  let diskCount = 0
  let diskAngle = new Float32Array(0)
  let diskRad = new Float32Array(0)
  let diskSpeed = new Float32Array(0)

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
  let titleVersion = 0

  let scroll = 0
  let scrollTarget = 0
  let excited = 0
  let excitedTarget = 0
  let pointerX = -1e5
  let pointerY = -1e5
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
    ox = (f.x + (t.x - f.x) * e) * scale
    oy = (f.y + (t.y - f.y) * e - Math.sin(Math.PI * e) * cssH * 0.05) * scale
    or = (f.r + (t.r - f.r) * e) * scale
    phase = currentMode === 'home' ? e : clamp01(scroll)

    if (onPhaseChange && Math.abs(phase - lastPhaseOut) > 0.004) {
      lastPhaseOut = phase
      onPhaseChange(phase, currentMode)
    }

    const key = `${ox | 0},${oy | 0},${or | 0}`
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
        const g = (pixelHash(x, y, 0x77) - 0.5) * (palette.light ? 5 : 3.2)
        base[idx] = bg[0] + g
        base[idx + 1] = bg[1] + g
        base[idx + 2] = bg[2] + g
        base[idx + 3] = 255
        if (pixelHash(x, y, 0x5a) < 0.00085) {
          const s = 0.2 + pixelHash(x, y, 0x5b) * 0.55
          base[idx] += (star[0] - base[idx]) * s
          base[idx + 1] += (star[1] - base[idx + 1]) * s
          base[idx + 2] += (star[2] - base[idx + 2]) * s
        }
      }
    }
  }

  const buildSprites = () => {
    spriteRadius = layout.orbFrom.r * scale
    spriteSize = Math.ceil(Math.min(spriteRadius * 8.6, 1500)) + 2
    const c = spriteSize / 2
    energyFrom = new Uint8Array(spriteSize * spriteSize)
    energyTo = new Uint8Array(spriteSize * spriteSize)

    for (const [target, variant, context, energy] of [
      [layers.orbFrom, 'active', fromCtx, energyFrom],
      [layers.orbTo, 'quiet', toCtx, energyTo],
    ]) {
      const pixels = new Uint8ClampedArray(spriteSize * spriteSize * 4)
      renderBlackHole(pixels, spriteSize, c, c, spriteRadius, variant, palette, energy)
      target.width = spriteSize
      target.height = spriteSize
      context.putImageData(new ImageData(pixels, spriteSize, spriteSize), 0, 0)
    }

    layers.orb.style.width = `${spriteSize / scale}px`
    layers.orb.style.height = `${spriteSize / scale}px`
    lastOrbLayer = ''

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
      const prob = 0.03 + 0.54 * Math.pow(e, 1.05)
      const roll = hash(Math.imul(texel, 0x9e3779b1) ^ salt)
      const idx = texel * 4
      if (roll >= prob) {
        data[idx + 3] = 0
        continue
      }
      const band = roll / prob
      const col = band < 0.45 ? palette.photon : palette.champagne
      data[idx] = col[0]
      data[idx + 1] = col[1]
      data[idx + 2] = col[2]
      data[idx + 3] = Math.round((0.32 + 0.62 * e) * 255)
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
    const area = Math.min(1.25, Math.max(0.5, (w * h) / 1_300_000))
    diskCount = Math.round((currentMode === 'home' ? 5400 : 1800) * area)
    diskAngle = new Float32Array(diskCount)
    diskRad = new Float32Array(diskCount)
    diskSpeed = new Float32Array(diskCount)
    for (let i = 0; i < diskCount; i++) {
      diskAngle[i] = hash(i * 5 + 1) * TAU
      const rad = 1.08 + Math.pow(hash(i * 5 + 2), 1.8) * 3.1
      diskRad[i] = rad
      diskSpeed[i] = (0.00048 / Math.pow(rad, 1.35)) * (0.8 + 0.4 * hash(i * 5 + 3))
    }
    starCount = Math.round(300 * area)
    starX = new Float32Array(starCount)
    starY = new Float32Array(starCount)
    starPhase = new Float32Array(starCount)
    for (let i = 0; i < starCount; i++) {
      starX[i] = hash(i * 3 + 101) * w
      starY[i] = hash(i * 3 + 102) * h
      starPhase[i] = hash(i * 3 + 103) * TAU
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
    scroll += (scrollTarget - scroll) * (dt > 0 ? Math.min(1, dt * 0.008) : 1)
    excited += (excitedTarget - excited) * (dt > 0 ? Math.min(1, dt * 0.0045) : 1)
    updateOrb()

    const dim = currentMode === 'home' ? 1 - 0.68 * smoothstep(0.7, 1.4, scroll) : 0.72
    const dissolve = smoothstep(0.05, 0.75, scroll)
    const pReach = POINTER_RADIUS * scale
    const pActive = dt > 0 && pointerX > -1e4
    const boost = 1 + excited * 2.6

    const orbAlpha = 0.36 + 0.64 * dim
    const ratio = or / spriteRadius
    const key = `${ox.toFixed(1)},${oy.toFixed(1)},${ratio.toFixed(4)},${phase.toFixed(3)},${orbAlpha.toFixed(3)}`
    if (key !== lastOrbLayer) {
      lastOrbLayer = key
      const half = (spriteSize * ratio) / 2
      layers.orb.style.transform = `translate(${(ox - half) / scale}px, ${(oy - half) / scale}px) scale(${ratio})`
      layers.orb.style.opacity = orbAlpha.toFixed(3)
      layers.orbFrom.style.opacity = (1 - smoothstep(0.35, 1, phase)).toFixed(3)
      layers.orbTo.style.opacity = smoothstep(0, 0.75, phase).toFixed(3)
    }

    updateSurface(time, dt > 0)
    data.fill(0)

    // Einstein-deflected background stars
    for (let i = 0; i < starCount; i++) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.001 + starPhase[i] * 7)
      if (pulse < 0.6) continue
      let sx = starX[i]
      let sy = starY[i]
      const dx = sx - ox
      const dy = sy - oy
      const d = Math.hypot(dx, dy)
      if (d < or * 1.05) continue
      if (d < or * 3.6) {
        const def = (or * or * 0.5) / Math.max(1, d)
        sx += (dx / d) * def
        sy += (dy / d) * def
      }
      plot(data, w, h, sx, sy, palette.star, pulse * pulse * pulse * 0.78)
    }

    // Relativistic Keplerian silver dust
    for (let i = 0; i < diskCount; i++) {
      if (dt > 0) diskAngle[i] += diskSpeed[i] * dt * boost
      const r = diskRad[i] * or
      const c = Math.cos(diskAngle[i])
      const s = Math.sin(diskAngle[i])
      const eu = c * r
      const ev = s * r * 0.16
      if (s < 0 && Math.hypot(eu, ev) < or * 0.98) continue
      let px = ox + eu * COS_T - ev * SIN_T
      let py = oy + eu * SIN_T + ev * COS_T
      if (px < -2 || py < -2 || px > w + 2 || py > h + 2) continue
      if (pActive) {
        const dx = px - pointerX
        const dy = py - pointerY
        const d = Math.hypot(dx, dy)
        if (d < pReach && d > 0.01) {
          const push = (1 - d / pReach) * 14 * scale
          px += (dx / d) * push
          py += (dy / d) * push
        }
      }
      const dop = 0.5 - c * 0.5
      const col = dop > 0.6 ? palette.photon : dop > 0.3 ? palette.champagne : palette.pewter
      plot(data, w, h, px, py, col, (0.3 + 0.52 * dop) * (0.52 + excited * 0.48) * dim)
    }

    const step = dt / 16.67
    const stiff = 0.045 * step
    const damp = Math.pow(0.84, step)
    for (let i = 0; i < titleCount; i++) {
      const s = titleSeed[i]
      const q = smoothstep(s * 0.5, s * 0.5 + 0.5, dissolve)
      const tx = titleHomeX[i] + (ox - titleHomeX[i]) * q * (0.35 + s * 0.4)
      const ty = titleHomeY[i] + (oy - titleHomeY[i]) * q * (0.35 + s * 0.4)
      let x = titleX[i]
      let y = titleY[i]
      if (dt > 0) {
        let vx = (titleVX[i] + (tx - x) * stiff) * damp
        let vy = (titleVY[i] + (ty - y) * stiff) * damp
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
      let oxOff = 0
      let oyOff = 0
      if (pActive) {
        const dx = x - pointerX
        const dy = y - pointerY
        const d = Math.hypot(dx, dy)
        if (d < pReach * 0.85 && d > 0.01) {
          const push = (1 - d / (pReach * 0.85)) * 10 * scale
          oxOff = (dx / d) * push
          oyOff = (dy / d) * push
        }
      }
      plot(data, w, h, x + oxOff, y + oyOff, palette.ink, 0.9 * (1 - 0.92 * q) * dim)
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
  const onPointerMove = (e) => { pointerX = e.clientX * scale; pointerY = e.clientY * scale }
  const onPointerLeave = () => { pointerX = -1e5; pointerY = -1e5 }

  rebuild()
  sync()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onResize, { passive: true })
  window.addEventListener('pointermove', onPointerMove, { passive: true })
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

// ============================================================================
// V2 · M57 Ring Nebula — 1px Fine-Grain Silver-Halide Archival Plate Engine
//   - Monumental upper-left cropped composition with vast negative space
//   - Desaturated fine-art monochrome + whisper glacial O-III & antique rose rim
//   - 1px stipple grain (MAX_BUFFER_PIXELS = 1.5M) + 90-bucket in-place shimmer
//   - Subtle needle-thin JWST 6-point diffraction spikes + Bayer stippled title
// ============================================================================

const PALETTES = {
  dark: {
    light: false,
    bg: [7, 7, 9],
    cavityDeep: [24, 42, 56],
    cavityMist: [88, 138, 148],
    shellSilver: [232, 231, 226],
    shellWarm: [204, 186, 162],
    shockRose: [152, 92, 88],
    haloAsh: [46, 52, 68],
    star: [212, 216, 224],
    ink: [238, 237, 232],
    accent: [155, 201, 210],
  },
  light: {
    light: true,
    bg: [246, 245, 242],
    cavityDeep: [72, 98, 112],
    cavityMist: [132, 152, 160],
    shellSilver: [28, 30, 34],
    shellWarm: [78, 72, 66],
    shockRose: [122, 74, 70],
    haloAsh: [176, 178, 182],
    star: [96, 100, 108],
    ink: [24, 24, 28],
    accent: [44, 91, 102],
  },
}

const MAX_BUFFER_PIXELS = 1_500_000
const MAX_TITLE_PARTICLES = 28_000
const POINTER_RADIUS = 64
const TAU = Math.PI * 2
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

const TILT = -0.3
const COS_T = Math.cos(TILT)
const SIN_T = Math.sin(TILT)
const ASPECT = 0.79

const SURFACE_BUCKETS = 90
const SURFACE_TICK_MS = 1000 / 60
const SURFACE_PHASE_STEP = 0.02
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

function drawNeedleStar(data, w, h, cx, cy, arm, col) {
  const ix = Math.round(cx)
  const iy = Math.round(cy)
  plot(data, w, h, ix, iy, col, 0.92)
  const angles = [Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6]
  for (const ang of angles) {
    const dx = Math.cos(ang)
    const dy = Math.sin(ang)
    for (let s = 1; s <= arm; s++) {
      const a = Math.pow(1 - s / (arm + 1), 1.9) * 0.65
      plot(data, w, h, ix + dx * s, iy + dy * s, col, a)
      plot(data, w, h, ix - dx * s, iy - dy * s, col, a)
    }
  }
}

// Fine-art silver-halide M57 stipple plate (1px photographic mezzotint!)
function renderNebulaPlate(target, size, cx, cy, radius, variant, palette, energyOut, zoneOut) {
  const isQuiet = variant === 'quiet'
  for (let y = 0; y < size; y++) {
    const dy = (y + 0.5 - cy) / radius
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - cx) / radius
      const u = dx * COS_T + dy * SIN_T
      const v = (-dx * SIN_T + dy * COS_T) / ASPECT
      const r = Math.hypot(u, v)
      if (r > 2.05) continue

      const ang = Math.atan2(v, u)
      const ca = Math.cos(ang)
      const sa = Math.sin(ang)
      const noise = pixelHash(x, y, isQuiet ? 0x9b21 : 0x3c6e)
      const texel = y * size + x
      const idx = texel * 4

      const warp =
        (fbm(ca * 2.2 + 3.1, sa * 2.2 + 6.7, 0x31a) - 0.5) * 0.13 +
        (fbm(u * 4.6 + 1.2, v * 4.6 + 2.8, 0x71b) - 0.5) * 0.065
      const rw = r * (isQuiet ? 0.94 : 1.0) + warp

      const fil = fbm(ca * 8.5 + r * 3.4, sa * 8.5 + r * 3.4, 0x91c)
      const knots = fbm(u * 15 + fil * 2.1, v * 15 + fil * 2.1, 0xb2d)
      const rays = fbm(ca * 16 + 2.3, sa * 16 + 5.1, 0x45f)

      // Central White Dwarf pinpoint
      if (r < 0.025) {
        target[idx] = palette.shellSilver[0]
        target[idx + 1] = palette.shellSilver[1]
        target[idx + 2] = palette.shellSilver[2]
        target[idx + 3] = 240
        energyOut[texel] = 240
        zoneOut[texel] = 2
        continue
      }

      // Inner glacial O-III cavity (delicate mist stipple)
      if (rw < 0.72) {
        const cloud = fbm(u * 4.2 + 5.1, v * 4.2 + 2.7, 0x22c)
        const rim = smoothstep(0.15, 0.72, rw)
        const prob = clamp01((isQuiet ? 0.12 : 0.22) + 0.34 * cloud * rim)
        if (noise < prob) {
          const col = mix(palette.cavityDeep, palette.cavityMist, clamp01(rim * 0.8 + cloud * 0.35))
          target[idx] = col[0]
          target[idx + 1] = col[1]
          target[idx + 2] = col[2]
          target[idx + 3] = Math.round((0.25 + 0.55 * prob) * 255)
          energyOut[texel] = Math.round(prob * 210)
          zoneOut[texel] = 1
        }
        continue
      }

      // Main silver-halide filamental shell (0.72 .. 1.18)
      if (rw < 1.18) {
        const bell = Math.exp(-Math.pow((rw - 0.94) / 0.17, 2))
        const density = clamp01(bell * (0.48 + 0.78 * knots) * (isQuiet ? 0.76 : 1.05))
        if (noise < density * 0.92) {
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
          target[idx + 3] = Math.round(clamp01(0.35 + density * 0.65) * 255)
          energyOut[texel] = Math.round(density * 245)
          zoneOut[texel] = zone
        }
        continue
      }

      // Outer radial rays & faint concentric arcs (1.18 .. 2.0)
      const distOut = rw - 1.16
      const arcs = 0.72 + 0.28 * Math.sin(rw * 26)
      const halo = clamp01(Math.exp(-distOut * (isQuiet ? 2.1 : 2.6)) * (0.35 + 0.65 * rays) * arcs)
      if (noise < halo * 0.58) {
        const col = mix(palette.shockRose, palette.haloAsh, clamp01(distOut * 2.2))
        target[idx] = col[0]
        target[idx + 1] = col[1]
        target[idx + 2] = col[2]
        target[idx + 3] = Math.round(clamp01(0.2 + halo * 0.55) * 255)
        energyOut[texel] = Math.round(halo * 140)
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
      orbFrom: { x: w * 0.16, y: h * 0.14, r: w * 0.56 },
      orbTo: { x: w * 0.78, y: h * 0.16, r: w * 0.16 },
      titleCenter: { x: w * 0.5, y: h * 0.74 },
      titleSize: w * 0.1,
    }
  }
  // Monumental architectural crop: huge M57 bleeding off top-left edge!
  return {
    orbFrom: { x: w * 0.14, y: h * 0.16, r: Math.max(210, minSide * 0.44) },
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

  let dustCount = 0
  let dustTheta = new Float32Array(0)
  let dustRad = new Float32Array(0)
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
    orbHost.style.setProperty('--orb-r', `${or / scale}px`)
    orbHost.style.setProperty('--orb-side', ox < w / 2 ? '1' : '-1')
  }

  const buildBase = () => {
    base = new Uint8ClampedArray(w * h * 4)
    const { bg, star } = palette
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4
        const g = (pixelHash(x, y, 0x77) - 0.5) * (palette.light ? 5 : 3.5)
        base[idx] = bg[0] + g
        base[idx + 1] = bg[1] + g
        base[idx + 2] = bg[2] + g
        base[idx + 3] = 255
        if (pixelHash(x, y, 0x5a) < 0.00095) {
          const s = 0.22 + pixelHash(x, y, 0x5b) * 0.58
          base[idx] += (star[0] - base[idx]) * s
          base[idx + 1] += (star[1] - base[idx + 1]) * s
          base[idx + 2] += (star[2] - base[idx + 2]) * s
        }
      }
    }
    if (currentMode === 'home') {
      drawNeedleStar(base, w, h, w * 0.86, h * 0.22, Math.round(28 * scale), palette.star)
      drawNeedleStar(base, w, h, w * 0.81, h * 0.88, Math.round(14 * scale), palette.star)
    }
  }

  const buildSprites = () => {
    spriteRadius = layout.orbFrom.r * scale
    const pad = Math.min(spriteRadius * 1.05, 220 * scale)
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
      renderNebulaPlate(pixels, spriteSize, c, c, spriteRadius, variant, palette, energy, zoneMap)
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
    for (let t = 0; t < total; t++) if (energyFrom[t] > 12 || energyTo[t] > 12) counts[bucketOf(t) + 1]++
    for (let k = 0; k < SURFACE_BUCKETS; k++) counts[k + 1] += counts[k]
    surfaceBucketStart = counts.slice()
    surfaceTexels = new Int32Array(counts[SURFACE_BUCKETS])
    for (let t = 0; t < total; t++) if (energyFrom[t] > 12 || energyTo[t] > 12) surfaceTexels[counts[bucketOf(t)]++] = t
    surfacePaintedPhase = -1
  }

  const paintBucket = (data, bucket, tick) => {
    const gen = Math.floor((tick + SURFACE_BUCKETS - bucket) / SURFACE_BUCKETS)
    const salt = Math.imul(gen, 0xc2b2ae35)
    const end = surfaceBucketStart[bucket + 1]
    for (let k = surfaceBucketStart[bucket]; k < end; k++) {
      const texel = surfaceTexels[k]
      const e = (energyFrom[texel] + (energyTo[texel] - energyFrom[texel]) * phase) / 255
      const prob = 0.03 + 0.52 * Math.pow(e, 1.1)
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
      data[idx + 3] = Math.round((0.3 + 0.6 * e) * 255)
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
    dustCount = Math.round((currentMode === 'home' ? 5200 : 1800) * area)
    dustTheta = new Float32Array(dustCount)
    dustRad = new Float32Array(dustCount)
    dustSpeed = new Float32Array(dustCount)
    dustPhase = new Float32Array(dustCount)
    for (let i = 0; i < dustCount; i++) {
      dustTheta[i] = hash(i * 5 + 1) * TAU
      dustRad[i] = 0.78 + Math.pow(hash(i * 5 + 2), 1.8) * 1.15
      dustSpeed[i] = 0.000045 * (0.7 + 0.6 * hash(i * 5 + 3))
      dustPhase[i] = hash(i * 11) * TAU
    }
    starCount = Math.round(320 * area)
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
      titleX[i] = titleHomeX[i] + (hash(i * 13 + 9) - 0.5) * 40 * scale * ent
      titleY[i] = titleHomeY[i] + (14 + hash(i * 13 + 10) * 48) * scale * ent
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
    const boost = 1 + excited * 2.4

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

    for (let i = 0; i < starCount; i++) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.001 + starPhase[i] * 7)
      if (pulse < 0.6) continue
      plot(data, w, h, starX[i], starY[i], palette.star, pulse * pulse * pulse * 0.78)
    }

    for (let i = 0; i < dustCount; i++) {
      if (dt > 0) dustTheta[i] += dustSpeed[i] * dt * boost
      const r = dustRad[i] * or
      const eu = Math.cos(dustTheta[i]) * r
      const ev = Math.sin(dustTheta[i]) * r * ASPECT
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
      const tw = 0.6 + 0.4 * Math.sin(time * 0.0018 + dustPhase[i])
      const col = dustRad[i] < 1.05 ? palette.shellSilver : palette.cavityMist
      plot(data, w, h, px, py, col, tw * (0.42 + excited * 0.45) * dim)
    }

    const step = dt / 16.67
    const stiff = 0.045 * step
    const damp = Math.pow(0.84, step)
    for (let i = 0; i < titleCount; i++) {
      const s = titleSeed[i]
      const q = smoothstep(s * 0.5, s * 0.5 + 0.5, dissolve)
      const tx = titleHomeX[i] + (s - 0.5) * q * 70 * scale
      const ty = titleHomeY[i] - q * (28 + s * 90) * scale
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

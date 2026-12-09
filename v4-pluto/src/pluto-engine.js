// ============================================================================
// V4 · PLUTO — Monumental 1px Fine-Grain Silver-Frost New Horizons Engine
//   - Huge cropped upper-left limb showcasing Tombaugh Regio heart on sunlit face
//   - Restrained pewter/ivory/umber palette + whisper-thin glacial blue N2 rim
//   - State A (Daylight Tombaugh Heart) -> State B (Backlit Blue-Ring Departure)
//   - Distant silver pearl Charon + 90-bucket in-place frost shimmer
// ============================================================================

const PALETTES = {
  dark: {
    light: false,
    bg: [7, 7, 10],
    disc: [11, 12, 16],
    umber: [58, 46, 44],
    pewter: [132, 124, 118],
    bone: [204, 198, 190],
    frost: [238, 240, 244],
    hazeBright: [162, 206, 244],
    hazeDeep: [66, 102, 148],
    star: [212, 218, 228],
    ink: [238, 238, 234],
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

const MAX_BUFFER_PIXELS = 1_500_000
const MAX_TITLE_PARTICLES = 28_000
const POINTER_RADIUS = 64
const TAU = Math.PI * 2
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

const SURFACE_BUCKETS = 90
const SURFACE_TICK_MS = 1000 / 60
const SURFACE_PHASE_STEP = 0.02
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

// 1px photographic mezzotint Pluto renderer
function renderPlutoPlate(target, size, cx, cy, radius, variant, palette, energyOut, zoneOut) {
  const isBacklit = variant === 'backlit'
  // Light aimed from lower-right so the cropped upper-left limb illuminates Tombaugh Heart!
  const light = isBacklit ? normalize(-0.1, -0.1, -0.98) : normalize(0.46, 0.36, 0.81)
  const [lx, ly, lz] = light
  const haloScale = Math.min(radius, 180)

  for (let y = 0; y < size; y++) {
    const dy = (y + 0.5 - cy) / radius
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - cx) / radius
      const d2 = dx * dx + dy * dy
      const dist = Math.sqrt(d2)
      if (dist > 1.42) continue

      const noise = pixelHash(x, y, isBacklit ? 0x9b21 : 0x3c6e)
      const texel = y * size + x
      const idx = texel * 4

      // Whisper-thin glacial blue nitrogen atmosphere haze
      if (d2 > 1.0) {
        const gap = (dist - 1.0) * radius
        const litSide = isBacklit ? 0.92 : clamp01(0.35 + ((dx * lx + dy * ly) / dist) * 0.65)
        const haze =
          litSide *
          (0.65 * Math.exp(-gap / (isBacklit ? 3.2 : 2.2)) +
            0.2 * Math.exp(-gap / (haloScale * 0.08)) +
            0.05 * Math.exp(-gap / (haloScale * 0.24)))
        if (noise < haze) {
          const col = noise < haze * 0.45 ? palette.hazeBright : palette.hazeDeep
          target[idx] = col[0]
          target[idx + 1] = col[1]
          target[idx + 2] = col[2]
          target[idx + 3] = Math.round(clamp01(0.3 + 0.6 * litSide) * 255)
          energyOut[texel] = Math.round(clamp01(haze) * 220)
          zoneOut[texel] = 3
        }
        continue
      }

      // Inside sphere: solid dark disc base; 90-bucket surface grain brings geology alive!
      const nz = Math.sqrt(Math.max(0, 1 - d2))
      const lambert = dx * lx + dy * ly + nz * lz
      const edgePx = (1 - dist) * radius

      // Razor-thin sapphire nitrogen scattering rim right on the limb
      if (edgePx < 1.5 && (isBacklit || dx * lx + dy * ly > 0.04)) {
        target[idx] = palette.hazeBright[0]
        target[idx + 1] = palette.hazeBright[1]
        target[idx + 2] = palette.hazeBright[2]
        target[idx + 3] = 255
        continue
      }

      // Base disc fill
      target[idx] = palette.disc[0]
      target[idx + 1] = palette.disc[1]
      target[idx + 2] = palette.disc[2]
      target[idx + 3] = 255

      if (isBacklit) {
        const rimGlow = Math.pow(1 - nz, 3.8)
        energyOut[texel] = Math.round(clamp01(0.05 + rimGlow * 0.95) * 230)
        zoneOut[texel] = 3
        continue
      }

      // Tombaugh Regio Heart positioned on the sunlit lower-right face (dx ~ 0.34, dy ~ 0.34)
      const hx = (dx - 0.34) * 3.1 + (dy - 0.34) * 0.42
      const hy = -(dy - 0.34) * 3.15 + (dx - 0.34) * 0.4
      const warp = (fbm(dx * 5.4 + 2.3, dy * 5.4 + 6.1, 0x31a) - 0.5) * 0.22
      const a = hx * hx + hy * hy - 0.58
      const inHeart = a * a * a - hx * hx * hy * hy * hy * 1.15 + warp * 0.16 < 0

      // Cthulhu dark umber band adjacent to the heart
      const geo = fbm(dx * 3.6 + 8.1, dy * 3.6 + 2.2, 0x71b)
      const micro = valueNoise(dx * 18, dy * 18, 0xb2d)
      const inCthulhu = !inHeart && geo < 0.44 && dy > 0.08 && dx < 0.45

      const albedo = inHeart ? 1.0 : inCthulhu ? 0.34 : 0.68 * (0.85 + 0.3 * geo)
      const lit = lambert > 0 ? albedo * Math.pow(lambert, 0.78) * (0.9 + 0.2 * micro) : 0
      const brightness = clamp01(Math.max(lit, albedo * 0.07))

      energyOut[texel] = Math.max(1, Math.round(brightness * 250))
      zoneOut[texel] = inHeart ? 1 : inCthulhu ? 2 : 0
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
      orbFrom: { x: w * 0.12, y: h * 0.1, r: w * 0.58 },
      orbTo: { x: w * 0.76, y: h * 0.16, r: w * 0.16 },
      titleCenter: { x: w * 0.5, y: h * 0.76 },
      titleSize: w * 0.1,
    }
  }
  // Monumental cropped Pluto rising from upper-left; Tombaugh Heart glows directly into frame!
  return {
    orbFrom: { x: w * 0.11, y: h * 0.11, r: Math.max(210, minSide * 0.45) },
    orbTo: { x: w * 0.82, y: h * 0.19, r: Math.min(125, Math.max(70, minSide * 0.12)) },
    titleCenter: { x: w * 0.76, y: h * 0.76 },
    titleSize: Math.min(62, Math.max(36, Math.min(w * 0.044, h * 0.068))),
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
        const g = (pixelHash(x, y, 0x77) - 0.5) * (palette.light ? 5 : 3.2)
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
  }

  const buildSprites = () => {
    spriteRadius = layout.orbFrom.r * scale
    const pad = Math.min(spriteRadius * 0.45, 90 * scale)
    spriteSize = Math.ceil(2 * (spriteRadius + pad)) + 2
    const c = spriteSize / 2
    energyFrom = new Uint8Array(spriteSize * spriteSize)
    energyTo = new Uint8Array(spriteSize * spriteSize)
    zoneMap = new Uint8Array(spriteSize * spriteSize)

    for (const [target, variant, context, energy] of [
      [layers.orbFrom, 'daylight', fromCtx, energyFrom],
      [layers.orbTo, 'backlit', toCtx, energyTo],
    ]) {
      const pixels = new Uint8ClampedArray(spriteSize * spriteSize * 4)
      renderPlutoPlate(pixels, spriteSize, c, c, spriteRadius, variant, palette, energy, zoneMap)
      target.width = spriteSize
      target.height = spriteSize
      context.putImageData(new ImageData(pixels, spriteSize, spriteSize), 0, 0)
    }

    layers.orb.style.width = `${spriteSize / scale}px`
    layers.orb.style.height = `${spriteSize / scale}px`
    lastOrbLayer = ''

    // 90-bucket in-place photographic grain across Pluto's entire disc!
    layers.orbSurface.width = spriteSize
    layers.orbSurface.height = spriteSize
    surfaceImage = new ImageData(spriteSize, spriteSize)
    const bucketOf = (t) => (hash(t ^ 0x85ebca6b) * SURFACE_BUCKETS) | 0
    const counts = new Int32Array(SURFACE_BUCKETS + 1)
    const total = spriteSize * spriteSize
    for (let t = 0; t < total; t++) if (energyFrom[t] > 0 || energyTo[t] > 0) counts[bucketOf(t) + 1]++
    for (let k = 0; k < SURFACE_BUCKETS; k++) counts[k + 1] += counts[k]
    surfaceBucketStart = counts.slice()
    surfaceTexels = new Int32Array(counts[SURFACE_BUCKETS])
    for (let t = 0; t < total; t++) if (energyFrom[t] > 0 || energyTo[t] > 0) surfaceTexels[counts[bucketOf(t)]++] = t
    surfacePaintedPhase = -1
  }

  const paintBucket = (data, bucket, tick) => {
    const gen = Math.floor((tick + SURFACE_BUCKETS - bucket) / SURFACE_BUCKETS)
    const salt = Math.imul(gen, 0xc2b2ae35)
    const end = surfaceBucketStart[bucket + 1]
    for (let k = surfaceBucketStart[bucket]; k < end; k++) {
      const texel = surfaceTexels[k]
      const e = (energyFrom[texel] + (energyTo[texel] - energyFrom[texel]) * phase) / 255
      const prob = palette.light ? 0.04 + 0.78 * (1 - e) : 0.05 + 0.78 * Math.pow(e, 0.9)
      const roll = hash(Math.imul(texel, 0x9e3779b1) ^ salt)
      const idx = texel * 4
      if (roll >= prob) {
        data[idx + 3] = 0
        continue
      }
      const band = roll / prob
      const t = clamp01(e + (band < 0.35 ? 0.2 : band < 0.7 ? 0 : -0.2))
      const z = zoneMap[texel]
      let col
      if (z === 3 || phase > 0.72) {
        col = mix(palette.hazeDeep, palette.hazeBright, t)
      } else if (z === 1) {
        col = mix(palette.bone, palette.frost, t)
      } else if (z === 2) {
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
    dustCount = Math.round((currentMode === 'home' ? 4200 : 1400) * area)
    dustTheta = new Float32Array(dustCount)
    dustFrac = new Float32Array(dustCount)
    dustSpeed = new Float32Array(dustCount)
    dustPhase = new Float32Array(dustCount)
    for (let i = 0; i < dustCount; i++) {
      dustTheta[i] = hash(i * 5 + 1) * TAU
      dustFrac[i] = Math.pow(hash(i * 5 + 2), 2.2)
      dustSpeed[i] = 0.00005 * (0.7 + 0.6 * hash(i * 5 + 3))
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

  // Distant crisp silver pearl Charon hanging in quiet upper-right sky
  const drawCharon = (data, time, dim) => {
    if (currentMode !== 'home') return
    const cx = w * 0.78 + Math.cos(time * 0.00018) * 10 * scale
    const cy = h * 0.25 + Math.sin(time * 0.00018) * 6 * scale
    const cr = Math.round(13 * scale)
    for (let dy = -cr; dy <= cr; dy++) {
      for (let dx = -cr; dx <= cr; dx++) {
        const nx = dx / cr
        const ny = dy / cr
        const d2 = nx * nx + ny * ny
        if (d2 > 1) continue
        const nz = Math.sqrt(1 - d2)
        const lit = clamp01(nx * 0.46 + ny * 0.36 + nz * 0.81)
        const n = pixelHash((cx + dx) | 0, (cy + dy) | 0, 0x41a)
        const col = lit < 0.08 ? palette.disc : n < lit ? palette.bone : palette.pewter
        plot(data, w, h, cx + dx, cy + dy, col, dim * 0.92)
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
      const dx = starX[i] - ox
      const dy = starY[i] - oy
      if (dx * dx + dy * dy < or * or * 1.06) continue
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.001 + starPhase[i] * 7)
      if (pulse < 0.6) continue
      plot(data, w, h, starX[i], starY[i], palette.star, pulse * pulse * pulse * 0.78)
    }

    drawCharon(data, time, dim)

    // Kuiper glacial dust shell around Pluto's limb
    const spread = Math.min(1.6, (220 * scale) / Math.max(1, or))
    for (let i = 0; i < dustCount; i++) {
      if (dt > 0) dustTheta[i] += dustSpeed[i] * dt * boost
      const r = or * (1.03 + dustFrac[i] * spread)
      let px = ox + Math.cos(dustTheta[i]) * r
      let py = oy + Math.sin(dustTheta[i]) * r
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
      const fade = Math.pow(clamp01(1 - dustFrac[i]), 1.7)
      const col = dustFrac[i] < 0.28 ? palette.hazeBright : palette.frost
      plot(data, w, h, px, py, col, fade * (0.45 + excited * 0.45) * dim)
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

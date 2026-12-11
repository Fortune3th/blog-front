// ============================================================================
// V3 · HORIZON — True 3D Volumetric Scattered Additive Gargantua Engine
//   - 17,500 scattered 3D Keplerian plasma particles (omega ~ r^-3/2)
//   - True 3D perspective + real-time mouse camera orbit (yaw & pitch)
//   - Painter's-order 3D occlusion: rear disk gravitationally lenses UP over &
//     DOWN under the pitch-black Event Horizon; front disk slices blazingly across
//   - Additive optical radiance in dark mode + Doppler relativistic beaming
//   - Persistent momentum (dx, dy, vx, vy) for mouse tidal wakes & gravity waves
// ============================================================================

const PALETTES = {
  dark: {
    light: false,
    bg: [5, 5, 8],
    shadow: [3, 3, 5],
    photonWhite: [255, 250, 240],
    icePlatinum: [214, 228, 246],
    champagne: [242, 202, 144],
    amber: [216, 134, 78],
    copper: [148, 72, 54],
    star: [222, 228, 242],
    ink: [244, 242, 236],
  },
  light: {
    light: true,
    bg: [246, 245, 242],
    shadow: [14, 14, 16],
    photonWhite: [248, 246, 240],
    icePlatinum: [62, 82, 114],
    champagne: [132, 92, 56],
    amber: [152, 78, 44],
    copper: [108, 48, 38],
    star: [88, 92, 102],
    ink: [22, 22, 26],
  },
}

const MAX_BUFFER_PIXELS = 1_450_000
const MAX_TITLE_PARTICLES = 24_000
const GRAV_RADIUS = 192
const SHOCK_RADIUS = 126
const SENSE_RADIUS = 52
const TAU = Math.PI * 2
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

const PULSE_SLOTS = 6
const PULSE_LIFE = 1350
const SHED_SLOTS = 1200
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

// Additive optical radiance plot for dark space (overlapping 3D plasma ignites!)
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

function plotOver(data, w, h, x, y, col, alpha) {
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

// Soft radial ambient corona (Event Horizon shadow disc is drawn directly in the
// particle buffer at the exact same (ox, oy) so shadow & photon ring are 100% concentric!)
function renderAmbientShadow(ctx, size, shadowR, palette, isQuiet) {
  ctx.clearRect(0, 0, size, size)
  const c = size / 2

  if (!palette.light) {
    // Whisper-soft outer champagne/amber lensing glow
    const g = ctx.createRadialGradient(c, c, shadowR * 0.92, c, c, shadowR * 2.55)
    g.addColorStop(0, `rgba(${palette.photonWhite[0]},${palette.photonWhite[1]},${palette.photonWhite[2]},${isQuiet ? 0.14 : 0.22})`)
    g.addColorStop(0.18, `rgba(${palette.champagne[0]},${palette.champagne[1]},${palette.champagne[2]},${isQuiet ? 0.08 : 0.14})`)
    g.addColorStop(0.55, `rgba(${palette.amber[0]},${palette.amber[1]},${palette.amber[2]},${isQuiet ? 0.03 : 0.05})`)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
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
      orbFrom: { x: w * 0.5, y: h * 0.36, r: w * 0.145 },
      orbTo: { x: w * 0.78, y: h * 0.16, r: w * 0.075 },
      titleCenter: { x: w * 0.5, y: h * 0.76 },
      titleSize: w * 0.1,
    }
  }
  return {
    orbFrom: { x: w * 0.37, y: h * 0.45, r: Math.min(118, Math.max(78, minSide * 0.145)) },
    orbTo: { x: w * 0.82, y: h * 0.19, r: Math.min(50, Math.max(34, minSide * 0.052)) },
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
  let lastCssOrb = ''
  let ox = 0
  let oy = 0
  let or = 1
  let phase = 0

  // 17,500 Scattered 3D Relativistic Plasma Particles
  let pCount = 0
  let pRad = new Float32Array(0)
  let pAngle = new Float32Array(0)
  let pSpeed = new Float32Array(0)
  let pY3 = new Float32Array(0) // vertical disk thickness or polar scatter
  let pBright = new Float32Array(0)
  let pPhase = new Float32Array(0)
  let pDX = new Float32Array(0)
  let pDY = new Float32Array(0)
  let pVX = new Float32Array(0)
  let pVY = new Float32Array(0)
  let pKind = new Uint8Array(0) // 0=disk, 1=photon ring, 2=upper lensed arch, 3=lower lensed arch, 4=polar mist

  // 3D Starfield (gravitationally deflected by Einstein ring!)
  let starCount = 0
  let starX = new Float32Array(0)
  let starY = new Float32Array(0)
  let starZ = new Float32Array(0)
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

  const pulseX = new Float32Array(PULSE_SLOTS)
  const pulseY = new Float32Array(PULSE_SLOTS)
  const pulseBirth = new Float64Array(PULSE_SLOTS).fill(-1e9)
  const actPX = new Float32Array(PULSE_SLOTS)
  const actPY = new Float32Array(PULSE_SLOTS)
  const actPR = new Float32Array(PULSE_SLOTS)
  const actPAmp = new Float32Array(PULSE_SLOTS)
  let pulseNext = 0

  // Event-Horizon Matter Emission Pool (tidal-stripped cursor matter: infall spirals + Hawking/tidal ejecta)
  const shedX = new Float32Array(SHED_SLOTS)
  const shedY = new Float32Array(SHED_SLOTS)
  const shedVX = new Float32Array(SHED_SLOTS)
  const shedVY = new Float32Array(SHED_SLOTS)
  const shedLife = new Float32Array(SHED_SLOTS).fill(1)
  const shedRate = new Float32Array(SHED_SLOTS)
  const shedKind = new Uint8Array(SHED_SLOTS) // 0=infall tidal matter, 1=photon-ring slingshot, 2=Hawking blue-white spark
  let shedNext = 0
  let shedCarry = 0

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
  const cosmicField = {
    kind: 'blackhole',
    cx: 0,
    cy: 0,
    r: 160,
    horizonR: 120,
    density: 0,
    tidal: 0,
    spin: 1,
    flowX: 0,
    flowY: 0,
    tint: '#f2d59e',
  }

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

    // Publish live Event Horizon geometry in CSS px so the cursor shares the exact gravity well
    window.__BLACKHOLE_HORIZON__ = { x: ox / scale, y: oy / scale, r: or / scale }

    const key = `${(ox / scale) | 0},${(oy / scale) | 0},${(or / scale) | 0}`
    if (key === lastCssOrb) return
    lastCssOrb = key
    orbHost.style.setProperty('--orb-x', `${ox / scale}px`)
    orbHost.style.setProperty('--orb-y', `${oy / scale}px`)
    orbHost.style.setProperty('--orb-r', `${(or / scale) * 1.4}px`)
    orbHost.style.setProperty('--orb-side', ox < w / 2 ? '1' : '-1')
  }

  const buildBase = () => {
    base = new Uint8ClampedArray(w * h * 4)
    const { bg, star } = palette
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4
        const g = (pixelHash(x, y, 0x77) - 0.5) * (palette.light ? 4.5 : 2.8)
        base[idx] = bg[0] + g
        base[idx + 1] = bg[1] + g
        base[idx + 2] = bg[2] + g
        base[idx + 3] = 255
        if (pixelHash(x, y, 0x5a) < 0.00075) {
          const s = 0.2 + pixelHash(x, y, 0x5b) * 0.48
          base[idx] += (star[0] - base[idx]) * s
          base[idx + 1] += (star[1] - base[idx + 1]) * s
          base[idx + 2] += (star[2] - base[idx + 2]) * s
        }
      }
    }
  }

  const buildSprites = () => {
    spriteRadius = layout.orbFrom.r * scale
    spriteSize = Math.ceil(spriteRadius * 5.6)
    layers.orbFrom.width = layers.orbFrom.height = spriteSize
    layers.orbTo.width = layers.orbTo.height = spriteSize
    layers.orbSurface.width = layers.orbSurface.height = 1
    surfaceCtx.clearRect(0, 0, 1, 1)

    renderAmbientShadow(fromCtx, spriteSize, spriteRadius, palette, false)
    renderAmbientShadow(toCtx, spriteSize, spriteRadius, palette, true)

    layers.orb.style.width = `${spriteSize / scale}px`
    layers.orb.style.height = `${spriteSize / scale}px`
  }

  const buildCloud = () => {
    const area = Math.min(1.2, Math.max(0.5, (w * h) / 1_250_000))
    pCount = Math.round((currentMode === 'home' ? 17500 : 4200) * area)
    pRad = new Float32Array(pCount)
    pAngle = new Float32Array(pCount)
    pSpeed = new Float32Array(pCount)
    pY3 = new Float32Array(pCount)
    pBright = new Float32Array(pCount)
    pPhase = new Float32Array(pCount)
    pDX = new Float32Array(pCount)
    pDY = new Float32Array(pCount)
    pVX = new Float32Array(pCount)
    pVY = new Float32Array(pCount)
    pKind = new Uint8Array(pCount)

    for (let i = 0; i < pCount; i++) {
      const pick = hash(i * 11 + 1)
      const u1 = hash(i * 11 + 2)
      const u2 = hash(i * 11 + 3)
      const u3 = hash(i * 11 + 4)
      const u4 = hash(i * 11 + 5)

      if (pick < 0.16) {
        // --- Population A: Razor-sharp 3D Photon Sphere Ring ---
        pKind[i] = 1
        pRad[i] = 1.005 + Math.pow(u1, 2.4) * 0.085
        pAngle[i] = u2 * TAU
        pSpeed[i] = 0.00016 * (0.8 + 0.4 * u3)
        pY3[i] = (u4 - 0.5) * 0.06
        pBright[i] = 0.65 + 0.35 * (1 - u1)
      } else if (pick < 0.72) {
        // --- Population B: Wide 3D Sculpted Accretion Disk (spiral density bands!) ---
        pKind[i] = 0
        // Subtle logarithmic spiral concentration + smooth radial falloff
        const rad = 1.08 + Math.pow(u1, 1.85) * 2.95
        const spiralOffset = Math.log(rad) * 2.4
        const arm = Math.floor(u2 * 3) * (TAU / 3)
        const scatter = (u3 + u4 - 1) * 1.15
        pRad[i] = rad
        pAngle[i] = arm + spiralOffset + scatter
        // Kepler's 3rd law: inner plasma whips fast, outer glides majestically
        pSpeed[i] = (0.00015 / Math.pow(rad, 1.45)) * (0.85 + 0.3 * u3)
        // Disk flares gently in 3D vertical thickness further from shadow
        pY3[i] = (hash(i * 11 + 6) - 0.5) * (0.03 + (rad - 1.08) * 0.045)
        pBright[i] = Math.exp(-Math.max(0, rad - 1.2) * 0.55) * (0.48 + 0.52 * u4)
      } else if (pick < 0.87) {
        // --- Population C1: Upper Gravitationally Lensed Einstein Arch ---
        pKind[i] = 2
        const rad = 1.04 + Math.pow(u1, 1.85) * 0.92
        pRad[i] = rad
        pAngle[i] = u2 * TAU
        pSpeed[i] = (0.00014 / Math.pow(rad, 1.35)) * (0.85 + 0.3 * u3)
        pY3[i] = (u4 - 0.5) * 0.14
        pBright[i] = Math.exp(-(rad - 1.04) * 1.35) * (0.52 + 0.45 * u3)
      } else if (pick < 0.94) {
        // --- Population C2: Lower Secondary Lensed Arch ---
        pKind[i] = 3
        const rad = 1.03 + Math.pow(u1, 1.9) * 0.62
        pRad[i] = rad
        pAngle[i] = u2 * TAU
        pSpeed[i] = (0.00013 / Math.pow(rad, 1.35)) * (0.85 + 0.3 * u3)
        pY3[i] = (u4 - 0.5) * 0.11
        pBright[i] = Math.exp(-(rad - 1.03) * 1.75) * (0.38 + 0.35 * u3)
      } else {
        // --- Population D: Airy 3D Polar Corona Stardust ---
        pKind[i] = 4
        const rad = 1.25 + Math.pow(u1, 1.4) * 2.4
        pRad[i] = rad
        pAngle[i] = u2 * TAU
        pSpeed[i] = 0.000055 / Math.pow(rad, 1.1)
        pY3[i] = (u3 + u4 - 1) * rad * 0.62
        pBright[i] = 0.18 + 0.24 * (1 - u1)
      }
      pPhase[i] = hash(i * 17) * TAU
    }

    starCount = Math.round(380 * area)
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
      titleX[i] = titleHomeX[i] + (ox - titleHomeX[i]) * (0.08 + hash(i * 13 + 9) * 0.16) * ent
      titleY[i] = titleHomeY[i] + (oy - titleHomeY[i]) * (0.08 + hash(i * 13 + 10) * 0.16) * ent
    }
    if (frame === null) draw(performance.now(), 0)
  }

  const rebuild = () => {
    cssW = document.documentElement.clientWidth || window.innerWidth
    cssH = document.documentElement.clientHeight || window.innerHeight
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
    buildCloud()
    titleCount = 0
    if (currentMode === 'home') void buildTitle()
    draw(performance.now(), 0)
  }

  const draw = (time, dt) => {
    if (!image) return
    const data = image.data
    const step = dt > 0 ? dt / 16.67 : 0
    const plotFn = palette.light ? plotOver : plotAdd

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

    const dim = currentMode === 'home' ? 1 - 0.66 * smoothstep(0.7, 1.4, scroll) : 0.78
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
    const soft = 25 * scale
    const softSq = soft * soft
    const coreR = 16 * scale
    const relaxScale = 130 * scale
    let hitMass = 0
    let flowAccX = 0
    let flowAccY = 0

    let activePulses = 0
    for (let r = 0; r < PULSE_SLOTS; r++) {
      const age = time - pulseBirth[r]
      if (age < 0 || age > PULSE_LIFE) continue
      actPX[activePulses] = pulseX[r]
      actPY[activePulses] = pulseY[r]
      actPR[activePulses] = (6 + age * 0.28) * scale
      actPAmp[activePulses] = Math.exp(-age / 520)
      activePulses++
    }

    // Position ambient shadow sprite cleanly behind the particle canvas
    const ratio = or / spriteRadius
    const half = (spriteSize * ratio) / 2
    layers.orb.style.transform = `translate(${(ox - half) / scale}px, ${(oy - half) / scale}px) scale(${ratio.toFixed(4)})`
    layers.orb.style.opacity = (0.45 + 0.55 * dim).toFixed(3)
    layers.orbFrom.style.opacity = (1 - smoothstep(0.35, 1, phase)).toFixed(3)
    layers.orbTo.style.opacity = smoothstep(0, 0.75, phase).toFixed(3)

    data.fill(0)

    // 1. Planar 2D Starfield + Einstein-Ring Deflection
    for (let i = 0; i < starCount; i++) {
      const z = starZ[i]
      let sx = starX[i]
      let sy = (starY[i] - scroll * 60 * scale + h * 4) % h
      const dx = sx - ox
      const dy = sy - oy
      const d = Math.hypot(dx, dy)
      if (d < or * 1.02) continue
      if (d < or * 4.0) {
        const def = (or * or * 0.65) / Math.max(1, d)
        sx += (dx / d) * def
        sy += (dy / d) * def
      }
      const pulse = 0.48 + 0.52 * Math.sin(time * 0.0012 + starPhase[i] * 7)
      plotFn(data, w, h, sx, sy, palette.star, pulse * pulse * (0.38 + 0.48 * z))
    }

    // 1b. Paint crisp Event Horizon shadow disc directly in the particle buffer at exact (ox, oy)
    // so the shadow sphere and photon ring are mathematically 100% concentric on every browser/DPI!
    const shadowR = or * 0.992
    const shadowR2 = shadowR * shadowR
    const sx0 = Math.max(0, Math.floor(ox - shadowR - 1))
    const sx1 = Math.min(w - 1, Math.ceil(ox + shadowR + 1))
    const sy0 = Math.max(0, Math.floor(oy - shadowR - 1))
    const sy1 = Math.min(h - 1, Math.ceil(oy + shadowR + 1))
    const shCol = palette.shadow
    for (let sy = sy0; sy <= sy1; sy++) {
      const dy = sy - oy
      const dy2 = dy * dy
      for (let sx = sx0; sx <= sx1; sx++) {
        const dx = sx - ox
        if (dx * dx + dy2 <= shadowR2) {
          const idx = (sy * w + sx) * 4
          data[idx] = shCol[0]
          data[idx + 1] = shCol[1]
          data[idx + 2] = shCol[2]
          data[idx + 3] = 255
        }
      }
    }

    // 2. Clean Planar 2D Graphic Gargantua Plate (no 3D camera wobble, no MENU spin!)
    const pitch = 0.24
    const roll = -0.28
    const cp = Math.cos(pitch)
    const sp = Math.sin(pitch)
    const cr = Math.cos(roll)
    const sr = Math.sin(roll)

    const drag = Math.pow(0.895, step || 1)
    const baseRestoreK = 0.042 * step
    const pulseBand = 32 * scale
    const shadowCutSq = (or * 0.985) * (or * 0.985)

    for (let i = 0; i < pCount; i++) {
      if (dt > 0) pAngle[i] += pSpeed[i] * dt
      const ang = pAngle[i]
      const r = pRad[i]
      const kind = pKind[i]
      const c = Math.cos(ang)
      const s = Math.sin(ang)

      let x3 = 0
      let y3 = 0
      let z3 = 0
      let doppler = 0.5 - c * 0.48
      let isFront = true

      if (kind === 1) {
        // Photon sphere ring hugging the 3D limb perpendicular to viewer
        x3 = c * r
        y3 = s * r
        z3 = pY3[i]
        doppler = 0.55 - c * 0.35
        isFront = true
      } else if (kind === 2 || kind === 3) {
        // Upper (kind=2) & Lower (kind=3) Gravitationally Lensed Einstein Arches!
        // Flow smoothly in a curved 3D vertical halo behind/over the black shadow
        const sign = kind === 2 ? -1 : 1
        const archSin = Math.abs(s) // always arcs over top (-y) or under bottom (+y)
        const pinch = 0.94 + 0.06 * Math.abs(c)
        x3 = c * r * pinch
        // Smooth curved parabolic/circular lensing arch hugging the shadow rim
        y3 = sign * (Math.sqrt(Math.max(0.02, r * r - x3 * x3 * 0.88)) * (kind === 2 ? 0.96 : 0.86) + pY3[i])
        z3 = 0.25 + archSin * 0.35 // sits slightly behind front disk in 3D perspective
        isFront = false
        doppler = 0.52 - c * 0.42
      } else {
        // True 3D Keplerian Accretion Disk (kind=0) & Polar Corona (kind=4)
        const dx0 = c * r
        const dz0 = s * r
        const dy0 = pY3[i]
        // Apply 3D camera pitch around X-axis
        x3 = dx0
        y3 = dy0 * cp - dz0 * sp
        z3 = dy0 * sp + dz0 * cp
        isFront = z3 <= 0
      }

      // Apply Gargantua graphic diagonal roll (orthographic 2D planar projection)
      const xr = x3 * cr - y3 * sr
      const yr = x3 * sr + y3 * cr

      const homeX = ox + xr * or
      const homeY = oy + yr * or - scrollVel * 12 * scale

      // True 3D Event Horizon Occlusion: particles behind the black sphere are swallowed!
      if (!isFront) {
        const odx = homeX - ox
        const ody = homeY - oy
        if (odx * odx + ody * ody < shadowCutSq) continue
      }

      let dx = pDX[i]
      let dy = pDY[i]
      let vx = pVX[i]
      let vy = pVY[i]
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
                const sw2 = sw * sw
                hitMass += sw2
                flowAccX += (-s * cr - c * cp * sr) * 1.4 * sw2 * scale
                flowAccY += (-s * sr + c * cp * cr) * 1.4 * sw2 * scale
              }

              // 1. Plummer Gravitational Pull + Accretion Vortex around Cursor
              const plummer = (d * soft) / (d2 + softSq)
              const corePush = d < coreR ? (1 - d / coreR) * 0.68 : 0
              const gPull = (plummer * 1.46 - corePush) * f2 * gravWeight * scale
              const gSwirl = plummer * 0.76 * f2 * (0.55 + 0.45 * gravWeight) * scale
              vx += (nx * gPull - ny * gSwirl) * step
              vy += (ny * gPull + nx * gSwirl) * step

              // 2. Hyperbolic Slingshot & Bow-Shock Dispersion tearing open the accretion disk!
              if (impactRegime > 0.01 && d < shockReach) {
                const sf = 1 - d / shockReach
                const s2 = sf * sf
                const rx = -gx
                const ry = -gy
                const along = rx * ptrUX + ry * ptrUY
                const perp = rx * -ptrUY + ry * ptrUX
                const latSign = Math.abs(perp) > 3 * scale ? (perp > 0 ? 1 : -1) : Math.sin(pPhase[i]) >= 0 ? 1 : -1
                const turb = 0.62 + 0.76 * Math.sin(pPhase[i] * 3.7)
                const shockPwr = Math.min(5.4, uSpeed * 0.24) * impactRegime * s2 * turb * scale

                if (along < -26 * scale) {
                  vx += (-ptrUY * -latSign * 0.32 + ptrUX * 0.52 - nx * 0.28) * shockPwr * step
                  vy += (ptrUX * -latSign * 0.32 + ptrUY * 0.52 - ny * 0.28) * shockPwr * step
                } else {
                  vx += (-nx * 0.72 + -ptrUY * latSign * 0.82 + ptrUX * 0.3) * shockPwr * step
                  vy += (-ny * 0.72 + ptrUX * latSign * 0.82 + ptrUY * 0.3) * shockPwr * step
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
            vx += (rx / d) * env * 2.15 * step
            vy += (ry / d) * env * 2.15 * step
          }
        }
        // 3. Non-linear Keplerian Self-Gravitating Orbital Relaxation
        const disp = Math.hypot(dx, dy)
        const kEff = baseRestoreK / (1 + disp / relaxScale)
        const curl = kEff * 0.28
        vx = (vx - dx * kEff + dy * curl) * drag
        vy = (vy - dy * kEff - dx * curl) * drag
        dx += vx * step
        dy += vy * step
        pDX[i] = dx
        pDY[i] = dy
        pVX[i] = vx
        pVY[i] = vy
        px = homeX + dx
        py = homeY + dy
      }

      if (px < -2 || py < -2 || px > w + 2 || py > h + 2) continue

      // Relativistic Doppler Beaming + Depth Luminosity
      const kinetic = clamp01(Math.hypot(vx, vy) * 0.2)
      const hot = clamp01(doppler * 0.72 + (kind === 1 ? 0.35 : (1 - Math.min(1, (r - 1.04) / 1.5)) * 0.32) + kinetic * 0.25)
      const quietCooling = phase * 0.32
      let col
      if (kind === 1 && hot > 0.72) {
        col = phase > 0.45 ? palette.icePlatinum : palette.photonWhite
      } else if (hot > 0.76) {
        col = palette.photonWhite
      } else if (hot > 0.48) {
        col = palette.champagne
      } else if (hot > 0.24) {
        col = palette.amber
      } else {
        col = palette.copper
      }

      const depthShade = clamp01(0.65 + (0.6 - z3) * 0.28)
      const twinkle = 0.78 + 0.22 * Math.sin(time * 0.0011 + pPhase[i])
      const alpha = pBright[i] * depthShade * twinkle * (0.58 + 0.56 * doppler) * (1 - quietCooling * 0.4) * (0.78 + excited * 0.25) * dim
      plotFn(data, w, h, px, py, col, alpha)
    }

    // 3. Event-Horizon Matter Emission: crossing or grazing the Schwarzschild radius
    // strips physical matter particles off the cursor into spiraling infall & luminous ejecta!
    if (dt > 0 && ptrActive) {
      const hdx = pointerX - ox
      const hdy = pointerY - oy
      const hDist = Math.hypot(hdx, hdy)
      const tidalRadius = or * 2.05
      if (hDist < tidalRadius) {
        const insideHorizon = hDist < or * 1.05
        const proximity = clamp01(1 - hDist / tidalRadius)
        // Intense matter shedding inside the Event Horizon, gentler Roche-limit stripping outside
        const emitRate = (insideHorizon ? 14 + ptrSpeed * 0.9 : 2.5 + proximity * 9 + ptrSpeed * 0.45) * step
        shedCarry += emitRate
        const countToSpawn = Math.min(28, Math.floor(shedCarry))
        shedCarry -= countToSpawn

        const invD = hDist > 0.5 ? 1 / hDist : 0
        const rx = hDist > 0.5 ? hdx * invD : Math.cos(time * 0.01)
        const ry = hDist > 0.5 ? hdy * invD : Math.sin(time * 0.01)
        // Tangential Kerr frame-dragging direction around the horizon
        const tx = -ry
        const ty = rx

        for (let s = 0; s < countToSpawn; s++) {
          const i = shedNext
          shedNext = (shedNext + 1) % SHED_SLOTS
          const r1 = hash((i * 1973 + (time | 0) * 13 + s * 31) >>> 0)
          const r2 = hash((i * 2971 + (time | 0) * 17 + s * 47) >>> 0)
          const r3 = hash((i * 3571 + (time | 0) * 23 + s * 59) >>> 0)

          const jitterAng = r1 * TAU
          const jitterRad = Math.sqrt(r2) * (insideHorizon ? 8 : 5) * scale
          shedX[i] = pointerX + Math.cos(jitterAng) * jitterRad
          shedY[i] = pointerY + Math.sin(jitterAng) * jitterRad
          shedLife[i] = 0

          if (insideHorizon) {
            if (r3 < 0.42) {
              // Escaping relativistic matter / Hawking radiation sparks erupting outward across the horizon
              shedKind[i] = r3 < 0.16 ? 2 : 1
              const burstAng = Math.atan2(ry, rx) + (r1 - 0.5) * 2.8
              const spd = (1.6 + r2 * 3.4) * scale
              shedVX[i] = Math.cos(burstAng) * spd + ptrVX * 0.18
              shedVY[i] = Math.sin(burstAng) * spd + ptrVY * 0.18
              shedRate[i] = 1 / (680 + r2 * 950)
            } else {
              // Tidal-stripped matter swirling rapidly around & plunging into the singularity
              shedKind[i] = 0
              const tangSpd = (1.8 + r1 * 2.6) * scale
              const radSpd = (0.35 + r2 * 1.1) * scale
              shedVX[i] = tx * tangSpd - rx * radSpd + ptrVX * 0.22
              shedVY[i] = ty * tangSpd - ry * radSpd + ptrVY * 0.22
              shedRate[i] = 1 / (520 + r2 * 820)
            }
          } else {
            // Outer Roche limit: matter peels off toward the photon sphere in curved tidal arcs
            shedKind[i] = r3 < 0.24 ? 1 : 0
            const tangSpd = (1.1 + r1 * 2.1) * scale
            const pullSpd = (0.6 + r2 * 1.4) * scale
            shedVX[i] = tx * tangSpd - rx * pullSpd + ptrVX * 0.25
            shedVY[i] = ty * tangSpd - ry * pullSpd + ptrVY * 0.25
            shedRate[i] = 1 / (700 + r2 * 1050)
          }
        }
      }
    }

    // Integrate & render live shed horizon matter particles under real gravity + Kerr swirl!
    const gravityStrength = or * 0.16 * step
    const shedDrag = Math.pow(0.985, step || 1)
    for (let i = 0; i < SHED_SLOTS; i++) {
      const life = shedLife[i]
      if (life >= 1) continue
      let sx = shedX[i]
      let sy = shedY[i]
      let vx = shedVX[i]
      let vy = shedVY[i]
      const kind = shedKind[i]

      if (dt > 0) {
        const gdx = ox - sx
        const gdy = oy - sy
        const gd = Math.hypot(gdx, gdy) || 1
        const gx = gdx / gd
        const gy = gdy / gd

        if (kind === 0) {
          // Strong inward gravity + Kerr tangential frame-dragging swirl
          const pull = Math.min(2.2 * scale, (gravityStrength * 2.6) / Math.max(or * 0.25, gd))
          vx = (vx + (gx * pull - gy * pull * 0.42)) * shedDrag
          vy = (vy + (gy * pull + gx * pull * 0.42)) * shedDrag
          // Swallowed cleanly when collapsing right into the singularity core
          if (gd < or * 0.14) {
            shedLife[i] = 1
            continue
          }
        } else {
          // Escaping relativistic ejecta / Hawking sparks curve gracefully under gravity as they decelerate
          const pull = Math.min(0.85 * scale, (gravityStrength * 0.85) / Math.max(or * 0.45, gd))
          vx = (vx + gx * pull * 0.45 - gy * pull * 0.55) * Math.pow(0.962, step)
          vy = (vy + gy * pull * 0.45 + gx * pull * 0.55) * Math.pow(0.962, step)
        }

        sx += vx * step
        sy += vy * step
        shedX[i] = sx
        shedY[i] = sy
        shedVX[i] = vx
        shedVY[i] = vy
        shedLife[i] = life + shedRate[i] * dt
      }

      const fade = Math.sin(clamp01(shedLife[i]) * Math.PI)
      const col =
        kind === 2
          ? palette.icePlatinum
          : kind === 1
            ? life < 0.35
              ? palette.photonWhite
              : palette.champagne
            : life < 0.45
              ? palette.photonWhite
              : palette.amber
      const alpha = fade * (kind === 2 ? 0.92 : 0.82) * dim
      plotFn(data, w, h, sx, sy, col, alpha)
      // Tiny luminous motion micro-trail for fast relativistic matter
      if (fade > 0.35) {
        plotFn(data, w, h, sx - vx * 0.55, sy - vy * 0.55, col, alpha * 0.48)
      }
    }

    // Publish live Black Hole & Accretion Disk field to the particle cursor!
    const areaNorm = Math.min(1.2, Math.max(0.5, (w * h) / 1_250_000))
    cosmicField.cx = ox / scale
    cosmicField.cy = oy / scale
    cosmicField.r = (or * 1.65) / scale
    cosmicField.horizonR = or / scale
    if (ptrInside) {
      const cDist = Math.hypot(pointerX - ox, pointerY - oy)
      const diskDensity = Math.min(1.35, hitMass / (72 * areaNorm))
      const horizonTidal = cDist < or * 2.15 ? Math.pow(clamp01(1 - cDist / (or * 2.15)), 1.2) : 0
      cosmicField.density = dt > 0 ? Math.max(diskDensity, horizonTidal * 0.95) : cosmicField.density
      cosmicField.tidal = dt > 0 ? Math.max(horizonTidal * 1.15, diskDensity * 0.52) : cosmicField.tidal
      cosmicField.flowX = hitMass > 0.5 ? (flowAccX / hitMass) / scale : 0
      cosmicField.flowY = hitMass > 0.5 ? (flowAccY / hitMass) / scale : 0
      cosmicField.tint = palette.light ? '#885636' : '#f2d59e'
    } else {
      cosmicField.density = 0
      cosmicField.tidal = 0
      cosmicField.flowX = 0
      cosmicField.flowY = 0
    }
    window.__COSMIC_FIELD__ = cosmicField

    // 4. Unified Title particles (snappy recovery)
    const titleStiff = 0.055 * step
    const titleDamp = Math.pow(0.85, step || 1)
    const titleReachSq = gravReachSq * 0.58
    const titleReach = Math.sqrt(titleReachSq)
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

      const col = flash > 0.25 ? palette.champagne : palette.ink
      plotFn(data, w, h, x, y, col, clamp01(0.92 + flash) * (1 - 0.92 * q) * dim)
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
      const nextW = document.documentElement.clientWidth || window.innerWidth
      const nextH = document.documentElement.clientHeight || window.innerHeight
      if (nextW !== cssW || Math.abs(nextH - cssH) > 120) rebuild()
    }, 120)
  }
  const onPointerMove = (e) => {
    pointerX = e.clientX * scale
    pointerY = e.clientY * scale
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
    destroy() {
      stop()
      titleVersion++
      delete window.__BLACKHOLE_HORIZON__
    },
  }
}

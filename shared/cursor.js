// ============================================================================
// Ultra-Fine 1px Silver-Dust Particle Cursor
// ============================================================================

const CURSOR_SIZE = 72
const PARTICLE_COUNT = 160
const HOTSPOT = { x: 28, y: 22 }
const CENTER = { x: 35, y: 37 }
const OUTER_RADIUS = 15
const TRAIL_MS = 160

const ANCHOR_OFFSETS = [
  [0, 0],
  [1.4, 0],
  [0, 1.4],
  [1.4, 1.4],
  [-1.4, 0],
  [0, -1.4],
  [2.8, 1.4],
  [1.4, 2.8],
  [-1.4, -1.4],
]

const OUTLINE = [
  [28, 22],
  [28, 41],
  [33, 36.5],
  [36, 44],
  [40.5, 42],
  [37.5, 34.5],
  [45, 34.5],
]

function insideOutline(x, y) {
  let inside = false
  for (let i = 0, prev = OUTLINE.length - 1; i < OUTLINE.length; prev = i++) {
    const [x1, y1] = OUTLINE[i]
    const [x2, y2] = OUTLINE[prev]
    if ((y1 > y) !== (y2 > y) && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside
  }
  return inside
}

const ORIGINS = (() => {
  const pts = []
  for (let y = 22.5; y < 45; y += 1.55) {
    for (let x = 28; x < 46; x += 1.55) {
      if (insideOutline(x, y)) pts.push({ x, y })
    }
  }
  return Array.from({ length: PARTICLE_COUNT }, (_, i) => pts[Math.floor((i / PARTICLE_COUNT) * pts.length)])
})()

export function mountFineCursor(canvas) {
  const desktop = window.matchMedia('(hover: hover) and (pointer: fine)')
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const ctx = canvas.getContext('2d')
  if (!ctx) return { destroy() {} }

  let frame = null
  let visible = false
  let pressed = false
  let pressOpacity = 1
  let pointer = { x: -CURSOR_SIZE, y: -CURSOR_SIZE }
  let prevTime = null
  let reform = 1
  let disposed = false
  const bursts = []
  const history = []

  const anchors = ORIGINS.map(({ x, y }, i) => ({ i, d: Math.hypot(x - HOTSPOT.x, y - HOTSPOT.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, ANCHOR_OFFSETS.length)
    .map(({ i }) => i)

  const particles = ORIGINS.map(({ x, y }, i) => {
    const slot = anchors.indexOf(i)
    return {
      ox: x,
      oy: y,
      x,
      y,
      vx: 0,
      vy: 0,
      size: i % 10 === 0 ? 1.4 : 1.15,
      phase: i * 0.77,
      rx: -CURSOR_SIZE,
      ry: -CURSOR_SIZE,
      anchor: slot === -1 ? null : { x: HOTSPOT.x + ANCHOR_OFFSETS[slot][0], y: HOTSPOT.y + ANCHOR_OFFSETS[slot][1] },
    }
  })

  const enabled = () => desktop.matches && !reduced.matches

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = window.innerWidth * dpr
    canvas.height = window.innerHeight * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  const syncCap = () => {
    const active = enabled()
    document.documentElement.classList.toggle('fine-cursor-active', active)
    if (!active) {
      pressed = false
      pressOpacity = 1
      reform = 1
      bursts.length = 0
      canvas.style.opacity = '0'
      return
    }
    start()
  }

  const onMove = (e) => {
    const t = e.timeStamp || performance.now()
    pointer = { x: e.clientX, y: e.clientY }
    history.push({ x: pointer.x, y: pointer.y, time: t })
    while (history.length > 1 && history[0].time < t - TRAIL_MS) history.shift()
    visible = true
  }

  const onDown = () => {
    if (!enabled()) return
    pressed = true
    for (const p of particles) {
      p.x = p.ox
      p.y = p.oy
      p.vx = 0
      p.vy = 0
      if (p.anchor) continue
      const dx = p.x - CENTER.x
      const dy = p.y - CENTER.y
      const d = Math.hypot(dx, dy) || 1
      p.vx = (dx / d) * 4.8
      p.vy = (dy / d) * 4.8
    }
  }

  const onUp = () => {
    if (!enabled() || !pressed) return
    pressed = false
    reform = 0
    if (pressOpacity > 0.01) {
      bursts.push({
        opacity: pressOpacity,
        items: particles
          .filter((p) => !p.anchor)
          .map(({ rx, ry, vx, vy, size, phase }) => ({ x: rx, y: ry, vx, vy, size, phase })),
      })
    }
    for (const p of particles) {
      p.x = CENTER.x
      p.y = CENTER.y
      p.vx = 0
      p.vy = 0
    }
  }

  const at = (t) => {
    if (!history.length || t >= history[history.length - 1].time) return pointer
    const first = history[0]
    if (t <= first.time) return first
    for (let i = history.length - 1; i > 0; i--) {
      const a = history[i - 1]
      const b = history[i]
      if (t < a.time || t > b.time) continue
      const k = (t - a.time) / Math.max(0.001, b.time - a.time)
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }
    }
    return first
  }

  const render = (time) => {
    frame = null
    if (!enabled() || document.hidden) {
      canvas.style.opacity = '0'
      return
    }
    frame = requestAnimationFrame(render)
    const fs = prevTime ? Math.min(2.5, Math.max(0.5, (time - prevTime) / 16.67)) : 1
    prevTime = time
    canvas.style.opacity = visible ? '1' : '0'

    const cx = pointer.x - HOTSPOT.x
    const cy = pointer.y - HOTSPOT.y
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)

    pressOpacity += ((pressed ? 0 : 1) - pressOpacity) * (pressed ? 0.06 : 0.095)
    if (!pressed && reform < 1) reform = Math.min(1, reform + 0.08 * fs)

    const ink = getComputedStyle(document.documentElement).getPropertyValue('--text-heading').trim() || '#f3f2ee'
    ctx.fillStyle = ink

    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i]
      b.opacity *= 0.94
      if (b.opacity < 0.01) {
        bursts.splice(i, 1)
        continue
      }
      for (const p of b.items) {
        p.vx *= 0.87
        p.vy *= 0.87
        p.x += p.vx
        p.y += p.vy
        ctx.globalAlpha = 0.55 * b.opacity
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size)
      }
    }

    if (visible) {
      for (const p of particles) {
        const lag = Math.min(1, Math.hypot(p.ox - CENTER.x, p.oy - CENTER.y) / OUTER_RADIUS)
        const slow = Math.pow(Math.max(0, (lag - 0.25) / 0.75), 0.42)
        let dx
        let dy
        if (pressed && p.anchor) {
          const pull = 1 - Math.pow(0.65, fs)
          p.x += (p.anchor.x - p.x) * pull
          p.y += (p.anchor.y - p.y) * pull
          dx = cx + p.x
          dy = cy + p.y
        } else if (pressed) {
          p.vx *= Math.pow(0.78, fs)
          p.vy *= Math.pow(0.78, fs)
          p.x += p.vx * fs
          p.y += p.vy * fs
          dx = cx + p.x
          dy = cy + p.y
        } else if (reform < 1) {
          const e = 1 - Math.pow(1 - reform, 3)
          dx = cx + CENTER.x + (p.ox - CENTER.x) * e
          dy = cy + CENTER.y + (p.oy - CENTER.y) * e
        } else {
          const tr = at(time - slow * TRAIL_MS)
          dx = tr.x - HOTSPOT.x + p.ox
          dy = tr.y - HOTSPOT.y + p.oy
        }
        p.rx = dx
        p.ry = dy
        const shimmer = 0.55 + (Math.sin(time * 0.0038 + p.phase) + 1) * 0.2
        ctx.globalAlpha = pressed && p.anchor ? 0.92 : shimmer * pressOpacity
        ctx.fillRect(Math.round(dx), Math.round(dy), p.size, p.size)
      }
    }
    ctx.globalAlpha = 1
  }

  function start() {
    if (!disposed && frame === null && enabled() && !document.hidden) {
      prevTime = null
      frame = requestAnimationFrame(render)
    }
  }

  resize()
  syncCap()
  window.addEventListener('pointermove', onMove, { passive: true })
  window.addEventListener('pointerdown', onDown, { passive: true })
  window.addEventListener('pointerup', onUp, { passive: true })
  window.addEventListener('pointercancel', onUp, { passive: true })
  window.addEventListener('resize', resize, { passive: true })
  desktop.addEventListener('change', syncCap)
  reduced.addEventListener('change', syncCap)
  document.addEventListener('visibilitychange', start)

  return {
    destroy() {
      disposed = true
      if (frame !== null) cancelAnimationFrame(frame)
      document.documentElement.classList.remove('fine-cursor-active')
    },
  }
}

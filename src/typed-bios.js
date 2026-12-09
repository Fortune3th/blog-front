// ============================================================================
// CRT Particle Typewriter — Rasterizes live keystrokes into particles with
// scanlines and interactive pointer repulsion during the 5s hold window.
// Unmounts automatically when scrolled away from the top of the home hero.
// ============================================================================

const LINES = [
  'Notes on pixel buffers, slow reading, and quiet web craft.',
  'Writing from the shadow of an eclipse over wind-carved sand.',
  'Zero WebGL dependencies — just typed arrays and ImageData.',
  'Hover the eclipse to open the orbit; scroll to read.',
]

const TYPE_SPEED = 72
const BACKSPACE_SPEED = 28
const HOLD_DELAY = 4800
const INTERACTION_RADIUS = 92
const INTERACTION_FORCE = 0.64

export function mountTypedBios(container) {
  const textEl = container.querySelector('.typed-bio-ghost')
  const canvas = container.querySelector('.typed-bio-canvas')
  if (!textEl || !canvas) return { destroy() {} }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let particles = []
  let textStart = 0
  let pointer = { x: -9999, y: -9999, active: false }
  let holding = false
  let frame = null
  let timer = null
  let width = 0
  let height = 0
  let ctx = null
  let disposed = false
  let pausedByScroll = false

  let lineIndex = 0
  let charIndex = 0
  let deleting = false

  const buildParticles = () => {
    const rect = textEl.getBoundingClientRect()
    const styles = getComputedStyle(textEl)
    width = Math.ceil(rect.width)
    height = Math.ceil(rect.height)
    if (!width || !height) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const cw = Math.ceil(width * dpr)
    const ch = Math.ceil(height * dpr)
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw
      canvas.height = ch
    }
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`
    ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const source = document.createElement('canvas')
    source.width = width * 2
    source.height = height * 2
    const sCtx = source.getContext('2d', { willReadFrequently: true })
    if (!sCtx) return
    sCtx.scale(2, 2)
    sCtx.font = `${styles.fontStyle} ${styles.fontWeight} ${styles.fontSize}/${styles.lineHeight} ${styles.fontFamily}`
    sCtx.textBaseline = 'middle'
    const text = textEl.textContent || ''
    const tw = sCtx.measureText(text).width
    const nextStart = (width - tw) / 2
    sCtx.fillText(text, nextStart, height / 2 + 1)

    const pixels = sCtx.getImageData(0, 0, source.width, source.height).data
    const prevStart = textStart
    const existing = new Map(
      particles.map((p) => [`${Math.round((p.originX - prevStart) * 10)}:${p.originY}`, p])
    )
    const next = []
    for (let y = 0; y < source.height; y += 3) {
      for (let x = 0; x < source.width; x += 3) {
        if (pixels[(y * source.width + x) * 4 + 3] < 108) continue
        const ox = x / 2
        const oy = y / 2
        const prev = existing.get(`${Math.round((ox - nextStart) * 10)}:${oy}`)
        next.push(
          prev
            ? { ...prev, originX: ox, originY: oy, x: prev.x + nextStart - prevStart }
            : { originX: ox, originY: oy, x: ox, y: oy, vx: 0, vy: 0 }
        )
      }
    }
    particles = next
    textStart = nextStart
  }

  const tick = () => {
    if (disposed || pausedByScroll) return
    const line = LINES[lineIndex]
    if (reducedMotion.matches) {
      textEl.textContent = LINES[0]
      holding = true
      buildParticles()
      renderOnce(0)
      return
    }
    if (!deleting) {
      holding = false
      charIndex += 1
      textEl.textContent = line.slice(0, charIndex)
      buildParticles()
      if (charIndex === line.length) {
        holding = true
        deleting = true
        timer = window.setTimeout(tick, HOLD_DELAY)
        return
      }
      timer = window.setTimeout(tick, TYPE_SPEED)
      return
    }
    holding = false
    charIndex -= 1
    textEl.textContent = line.slice(0, charIndex)
    buildParticles()
    if (charIndex === 0) {
      deleting = false
      lineIndex = (lineIndex + 1) % LINES.length
      timer = window.setTimeout(tick, 320)
      return
    }
    timer = window.setTimeout(tick, BACKSPACE_SPEED)
  }

  const renderOnce = (time) => {
    if (!ctx) return
    const canDisturb = pointer.active && holding && !reducedMotion.matches
    ctx.clearRect(0, 0, width, height)
    ctx.fillStyle = getComputedStyle(textEl).color
    for (const p of particles) {
      const dx = p.x - pointer.x
      const dy = p.y - pointer.y
      const dist = Math.hypot(dx, dy) || 0.01
      if (canDisturb && dist < INTERACTION_RADIUS) {
        const strength = (1 - dist / INTERACTION_RADIUS) * INTERACTION_FORCE
        p.vx += (dx / dist) * strength
        p.vy += (dy / dist) * strength
      }
      p.vx += (p.originX - p.x) * 0.075
      p.vy += (p.originY - p.y) * 0.075
      p.vx *= 0.76
      p.vy *= 0.76
      p.x += p.vx
      p.y += p.vy
      const jitter = canDisturb || reducedMotion.matches ? 0 : Math.sin(p.originY * 0.48 + time * 0.004) * 0.34
      ctx.fillRect(Math.round(p.x + jitter), Math.round(p.y), 1.55, 1.55)
    }
    if (!canDisturb) {
      ctx.save()
      ctx.globalCompositeOperation = 'destination-out'
      ctx.globalAlpha = 0.07
      for (let y = 1; y < height; y += 4) ctx.fillRect(0, y, width, 1)
      ctx.restore()
    }
  }

  const loop = (time) => {
    frame = null
    if (disposed || pausedByScroll || document.hidden || reducedMotion.matches) return
    renderOnce(time)
    frame = requestAnimationFrame(loop)
  }

  const syncScrollState = () => {
    const away = window.scrollY > 24
    if (away === pausedByScroll) return
    pausedByScroll = away
    container.style.visibility = away ? 'hidden' : 'visible'
    if (away) {
      if (timer !== null) window.clearTimeout(timer)
      if (frame !== null) cancelAnimationFrame(frame)
      timer = null
      frame = null
    } else {
      tick()
      if (!reducedMotion.matches && frame === null) frame = requestAnimationFrame(loop)
    }
  }

  const onEnter = (e) => {
    const r = container.getBoundingClientRect()
    pointer = { x: e.clientX - r.left, y: e.clientY - r.top, active: true }
  }
  const onMove = (e) => {
    const r = container.getBoundingClientRect()
    pointer.x = e.clientX - r.left
    pointer.y = e.clientY - r.top
  }
  const onLeave = () => {
    pointer.active = false
  }

  const ro = new ResizeObserver(() => {
    if (!pausedByScroll) buildParticles()
  })
  ro.observe(textEl)

  container.addEventListener('pointerenter', onEnter)
  container.addEventListener('pointermove', onMove)
  container.addEventListener('pointerleave', onLeave)
  window.addEventListener('scroll', syncScrollState, { passive: true })

  syncScrollState()
  if (!pausedByScroll) {
    tick()
    if (!reducedMotion.matches) frame = requestAnimationFrame(loop)
  }

  return {
    destroy() {
      disposed = true
      ro.disconnect()
      if (timer !== null) window.clearTimeout(timer)
      if (frame !== null) cancelAnimationFrame(frame)
      container.removeEventListener('pointerenter', onEnter)
      container.removeEventListener('pointermove', onMove)
      container.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('scroll', syncScrollState)
    },
  }
}

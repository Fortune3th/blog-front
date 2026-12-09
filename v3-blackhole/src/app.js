// ============================================================================
// HORIZON / 黑洞 — Minimal Multi-View App
// ============================================================================

import { createBlackHoleScene } from './blackhole-engine.js'
import { mountParticleCursor } from './particle-cursor.js'
import { ESSAYS, blackHoleGlyphSVG, coverSVG } from './posts.js'

const NAV_LINKS = [
  { route: '/essays', label: 'NOTES' },
  { route: '/about', label: 'INFO' },
]

const CLOSE_DELAY_MS = 380
const HOVER_BUFFER = 42
const SCROLL_QUIET_MS = 250
const COMPACT_RADIUS = 72

const state = {
  theme: localStorage.getItem('horizon-theme') === 'light' ? 'light' : 'dark',
  route: '/',
  searchOpen: false,
  searchQuery: '',
  searchActiveIndex: 0,
}

let scene = null
let tocCleanup = null

const appMain = document.getElementById('app-main')
const navAnchor = document.getElementById('orb-nav-anchor')
const navGroup = document.getElementById('orb-nav-group')
const navTrigger = document.getElementById('orb-nav-trigger')
const navRing = document.getElementById('orb-nav-ring')
const themeBtn = document.getElementById('theme-toggle')
const searchBtn = document.getElementById('search-trigger')
const progressBadge = document.getElementById('progress-readout')
const progressValue = document.getElementById('progress-value')
const searchBackdrop = document.getElementById('search-backdrop')
const searchInput = document.getElementById('search-input')
const searchResults = document.getElementById('search-results')

function applyTheme(next) {
  state.theme = next
  document.documentElement.dataset.theme = next
  localStorage.setItem('horizon-theme', next)
  themeBtn.textContent = next === 'dark' ? 'INK' : 'VOID'
  if (scene) scene.setTheme(next)
}

themeBtn.addEventListener('click', () => applyTheme(state.theme === 'dark' ? 'light' : 'dark'))

const navCtrl = (() => {
  let open = false
  let closeTimer = null
  let scrollQuietAt = 0
  let openedByHoverAt = 0
  let wasOpenBeforePress = false
  let pointerPressing = false

  const cancelClose = () => {
    if (closeTimer !== null) window.clearTimeout(closeTimer)
    closeTimer = null
  }
  const setOpen = (next, source = 'manual') => {
    if (open === next) return
    open = next
    if (open && source === 'hover') openedByHoverAt = performance.now()
    navGroup.dataset.open = String(open)
    navTrigger.setAttribute('aria-expanded', String(open))
    if (scene) scene.setExcited(open)
    if (!open) cancelClose()
  }
  const scheduleClose = () => {
    cancelClose()
    closeTimer = window.setTimeout(() => {
      closeTimer = null
      setOpen(false)
    }, CLOSE_DELAY_MS)
  }

  const renderLinks = (currentRoute) => {
    const compact = currentRoute !== '/'
    navGroup.dataset.compact = String(compact)
    const items = compact ? [{ route: '/', label: 'HOME' }, ...NAV_LINKS] : NAV_LINKS
    navRing.innerHTML = items
      .map((item, idx) => {
        const ay = items.length > 1 ? -0.3 + (0.95 * idx) / (items.length - 1) : 0
        const ax = Math.sqrt(Math.max(0.2, 1 - ay * ay))
        const cdy = -8 + idx * 26
        const cdx = Math.sqrt(Math.max(0, COMPACT_RADIUS ** 2 - cdy * cdy))
        const isActive =
          item.route === '/'
            ? currentRoute === '/'
            : currentRoute === item.route || (item.route === '/essays' && currentRoute.startsWith('/post/'))
        return `
          <a href="#${item.route}" class="nebula-nav-item" ${isActive ? 'aria-current="page"' : ''}
            style="--ax:${ax.toFixed(4)}; --ay:${ay.toFixed(4)}; --cdx:${cdx.toFixed(1)}px; --cdy:${cdy}px; transition-delay:${idx * 40}ms;">
            ${blackHoleGlyphSVG(isActive ? 0.5 : (idx + 1) / (items.length + 1))}
            <span>${item.label}</span>
          </a>
        `
      })
      .join('')
  }

  navTrigger.addEventListener('pointerdown', (e) => {
    e.stopPropagation()
    pointerPressing = true
    wasOpenBeforePress = open
  })
  navTrigger.addEventListener('click', (e) => {
    e.stopPropagation()
    if (open && performance.now() - openedByHoverAt < 500) {
      openedByHoverAt = 0
      cancelClose()
      pointerPressing = false
      return
    }
    setOpen(!wasOpenBeforePress, 'click')
    pointerPressing = false
  })
  navGroup.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || performance.now() < scrollQuietAt) return
    cancelClose()
    setOpen(true, 'hover')
  })
  navGroup.addEventListener('focusin', () => !pointerPressing && setOpen(true, 'focus'))
  navGroup.addEventListener('focusout', (e) => !navGroup.contains(e.relatedTarget) && setOpen(false))
  window.addEventListener('scroll', () => {
    scrollQuietAt = performance.now() + SCROLL_QUIET_MS
    cancelClose()
    setOpen(false)
  }, { passive: true })
  window.addEventListener('pointermove', (e) => {
    if (!open || e.pointerType !== 'mouse') return
    const rect = navGroup.getBoundingClientRect()
    const rx = rect.width / 2
    const ry = rect.height / 2
    let near = Math.hypot((e.clientX - (rect.left + rx)) / Math.max(1, rx + HOVER_BUFFER), (e.clientY - (rect.top + ry)) / Math.max(1, ry + HOVER_BUFFER)) <= 1
    if (!near) {
      for (const a of navRing.querySelectorAll('a')) {
        const r = a.getBoundingClientRect()
        const dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right)
        const dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom)
        if (Math.hypot(dx, dy) <= HOVER_BUFFER) { near = true; break }
      }
    }
    if (near) cancelClose()
    else if (closeTimer === null) scheduleClose()
  }, { passive: true })
  document.addEventListener('keydown', (e) => e.key === 'Escape' && open && setOpen(false))

  return { renderLinks, close: () => setOpen(false) }
})()

// Search modal
function renderSearch() {
  const q = state.searchQuery.trim().toLowerCase()
  const items = ESSAYS.filter((p) => !q || p.title.toLowerCase().includes(q) || p.summary.toLowerCase().includes(q))
  if (!items.length) {
    searchResults.innerHTML = `<div class="search-empty">NO SIGNAL</div>`
    return
  }
  searchResults.innerHTML = items
    .map(
      (p, i) => `
      <button type="button" class="search-item" data-route="/post/${p.slug}" data-active="${i === state.searchActiveIndex}">
        <span class="search-item-title">${p.title}</span>
        <span class="search-item-sub">${p.date} · ${p.readTime}</span>
      </button>`
    )
    .join('')
}

function setSearchOpen(open) {
  state.searchOpen = open
  searchBackdrop.dataset.open = String(open)
  if (open) {
    state.searchQuery = ''
    state.searchActiveIndex = 0
    searchInput.value = ''
    renderSearch()
    requestAnimationFrame(() => searchInput.focus())
  }
}

searchBtn.addEventListener('click', () => setSearchOpen(true))
searchBackdrop.addEventListener('click', (e) => e.target === searchBackdrop && setSearchOpen(false))
searchInput.addEventListener('input', (e) => { state.searchQuery = e.target.value; state.searchActiveIndex = 0; renderSearch() })
searchResults.addEventListener('click', (e) => {
  const btn = e.target.closest('.search-item')
  if (!btn) return
  setSearchOpen(false)
  window.location.hash = `#${btn.dataset.route}`
})
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearchOpen(!state.searchOpen); return }
  if (!state.searchOpen) return
  if (e.key === 'Escape') setSearchOpen(false)
})

function renderCard(p) {
  return `
    <li class="post-card">
      <a href="#/post/${p.slug}" class="post-cover-frame" aria-label="${p.title}">
        <span class="post-cover-plate" aria-hidden="true"></span>
        <span class="post-cover-media">${coverSVG(p.cover)}</span>
      </a>
      <div>
        <div class="post-meta-row"><time>${p.date}</time><span class="post-meta-sep">/</span><span>${p.readTime}</span></div>
        <h2 class="post-card-title"><a href="#/post/${p.slug}"><span class="growing-underline">${p.title}</span></a></h2>
        <p class="post-card-summary">${p.summary}</p>
        <a href="#/post/${p.slug}" class="post-read-link"><span class="growing-underline">READ →</span></a>
      </div>
    </li>
  `
}

function renderRoute() {
  if (tocCleanup) { tocCleanup(); tocCleanup = null }
  navCtrl.close()

  const raw = window.location.hash.replace(/^#/, '') || '/'
  const route = raw.startsWith('/') ? raw : `/${raw}`
  state.route = route
  const isHome = route === '/'
  const isPost = route.startsWith('/post/')
  progressBadge.dataset.visible = String(isPost)
  appMain.dataset.mode = isHome ? 'home' : 'page'

  if (isHome) {
    appMain.innerHTML = `
      <section class="hero-stage">
        <h1 class="sr-only">HORIZON</h1>
        <p class="hero-telemetry"><span class="hero-scroll-arrow">↓</span><span>SCROLL</span></p>
        <p class="hero-coords">HOVER SINGULARITY · ⌘K</p>
      </section>
      <section class="container home-feed">
        <div class="section-bar">
          <div class="pixel-eyebrow">${blackHoleGlyphSVG(0.5)}<span>NOTES</span></div>
          <a href="#/essays" class="section-link">ALL →</a>
        </div>
        <div class="pixel-rule"></div>
        <ul class="post-list">${ESSAYS.map(renderCard).join('')}</ul>
      </section>
    `
  } else if (route === '/essays') {
    appMain.innerHTML = `
      <section class="container">
        <header class="page-header">
          <div class="pixel-eyebrow">${blackHoleGlyphSVG(0.4)}<span>HORIZON / NOTES</span></div>
          <h1 class="page-title">Notes</h1>
        </header>
        <div class="pixel-rule"></div>
        <ul class="post-list">${ESSAYS.map(renderCard).join('')}</ul>
      </section>
    `
  } else if (isPost) {
    const slug = route.slice('/post/'.length)
    const idx = ESSAYS.findIndex((p) => p.slug === slug)
    const post = ESSAYS[idx] || ESSAYS[0]
    const prev = idx > 0 ? ESSAYS[idx - 1] : null
    const next = idx >= 0 && idx < ESSAYS.length - 1 ? ESSAYS[idx + 1] : null
    appMain.innerHTML = `
      <div class="article-shell">
        <div class="reading-surface">
          <article>
            <header class="article-header">
              <a href="#/essays" class="article-back">← NOTES</a>
              <h1 class="article-title">${post.title}</h1>
              <div class="post-meta-row"><time>${post.date}</time><span class="post-meta-sep">/</span><span>${post.readTime}</span></div>
            </header>
            <div class="pixel-rule"></div>
            <div class="article-grid">
              <div class="prose">${post.html}</div>
              <aside class="article-toc">
                <p class="toc-heading">INDEX</p>
                <ul class="toc-list">
                  ${post.toc.map((t, i) => `<li><a href="#${t.id}" class="toc-link" data-toc-id="${t.id}" data-active="${i === 0}">${t.label}</a></li>`).join('')}
                </ul>
              </aside>
            </div>
            <div class="pixel-rule" style="margin-top:2rem;"></div>
            <nav class="post-nav-grid">
              ${prev ? `<a href="#/post/${prev.slug}" class="post-nav-card"><span class="post-nav-label">← PREV</span><span class="post-nav-title">${prev.title}</span></a>` : '<div></div>'}
              ${next ? `<a href="#/post/${next.slug}" class="post-nav-card" style="text-align:right;"><span class="post-nav-label">NEXT →</span><span class="post-nav-title">${next.title}</span></a>` : '<div></div>'}
            </nav>
          </article>
        </div>
      </div>
    `
    const links = Array.from(appMain.querySelectorAll('.toc-link'))
    links.forEach((l) => l.addEventListener('click', (e) => { e.preventDefault(); document.getElementById(l.dataset.tocId)?.scrollIntoView({ behavior: 'smooth' }) }))
    const heads = post.toc.map((t) => document.getElementById(t.id)).filter(Boolean)
    const onSpy = () => {
      let cur = heads[0]?.id
      for (const h of heads) if (h.getBoundingClientRect().top <= 160) cur = h.id
      links.forEach((l) => (l.dataset.active = String(l.dataset.tocId === cur)))
    }
    window.addEventListener('scroll', onSpy, { passive: true })
    tocCleanup = () => window.removeEventListener('scroll', onSpy)
  } else {
    appMain.innerHTML = `
      <div class="article-shell">
        <div class="reading-surface">
          <header class="page-header" style="padding-bottom:1.25rem;">
            <div class="pixel-eyebrow">${blackHoleGlyphSVG(0.5)}<span>HORIZON / INFO</span></div>
            <h1 class="page-title">Gargantua · 2px</h1>
            <p class="page-desc">多普勒增亮吸积盘、引力透镜上下光弧、90 桶原地闪点与开普勒粒子轨道。</p>
          </header>
        </div>
      </div>
    `
  }

  window.scrollTo({ top: 0, behavior: 'instant' })
  navCtrl.renderLinks(route)
  if (scene) {
    scene.setMode(isHome ? 'home' : 'page')
    scene.refreshScroll()
  }
}

applyTheme(state.theme)
scene = createBlackHoleScene({
  layers: {
    base: document.getElementById('layer-base'),
    orb: document.getElementById('layer-orb'),
    orbFrom: document.getElementById('layer-orb-from'),
    orbTo: document.getElementById('layer-orb-to'),
    orbSurface: document.getElementById('layer-orb-surface'),
    particles: document.getElementById('layer-particles'),
  },
  host: document.documentElement,
  orbHost: navAnchor,
  theme: state.theme,
  mode: (window.location.hash.replace(/^#/, '') || '/') === '/' ? 'home' : 'page',
  onPhaseChange: (p, m) => {
    if (m === 'page' && progressValue) progressValue.textContent = `${String(Math.round(p * 100)).padStart(3, '0')}%`
  },
})

mountParticleCursor(document.getElementById('particle-cursor'))
document.getElementById('footer-glyph').innerHTML = blackHoleGlyphSVG(0.5)
document.getElementById('search-glyph').innerHTML = blackHoleGlyphSVG(0.5)
document.getElementById('progress-glyph').innerHTML = blackHoleGlyphSVG(0.5)
window.addEventListener('hashchange', renderRoute)
renderRoute()

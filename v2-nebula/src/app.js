// ============================================================================
// LYRA / M57 环状星云 — Main Application, Orbital Nav, Search & Parallax
// ============================================================================

import { createNebulaScene } from './nebula-engine.js'
import { mountParticleCursor } from './particle-cursor.js'
import { mountTypedBios } from './typed-bios.js'
import { nebulaGlyphSVG, coverArtworkSVG } from './pixel-glyphs.js'
import { ESSAYS, OBSERVATORY_NOTES } from './posts.js'

const NAV_LINKS = [
  { route: '/essays', label: 'ESSAYS' },
  { route: '/observatory', label: 'OBSERVATORY' },
  { route: '/about', label: 'COLOPHON' },
]

const CLOSE_DELAY_MS = 380
const HOVER_BUFFER = 42
const SCROLL_QUIET_MS = 250
const COMPACT_RADIUS = 78

const state = {
  theme: localStorage.getItem('lyra-theme') === 'light' ? 'light' : 'dark',
  route: '/',
  activeTag: null,
  searchOpen: false,
  searchQuery: '',
  searchActiveIndex: 0,
}

let scene = null
let typedBiosController = null
let parallaxCleanup = null
let tocCleanup = null

// DOM References
const appMain = document.getElementById('app-main')
const navAnchor = document.getElementById('nebula-nav-anchor')
const navGroup = document.getElementById('nebula-nav-group')
const navTrigger = document.getElementById('nebula-nav-trigger')
const navRing = document.getElementById('nebula-nav-ring')
const themeBtn = document.getElementById('theme-toggle')
const searchBtn = document.getElementById('search-trigger')
const progressBadge = document.getElementById('progress-readout')
const progressValue = document.getElementById('progress-value')
const searchBackdrop = document.getElementById('search-backdrop')
const searchInput = document.getElementById('search-input')
const searchResults = document.getElementById('search-results')
const footerClock = document.getElementById('footer-clock')

// ============================================================================
// Theme Management (Deep Field Dark <-> Antique Star Chart Light)
// ============================================================================

function applyTheme(nextTheme) {
  state.theme = nextTheme
  document.documentElement.dataset.theme = nextTheme
  localStorage.setItem('lyra-theme', nextTheme)
  themeBtn.textContent = nextTheme === 'dark' ? 'CHART' : 'DEEP FIELD'
  themeBtn.setAttribute('aria-label', nextTheme === 'dark' ? 'Switch to star-chart light theme' : 'Switch to deep-field dark theme')
  if (scene) scene.setTheme(nextTheme)
}

themeBtn.addEventListener('click', () => {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark')
})

// ============================================================================
// Orbital Nebula Navigation (Race-Free Hover + Click + Focus + Scroll Lock)
// ============================================================================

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
        const ay = items.length > 1 ? -0.35 + (1.15 * idx) / (items.length - 1) : 0
        const ax = Math.sqrt(Math.max(0.18, 1 - ay * ay))
        const cdy = -10 + idx * 25
        const cdx = Math.sqrt(Math.max(0, COMPACT_RADIUS ** 2 - cdy * cdy))
        const isActive =
          item.route === '/'
            ? currentRoute === '/'
            : currentRoute === item.route ||
              (item.route === '/essays' && currentRoute.startsWith('/post/'))
        const glyphPhase = isActive ? 0.5 : (idx + 1) / (items.length + 1)

        return `
          <a
            href="#${item.route}"
            class="nebula-nav-item"
            ${isActive ? 'aria-current="page"' : ''}
            style="--ax:${ax.toFixed(4)}; --ay:${ay.toFixed(4)}; --cdx:${cdx.toFixed(1)}px; --cdy:${cdy}px; transition-delay:${idx * 40}ms;"
          >
            ${nebulaGlyphSVG(glyphPhase)}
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
    const justHoveredOpen = open && performance.now() - openedByHoverAt < 500
    if (justHoveredOpen) {
      openedByHoverAt = 0
      cancelClose()
      pointerPressing = false
      return
    }
    setOpen(!wasOpenBeforePress, 'click')
    pointerPressing = false
  })

  navGroup.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || performance.now() < scrollQuietAt) return
    cancelClose()
    setOpen(true, 'hover')
  })

  navGroup.addEventListener('focusin', () => {
    if (pointerPressing) return
    setOpen(true, 'focus')
  })
  navGroup.addEventListener('focusout', (event) => {
    if (!navGroup.contains(event.relatedTarget)) setOpen(false)
  })

  window.addEventListener(
    'scroll',
    () => {
      scrollQuietAt = performance.now() + SCROLL_QUIET_MS
      cancelClose()
      setOpen(false)
    },
    { passive: true }
  )

  window.addEventListener(
    'pointermove',
    (event) => {
      if (!open || event.pointerType !== 'mouse') return
      const rect = navGroup.getBoundingClientRect()
      const rx = rect.width / 2
      const ry = rect.height / 2
      const cx = rect.left + rx
      const cy = rect.top + ry
      const normDist = Math.hypot((event.clientX - cx) / Math.max(1, rx + HOVER_BUFFER), (event.clientY - cy) / Math.max(1, ry + HOVER_BUFFER))
      let near = normDist <= 1
      if (!near) {
        for (const a of navRing.querySelectorAll('a')) {
          const r = a.getBoundingClientRect()
          const dx = Math.max(r.left - event.clientX, 0, event.clientX - r.right)
          const dy = Math.max(r.top - event.clientY, 0, event.clientY - r.bottom)
          if (Math.hypot(dx, dy) <= HOVER_BUFFER) {
            near = true
            break
          }
        }
      }
      if (near) cancelClose()
      else if (closeTimer === null) scheduleClose()
    },
    { passive: true }
  )

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open) setOpen(false)
  })

  return { renderLinks, close: () => setOpen(false) }
})()

// ============================================================================
// Command Search Modal (Cmd / Ctrl + K)
// ============================================================================

function getFilteredSearchItems(query) {
  const q = query.trim().toLowerCase()
  const essayItems = ESSAYS.filter(
    (p) =>
      !q ||
      p.title.toLowerCase().includes(q) ||
      p.summary.toLowerCase().includes(q) ||
      p.tags.some((t) => t.toLowerCase().includes(q))
  ).map((p) => ({
    group: 'ESSAYS',
    title: p.title,
    sub: `${p.date} · ${p.tags.join(' / ')}`,
    route: `/post/${p.slug}`,
  }))

  const navItems = [
    { group: 'SECTIONS', title: 'Home — M57 Ring Nebula Hero', sub: '#/', route: '/' },
    { group: 'SECTIONS', title: 'Essays Archive', sub: '#/essays', route: '/essays' },
    { group: 'SECTIONS', title: 'Observatory Parallax Gallery', sub: '#/observatory', route: '/observatory' },
    { group: 'SECTIONS', title: 'Colophon & Spectral Palette', sub: '#/about', route: '/about' },
  ].filter((n) => !q || n.title.toLowerCase().includes(q))

  return [...essayItems, ...navItems]
}

function renderSearchModal() {
  const items = getFilteredSearchItems(state.searchQuery)
  if (state.searchActiveIndex >= items.length) state.searchActiveIndex = Math.max(0, items.length - 1)

  if (!items.length) {
    searchResults.innerHTML = `<div class="search-empty">NO MATCHING SIGNAL</div>`
    return
  }

  let lastGroup = ''
  searchResults.innerHTML = items
    .map((item, idx) => {
      const groupHeader =
        item.group !== lastGroup ? `<div class="search-group-label">${item.group}</div>` : ''
      lastGroup = item.group
      return `
        ${groupHeader}
        <button
          type="button"
          class="search-item"
          data-index="${idx}"
          data-route="${item.route}"
          data-active="${idx === state.searchActiveIndex}"
        >
          <span class="search-item-title">${item.title}</span>
          <span class="search-item-sub">${item.sub}</span>
        </button>
      `
    })
    .join('')
}

function setSearchOpen(open) {
  state.searchOpen = open
  searchBackdrop.dataset.open = String(open)
  if (open) {
    state.searchQuery = ''
    state.searchActiveIndex = 0
    searchInput.value = ''
    renderSearchModal()
    requestAnimationFrame(() => searchInput.focus())
  }
}

searchBtn.addEventListener('click', () => setSearchOpen(true))
searchBackdrop.addEventListener('click', (e) => {
  if (e.target === searchBackdrop) setSearchOpen(false)
})

searchInput.addEventListener('input', (e) => {
  state.searchQuery = e.target.value
  state.searchActiveIndex = 0
  renderSearchModal()
})

searchResults.addEventListener('click', (e) => {
  const btn = e.target.closest('.search-item')
  if (!btn) return
  const route = btn.dataset.route
  setSearchOpen(false)
  if (route) window.location.hash = `#${route}`
})

document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    setSearchOpen(!state.searchOpen)
    return
  }
  if (!state.searchOpen) return
  const items = getFilteredSearchItems(state.searchQuery)
  if (e.key === 'Escape') {
    e.preventDefault()
    setSearchOpen(false)
  } else if (e.key === 'ArrowDown') {
    e.preventDefault()
    if (items.length) {
      state.searchActiveIndex = (state.searchActiveIndex + 1) % items.length
      renderSearchModal()
    }
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    if (items.length) {
      state.searchActiveIndex = (state.searchActiveIndex - 1 + items.length) % items.length
      renderSearchModal()
    }
  } else if (e.key === 'Enter' && items[state.searchActiveIndex]) {
    e.preventDefault()
    const target = items[state.searchActiveIndex].route
    setSearchOpen(false)
    window.location.hash = `#${target}`
  }
})

// ============================================================================
// View Renderers
// ============================================================================

function renderPostCard(post) {
  return `
    <li class="post-card">
      <a href="#/post/${post.slug}" class="post-cover-frame" aria-label="Read ${post.title}">
        <span class="post-cover-plate" aria-hidden="true"></span>
        <span class="post-cover-media">
          ${coverArtworkSVG(post.cover)}
        </span>
      </a>
      <div>
        <div class="post-meta-row">
          <time datetime="${post.date}">${post.date}</time>
          <span class="post-meta-sep">/</span>
          <span>${post.readTime}</span>
        </div>
        <h2 class="post-card-title">
          <a href="#/post/${post.slug}">
            <span class="growing-underline">${post.title}</span>
          </a>
        </h2>
        <div class="tag-row">
          ${post.tags
            .map(
              (tag) =>
                `<button type="button" class="tag-pill" data-filter-tag="${tag}">${tag}</button>`
            )
            .join('')}
        </div>
        <p class="post-card-summary">${post.summary}</p>
        <a href="#/post/${post.slug}" class="post-read-link">
          <span class="growing-underline">READ LOG →</span>
        </a>
      </div>
    </li>
  `
}

function renderHomeView() {
  appMain.dataset.mode = 'home'
  appMain.innerHTML = `
    <section class="hero-stage" aria-label="M57 Ring Nebula Hero">
      <h1 class="sr-only">LYRA M57 — Fine-Grain Pixel Deep Field Blog</h1>
      <div class="hero-bio-anchor">
        <div class="typed-bio-box" id="typed-bio-box">
          <span class="typed-bio-ghost"></span>
          <canvas class="typed-bio-canvas" aria-hidden="true"></canvas>
        </div>
      </div>
      <p class="hero-telemetry" aria-hidden="true">
        <span class="hero-scroll-arrow">↓</span>
        <span>RA 18H 53M · DEC +33°01′ · SCROLL</span>
      </p>
      <p class="hero-coords" aria-hidden="true">
        HOVER M57 FOR ORBIT · CLICK VOID FOR SHOCKWAVE
      </p>
    </section>

    <section class="container home-feed">
      <div class="section-bar">
        <div class="pixel-eyebrow">
          ${nebulaGlyphSVG(0.5)}
          <span>LATEST TRANSMISSIONS</span>
        </div>
        <a href="#/essays" class="section-link">VIEW ALL →</a>
      </div>
      <div class="pixel-rule"></div>
      <ul class="post-list">
        ${ESSAYS.map(renderPostCard).join('')}
      </ul>
    </section>
  `

  const bioBox = document.getElementById('typed-bio-box')
  if (bioBox) typedBiosController = mountTypedBios(bioBox)
}

function renderEssaysView() {
  appMain.dataset.mode = 'page'
  const allTags = Array.from(new Set(ESSAYS.flatMap((p) => p.tags)))
  const list = state.activeTag
    ? ESSAYS.filter((p) => p.tags.includes(state.activeTag))
    : ESSAYS

  appMain.innerHTML = `
    <section class="container">
      <header class="page-header">
        <div class="pixel-eyebrow">
          ${nebulaGlyphSVG(0.32)}
          <span>LYRA / ESSAYS</span>
        </div>
        <h1 class="page-title">Deep Field Essays</h1>
        <p class="page-desc">
          关于 2px 细颗粒像素画、韦伯天文光学、三层 Canvas 动效工程与长文排版的深空日志。左上角 M57 环壳随阅读进度同步演进。
        </p>
        <div class="filter-bar">
          <button type="button" class="tag-pill" data-filter-tag="" data-active="${!state.activeTag}">All (${ESSAYS.length})</button>
          ${allTags
            .map(
              (tag) =>
                `<button type="button" class="tag-pill" data-filter-tag="${tag}" data-active="${state.activeTag === tag}">${tag}</button>`
            )
            .join('')}
        </div>
      </header>
      <div class="pixel-rule"></div>
      <ul class="post-list">
        ${list.map(renderPostCard).join('')}
      </ul>
    </section>
  `
}

function renderArticleView(slug) {
  appMain.dataset.mode = 'page'
  const index = ESSAYS.findIndex((p) => p.slug === slug)
  const post = ESSAYS[index] || ESSAYS[0]
  const prev = index > 0 ? ESSAYS[index - 1] : null
  const next = index >= 0 && index < ESSAYS.length - 1 ? ESSAYS[index + 1] : null

  appMain.innerHTML = `
    <div class="article-shell">
      <div class="reading-surface">
        <article>
          <header class="article-header">
            <a href="#/essays" class="article-back">← BACK TO ESSAYS</a>
            <div class="tag-row">
              ${post.tags
                .map((tag) => `<button type="button" class="tag-pill" data-filter-tag="${tag}">${tag}</button>`)
                .join('')}
            </div>
            <h1 class="article-title">${post.title}</h1>
            <p class="article-subtitle">${post.subtitle}</p>
            <div class="post-meta-row">
              <time datetime="${post.date}">${post.date}</time>
              <span class="post-meta-sep">/</span>
              <span>${post.readTime}</span>
              <span class="post-meta-sep">/</span>
              <span>M57 ReadingSurface</span>
            </div>
            <div class="article-banner">
              ${coverArtworkSVG(post.cover, true)}
            </div>
          </header>

          <div class="pixel-rule"></div>

          <div class="article-grid">
            <div class="prose">
              ${post.html}
            </div>
            <aside class="article-toc" aria-label="Table of contents">
              <p class="toc-heading">ON THIS PAGE</p>
              <ul class="toc-list">
                ${post.toc
                  .map(
                    (item, i) =>
                      `<li><a href="#toc-${item.id}" class="toc-link" data-toc-id="${item.id}" data-active="${i === 0}">${item.label}</a></li>`
                  )
                  .join('')}
              </ul>
            </aside>
          </div>

          <div class="pixel-rule" style="margin-top: 2.5rem;"></div>

          <nav class="post-nav-grid" aria-label="Adjacent essays">
            ${
              prev
                ? `<a href="#/post/${prev.slug}" class="post-nav-card"><span class="post-nav-label">← PREVIOUS</span><span class="post-nav-title">${prev.title}</span></a>`
                : '<div></div>'
            }
            ${
              next
                ? `<a href="#/post/${next.slug}" class="post-nav-card" style="text-align:right;"><span class="post-nav-label">NEXT →</span><span class="post-nav-title">${next.title}</span></a>`
                : '<div></div>'
            }
          </nav>
        </article>
      </div>
    </div>
  `

  const tocLinks = Array.from(appMain.querySelectorAll('.toc-link'))
  tocLinks.forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault()
      const target = document.getElementById(link.dataset.tocId)
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  })

  const headings = post.toc.map((t) => document.getElementById(t.id)).filter(Boolean)
  if (headings.length) {
    const onScrollSpy = () => {
      let currentId = headings[0].id
      for (const h of headings) {
        if (h.getBoundingClientRect().top <= 160) currentId = h.id
      }
      tocLinks.forEach((link) => {
        link.dataset.active = String(link.dataset.tocId === currentId)
      })
    }
    window.addEventListener('scroll', onScrollSpy, { passive: true })
    tocCleanup = () => window.removeEventListener('scroll', onScrollSpy)
  }
}

function renderObservatoryView() {
  appMain.dataset.mode = 'page'
  const cols = [[], [], []]
  const colHeights = [0, 0, 0]
  for (const item of OBSERVATORY_NOTES) {
    const minIdx = colHeights.indexOf(Math.min(...colHeights))
    cols[minIdx].push(item)
    colHeights[minIdx] += 1 / item.aspect
  }

  appMain.innerHTML = `
    <section class="container">
      <header class="page-header">
        <div class="pixel-eyebrow">
          ${nebulaGlyphSVG(0.68)}
          <span>LYRA / OBSERVATORY</span>
        </div>
        <h1 class="page-title">Observatory Plates</h1>
        <p class="page-desc">
          三列贪心等高 + 差速视差画廊（0.14 / 0.28 / 0.08 偏移速率），拆解 M57 细像素星云引擎的光谱与光学切片。
        </p>
      </header>
      <div class="pixel-rule"></div>
      <div class="parallax-gallery" id="parallax-gallery">
        ${cols
          .map(
            (col, colIdx) => `
          <div class="parallax-col" data-parallax-col="${colIdx}">
            ${col
              .map(
                (note) => `
              <figure class="note-tile" style="margin:0;">
                <div class="note-tile-art" style="aspect-ratio:${note.aspect};">
                  ${coverArtworkSVG(note.variant)}
                </div>
                <figcaption class="note-tile-caption">
                  <span class="note-tile-meta">${note.code}</span>
                  <h2 class="note-tile-title">${note.title}</h2>
                  <p class="note-tile-desc">${note.desc}</p>
                </figcaption>
              </figure>
            `
              )
              .join('')}
          </div>
        `
          )
          .join('')}
      </div>
    </section>
  `

  const gallery = document.getElementById('parallax-gallery')
  const colEls = Array.from(gallery.querySelectorAll('.parallax-col'))
  const factors = [0.14, 0.28, 0.08]
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

  const updateParallax = () => {
    if (window.innerWidth < 768 || reducedMotion.matches) {
      colEls.forEach((el) => (el.style.transform = ''))
      return
    }
    const rect = gallery.getBoundingClientRect()
    const total = Math.max(1, rect.height)
    const progress = Math.min(1, Math.max(0, -rect.top / total))
    const h = window.innerHeight
    colEls.forEach((el, idx) => {
      el.style.transform = `translate3d(0, ${(progress * h * factors[idx]).toFixed(1)}px, 0)`
    })
  }

  window.addEventListener('scroll', updateParallax, { passive: true })
  window.addEventListener('resize', updateParallax, { passive: true })
  updateParallax()
  parallaxCleanup = () => {
    window.removeEventListener('scroll', updateParallax)
    window.removeEventListener('resize', updateParallax)
  }
}

function renderAboutView() {
  appMain.dataset.mode = 'page'
  appMain.innerHTML = `
    <div class="article-shell">
      <div class="reading-surface">
        <header class="page-header" style="padding-bottom:1.5rem;">
          <div class="pixel-eyebrow">
            ${nebulaGlyphSVG(0.5)}
            <span>LYRA / COLOPHON</span>
          </div>
          <h1 class="page-title">M57 细像素环状星云 · 技术手札</h1>
          <p class="page-desc">
            V2 版本直接取材自 JWST 拍摄的天琴座 <strong>M57 环状星云</strong>：采用 <code>2×2 CSS px</code> 细颗粒像素网格、4×4 Bayer 离散光谱抖动、六角星芒恒星与按色带分区的 90 桶原地电离闪烁。
          </p>
        </header>
        <div class="pixel-rule"></div>

        <div class="spec-grid">
          <div class="spec-box">
            <div class="spec-box-label">01 / 2PX FINE PIXEL GRID</div>
            <p class="spec-box-text">
              所有画布、粒子与光标统一对齐到 2px 精细逻辑像素，既呈现清晰小巧的像素版画质感，又将 CPU 像素写入量压缩至常规高分屏的 1/6。
            </p>
          </div>
          <div class="spec-box">
            <div class="spec-box-label">02 / BAYER SPECTRAL DITHER</div>
            <p class="spec-box-text">
              用 12 色天文发射光谱配合 4×4 Bayer 阈值硬切网点，还原钴蓝内腔、翡翠丝结、金白亮环、珊瑚激波边与暗靛外晕射线。
            </p>
          </div>
          <div class="spec-box">
            <div class="spec-box-label">03 / ZONE-AWARE 90 BUCKETS</div>
            <p class="spec-box-text">
              星云各层按电离色带分区入桶，每帧仅刷新 1/90 像素——青绿区闪青、金白壳闪金、激波边闪红，零位移抖动。
            </p>
          </div>
          <div class="spec-box">
            <div class="spec-box-label">04 / DUAL-SPECTRUM READING</div>
            <p class="spec-box-text">
              首页滚动与内页阅读进度平滑驱动 NIRCam ⇄ MIRI 双精灵交叉淡入，点击深空可向粒子标题发射青金双环激波。
            </p>
          </div>
        </div>

        <div class="palette-strip" aria-label="M57 indexed spectral palette">
          <div class="palette-swatch"><div class="palette-chip" style="background:#144a9c"></div><span class="palette-name">COBALT</span></div>
          <div class="palette-swatch"><div class="palette-chip" style="background:#228ab2"></div><span class="palette-name">O-III</span></div>
          <div class="palette-swatch"><div class="palette-chip" style="background:#4eceb4"></div><span class="palette-name">TEAL</span></div>
          <div class="palette-swatch"><div class="palette-chip" style="background:#e8a64c"></div><span class="palette-name">GOLD</span></div>
          <div class="palette-swatch"><div class="palette-chip" style="background:#fcf8f2"></div><span class="palette-name">CORE</span></div>
          <div class="palette-swatch"><div class="palette-chip" style="background:#e8584e"></div><span class="palette-name">H-ALPHA</span></div>
          <div class="palette-swatch"><div class="palette-chip" style="background:#2c3668"></div><span class="palette-name">HALO</span></div>
        </div>
      </div>
    </div>
  `
}

// ============================================================================
// Router & Lifecycle
// ============================================================================

function cleanupViewControllers() {
  if (typedBiosController) {
    typedBiosController.destroy()
    typedBiosController = null
  }
  if (parallaxCleanup) {
    parallaxCleanup()
    parallaxCleanup = null
  }
  if (tocCleanup) {
    tocCleanup()
    tocCleanup = null
  }
}

function parseRoute() {
  const raw = window.location.hash.replace(/^#/, '') || '/'
  return raw.startsWith('/') ? raw : `/${raw}`
}

function renderRoute() {
  cleanupViewControllers()
  navCtrl.close()

  const route = parseRoute()
  state.route = route
  const isHome = route === '/'
  const isArticle = route.startsWith('/post/')

  progressBadge.dataset.visible = String(isArticle)

  if (isHome) {
    renderHomeView()
  } else if (route === '/essays') {
    renderEssaysView()
  } else if (isArticle) {
    renderArticleView(route.slice('/post/'.length))
  } else if (route === '/observatory') {
    renderObservatoryView()
  } else if (route === '/about') {
    renderAboutView()
  } else {
    renderHomeView()
  }

  window.scrollTo({ top: 0, behavior: 'instant' })
  navCtrl.renderLinks(route)
  if (scene) {
    scene.setMode(isHome ? 'home' : 'page')
    scene.refreshScroll()
  }
}

appMain.addEventListener('click', (e) => {
  const pill = e.target.closest('[data-filter-tag]')
  if (!pill) return
  const tag = pill.dataset.filterTag || null
  state.activeTag = state.activeTag === tag ? null : tag
  if (state.route !== '/essays') {
    window.location.hash = '#/essays'
  } else {
    renderEssaysView()
  }
})

function updateClock() {
  if (!footerClock) return
  const now = new Date()
  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  const ss = String(now.getSeconds()).padStart(2, '0')
  footerClock.textContent = `UTC+8 ${hh}:${mm}:${ss}`
}

function init() {
  applyTheme(state.theme)

  const initialRoute = parseRoute()
  const initialMode = initialRoute === '/' ? 'home' : 'page'

  scene = createNebulaScene({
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
    mode: initialMode,
    onPhaseChange: (phase, mode) => {
      if (mode === 'page' && progressValue) {
        progressValue.textContent = `${String(Math.round(phase * 100)).padStart(3, '0')}%`
      }
    },
  })

  mountParticleCursor(document.getElementById('particle-cursor'))

  const footerGlyphSlot = document.getElementById('footer-glyph')
  if (footerGlyphSlot) footerGlyphSlot.innerHTML = nebulaGlyphSVG(0.5)

  const searchGlyphSlot = document.getElementById('search-glyph')
  if (searchGlyphSlot) searchGlyphSlot.innerHTML = nebulaGlyphSVG(0.5)

  const progressGlyphSlot = document.getElementById('progress-glyph')
  if (progressGlyphSlot) progressGlyphSlot.innerHTML = nebulaGlyphSVG(0.5)

  updateClock()
  window.setInterval(updateClock, 1000)

  window.addEventListener('hashchange', renderRoute)
  renderRoute()
}

init()

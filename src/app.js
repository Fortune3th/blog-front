// ============================================================================
// UMBRA / 日蚀与沙海 — Main Application, Orbital Nav, Search & Parallax
// ============================================================================

import { createEclipseScene } from './eclipse-engine.js?v=20'
import { mountParticleCursor } from './particle-cursor.js?v=20'
import { mountTypedBios } from './typed-bios.js'
import { eclipseGlyphSVG, coverArtworkSVG } from './pixel-glyphs.js'
import { ESSAYS, FIELD_NOTES } from './posts.js'

const NAV_LINKS = [
  { route: '/essays', label: 'ESSAYS' },
  { route: '/notes', label: 'FIELD NOTES' },
  { route: '/about', label: 'ABOUT' },
]

const CLOSE_DELAY_MS = 380
const HOVER_BUFFER = 40
const SCROLL_QUIET_MS = 250
const COMPACT_RADIUS = 76

const state = {
  theme: localStorage.getItem('umbra-theme') === 'light' ? 'light' : 'dark',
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
const navAnchor = document.getElementById('eclipse-nav-anchor')
const navGroup = document.getElementById('eclipse-nav-group')
const navTrigger = document.getElementById('eclipse-nav-trigger')
const navRing = document.getElementById('eclipse-nav-ring')
const themeBtn = document.getElementById('theme-toggle')
const searchBtn = document.getElementById('search-trigger')
const progressBadge = document.getElementById('progress-readout')
const progressValue = document.getElementById('progress-value')
const searchBackdrop = document.getElementById('search-backdrop')
const searchInput = document.getElementById('search-input')
const searchResults = document.getElementById('search-results')
const footerClock = document.getElementById('footer-clock')

// ============================================================================
// Theme Management
// ============================================================================

function applyTheme(nextTheme) {
  state.theme = nextTheme
  document.documentElement.dataset.theme = nextTheme
  localStorage.setItem('umbra-theme', nextTheme)
  themeBtn.textContent = nextTheme === 'dark' ? 'NOON' : 'TOTALITY'
  themeBtn.setAttribute('aria-label', nextTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme')
  if (scene) scene.setTheme(nextTheme)
}

themeBtn.addEventListener('click', () => {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark')
})

// ============================================================================
// Orbital Eclipse Navigation (Hover Buffer + Grace Timer + Scroll Lock)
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
        const ay = items.length > 1 ? (0.94 * idx) / (items.length - 1) : 0
        const ax = Math.sqrt(Math.max(0, 1 - ay * ay))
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
            class="eclipse-nav-item"
            ${isActive ? 'aria-current="page"' : ''}
            style="--ax:${ax.toFixed(4)}; --ay:${ay.toFixed(4)}; --cdx:${cdx.toFixed(1)}px; --cdy:${cdy}px; transition-delay:${idx * 40}ms;"
          >
            ${eclipseGlyphSVG(glyphPhase)}
            <span>${item.label}</span>
          </a>
        `
      })
      .join('')
  }

  navTrigger.addEventListener('pointerdown', () => {
    pointerPressing = true
    wasOpenBeforePress = open
  })

  navTrigger.addEventListener('click', () => {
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
      const radius = rect.width / 2
      const fromCenter = Math.hypot(
        event.clientX - (rect.left + radius),
        event.clientY - (rect.top + radius)
      )
      let near = fromCenter <= radius + HOVER_BUFFER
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
    { group: 'SECTIONS', title: 'Home — Eclipse & Dune Hero', sub: '#/', route: '/' },
    { group: 'SECTIONS', title: 'Essays Archive', sub: '#/essays', route: '/essays' },
    { group: 'SECTIONS', title: 'Field Notes Parallax Gallery', sub: '#/notes', route: '/notes' },
    { group: 'SECTIONS', title: 'About & Motion Colophon', sub: '#/about', route: '/about' },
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
          <span class="growing-underline">READ ESSAY →</span>
        </a>
      </div>
    </li>
  `
}

function renderHomeView() {
  appMain.dataset.mode = 'home'
  appMain.innerHTML = `
    <section class="hero-stage" aria-label="Eclipse and Dune Hero">
      <h1 class="sr-only">UMBRA LOG — Digital Garden & Motion Notes</h1>
      <div class="hero-bio-anchor">
        <div class="typed-bio-box" id="typed-bio-box">
          <span class="typed-bio-ghost"></span>
          <canvas class="typed-bio-canvas" aria-hidden="true"></canvas>
        </div>
      </div>
      <p class="hero-scroll-cue" aria-hidden="true">
        <span class="hero-scroll-arrow">↓</span>
        <span>SCROLL TO ENTER SHADOW</span>
      </p>
      <p class="hero-coords" aria-hidden="true">
        HOVER ECLIPSE FOR ORBIT · ⌘K SEARCH
      </p>
    </section>

    <section class="container home-feed">
      <div class="section-bar">
        <div class="pixel-eyebrow">
          ${eclipseGlyphSVG(0.5)}
          <span>LATEST ESSAYS</span>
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
          ${eclipseGlyphSVG(0.32)}
          <span>UMBRA / ESSAYS</span>
        </div>
        <h1 class="page-title">Essays &amp; Notes</h1>
        <p class="page-desc">
          关于像素缓冲动效、静默交互、纸书排版与数字花园工程的长文笔记。左上角日蚀会随阅读深度持续推进食分。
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
              <span>ReadingSurface v1</span>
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

  // Smooth TOC anchor click + IntersectionObserver Scrollspy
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

function renderNotesView() {
  appMain.dataset.mode = 'page'
  // Greedy height-balanced 3-column distribution (same principle as blog44 ParallaxGallery)
  const cols = [[], [], []]
  const colHeights = [0, 0, 0]
  for (const item of FIELD_NOTES) {
    const minIdx = colHeights.indexOf(Math.min(...colHeights))
    cols[minIdx].push(item)
    colHeights[minIdx] += 1 / item.aspect
  }

  appMain.innerHTML = `
    <section class="container">
      <header class="page-header">
        <div class="pixel-eyebrow">
          ${eclipseGlyphSVG(0.68)}
          <span>UMBRA / FIELD NOTES</span>
        </div>
        <h1 class="page-title">Field Notes</h1>
        <p class="page-desc">
          三列贪心等高排布 + 差速滚动视差画廊（0.14 / 0.28 / 0.08 偏移速率），收录本套日蚀像素系统的视觉切片与观测草图。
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
            ${eclipseGlyphSVG(0.5)}
            <span>UMBRA / COLOPHON</span>
          </div>
          <h1 class="page-title">日蚀与沙海 · 设计系统说明书</h1>
          <p class="page-desc">
            本站是从 <code>blog44 (bu44er.ink)</code> 蒸馏后重构的原创数字花园原型：继承其「三层像素缓冲 + 核心物件即轨道导航 + 90 桶分时闪点 + ReadingSurface 衬线阅读」核心骨架，并将视觉母题彻底重建为「日蚀、日冕与倾斜沙海」。
          </p>
        </header>
        <div class="pixel-rule"></div>

        <div class="spec-grid">
          <div class="spec-box">
            <div class="spec-box-label">01 / THREE-LAYER COMPOSITE</div>
            <p class="spec-box-text">
              静态沙海底图仅在 resize 绘制；偏蚀/全蚀双精灵走 GPU <code>transform</code> 与 <code>opacity</code>；环蚀尘埃、沙面波纹与 Bayer 抖动标题共享单一 <code>ImageData</code> 缓冲。
            </p>
          </div>
          <div class="spec-box">
            <div class="spec-box-label">02 / 90-BUCKET CORONA GRAIN</div>
            <p class="spec-box-text">
              日冕与本影边缘像素固定不移位，按哈希拆进 90 个错开桶，每 60fps 帧仅重掷 1 桶，获得胶片呼吸感并把单帧开销压至 1/90。
            </p>
          </div>
          <div class="spec-box">
            <div class="spec-box-label">03 / ORBITAL CHROME</div>
            <p class="spec-box-text">
              全站无顶部导航栏。悬停或点击日蚀展开轨道菜单并加速环蚀太阳风 2.6×；内页缩小至左上角，滚动阅读进度实时映射日蚀食分。
            </p>
          </div>
          <div class="spec-box">
            <div class="spec-box-label">04 / EDITORIAL READING</div>
            <p class="spec-box-text">
              暗调黑曜石与暖羊皮纸 / 亮调白昼沙纸双主题，Silkscreen 像素仪表 × Exo 2 几何标题 × 衬线长文，置于半透明 <code>ReadingSurface</code> 之上。
            </p>
          </div>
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
  } else if (route === '/notes') {
    renderNotesView()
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

// Delegate tag pill clicks across views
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

// Live local time in footer
function updateClock() {
  if (!footerClock) return
  const now = new Date()
  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  const ss = String(now.getSeconds()).padStart(2, '0')
  footerClock.textContent = `LOCAL ${hh}:${mm}:${ss}`
}

// ============================================================================
// Bootstrap
// ============================================================================

function init() {
  applyTheme(state.theme)

  const initialRoute = parseRoute()
  const initialMode = initialRoute === '/' ? 'home' : 'page'

  scene = createEclipseScene({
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

  const cursorCtrl = mountParticleCursor(document.getElementById('particle-cursor'))
  const utilCluster = document.querySelector('.utility-cluster')
  if (utilCluster && cursorCtrl && cursorCtrl.cycleShape) {
    const curBtn = document.createElement('button')
    curBtn.type = 'button'
    curBtn.className = 'utility-btn'
    const syncCurBtn = (shape) => {
      if (!shape) return
      curBtn.textContent = shape.glyph
      curBtn.title = `光标形态：${shape.label}（点击或按 C 切换）`
      curBtn.setAttribute('aria-label', `Cursor shape: ${shape.label}`)
    }
    syncCurBtn(cursorCtrl.getShape())
    curBtn.addEventListener('click', () => syncCurBtn(cursorCtrl.cycleShape()))
    utilCluster.insertBefore(curBtn, searchBtn)
    document.addEventListener('keydown', (e) => {
      if (state.searchOpen || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return
      if (e.key.toLowerCase() === 'c') syncCurBtn(cursorCtrl.cycleShape())
    })
  }

  const footerGlyphSlot = document.getElementById('footer-glyph')
  if (footerGlyphSlot) footerGlyphSlot.innerHTML = eclipseGlyphSVG(0.5)

  const searchGlyphSlot = document.getElementById('search-glyph')
  if (searchGlyphSlot) searchGlyphSlot.innerHTML = eclipseGlyphSVG(0.5)

  const progressGlyphSlot = document.getElementById('progress-glyph')
  if (progressGlyphSlot) progressGlyphSlot.innerHTML = eclipseGlyphSVG(0.5)

  updateClock()
  window.setInterval(updateClock, 1000)

  window.addEventListener('hashchange', renderRoute)
  renderRoute()
}

init()

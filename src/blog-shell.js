// ============================================================================
// Shared Minimal Luxury Blog Shell (Vercel / Rauno / Paco Architecture)
// Zero card bloat, sibling-dimming typographic index, race-free orbital nav,
// cmdk search palette, and hairline ReadingSurface.
// ============================================================================

import { mountFineCursor } from './cursor.js?v=17'

const CLOSE_DELAY_MS = 380
const HOVER_BUFFER = 42
const SCROLL_QUIET_MS = 250
const COMPACT_RADIUS = 72

export function mountLuxuryBlog({ storageKey, brand, coordLabel, lightLabel, darkLabel, essays, createScene }) {
  const state = {
    theme: localStorage.getItem(storageKey) === 'light' ? 'light' : 'dark',
    route: '/',
    searchOpen: false,
    searchQuery: '',
    searchIdx: 0,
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
  const phasePill = document.getElementById('phase-pill')
  const phaseValue = document.getElementById('phase-value')
  const searchBackdrop = document.getElementById('search-backdrop')
  const searchInput = document.getElementById('search-input')
  const searchResults = document.getElementById('search-results')

  function applyTheme(next) {
    state.theme = next
    document.documentElement.dataset.theme = next
    localStorage.setItem(storageKey, next)
    themeBtn.textContent = next === 'dark' ? lightLabel : darkLabel
    if (scene) scene.setTheme(next)
  }

  themeBtn.addEventListener('click', () => applyTheme(state.theme === 'dark' ? 'light' : 'dark'))

  // Orbital Navigation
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
      const baseItems = [
        { route: '/writing', label: 'WRITING' },
        { route: '/about', label: 'ABOUT' },
      ]
      const items = compact ? [{ route: '/', label: 'INDEX' }, ...baseItems] : baseItems

      navRing.innerHTML = items
        .map((item, idx) => {
          const ay = items.length > 1 ? 0.12 + (0.72 * idx) / (items.length - 1) : 0.35
          const ax = Math.sqrt(Math.max(0.25, 1 - ay * ay))
          const cdy = -8 + idx * 24
          const cdx = Math.sqrt(Math.max(0, COMPACT_RADIUS ** 2 - cdy * cdy))
          const active =
            item.route === '/'
              ? currentRoute === '/'
              : currentRoute === item.route || (item.route === '/writing' && currentRoute.startsWith('/post/'))
          return `
            <a href="#${item.route}" class="orb-nav-item" ${active ? 'aria-current="page"' : ''}
              style="--ax:${ax.toFixed(4)}; --ay:${ay.toFixed(4)}; --cdx:${cdx.toFixed(1)}px; --cdy:${cdy}px; transition-delay:${idx * 35}ms;">
              <span class="orb-nav-dot" aria-hidden="true"></span>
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
      (e) => {
        if (!open || e.pointerType !== 'mouse') return
        const rect = navGroup.getBoundingClientRect()
        const r = rect.width / 2
        const dist = Math.hypot(e.clientX - (rect.left + r), e.clientY - (rect.top + r))
        let near = dist <= r + HOVER_BUFFER
        if (!near) {
          for (const a of navRing.querySelectorAll('a')) {
            const b = a.getBoundingClientRect()
            const dx = Math.max(b.left - e.clientX, 0, e.clientX - b.right)
            const dy = Math.max(b.top - e.clientY, 0, e.clientY - b.bottom)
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

    document.addEventListener('keydown', (e) => e.key === 'Escape' && open && setOpen(false))
    return { renderLinks, close: () => setOpen(false) }
  })()

  // Command Search (cmdk style)
  function filteredItems() {
    const q = state.searchQuery.trim().toLowerCase()
    return essays.filter(
      (p) => !q || p.title.toLowerCase().includes(q) || p.summary.toLowerCase().includes(q)
    )
  }

  function renderSearch() {
    const items = filteredItems()
    if (state.searchIdx >= items.length) state.searchIdx = Math.max(0, items.length - 1)
    if (!items.length) {
      searchResults.innerHTML = `<div class="search-empty">No results</div>`
      return
    }
    searchResults.innerHTML = items
      .map(
        (p, i) => `
        <button type="button" class="search-item" data-route="/post/${p.slug}" data-active="${i === state.searchIdx}">
          <span class="search-item-title">${p.title}</span>
          <span class="search-item-date">${p.date}</span>
        </button>`
      )
      .join('')
  }

  function setSearchOpen(open) {
    state.searchOpen = open
    searchBackdrop.dataset.open = String(open)
    if (open) {
      state.searchQuery = ''
      state.searchIdx = 0
      searchInput.value = ''
      renderSearch()
      requestAnimationFrame(() => searchInput.focus())
    }
  }

  searchBtn.addEventListener('click', () => setSearchOpen(true))
  searchBackdrop.addEventListener('click', (e) => e.target === searchBackdrop && setSearchOpen(false))
  searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value
    state.searchIdx = 0
    renderSearch()
  })
  searchResults.addEventListener('click', (e) => {
    const btn = e.target.closest('.search-item')
    if (!btn) return
    setSearchOpen(false)
    window.location.hash = `#${btn.dataset.route}`
  })
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      setSearchOpen(!state.searchOpen)
      return
    }
    if (!state.searchOpen) return
    const items = filteredItems()
    if (e.key === 'Escape') {
      e.preventDefault()
      setSearchOpen(false)
    } else if (e.key === 'ArrowDown' && items.length) {
      e.preventDefault()
      state.searchIdx = (state.searchIdx + 1) % items.length
      renderSearch()
    } else if (e.key === 'ArrowUp' && items.length) {
      e.preventDefault()
      state.searchIdx = (state.searchIdx - 1 + items.length) % items.length
      renderSearch()
    } else if (e.key === 'Enter' && items[state.searchIdx]) {
      e.preventDefault()
      setSearchOpen(false)
      window.location.hash = `#/post/${items[state.searchIdx].slug}`
    }
  })

  function renderIndexRows() {
    return `
      <ul class="essay-index">
        ${essays
          .map(
            (p) => `
          <li class="essay-row">
            <a href="#/post/${p.slug}" class="essay-link">
              <time class="essay-date">${p.date}</time>
              <div class="essay-body">
                <h2 class="essay-title">${p.title}</h2>
                <p class="essay-excerpt">${p.summary}</p>
              </div>
              <span class="essay-time">${p.readTime}</span>
            </a>
          </li>`
          )
          .join('')}
      </ul>
    `
  }

  function renderRoute() {
    if (tocCleanup) {
      tocCleanup()
      tocCleanup = null
    }
    navCtrl.close()

    const raw = window.location.hash.replace(/^#/, '') || '/'
    const route = raw.startsWith('/') ? raw : `/${raw}`
    state.route = route
    const isHome = route === '/'
    const isPost = route.startsWith('/post/')

    phasePill.dataset.visible = String(isPost)
    appMain.dataset.mode = isHome ? 'home' : 'page'

    if (isHome) {
      appMain.innerHTML = `
        <section class="hero-stage">
          <h1 class="sr-only">${brand}</h1>
          <p class="hero-whisper" aria-hidden="true"><span>↓</span><span>SCROLL</span></p>
          <p class="hero-coord" aria-hidden="true">${coordLabel}</p>
        </section>
        <section class="shell index-section">
          <div class="section-header">
            <span class="section-label">WRITING</span>
            <a href="#/writing" class="section-action">ALL →</a>
          </div>
          ${renderIndexRows()}
        </section>
      `
    } else if (route === '/writing') {
      appMain.innerHTML = `
        <section class="shell" style="padding-bottom: 5rem;">
          <div class="section-header">
            <span class="section-label">WRITING · ${String(essays.length).padStart(2, '0')}</span>
            <a href="#/" class="section-action">← INDEX</a>
          </div>
          ${renderIndexRows()}
        </section>
      `
    } else if (isPost) {
      const slug = route.slice('/post/'.length)
      const idx = essays.findIndex((p) => p.slug === slug)
      const post = essays[idx] || essays[0]
      const prev = idx > 0 ? essays[idx - 1] : null
      const next = idx >= 0 && idx < essays.length - 1 ? essays[idx + 1] : null

      appMain.innerHTML = `
        <div class="reading-shell">
          <div class="reading-surface">
            <article>
              <a href="#/writing" class="article-back">← WRITING</a>
              <h1 class="article-title">${post.title}</h1>
              <div class="article-meta">
                <time>${post.date}</time>
                <span>·</span>
                <span>${post.readTime}</span>
              </div>
              <div class="article-grid">
                <div class="prose">${post.html}</div>
                <aside class="article-toc" aria-label="Contents">
                  <p class="toc-heading">CONTENTS</p>
                  <ul class="toc-list">
                    ${post.toc
                      .map(
                        (t, i) =>
                          `<li><a href="#${t.id}" class="toc-link" data-toc-id="${t.id}" data-active="${i === 0}">${t.label}</a></li>`
                      )
                      .join('')}
                  </ul>
                </aside>
              </div>
              <nav class="post-nav" aria-label="Adjacent posts">
                ${
                  prev
                    ? `<a href="#/post/${prev.slug}"><span class="post-nav-dir">← PREV</span><span class="post-nav-name">${prev.title}</span></a>`
                    : '<span></span>'
                }
                ${
                  next
                    ? `<a href="#/post/${next.slug}" style="text-align:right;"><span class="post-nav-dir">NEXT →</span><span class="post-nav-name">${next.title}</span></a>`
                    : '<span></span>'
                }
              </nav>
            </article>
          </div>
        </div>
      `

      const links = Array.from(appMain.querySelectorAll('.toc-link'))
      links.forEach((l) =>
        l.addEventListener('click', (e) => {
          e.preventDefault()
          document.getElementById(l.dataset.tocId)?.scrollIntoView({ behavior: 'smooth' })
        })
      )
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
        <div class="reading-shell">
          <div class="reading-surface">
            <a href="#/" class="article-back">← INDEX</a>
            <h1 class="article-title">${brand}</h1>
            <div class="article-meta"><span>${coordLabel}</span></div>
            <div class="prose" style="padding-top:1.75rem;">
              <p>一座以 1px 细颗粒天文底片与克制排版构建的个人笔记站。</p>
            </div>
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
  scene = createScene({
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
      if (m === 'page' && phaseValue) phaseValue.textContent = `${String(Math.round(p * 100)).padStart(3, '0')}%`
    },
  })

  const cursorCtrl = mountFineCursor(document.getElementById('fine-cursor'))

  // Inject whisper cursor-shape cycler button (✦ 四芒星 / ⌖ 天文准星 / ◌ 星轨双星)
  const utilityBar = document.querySelector('.utility-bar')
  if (utilityBar) {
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
    utilityBar.insertBefore(curBtn, searchBtn)

    document.addEventListener('keydown', (e) => {
      if (state.searchOpen || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return
      if (e.key.toLowerCase() === 'c') syncCurBtn(cursorCtrl.cycleShape())
    })
  }

  // Inject minimal 01–04 edition switcher only when browsing multi-edition preview
  if (/\/v[1-4]-/.test(window.location.pathname)) {
    const editions = [
      { path: '/v1-eclipse/', code: '01', name: 'ECLIPSE' },
      { path: '/v2-nebula/', code: '02', name: 'NEBULA' },
      { path: '/v3-blackhole/', code: '03', name: 'HORIZON' },
      { path: '/v4-pluto/', code: '04', name: 'PLUTO' },
    ]
    const nav = document.createElement('nav')
    nav.className = 'edition-switcher'
    nav.setAttribute('aria-label', 'Switch preview edition')
    nav.innerHTML = editions
      .map((ed) => {
        const cur = window.location.pathname.startsWith(ed.path)
        return `<a href="${ed.path}" ${cur ? 'aria-current="true"' : ''}>${ed.code} <span>${ed.name}</span></a>`
      })
      .join('')
    document.body.appendChild(nav)
  }

  window.addEventListener('hashchange', renderRoute)
  renderRoute()
}

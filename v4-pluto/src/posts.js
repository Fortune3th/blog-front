// ============================================================================
// PLUTO — Minimal Copy Blog Data (New Horizons Edition)
// ============================================================================

export const ESSAYS = [
  {
    slug: 'tombaugh-heart',
    title: '汤博区：39 AU 之外的氮冰之心',
    date: '2026-12-06',
    readTime: '2 min',
    tags: ['New Horizons', '2px Pixel'],
    cover: 'heart',
    summary: '斯普特尼克平原的乳白氮冰、克苏鲁铁锈暗斑，以及 2px 有序抖动。',
    toc: [
      { id: 'ice', label: '心形氮冰盆地' },
      { id: 'backlit', label: '回望蓝环' },
    ],
    html: `
      <p>2015 年新视野号掠过冥王星时，传回了太阳系边缘最温柔的地标：一颗横跨千公里的乳白色氮冰心形平原，镶嵌在深红褐色的托林暗区旁。</p>
      <h2 id="ice">心形氮冰盆地</h2>
      <p>球面着色的色阶在铁锈褐、暖赭金与乳白氮冰之间通过 <code>4×4 Bayer</code> 矩阵硬切，保留细颗粒像素版画手感。</p>
      <h2 id="backlit">回望蓝环</h2>
      <p>向下滚动或阅读长文时，冥王星会从昼面肖像平滑切换为新视野号著名的<strong>逆光离去帧</strong>——暗黑球体被一圈清澈的电光蓝氮气霾紧紧包裹。</p>
    `,
  },
  {
    slug: 'charon-orbit',
    title: '冥卫一卡戎与柯伊伯冰尘',
    date: '2026-11-22',
    readTime: '2 min',
    tags: ['Orbit', 'Canvas 2D'],
    cover: 'charon',
    summary: '双星潮汐锁定的小小伴星，连同北极的魔多铁锈暗斑一同绕行。',
    toc: [
      { id: 'binary', label: '潮汐伴星' },
    ],
    html: `
      <p>在像素粒子层中，带着深红北极的卡戎沿着倾角轨道缓慢掠过，悬停冥王星展开菜单时轨道同步加速。</p>
      <h2 id="binary">潮汐伴星</h2>
      <p>点击任意深空会向外泛起一圈氮蓝像素激波，轻触右下角标题即可推开字粒。</p>
    `,
  },
  {
    slug: 'kuiper-quiet',
    title: '远日点阅读纸',
    date: '2026-10-14',
    readTime: '2 min',
    tags: ['Minimal', 'Reading'],
    cover: 'atlas',
    summary: '少字、宽留白，把注意力留给文字与边缘透出的蓝色大气霾。',
    toc: [
      { id: 'atlas', label: '白昼星图切换' },
    ],
    html: `
      <p>没有多余导航条与装饰块，文章收进微透明的 <code>ReadingSurface</code>，左上角小冥王星随滚动推进逆光相。</p>
      <h2 id="atlas">白昼星图切换</h2>
      <p>点击右上角 <strong>ATLAS</strong> 可切入冰纸星图模式。</p>
    `,
  },
]

export function plutoGlyphSVG(phase = 0.5) {
  const size = 11
  const c = 5.5
  const rects = []
  for (let r = 0; r < size; r++) {
    const v = (r + 0.5 - c) / 5.5
    for (let col = 0; col < size; col++) {
      const u = (col + 0.5 - c) / 5.5
      const d = Math.hypot(u, v)
      if (d > 1.02) continue
      const isRim = d >= 0.72
      const inHeart = u > -0.15 && u < 0.55 && v > -0.25 && v < 0.45
      const op = isRim ? '1' : inHeart && phase < 0.75 ? '0.85' : '0.22'
      rects.push(`<rect x="${col}" y="${r}" width="1" height="1" opacity="${op}"/>`)
    }
  }
  return `<svg class="pixel-glyph" viewBox="0 0 11 11" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">${rects.join('')}</svg>`
}

export function coverSVG(variant = 'heart') {
  const w = 400
  const h = 230
  const body =
    variant === 'charon'
      ? `<circle cx="176" cy="118" r="54" fill="var(--bg-page)" stroke="var(--accent)" stroke-width="1.5"/>
         <ellipse cx="195" cy="115" rx="135" ry="52" fill="none" stroke="var(--text-muted)" stroke-width="0.9" stroke-dasharray="3 4"/>
         <circle cx="308" cy="86" r="14" fill="var(--warm)" stroke="var(--text-heading)" stroke-width="1"/>`
      : variant === 'atlas'
        ? `<line x1="40" y1="24" x2="40" y2="206" stroke="var(--accent)" stroke-dasharray="2 4" opacity="0.6"/>
           <text x="64" y="132" font-family="var(--font-serif)" font-size="68" fill="var(--text-heading)">Aa 冥</text>`
        : `<circle cx="200" cy="115" r="66" fill="var(--warm)" opacity="0.28"/>
           <circle cx="200" cy="115" r="66" fill="none" stroke="var(--accent-strong)" stroke-width="2"/>
           <circle cx="200" cy="115" r="76" fill="none" stroke="var(--accent)" stroke-width="0.9" stroke-dasharray="2 4"/>
           <path d="M210 132 C192 120 184 106 192 96 C200 88 210 96 210 102 C210 96 220 88 228 96 C236 106 228 120 210 132 Z" fill="var(--text-heading)" opacity="0.88"/>`
  return `<svg class="post-cover-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="${w}" height="${h}" fill="var(--bg-code)"/>${body}</svg>`
}

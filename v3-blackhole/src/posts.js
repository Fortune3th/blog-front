// ============================================================================
// HORIZON — Minimal Copy Blog Data (Black Hole Edition)
// ============================================================================

export const ESSAYS = [
  {
    slug: 'photon-ring',
    title: '光子环与引力透镜',
    date: '2026-12-04',
    readTime: '3 min',
    tags: ['Relativity', '2px Pixel'],
    cover: 'lensing',
    summary: '吸积盘背面如何绕过黑影弯折成上下双弧，以及多普勒增亮带来的冷暖不对称。',
    toc: [
      { id: 'doppler', label: '多普勒聚束' },
      { id: 'arches', label: '引力透镜双弧' },
    ],
    html: `
      <p>黑洞本身不发光，可见的是绕事件视界高速旋转的等离子体。靠近观测者的一侧蓝移增亮为炽白金，远离一侧红移沉入暗铜红。</p>
      <h2 id="doppler">多普勒聚束</h2>
      <p>相对论速度下，吸积盘左侧亮度高于右侧，不需要额外光源，单靠水平坐标 <code>u</code> 就能建立极强的立体纵深。</p>
      <h2 id="arches">引力透镜双弧</h2>
      <p>原本藏在黑洞背后的盘面光线被时空曲率折向正上方与正下方，与前方扁平圆盘交叉成标志性的 Gargantua 剪影。</p>
    `,
  },
  {
    slug: 'kepler-dust',
    title: '开普勒轨道与 90 桶闪点',
    date: '2026-11-18',
    readTime: '2 min',
    tags: ['Motion', 'Canvas 2D'],
    cover: 'orbit',
    summary: '内圈疾转、外圈缓行，搭配 2px 离散抖动与原地闪烁。',
    toc: [
      { id: 'velocity', label: '角速度衰减' },
      { id: 'scroll', label: '滚动吸入视界' },
    ],
    html: `
      <p>吸积盘粒子的角速度遵循 <code>r^(-1.35)</code>：越靠近光子环转得越急，悬停黑洞展开菜单时整体加速至 2.8×。</p>
      <h2 id="velocity">角速度衰减</h2>
      <p>粒子绕行至黑影后方（<code>sin &lt; 0</code> 且半径小于视界）时自动被遮挡，绕至前方时压过暗盘表面。</p>
      <h2 id="scroll">滚动吸入视界</h2>
      <p>向下滚动页面时，标题颗粒会沿引力方向被缓慢拉向视界中心消散，进入安静的阅读区。</p>
    `,
  },
  {
    slug: 'silent-reading',
    title: '黑洞之下的克制排版',
    date: '2026-10-09',
    readTime: '2 min',
    tags: ['Reading', 'Minimal'],
    cover: 'surface',
    summary: '零顶栏、少字数、阅读进度直接映射吸积盘明暗。',
    toc: [
      { id: 'quiet', label: '把留白还给深空' },
    ],
    html: `
      <p>强视觉主体的站点最忌堆砌文案。正文收进半透明虚线纸面 <code>ReadingSurface</code>，其余全部交给黑洞与星光。</p>
      <h2 id="quiet">把留白还给深空</h2>
      <p>右上角切至 <strong>INK</strong> 可转为白昼手稿风格，按 <code>⌘K</code> 随时唤出检索。</p>
    `,
  },
]

export function blackHoleGlyphSVG(phase = 0.5) {
  const size = 11
  const c = 5.5
  const rects = []
  for (let r = 0; r < size; r++) {
    const v = (r + 0.5 - c) / 5.5
    for (let col = 0; col < size; col++) {
      const u = (col + 0.5 - c) / 5.5
      const d = Math.hypot(u, v)
      const inDisk = Math.abs(v) < 0.2 && Math.abs(u) <= 0.98
      const inRing = d >= 0.45 && d <= 0.65 + phase * 0.14
      if (inDisk || inRing) {
        rects.push(`<rect x="${col}" y="${r}" width="1" height="1" opacity="${inDisk ? '1' : '0.68'}"/>`)
      }
    }
  }
  return `<svg class="pixel-glyph" viewBox="0 0 11 11" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">${rects.join('')}</svg>`
}

export function coverSVG(variant = 'lensing') {
  const w = 400
  const h = 230
  const body =
    variant === 'orbit'
      ? `<circle cx="200" cy="115" r="34" fill="var(--bg-page)" stroke="var(--accent-strong)" stroke-width="1.5"/>
         <ellipse cx="200" cy="115" rx="140" ry="26" fill="none" stroke="var(--accent)" stroke-width="1.4" transform="rotate(-13 200 115)"/>
         <ellipse cx="200" cy="115" rx="95" ry="18" fill="none" stroke="var(--emphasis)" stroke-width="1" stroke-dasharray="3 3" transform="rotate(-13 200 115)"/>`
      : variant === 'surface'
        ? `<line x1="40" y1="24" x2="40" y2="206" stroke="var(--accent)" stroke-dasharray="2 4" opacity="0.6"/>
           <text x="64" y="132" font-family="var(--font-serif)" font-size="68" fill="var(--text-heading)">Aa 熵</text>`
        : `<circle cx="195" cy="115" r="46" fill="var(--bg-page)" stroke="var(--accent-strong)" stroke-width="1.6"/>
           <circle cx="195" cy="115" r="56" fill="none" stroke="var(--accent)" stroke-width="1" stroke-dasharray="2 3"/>
           <ellipse cx="195" cy="115" rx="146" ry="24" fill="none" stroke="var(--accent-strong)" stroke-width="3" transform="rotate(-13 195 115)"/>
           <ellipse cx="195" cy="115" rx="115" ry="18" fill="none" stroke="var(--emphasis)" stroke-width="1.2" transform="rotate(-13 195 115)"/>`
  return `<svg class="post-cover-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="${w}" height="${h}" fill="var(--bg-code)"/>${body}</svg>`
}

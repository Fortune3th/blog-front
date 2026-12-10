import { mountLuxuryBlog } from '../../shared/blog-shell.js?v=18'
import { createPlutoPlateScene } from './pluto-engine.js?v=19'

const ESSAYS = [
  {
    slug: 'tombaugh-frost',
    title: '39 AU 之外的银盐氮冰之心',
    date: '2026.12',
    readTime: '03 MIN',
    summary: '用巨幅裁切、1px 银盐颗粒与一线冰蓝大气霾重绘新视野号冥王星。',
    toc: [{ id: 'limb', label: '巨幅裁切构图' }, { id: 'departure', label: '逆光蓝环离去帧' }],
    html: `
      <p>把冥王星放大并裁切在左上角，让汤博区心形氮冰刚好落在被斜光照亮的右下方球面上——配合 1px 原地闪烁颗粒与一线冰蓝氮气霾，远比漂浮的小球更有纪念碑般的静谧感。</p>
      <h2 id="limb">巨幅裁切构图</h2>
      <p>色阶收敛在墨灰、锡银、象牙白与克制的托林暗褐之间，只在球缘留下一道极细的氮气散射蓝。</p>
      <h2 id="departure">逆光蓝环离去帧</h2>
      <p>滚动阅读时，冥王星平滑过渡到新视野号经典的回望逆光剪影——纯黑球体被清澈的蓝环轻轻托住。</p>
    `,
  },
  {
    slug: 'charon-pearl',
    title: '遥望卡戎：负空间里的双星秩序',
    date: '2026.11',
    readTime: '02 MIN',
    summary: '右上角深空静悬的银白伴星，与巨幅主球形成尺度对位。',
    toc: [{ id: 'scale', label: '尺度反差' }],
    html: `
      <p>极大与极小的尺度反差，是宇宙摄影高级感的来源。右上角的一颗小小银珠，立刻撑开了整个画面的景深。</p>
      <h2 id="scale">尺度反差</h2>
      <p>不喧哗、不堆特效，让留白自己说话。</p>
    `,
  },
  {
    slug: 'minimal-index',
    title: '只留文字与细线',
    date: '2026.10',
    readTime: '02 MIN',
    summary: '取消卡片与装饰标签，采用等宽日期、1px 细线与悬停降暗目录。',
    toc: [{ id: 'reading', label: '沉静阅读纸' }],
    html: `
      <p>好的个人博客应该像一本精心装帧的小册子：目录清爽一目了然，点开正文进入毛玻璃宣纸面 <code>ReadingSurface</code>。</p>
      <h2 id="reading">沉静阅读纸</h2>
      <p>按 <code>⌘K</code> 即可瞬间切换文章。</p>
    `,
  },
]

mountLuxuryBlog({
  storageKey: 'shiyun-v4-theme',
  brand: 'SHIYUN / PLUTO',
  coordLabel: '39.5 AU · NEW HORIZONS',
  lightLabel: 'PAPER',
  darkLabel: 'KUIPER',
  essays: ESSAYS,
  createScene: createPlutoPlateScene,
})

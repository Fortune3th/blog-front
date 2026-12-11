import { mountLuxuryBlog } from '../../shared/blog-shell.js?v=22'
import { createNebulaPlateScene } from './nebula-engine.js?v=22'

const ESSAYS = [
  {
    slug: 'silver-halide-m57',
    title: '银盐天文底片与 1px 颗粒秩序',
    date: '2026.12',
    readTime: '03 MIN',
    summary: '抛弃高饱和霓虹，用低彩度冷银、冰青与暗玫瑰还原 M57 环状星云的克制质感。',
    toc: [{ id: 'restraint', label: '色阶克制' }, { id: 'buckets', label: '90 桶静默呼吸' }],
    html: `
      <p>高级感来自克制，而不是像素块越大越复古。把逻辑分辨率拉回 <code>1 CSS px</code> 银盐点阵，把高饱和彩虹压成帕洛马天文台玻璃底片般的冷银与微青，星云瞬间从游戏贴图变成版画。</p>
      <h2 id="restraint">色阶克制</h2>
      <p>将巨幅星云斜裁在左上视口边缘，留出 60% 以上的纯粹暗黑负空间，让视觉呼吸与文字索引彼此成就。</p>
      <h2 id="buckets">90 桶静默呼吸</h2>
      <p>所有星云像素位置静止，每帧仅重掷 1/90 桶明暗——像长时间曝光底片上的微弱银粒。</p>
    `,
  },
  {
    slug: 'six-point-diffraction',
    title: '六角星芒与极细负空间',
    date: '2026.11',
    readTime: '02 MIN',
    summary: '用 1px 针尖衍射射线替代喧宾夺主的发光特效。',
    toc: [{ id: 'needles', label: '针尖射线' }],
    html: `
      <p>韦伯望远镜的六边形主镜在深空留下三组 60° 极细射线。只放一两颗，其余全部留给漆黑宇宙。</p>
      <h2 id="needles">针尖射线</h2>
      <p>克制数量与长度，星光才真正有距离感。</p>
    `,
  },
  {
    slug: 'reading-surface',
    title: '在深空之上做安静的排版',
    date: '2026.10',
    readTime: '02 MIN',
    summary: '去掉冗余卡片框，只保留 1px 细线、表格对齐日期与聚焦降暗。',
    toc: [{ id: 'index', label: '目录即设计' }],
    html: `
      <p>文章列表不需要花哨封面图。用等宽数字日期、清晰层级标题和悬停邻居降暗，信息密度与高级感同时成立。</p>
      <h2 id="index">目录即设计</h2>
      <p>按 <code>⌘K</code> 可随时键盘检索，右上角切至纸面模式。</p>
    `,
  },
]

mountLuxuryBlog({
  storageKey: 'shiyun-v2-theme',
  brand: 'SHIYUN / M57',
  coordLabel: 'RA 18H 53M · DEC +33°01′',
  lightLabel: 'PAPER',
  darkLabel: 'PLATE',
  essays: ESSAYS,
  createScene: createNebulaPlateScene,
})

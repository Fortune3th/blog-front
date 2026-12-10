import { mountLuxuryBlog } from '../../shared/blog-shell.js?v=14'
import { createBlackHolePlateScene } from './blackhole-engine.js?v=14'

const ESSAYS = [
  {
    slug: 'silver-gargantua',
    title: '单色银盐视界与对角吸积盘',
    date: '2026.12',
    readTime: '03 MIN',
    summary: '用 70mm 银盐单色与微弱香槟金光子环替代廉价烈焰特效。',
    toc: [{ id: 'diagonal', label: '对角构图张力' }, { id: 'lensing', label: '引力透镜弯折' }],
    html: `
      <p>将黑洞压入左上边缘裁切，让极薄的相对论吸积盘像一把光刃斜穿整个视口——画面不需要任何多余装饰，负空间本身即秩序。</p>
      <h2 id="diagonal">对角构图张力</h2>
      <p>左侧趋近端泛起象牙白金，右侧远离端沉入石墨灰，所有色阶收束在单色与香槟金之间。</p>
      <h2 id="lensing">引力透镜弯折</h2>
      <p>盘面背后的光线沿黑影上下折出双弧，背景星光经过史瓦西半径附近时产生微弱的爱因斯坦环偏折。</p>
    `,
  },
  {
    slug: 'kepler-infall',
    title: '开普勒尘埃与滚动吸入',
    date: '2026.11',
    readTime: '02 MIN',
    summary: '内圈疾转、外圈缓行，滚动页面时标题随引力缓慢沉入视界。',
    toc: [{ id: 'orbit', label: '物理速度分布' }],
    html: `
      <p>内侧轨道角速度按 <code>r^(-1.35)</code> 陡增，悬停视界展开菜单时整盘加速至 2.6×，提供安静而确切的触觉反馈。</p>
      <h2 id="orbit">物理速度分布</h2>
      <p>所有粒子均由 <code>Float32Array</code> 扁平数组驱动，零 GC 分配。</p>
    `,
  },
  {
    slug: 'quiet-index',
    title: '少即是多：克制型个人站清单',
    date: '2026.10',
    readTime: '02 MIN',
    summary: '去掉多余边框与封面图，保留 1px 细线与悬停邻居降暗。',
    toc: [{ id: 'craft', label: '阅读优先' }],
    html: `
      <p>正文安放在毛玻璃 <code>ReadingSurface</code> 之上，按 <code>⌘K</code> 随时键盘检索。</p>
      <h2 id="craft">阅读优先</h2>
      <p>让动效在余光里呼吸，而不是抢走读字的注意力。</p>
    `,
  },
]

mountLuxuryBlog({
  storageKey: 'shiyun-v3-theme',
  brand: 'SHIYUN / HORIZON',
  coordLabel: 'RS 2.95 KM · 0.998 A*',
  lightLabel: 'PAPER',
  darkLabel: 'VOID',
  essays: ESSAYS,
  createScene: createBlackHolePlateScene,
})

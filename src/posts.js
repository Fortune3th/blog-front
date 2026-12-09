// ============================================================================
// UMBRA / 日蚀与沙海 — Curated Essays & Visual Field Notes
// ============================================================================

export const ESSAYS = [
  {
    slug: 'three-layer-pixel-synthesis',
    title: '三层像素合成：如何在零 WebGL 下跑出 60fps 的日蚀与沙海',
    subtitle: '把重计算锁在 resize 阶段，把高频位移交给 GPU 合成器，只把真正的流体与风沙留在 ImageData。',
    date: '2026-11-18',
    readTime: '6 min read',
    tags: ['Canvas 2D', 'Motion', 'Performance'],
    cover: 'eclipse',
    summary:
      '很多网页动效卡顿并非因为粒子多，而是把静态背景、慢变天体与高频粒子塞进了同一张每帧全量清屏的画布。拆解三层合成与 90 桶分时颗粒的工程细节。',
    toc: [
      { id: 'why-split-layers', label: '为什么不能一张 Canvas 画到底' },
      { id: 'ninety-buckets', label: '90 桶分时像素颗粒的呼吸感' },
      { id: 'typed-arrays', label: '零 GC 热循环与像素预算红线' },
      { id: 'closing-note', label: '动效与静默的边界' },
    ],
    html: `
      <p>当一个个人博客决定引入全屏生成式背景时，最先崩溃的往往不是审美，而是笔记本的风扇。传统做法会在每一个 <code>requestAnimationFrame</code> 里重新绘制渐变天空、天体光晕与数万颗粒子——哪怕天空在接下来的十分钟里根本没有变化过一个像素。</p>

      <h2 id="why-split-layers">为什么不能一张 Canvas 画到底</h2>
      <p>将场景按<strong>更新频率</strong>切成三层，所有性能瓶颈都会瞬间显形并消解：</p>
      <ul>
        <li><strong>Layer 1（Base 静态底图）</strong>：只负责夜空噪点、暗星、倾斜沙丘轮廓与风蚀水平纹路，仅在窗口 <code>resize</code> 或主题切换时绘制一次。</li>
        <li><strong>Layer 2（Eclipse GPU 精灵栈）</strong>：预先离屏渲染「偏蚀钻石环」与「全蚀对称日冕」两张位图，滚动时的抛物线位移、缩放与月相过渡全部交给 CSS <code>transform</code> 与 <code>opacity</code>，由浏览器合成线程独立完成，每帧 CPU 成本趋近于零。</li>
        <li><strong>Layer 3（Particles 透明像素层）</strong>：唯一每帧执行 <code>putImageData</code> 的层，只画真正需要逐帧演化的环蚀尘埃、日珥余烬、沙面反光以及指针激起的风波。</li>
      </ul>

      <blockquote>
        <p>优秀的网页动效工程，本质上是对「什么东西其实不必在每一帧重算」的诚实回答。</p>
      </blockquote>

      <h2 id="ninety-buckets">90 桶分时像素颗粒的呼吸感</h2>
      <p>如果对日冕和本影边缘的每一个像素每帧都重新随机采样，画面会立刻变成刺眼的电视雪花。更克制的做法，是在构建精灵时把所有活跃像素按确定性哈希分进 <strong>90 个错开的桶（buckets）</strong>。</p>
      <p>在 <code>60fps</code> 的时间轴上，每一帧仅重掷其中 <code>1</code> 个桶的色阶与透明度。于是整轮日冕大约每 <code>1.5 秒</code> 无声换气一次——像素的位置纹丝不动，只有明暗在原地缓慢闪烁，同时把单帧 CPU 计算量压低到原来的 <code>1/90</code>。</p>

      <pre><code>const generation = Math.floor((tick + 90 - bucket) / 90)
const salt = Math.imul(generation, 0xc2b2ae35)
for (let k = bucketStart[bucket]; k &lt; bucketStart[bucket + 1]; k++) {
  const texel = surfaceTexels[k]
  const roll = hash(Math.imul(texel, 0x9e3779b1) ^ salt)
  // 命中概率随局部日冕能量单调递增，未命中则透出底层精灵
}</code></pre>

      <h2 id="typed-arrays">零 GC 热循环与像素预算红线</h2>
      <p>在 5K Retina 屏幕上，如果直接按 <code>devicePixelRatio = 2</code> 开全屏 <code>ImageData</code>，单帧像素吞吐会突破千万级。我们设下一道硬性预算红线：<code>MAX_BUFFER_PIXELS = 1_500_000</code>，由视口面积反推缩放系数，并配合 <code>image-rendering: pixelated</code> 保留干脆利落的像素边缘。</p>
      <p>所有粒子属性全部采用 <code>Float32Array</code> 的 SoA（Structure of Arrays）扁平数组，水波与沙浪使用固定 <code>12</code> 槽位的环形队列，确保整个动画生命周期里热循环零对象分配。</p>

      <h2 id="closing-note">动效与静默的边界</h2>
      <p>你可以现在试着继续向下滚动这篇长文：左上角那枚缩小的日蚀不会抢走你的视线，但它正随着你的阅读进度，悄无声息地从偏蚀过渡向全蚀。当标签页切到后台，或系统开启「减少动态效果」时，整个引擎会在一帧内彻底静默。</p>
    `,
  },
  {
    slug: 'bayer-dithered-title-in-sand',
    title: '把标题种进沙粒里：Bayer 有序抖动与指针波前交互',
    subtitle: '为什么首屏标题不该浮在背景之上，而应该由构成沙海的同一种像素凝聚而成。',
    date: '2026-10-29',
    readTime: '5 min read',
    tags: ['Typography', 'Dithering', 'Physics'],
    cover: 'dunes',
    summary:
      '大多数网站把大标题作为独立 DOM 叠在 Canvas 之上，导致前景与背景像两张硬贴在一起的胶片。通过 4×4 Bayer 有序抖动把字形拆成砂粒，标题第一次真正拥有了物理场。',
    toc: [
      { id: 'same-medium', label: '同一媒介法则' },
      { id: 'ordered-dithering', label: '为什么选 4×4 Bayer 而非随机抖动' },
      { id: 'wavefront-push', label: '椭圆形风波与波峰提亮' },
    ],
    html: `
      <p>在印刷品里，油墨和纸纤维是相互渗入的；而在网页上，文字 DOM 和 Canvas 背景之间常常隔着一道冷冰冰的合成层玻璃。当你把首页标题 <code>UMBRA LOG</code> 用离屏 Canvas 沿沙丘斜率旋转排版，再直接写进粒子缓冲时，这道玻璃墙消失了。</p>

      <h2 id="same-medium">同一媒介法则</h2>
      <p>文字不再是「贴在画布上的招牌」，而是由海面与沙丘中相同的像素尘埃临时聚拢成的字形。首屏加载时，三万余颗砂粒在弹簧刚度 <code>0.042</code> 与阻尼 <code>0.85</code> 的拉扯下从斜坡深处浮出归位；开始向下滚动时，它们又按各自的随机种子错峰迎风散落，顺着沙丘切线 <code>(ux, uy)</code> 飘离视野。</p>

      <h2 id="ordered-dithering">为什么选 4×4 Bayer 而非随机抖动</h2>
      <p>如果我们对离屏字形的 Alpha 通道做纯随机采样，笔画边缘会出现难看的毛刺与锯齿感。采用经典的 <strong>4×4 Bayer 有序抖动矩阵</strong> 后，像素点阵会形成极有秩序的版画网点结构：</p>

      <pre><code>const BAYER_4 = [
  0,  8,  2, 10,
 12,  4, 14,  6,
  3, 11,  1,  9,
 15,  7, 13,  5,
].map((v) =&gt; (v + 0.5) / 16)</code></pre>

      <p>哪怕你把屏幕凑得很近，笔画依然锐利可读，同时保留了复古 CRT 终端与铜版印刷的颗粒质感。</p>

      <h2 id="wavefront-push">椭圆形风波与波峰提亮</h2>
      <p>因为沙丘平面本身带有透视倾角，鼠标划过沙面激起的波纹不能是正圆，而必须沿着沙面法向压缩 <code>WAVE_SQUASH = 0.46</code> 形成贴地椭圆。当波前 <code>activeFront</code> 穿过标题粒子时，处于波带内的文字像素不仅会被正弦包络轻轻推开，还会在波峰处短暂染上暖金色（<code>crest &gt; 0.28</code>），仿佛风沙掠过反光的一瞬。</p>
    `,
  },
  {
    slug: 'orbital-chrome-without-navbar',
    title: '没有顶栏的站点：把天体本身做成轨道导航与阅读进度计',
    subtitle: '去掉那条千篇一律的 64px 顶部导航条之后，空间秩序与防误触工程如何重新建立。',
    date: '2026-09-14',
    readTime: '5 min read',
    tags: ['Interaction', 'Navigation', 'UX'],
    cover: 'orbit',
    summary:
      '顶部导航栏是 Web 最稳妥的惯性，却也是最容易破坏沉浸构图的横梁。把导航吸附到主视觉天体的轨道边缘，需要解决悬停包络、滚动误触与内页紧凑降级三个细节。',
    toc: [
      { id: 'css-var-bridge', label: '用局部 CSS 变量桥接 Canvas 与 DOM' },
      { id: 'anti-flicker', label: '三个防误触参数：40px、380ms、250ms' },
      { id: 'reading-phase', label: '内页降级：阅读进度即食分' },
    ],
    html: `
      <p>很多实验站点为了追求视觉纯净直接把导航藏进角落汉堡图标，结果访客连去哪里找文章都不知道。更好的折衷是<strong>让视觉焦点本身承担导航职责</strong>——既然所有人的第一眼都会落在那枚日蚀上，菜单就应该从日蚀的轨道边缘长出来。</p>

      <h2 id="css-var-bridge">用局部 CSS 变量桥接 Canvas 与 DOM</h2>
      <p>Canvas 里的天体坐标每帧都在随滚动变化，如果每帧把 <code>--orb-x</code> 写到 <code>&lt;html&gt;</code> 根节点，会强迫浏览器重新计算整页所有 DOM 节点的样式。正确做法是只把这些变量写入包裹导航锚点的窄子树 <code>orbHost</code>，并且仅在取整坐标真正发生变化时才触碰 <code>style.setProperty</code>。</p>

      <h2 id="anti-flicker">三个防误触参数：40px、380ms、250ms</h2>
      <p>环形轨道菜单如果只靠原生 CSS <code>:hover</code>，鼠标从天体移向文字标签的半路上就会因为穿过缝隙而瞬间塌缩。为了让它像精密机械一样顺手，必须引入三道保护：</p>
      <ol>
        <li><strong>40px 悬停缓冲包络</strong>：监听 <code>pointermove</code>，只要指针落在天体半径 + 40px 内，或任一菜单项外扩 40px 的矩形内，都视为「仍在菜单意图区」。</li>
        <li><strong>380ms 移出宽限期</strong>：离开缓冲圈后延迟 380ms 关闭，手抖划过边缘再折返不会闪断。</li>
        <li><strong>250ms 滚动静默锁</strong>：首页滚动时大日蚀会从左上滑向右上，很容易自己撞上静止不动的鼠标指针。一旦触发滚动立即收起菜单，并在滚动停止后的 250ms 内屏蔽悬停重开。</li>
      </ol>

      <blockquote>
        <p>好交互的秘密常常不在动画曲线里，而在那些你从未察觉、却替你挡掉十次误触的静默阈值里。</p>
      </blockquote>

      <h2 id="reading-phase">内页降级：阅读进度即食分</h2>
      <p>进入文章详情页后，轨道不再需要围绕巨大的首屏圆盘展开。天体收拢为左上角 <code>r = 32px</code> 的安静印记，展开菜单切换为贴合圆弧后垂直下落的小列队；与此同时，整篇文章的阅读百分比实时映射到日蚀食分（<code>phase 0 → 1</code>），让阅读本身拥有了天象流逝的尺度。</p>
    `,
  },
  {
    slug: 'typography-over-living-backgrounds',
    title: '在会呼吸的背景上读长文：像素 HUD 与纸书衬线的双层排版',
    subtitle: '强动效个人站最大的陷阱是「酷炫但不可读」。用 ReadingSurface 与色阶克制守住文字尊严。',
    date: '2026-08-03',
    readTime: '4 min read',
    tags: ['Typography', 'Design System', 'Reading'],
    cover: 'typography',
    summary:
      '如何在深空粒子、风沙反光和自定义光标的包围下，依然让一篇三千字的技术随笔读起来像翻开一本纸质小书？核心在于色板降噪、三层字体反差与半透明阅读纸。',
    toc: [
      { id: 'kill-indigo', label: '先杀掉默认的赛博蓝紫' },
      { id: 'three-voices', label: '三种字体的职责分工' },
      { id: 'reading-sheet', label: 'ReadingSurface：给正文一张半透明宣纸' },
    ],
    html: `
      <p>纵观大量创意开发者个人站，首屏往往惊艳，点进博客文章后却灾难频发：纯白刺眼文字直接漂在闪烁的星空上，行宽拉满 1400px，焦点环还留着框架默认的亮蓝色。</p>

      <h2 id="kill-indigo">先杀掉默认的赛博蓝紫</h2>
      <p>暗色站点最容易显得廉价的诱因，就是未经控制的冷蓝与紫罗兰高饱和光晕。我们将全站基底收束到<strong>黑曜石暖灰（#09080a）与暖羊皮纸字色（#eae3d7）</strong>，只保留唯一的琥珀金（<code>#e8b566</code>）作为日冕与交互信号色；切换到白昼模式时，则无缝转为暖米色沙纸（<code>#f4f1ea</code>）配焦赭铜色（<code>#a65d24</code>）。</p>

      <h2 id="three-voices">三种字体的职责分工</h2>
      <ul>
        <li><strong>像素等宽体（Silkscreen）</strong>：严格限定在 <code>10px–11px</code> 的仪器坐标、导航轨标、章节眉标与快捷键提示，充当冷峻的天文观测仪表层。</li>
        <li><strong>几何无衬线（Exo 2）</strong>：承担大标题与文章卡标题，字重紧凑，呼应日蚀的几何张力。</li>
        <li><strong>人文衬线（Newsreader + 宋体/思源宋体）</strong>：专供长文正文，行高 <code>1.88</code>、单行最大测宽锁定 <code>44rem</code>，让眼睛进入真正沉静的阅读节律。</li>
      </ul>

      <h2 id="reading-sheet">ReadingSurface：给正文一张半透明宣纸</h2>
      <p>正文容器不追求彻底遮死背景，也不放任背景干扰笔画。一层 <code>84%</code> 不透明度的同色系底板、<code>2.5px</code> 轻微毛玻璃、一圈低对比虚线边框与 <code>1px</code> 像素点阵分割线（<code>PixelRule</code>），恰好把星尘和沙浪温柔地推到眼角余光里——你始终知道自己身处日蚀之下，但此刻只有文字在发光。</p>
    `,
  },
]

export const FIELD_NOTES = [
  {
    code: 'OBS · 01',
    title: 'Diamond Ring Limb',
    desc: '初亏与食既交界处的贝利珠光斑，经由指数衰减核与 4×4 抖动在像素层定格。',
    variant: 'eclipse',
    aspect: 1.15,
  },
  {
    code: 'OBS · 02',
    title: 'Wind-Carved Striations',
    desc: '沿斜坡深度拉长的沙纹短线，将静态底图与动态沙波无缝缝合在同一透视面上。',
    variant: 'dunes',
    aspect: 0.85,
  },
  {
    code: 'OBS · 03',
    title: 'Astrolabe Calibration',
    desc: '当鼠标悬停天体热区，环蚀尘埃角速度平滑提升至 2.6 倍作为触觉反馈。',
    variant: 'astrolabe',
    aspect: 1.0,
  },
  {
    code: 'OBS · 04',
    title: 'Editorial Margin Grid',
    desc: '44rem 黄金测宽配合 1px 点阵水平分割线，兼顾仪器的精确与书页的呼吸。',
    variant: 'typography',
    aspect: 1.25,
  },
  {
    code: 'OBS · 05',
    title: 'Orbital Arc Mechanics',
    desc: '首页大圆弧轨与内页紧凑折列两种排布，在视口变化时无缝切换。',
    variant: 'orbit',
    aspect: 0.92,
  },
  {
    code: 'OBS · 06',
    title: 'Alabaster Horizon',
    desc: '白昼沙纸模式不是简单反色，而是重绘了一整套木刻墨盘与焦赭日冕色表。',
    variant: 'horizon',
    aspect: 1.18,
  },
]

// ============================================================================
// LYRA / M57 环状星云 — Essays & Observatory Field Notes
// ============================================================================

export const ESSAYS = [
  {
    slug: 'why-m57-ring-nebula-in-2px-pixels',
    title: '为什么选 M57 环状星云：2px 细颗粒 Bayer 像素画的宇宙层次',
    subtitle: '跳出「实心星球」套路，用 2×2 CSS 像素网格与 12 色天文发射光谱重建韦伯望远镜的环状星云。',
    date: '2026-12-01',
    readTime: '6 min read',
    tags: ['Pixel Art', 'JWST', 'Canvas 2D'],
    cover: 'm57',
    summary:
      '相比冥王星或黑洞的实心剪影，M57 环状星云拥有罕见的中空电离内腔、金白絮状丝结与胭脂红激波边。拆解如何用 2px 逻辑像素与 4×4 Bayer 抖动保留它的全部锐度与呼吸感。',
    toc: [
      { id: 'beyond-spheres', label: '跳出实心圆球：中空星环的视觉张力' },
      { id: 'two-pixel-sweet-spot', label: '为什么是 2px 而不是 1px 或 6px' },
      { id: 'bayer-quantization', label: 'Bayer 抖动 + 天文离散色表' },
      { id: 'zone-buckets', label: '按电离色带分区的 90 桶原地闪烁' },
    ],
    html: `
      <p>在做宇宙主题的个人站时，最先想到的通常是行星或黑洞。但行星（如冥王星）本质仍是受光圆球，而黑洞与日蚀在剪影上高度重叠。直到把目光投向韦伯望远镜（JWST）拍下的天琴座 <strong>M57 环状星云</strong>——一个由垂死恒星抛射出的中空电离气体壳层。</p>

      <h2 id="beyond-spheres">跳出实心圆球：中空星环的视觉张力</h2>
      <p>M57 的迷人之处在于它从内到外天然分出五层冷暖碰撞的光谱结构：</p>
      <ul>
        <li><strong>中心白矮星（Progenitor）</strong>：正中央一枚极微小的冷白前身星核，脉冲呼吸。</li>
        <li><strong>O-III 电离内腔</strong>：通透的深钴蓝向外过渡到翡翠青绿，漂浮着稀薄的金橄榄气云。</li>
        <li><strong>主激波丝结环</strong>：数千个高密度彗星状结节（globules）交织成乳白与金橙色亮壳。</li>
        <li><strong>Hα 胭脂红外缘</strong>：激波前沿滚出一圈锯齿状珊瑚红与深红边缘。</li>
        <li><strong>辐射状外晕射线</strong>：暗靛紫与铁锈红的直射线束与同心尘埃弧向外消散进纯黑宇宙。</li>
      </ul>

      <h2 id="two-pixel-sweet-spot">为什么是 2px 而不是 1px 或 6px</h2>
      <p>想要「微微像素风、颗粒精致小巧」的手感，网格尺度是成败关键。<code>1px</code> 在高分屏上会退化成平滑照片，<code>6px</code> 又会立刻变成粗糙的复古马赛克；而将逻辑画布锁定为 <strong>2×2 CSS 像素</strong> 配合 <code>image-rendering: pixelated</code>，既能让每一颗抖动点阵与 1 格宽的星芒射线纤毫毕现，又顺带把每帧像素写入量直接砍到原来的 <code>1/6</code>，在任意笔记本上都能锁死 60fps。</p>

      <h2 id="bayer-quantization">Bayer 抖动 + 天文离散色表</h2>
      <p>真正让星云显出「像素画感」而不是「低分辨率模糊」的，是强制<strong>有序抖动色阶量化</strong>：在相邻两档光谱色之间不做平滑 RGB 线性插值，而是将权重与 <code>4×4 Bayer</code> 阈值矩阵比对，硬切出干脆的像素网点：</p>

      <pre><code>function ditherPick(colorA, colorB, t, bayer) {
  return clamp01(t) &gt; bayer ? colorB : colorA
}</code></pre>

      <h2 id="zone-buckets">按电离色带分区的 90 桶原地闪烁</h2>
      <p>与单色调月球不同，星云每个区域有自己的物理发射色。我们在初始化精灵时额外记录了一张 <code>zoneMap</code>（1=青蓝内腔、2=金白主壳、3=珊瑚外缘、4=暗晕射线），再将全部活跃像素哈希进 <code>90</code> 个错开桶。每帧仅重掷 1 个桶，让青绿絮团闪青、金白结节闪金、激波边闪红——位置纹丝不动，整朵星云却像正在电离发光。</p>
    `,
  },
  {
    slug: 'jwst-six-point-diffraction-spikes',
    title: '韦伯的签名：在 2px 像素网格上画出六角衍射星芒',
    subtitle: '为什么 JWST 的恒星总是六芒而不是十字？把六边形主镜的光学衍射翻译成极简像素算法。',
    date: '2026-11-12',
    readTime: '4 min read',
    tags: ['Optics', 'JWST', 'Generative'],
    cover: 'diffraction',
    summary:
      '哈勃望远镜的四根副镜支架造就了十字星芒，而韦伯的 18 块六边形镀金主镜在宇宙中刻下了标志性的 60° 六芒星。只需三条轴线与像素尾端隔点衰减，就能在静态底图上立住深空真实感。',
    toc: [
      { id: 'hex-mirror', label: '六边形主镜与 60° 对称射线' },
      { id: 'stipple-tail', label: '像素尾端的隔点呼吸衰减' },
    ],
    html: `
      <p>仔细观察韦伯望远镜拍下的任何一张深空照片，即使挡住星云主体，你也能凭右上角那颗耀眼的<strong>六芒蓝白恒星</strong>一眼认出它来自 JWST。</p>

      <h2 id="hex-mirror">六边形主镜与 60° 对称射线</h2>
      <p>光线绕过六边形镜面边缘发生衍射，会产生三组互成 <code>60°</code> 夹角、共计六道尖锐的星芒射线（<code>90°</code>、<code>30°</code>、<code>150°</code>）。在我们的静态深空底图 <code>buildBase()</code> 中，只需沿着这三个方向步进绘制像素，并以 <code>pow(1 - s / armLen, 1.55)</code> 控制亮度衰减，就能精准复刻出深空长曝光的光学锐度。</p>

      <h2 id="stipple-tail">像素尾端的隔点呼吸衰减</h2>
      <p>在射线超过 <code>55%</code> 长度的尾端，我们刻意跳过奇数步（<code>s % 2 === 1</code>），让实线自然过渡成单像素虚点消失进墨黑宇宙——这是细颗粒像素画最迷人的留白技巧之一。</p>
    `,
  },
  {
    slug: 'nircam-to-miri-scroll-choreography',
    title: '从 NIRCam 到 MIRI：当阅读进度变成星云壳层的膨胀与演进',
    subtitle: '把星云本体做成轨道菜单与内页阅读计，点击深空还能向粒子标题发射一道电离激波。',
    date: '2026-10-19',
    readTime: '5 min read',
    tags: ['Interaction', 'Scroll', 'Physics'],
    cover: 'shockwave',
    summary:
      '双精灵平滑交叉淡入不只是视觉炫技：在首页它把近红外绚丽环壳折收进右上角远景；在文章页，它把你的阅读深度 0%→100% 映射为 M57 从炽热内环向深空同心尘埃弧的缓慢展开。',
    toc: [
      { id: 'dual-spectrum', label: '双精灵双波段：NIRCam ↔ MIRI' },
      { id: 'click-shockwave', label: '点击深空：双环电离激波交互' },
    ],
    html: `
      <p>试着在首页空白深空处轻轻点击一下鼠标，或者快速划过右下角的 <code>LYRA M57</code> 标题——你会看到一圈青金双色的像素激波环向外扩散，扫过文字颗粒时将字形推开并短暂染上电离青光。</p>

      <h2 id="dual-spectrum">双精灵双波段：NIRCam ↔ MIRI</h2>
      <p>韦伯望远镜用近红外相机（NIRCam）看清环壳内部细密的丝状结节，用中红外仪器（MIRI）捕捉外围十余道幽微的同心尘埃弧。我们在构建精灵时一次性把两种状态分别离屏渲染进 <code>orbFrom</code> 与 <code>orbTo</code>，随后无论是首页滚动缩移，还是长文阅读进度推进，都只通过 GPU <code>opacity</code> 曲线交叉融合，零 CPU 负担。</p>

      <h2 id="click-shockwave">点击深空：双环电离激波交互</h2>
      <p>激波状态由 <code>10</code> 槽位环形队列管理，外环走电离青（<code>#5cd6c2</code>），次波峰走金沙色（<code>#e69d5c</code>）。当你向下滚动进入文章列表时，标题粒子会顺着各自的随机种子化作星尘向上飘散，把舞台干净地交还给文字。</p>
    `,
  },
  {
    slug: 'star-chart-light-mode-and-reading-surface',
    title: '白昼古董星图与深空阅读纸：高饱和星云如何不干扰读字',
    subtitle: '彩色星云最怕把博客变成花哨壁纸。用 ReadingSurface 与双色表转换守住安静的阅读节奏。',
    date: '2026-09-08',
    readTime: '4 min read',
    tags: ['Design System', 'Typography', 'Color'],
    cover: 'reading',
    summary:
      '当主视觉自带青蓝、金橙与胭脂红三种强色相时，UI 层必须极度克制。点击右上角 CHART 可把整个深空星云重绘为 19 世纪铜版星图风格。',
    toc: [
      { id: 'color-budget', label: '彩色归星云，中性归界面' },
      { id: 'antique-chart', label: '白昼模式不是反色，是重印一张星图' },
    ],
    html: `
      <p>彩色星云放在博客背景里是一把双刃剑：一旦正文卡片、按钮、边框也跟着五颜六色，页面立刻会失去焦点。我们的原则很简单——<strong>所有浓烈的光谱只属于星云本身，界面控件只保留中性灰白与极克制的电离青信号</strong>。</p>

      <h2 id="color-budget">彩色归星云，中性归界面</h2>
      <p>正文内容安放在 <code>84%</code> 不透明度的 <code>ReadingSurface</code> 之上，背景的星云与六芒星只透过 <code>3px</code> 柔焦边缘在四周呼吸。正文测宽锁定 <code>44rem</code>，采用 <code>Newsreader</code> 搭配宋体/思源宋体，让长文拥有纸质书的沉静。</p>

      <h2 id="antique-chart">白昼模式不是反色，是重印一张星图</h2>
      <p>点击右上角切换 <strong>CHART</strong> 模式时，引擎会用一套专为米白羊皮纸（<code>#f3f1e9</code>）调校的<strong>古董铜版星图色表</strong>重新渲染 M57：内腔化作普鲁士蓝，主壳转为深靛墨与焦赭金，外缘滚着暗朱红，仿佛翻开一本十九世纪的天文观测手札。</p>
    `,
  },
]

export const OBSERVATORY_NOTES = [
  {
    code: 'M57 · 01',
    title: 'O-III Turquoise Cavity',
    desc: '中心白矮星紫外辐射电离出的双电离氧内腔，经 4×4 Bayer 抖动呈现钴蓝到翠青的颗粒过渡。',
    variant: 'm57',
    aspect: 1.16,
  },
  {
    code: 'M57 · 02',
    title: 'Hexagonal Diffraction',
    desc: '三组 60° 夹角像素射线加尾端隔点衰减，复刻 JWST 18 块六边形主镜的深空星芒。',
    variant: 'diffraction',
    aspect: 0.9,
  },
  {
    code: 'M57 · 03',
    title: 'Indexed Emission Bands',
    desc: '全站星云色彩收束为 12 个物理发射波段离散色阶，杜绝低清发糊，保持 2px 像素画锐利感。',
    variant: 'spectrum',
    aspect: 1.24,
  },
  {
    code: 'M57 · 04',
    title: 'Ionized Shockwave Rings',
    desc: '点击任意深空坐标发射青金双环激波，扫过标题粒子时激起波峰位移与电离青高光。',
    variant: 'shockwave',
    aspect: 1.0,
  },
  {
    code: 'M57 · 05',
    title: 'Deep Field × Serif',
    desc: 'Silkscreen 10px 观测仪表 × 44rem 衬线阅读纸，在宇宙星海与长文专注之间建立边界。',
    variant: 'reading',
    aspect: 0.94,
  },
  {
    code: 'M57 · 06',
    title: 'RA 18h 53m Star Chart',
    desc: '亮色模式重绘为古董羊皮纸铜版星图，普鲁士蓝内腔配焦赭金环，日间阅读同样舒适。',
    variant: 'starchart',
    aspect: 1.15,
  },
]

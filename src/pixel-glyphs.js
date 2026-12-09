// ============================================================================
// Pixel Eclipse Glyphs (11x11 crispEdges SVG) + Editorial Generative Covers
// ============================================================================

/**
 * Renders an 11x11 pixel-art Solar Eclipse phase glyph.
 * phase = 0.0 → open sun; 0.5 → full totality ring; 1.0 → emerging crescent.
 */
export function eclipseGlyphSVG(phase = 0.5, extraClass = '') {
  const size = 11
  const center = size / 2
  const shift = (phase - 0.5) * 1.45 // horizontal occultation offset
  const rects = []

  for (let row = 0; row < size; row++) {
    const v = (row + 0.5 - center) / (size / 2)
    for (let col = 0; col < size; col++) {
      const u = (col + 0.5 - center) / (size / 2)
      const r2 = u * u + v * v
      if (r2 > 1.02) continue
      const occR2 = (u - shift) * (u - shift) + v * v
      const isCoronaRim = r2 >= 0.62
      const lit = occR2 >= 0.58 || isCoronaRim
      rects.push(
        `<rect x="${col}" y="${row}" width="1" height="1" opacity="${lit ? '1' : '0.18'}"/>`
      )
    }
  }

  return `<svg class="pixel-glyph ${extraClass}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">${rects.join('')}</svg>`
}

/**
 * Generates bespoke editorial astronomical/topographic SVG cover artwork
 * using the active theme's CSS custom properties (no external image breakage).
 */
export function coverArtworkSVG(variant = 'eclipse', compact = false) {
  const h = compact ? 220 : 250
  const w = 400

  const arts = {
    eclipse: `
      <defs>
        <radialGradient id="eg-${variant}" cx="38%" cy="44%" r="54%">
          <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.42"/>
          <stop offset="55%" stop-color="var(--accent)" stop-opacity="0.1"/>
          <stop offset="100%" stop-color="var(--bg-page)" stop-opacity="0"/>
        </radialGradient>
        <pattern id="grid-${variant}" width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="0.7" fill="var(--text-muted)" opacity="0.28"/>
        </pattern>
      </defs>
      <rect width="${w}" height="${h}" fill="var(--bg-code)"/>
      <rect width="${w}" height="${h}" fill="url(#grid-${variant})"/>
      <rect width="${w}" height="${h}" fill="url(#eg-${variant})"/>
      <line x1="0" y1="${h * 0.78}" x2="${w}" y2="${h * 0.42}" stroke="var(--accent)" stroke-width="1" stroke-dasharray="3 4" opacity="0.65"/>
      <circle cx="152" cy="${h * 0.44}" r="62" fill="none" stroke="var(--accent)" stroke-width="1.2" opacity="0.8"/>
      <circle cx="152" cy="${h * 0.44}" r="88" fill="none" stroke="var(--text-muted)" stroke-width="0.75" stroke-dasharray="2 5" opacity="0.5"/>
      <circle cx="144" cy="${h * 0.42}" r="56" fill="var(--bg-page)" stroke="var(--accent-strong)" stroke-width="1.2"/>
      <circle cx="195" cy="${h * 0.61}" r="3.5" fill="var(--accent-strong)"/>
      <text x="24" y="${h - 18}" font-family="var(--font-pixel)" font-size="9" letter-spacing="2.2" fill="var(--text-muted)">FIG.01 / CORONA BUCKETS</text>
    `,
    dunes: `
      <defs>
        <pattern id="grid-${variant}" width="10" height="10" patternUnits="userSpaceOnUse">
          <path d="M 10 0 L 0 0 0 10" fill="none" stroke="var(--text-muted)" stroke-width="0.4" opacity="0.18"/>
        </pattern>
      </defs>
      <rect width="${w}" height="${h}" fill="var(--bg-code)"/>
      <rect width="${w}" height="${h}" fill="url(#grid-${variant})"/>
      <path d="M0 ${h * 0.74} Q110 ${h * 0.56} 220 ${h * 0.66} T400 ${h * 0.46} L400 ${h} L0 ${h} Z" fill="var(--accent)" opacity="0.12"/>
      <path d="M0 ${h * 0.74} Q110 ${h * 0.56} 220 ${h * 0.66} T400 ${h * 0.46}" fill="none" stroke="var(--accent)" stroke-width="1.4"/>
      <path d="M0 ${h * 0.85} Q120 ${h * 0.7} 245 ${h * 0.78} T400 ${h * 0.62}" fill="none" stroke="var(--text-secondary)" stroke-width="0.85" stroke-dasharray="4 4"/>
      <ellipse cx="242" cy="${h * 0.67}" rx="68" ry="22" fill="none" stroke="var(--accent-strong)" stroke-width="1" stroke-dasharray="2 4" opacity="0.8"/>
      <ellipse cx="242" cy="${h * 0.67}" rx="38" ry="12" fill="none" stroke="var(--accent-strong)" stroke-width="1" opacity="0.9"/>
      <text x="24" y="${h - 18}" font-family="var(--font-pixel)" font-size="9" letter-spacing="2.2" fill="var(--text-muted)">FIG.02 / BAYER DRIFT</text>
    `,
    typography: `
      <rect width="${w}" height="${h}" fill="var(--bg-code)"/>
      <line x1="36" y1="24" x2="36" y2="${h - 24}" stroke="var(--accent)" stroke-width="0.9" stroke-dasharray="2 4" opacity="0.6"/>
      <line x1="${w - 36}" y1="24" x2="${w - 36}" y2="${h - 24}" stroke="var(--text-muted)" stroke-width="0.7" stroke-dasharray="2 4" opacity="0.45"/>
      <line x1="20" y1="${h * 0.55}" x2="${w - 20}" y2="${h * 0.55}" stroke="var(--accent)" stroke-width="0.7" opacity="0.4"/>
      <text x="58" y="${h * 0.54}" font-family="var(--font-serif)" font-size="76" fill="var(--text-heading)" opacity="0.9">Aa 墨</text>
      <text x="60" y="${h * 0.74}" font-family="var(--font-pixel)" font-size="10" letter-spacing="3" fill="var(--accent)">SILKSCREEN × SERIF</text>
      <text x="24" y="${h - 18}" font-family="var(--font-pixel)" font-size="9" letter-spacing="2.2" fill="var(--text-muted)">FIG.03 / READING SURFACE</text>
    `,
    orbit: `
      <rect width="${w}" height="${h}" fill="var(--bg-code)"/>
      <circle cx="118" cy="${h * 0.5}" r="36" fill="var(--bg-page)" stroke="var(--accent)" stroke-width="1.4"/>
      <circle cx="118" cy="${h * 0.5}" r="76" fill="none" stroke="var(--text-muted)" stroke-width="0.85" stroke-dasharray="2 4"/>
      <circle cx="118" cy="${h * 0.5}" r="112" fill="none" stroke="var(--text-muted)" stroke-width="0.65" stroke-dasharray="1 5" opacity="0.6"/>
      <circle cx="192" cy="${h * 0.34}" r="3.5" fill="var(--accent-strong)"/>
      <circle cx="194" cy="${h * 0.5}" r="3.5" fill="var(--text-heading)"/>
      <circle cx="186" cy="${h * 0.67}" r="3.5" fill="var(--text-muted)"/>
      <line x1="196" y1="${h * 0.34}" x2="295" y2="${h * 0.34}" stroke="var(--accent)" stroke-width="0.8" stroke-dasharray="2 3"/>
      <line x1="198" y1="${h * 0.5}" x2="278" y2="${h * 0.5}" stroke="var(--text-secondary)" stroke-width="0.8" stroke-dasharray="2 3"/>
      <line x1="190" y1="${h * 0.67}" x2="262" y2="${h * 0.67}" stroke="var(--text-muted)" stroke-width="0.8" stroke-dasharray="2 3"/>
      <text x="24" y="${h - 18}" font-family="var(--font-pixel)" font-size="9" letter-spacing="2.2" fill="var(--text-muted)">FIG.04 / ORBITAL CHROME</text>
    `,
    astrolabe: `
      <rect width="${w}" height="${h}" fill="var(--bg-code)"/>
      <g transform="translate(200, ${h * 0.48})">
        <circle r="76" fill="none" stroke="var(--accent)" stroke-width="1"/>
        <circle r="54" fill="none" stroke="var(--text-muted)" stroke-width="0.8" stroke-dasharray="3 4"/>
        <circle r="24" fill="var(--bg-page)" stroke="var(--accent-strong)" stroke-width="1.2"/>
        <line x1="-98" y1="0" x2="98" y2="0" stroke="var(--text-muted)" stroke-width="0.6" opacity="0.5"/>
        <line x1="0" y1="-90" x2="0" y2="90" stroke="var(--text-muted)" stroke-width="0.6" opacity="0.5"/>
        <line x1="-68" y1="48" x2="72" y2="-50" stroke="var(--accent)" stroke-width="1" stroke-dasharray="2 3"/>
      </g>
    `,
    horizon: `
      <rect width="${w}" height="${h}" fill="var(--bg-code)"/>
      <line x1="0" y1="${h * 0.62}" x2="${w}" y2="${h * 0.62}" stroke="var(--accent)" stroke-width="1.2"/>
      <line x1="0" y1="${h * 0.69}" x2="${w}" y2="${h * 0.69}" stroke="var(--text-muted)" stroke-width="0.7" stroke-dasharray="14 8" opacity="0.7"/>
      <line x1="0" y1="${h * 0.77}" x2="${w}" y2="${h * 0.77}" stroke="var(--text-muted)" stroke-width="0.6" stroke-dasharray="8 12" opacity="0.5"/>
      <line x1="0" y1="${h * 0.86}" x2="${w}" y2="${h * 0.86}" stroke="var(--text-muted)" stroke-width="0.5" stroke-dasharray="4 14" opacity="0.35"/>
      <circle cx="200" cy="${h * 0.42}" r="30" fill="var(--bg-page)" stroke="var(--accent-strong)" stroke-width="1.4"/>
    `,
  }

  return `<svg class="post-cover-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${arts[variant] || arts.eclipse}</svg>`
}

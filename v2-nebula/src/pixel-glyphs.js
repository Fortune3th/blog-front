// ============================================================================
// Pixel Nebula Ring & 6-Point JWST Star Glyphs + Deep-Field Editorial Covers
// ============================================================================

/**
 * Renders an 11x11 crisp pixel-art Ring Nebula glyph whose shell thickness &
 * central white dwarf respond to `phase` (0..1).
 */
export function nebulaGlyphSVG(phase = 0.5, extraClass = '') {
  const size = 11
  const c = size / 2
  const innerR = 0.36 + 0.16 * phase
  const outerR = 0.96
  const rects = []

  for (let row = 0; row < size; row++) {
    const v = (row + 0.5 - c) / (size / 2)
    for (let col = 0; col < size; col++) {
      const u = (col + 0.5 - c) / (size / 2)
      // Tilted oval ring matching M57
      const r = Math.hypot(u, v / 0.82)
      if (r < 0.22) {
        // Central white dwarf pinpoint
        rects.push(`<rect x="${col}" y="${row}" width="1" height="1" opacity="0.95"/>`)
      } else if (r >= innerR && r <= outerR) {
        const edge = r > 0.78 ? 0.55 : 1
        rects.push(`<rect x="${col}" y="${row}" width="1" height="1" opacity="${edge}"/>`)
      }
    }
  }

  return `<svg class="pixel-glyph ${extraClass}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">${rects.join('')}</svg>`
}

/**
 * Bespoke M57 / JWST spectral editorial SVG covers for essays & observatory tiles.
 */
export function coverArtworkSVG(variant = 'm57', compact = false) {
  const h = compact ? 220 : 250
  const w = 400

  const arts = {
    m57: `
      <defs>
        <radialGradient id="nb-${variant}" cx="48%" cy="50%" r="48%">
          <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.45"/>
          <stop offset="46%" stop-color="var(--warm)" stop-opacity="0.34"/>
          <stop offset="68%" stop-color="var(--emphasis)" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="var(--bg-page)" stop-opacity="0"/>
        </radialGradient>
        <pattern id="px-${variant}" width="6" height="6" patternUnits="userSpaceOnUse">
          <rect x="0" y="0" width="2" height="2" fill="var(--text-muted)" opacity="0.16"/>
        </pattern>
      </defs>
      <rect width="${w}" height="${h}" fill="var(--bg-code)"/>
      <rect width="${w}" height="${h}" fill="url(#px-${variant})"/>
      <rect width="${w}" height="${h}" fill="url(#nb-${variant})"/>
      <g transform="translate(196, ${h * 0.49}) rotate(-15)">
        <ellipse rx="92" ry="70" fill="none" stroke="var(--emphasis)" stroke-width="2" stroke-dasharray="3 3" opacity="0.85"/>
        <ellipse rx="76" ry="57" fill="none" stroke="var(--warm)" stroke-width="5" stroke-dasharray="4 2" opacity="0.85"/>
        <ellipse rx="56" ry="42" fill="none" stroke="var(--accent)" stroke-width="2" stroke-dasharray="2 3" opacity="0.9"/>
        <rect x="-2" y="-2" width="4" height="4" fill="var(--text-heading)"/>
      </g>
      <g transform="translate(332, 48)" stroke="var(--accent-strong)" stroke-width="1">
        <line x1="0" y1="-18" x2="0" y2="18"/>
        <line x1="-15" y1="-9" x2="15" y2="9"/>
        <line x1="-15" y1="9" x2="15" y2="-9"/>
      </g>
      <text x="22" y="${h - 18}" font-family="var(--font-pixel)" font-size="9" letter-spacing="2.2" fill="var(--text-muted)">M57 / 2PX BAYER SHELL</text>
    `,
    diffraction: `
      <rect width="${w}" height="${h}" fill="var(--bg-code)"/>
      <g transform="translate(200, ${h * 0.48})">
        <circle r="72" fill="none" stroke="var(--text-muted)" stroke-width="0.7" stroke-dasharray="2 4" opacity="0.5"/>
        <polygon points="0,-54 47,-27 47,27 0,54 -47,27 -47,-27" fill="none" stroke="var(--accent)" stroke-width="1.2" opacity="0.7"/>
        <line x1="0" y1="-96" x2="0" y2="96" stroke="var(--accent-strong)" stroke-width="1.2"/>
        <line x1="-84" y1="-48" x2="84" y2="48" stroke="var(--accent-strong)" stroke-width="1.2"/>
        <line x1="-84" y1="48" x2="84" y2="-48" stroke="var(--accent-strong)" stroke-width="1.2"/>
        <rect x="-4" y="-4" width="8" height="8" fill="var(--text-heading)"/>
      </g>
      <text x="22" y="${h - 18}" font-family="var(--font-pixel)" font-size="9" letter-spacing="2.2" fill="var(--text-muted)">JWST / 6-POINT SPIKE</text>
    `,
    spectrum: `
      <rect width="${w}" height="${h}" fill="var(--bg-code)"/>
      <rect x="28" y="${h * 0.28}" width="44" height="${h * 0.38}" fill="#144a9c"/>
      <rect x="78" y="${h * 0.28}" width="44" height="${h * 0.38}" fill="#228ab2"/>
      <rect x="128" y="${h * 0.28}" width="44" height="${h * 0.38}" fill="#4eceb4"/>
      <rect x="178" y="${h * 0.28}" width="44" height="${h * 0.38}" fill="#e8a64c"/>
      <rect x="228" y="${h * 0.28}" width="44" height="${h * 0.38}" fill="#fcf8f2"/>
      <rect x="278" y="${h * 0.28}" width="44" height="${h * 0.38}" fill="#e8584e"/>
      <rect x="328" y="${h * 0.28}" width="44" height="${h * 0.38}" fill="#521c26"/>
      <text x="28" y="${h * 0.78}" font-family="var(--font-pixel)" font-size="9" letter-spacing="2" fill="var(--text-secondary)">O-III  ·  HE-II  ·  H-ALPHA  ·  N-II</text>
      <text x="22" y="${h - 18}" font-family="var(--font-pixel)" font-size="9" letter-spacing="2.2" fill="var(--text-muted)">INDEXED EMISSION BANDS</text>
    `,
    reading: `
      <rect width="${w}" height="${h}" fill="var(--bg-code)"/>
      <line x1="36" y1="24" x2="36" y2="${h - 24}" stroke="var(--accent)" stroke-width="0.9" stroke-dasharray="2 4" opacity="0.6"/>
      <line x1="${w - 36}" y1="24" x2="${w - 36}" y2="${h - 24}" stroke="var(--warm)" stroke-width="0.7" stroke-dasharray="2 4" opacity="0.45"/>
      <text x="58" y="${h * 0.54}" font-family="var(--font-serif)" font-size="74" fill="var(--text-heading)" opacity="0.9">Aa 星</text>
      <text x="60" y="${h * 0.74}" font-family="var(--font-pixel)" font-size="10" letter-spacing="2.6" fill="var(--accent)">DEEP FIELD × SERIF</text>
      <text x="22" y="${h - 18}" font-family="var(--font-pixel)" font-size="9" letter-spacing="2.2" fill="var(--text-muted)">READING SURFACE / LYRA</text>
    `,
    shockwave: `
      <rect width="${w}" height="${h}" fill="var(--bg-code)"/>
      <circle cx="200" cy="${h * 0.48}" r="22" fill="none" stroke="var(--accent-strong)" stroke-width="2" stroke-dasharray="2 2"/>
      <circle cx="200" cy="${h * 0.48}" r="48" fill="none" stroke="var(--warm)" stroke-width="1.5" stroke-dasharray="3 4"/>
      <circle cx="200" cy="${h * 0.48}" r="76" fill="none" stroke="var(--emphasis)" stroke-width="1" stroke-dasharray="2 6" opacity="0.75"/>
      <rect x="198" y="${h * 0.48 - 2}" width="4" height="4" fill="var(--text-heading)"/>
    `,
    starchart: `
      <rect width="${w}" height="${h}" fill="var(--bg-code)"/>
      <line x1="0" y1="${h * 0.5}" x2="${w}" y2="${h * 0.5}" stroke="var(--text-muted)" stroke-width="0.6" stroke-dasharray="3 5" opacity="0.5"/>
      <line x1="${w * 0.5}" y1="0" x2="${w * 0.5}" y2="${h}" stroke="var(--text-muted)" stroke-width="0.6" stroke-dasharray="3 5" opacity="0.5"/>
      <circle cx="${w * 0.5}" cy="${h * 0.5}" r="66" fill="none" stroke="var(--accent)" stroke-width="1.2"/>
      <circle cx="${w * 0.5}" cy="${h * 0.5}" r="42" fill="none" stroke="var(--warm)" stroke-width="1" stroke-dasharray="2 3"/>
      <text x="22" y="34" font-family="var(--font-pixel)" font-size="9" letter-spacing="2" fill="var(--accent)">RA 18h 53m · DEC +33°01′</text>
    `,
  }

  return `<svg class="post-cover-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${arts[variant] || arts.m57}</svg>`
}

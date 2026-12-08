// SPDX-License-Identifier: GPL-3.0-or-later
// Draw pixel art from a character grid: each row is a string, each character a palette key,
// '.' is transparent. Overlays patch the base grid per variant: [row, col, chars], where a space
// leaves the base pixel. `extra` is raw SVG drawn on top (in grid units, for half-pixel detail).
export function pixelSVG(rows, palette, { overlay = [], extra = '', label = '', className = '' } = {}) {
  const width = Math.max(...rows.map((r) => r.length));
  const g = rows.map((r) => r.padEnd(width, '.').split(''));
  for (const [r, c, s] of overlay) [...s].forEach((ch, i) => { if (ch !== ' ' && g[r] && c + i < width) g[r][c + i] = ch; });
  let rects = '';
  g.forEach((row, y) => row.forEach((ch, x) => {
    if (palette[ch]) rects += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${palette[ch]}"/>`;
  }));
  const a11y = label ? `role="img" aria-label="${label.replace(/"/g, '&quot;')}"` : 'aria-hidden="true"';
  return `<svg class="sprite ${className}" viewBox="0 0 ${width} ${rows.length}" ${a11y} shape-rendering="crispEdges"><g class="mascot">${rects}</g>${extra}</svg>`;
}

// SPDX-License-Identifier: GPL-3.0-or-later
// Example mascot: a deliberately plain pixel blob, here only to show how the hook works.
// Draw your own — your homepage should not look like everyone else's.
import { pixelSVG } from './pixel.js?v=__V__';

const PALETTE = { O: '#2b2118', B: '#9cc9d6', W: '#fffdf7', E: '#2b2118', R: '#e07a5f', F: '#8a5a3b' };
const BASE = [
  '...OOOO...',
  '..OBBBBO..',
  '.OBBBBBBO.',
  '.OBWEBWEO.',
  'OBBBBBBBBO',
  'OBBBBBBBBO',
  '.OBBBBBBO.',
  '..OOOOOO..',
];
// One overlay per variant: [row, col, chars]; a space keeps the base pixel.
const OVERLAYS = {
  home: [],
  work: [[3, 2, 'OWO OWO']],             // glasses
  travel: [[0, 2, 'RRRRRR']],            // a cap
  food: [[6, 7, 'F'], [7, 8, 'F']],      // a crumb
};

export function guideSVG(variant, { label = '' } = {}) {
  return pixelSVG(BASE, PALETTE, { overlay: OVERLAYS[variant] || [], label });
}

// SPDX-License-Identifier: GPL-3.0-or-later
// Light layout for plain-text posts: blank lines split paragraphs, and a few line shapes common in
// social posts become structure. Pure (no DOM) so scripts/check.mjs can test it.
//   ----            -> { type: 'hr' }
//   P2-4, p8-10     -> { type: 'ref', text, n }   (points at photo n, 1-based)
//   1. Name         -> { type: 'h', text }        (first line of a paragraph, short; also a short
//                                                 one-line paragraph right before a photo ref)
//   • item / - item -> { type: 'ul', items: [line] }
//   other lines     -> { type: 'p', lines: [line] }
// A line is { key, text }: "地址：..." or "Note: ..." puts the label in key.
const RULE = /^[-—–=_~*·]{2,}$/;
const REF = /^[Pp]\s?(\d+)(\s*[-–~,，、]\s*[Pp]?\s?\d+)*$/;
const HEAD = /^\d{1,2}[.、)）]\s*\S/;
const BULLET = /^[•·●▪◦*-]\s*/;
const KEY = /^([^：:\s/]{1,8}|[^：:/,，.。]{1,20})[：:]\s*(?!\/\/)(\S.*)$/;

const line = (s) => {
  const m = s.match(KEY);
  return m && !/^\d+$/.test(m[1]) ? { key: m[1], text: m[2] } : { key: null, text: s };
};

export function postBlocks(text = '') {
  const blocks = [];
  for (const para of text.split(/\n\s*\n/)) {
    let first = true;
    for (const raw of para.split('\n')) {
      const s = raw.trim();
      if (!s) continue;
      const last = blocks[blocks.length - 1];
      if (RULE.test(s)) blocks.push({ type: 'hr' });
      else if (REF.test(s)) {
        if (last?.type === 'p' && last.lines.length === 1 && !last.lines[0].key && last.lines[0].text.length <= 60) blocks[blocks.length - 1] = { type: 'h', text: last.lines[0].text };
        blocks.push({ type: 'ref', text: s, n: Number(s.match(REF)[1]) });
      }
      else if (first && HEAD.test(s) && s.length <= 60) blocks.push({ type: 'h', text: s });
      else if (BULLET.test(s) && s.replace(BULLET, '')) {
        const item = line(s.replace(BULLET, ''));
        if (last?.type === 'ul' && !first) last.items.push(item); else blocks.push({ type: 'ul', items: [item] });
      } else if (last?.type === 'p' && !first) last.lines.push(line(s));
      else blocks.push({ type: 'p', lines: [line(s)] });
      first = false;
    }
  }
  return blocks;
}

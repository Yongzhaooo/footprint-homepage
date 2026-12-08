// SPDX-License-Identifier: GPL-3.0-or-later
// Per-source rules for build-posts.mjs: the post URL, text cleanup and original language.
export function cleanXhs(text = '') {
  return text
    .replace(/#[^#\n]*?\[话题\]#/g, '') // inline topic tags
    .replace(/\[[^\]\n]{1,8}R\]/g, '') // sticker codes like [笑哭R]
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export const SOURCES = {
  xiaohongshu: { url: (id) => `https://www.xiaohongshu.com/explore/${id}`, clean: cleanXhs, lang: 'zh-CN' },
};

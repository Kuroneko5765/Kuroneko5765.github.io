'use strict';

const fs = require('fs');
const path = require('path');
const { escapeHTML } = require('hexo-util');

// Keep vendor files tied to the installed hexo-tag-aplayer dependency.
hexo.extend.generator.register('music-assets', function () {
  if (this.config.music?.enable === false) return [];
  const dir = path.dirname(require.resolve('aplayer'));
  return ['APlayer.min.js', 'APlayer.min.css'].map(name => ({
    path: `assets/music/${name}`,
    data: () => fs.createReadStream(path.join(dir, name))
  }));
});

hexo.extend.tag.register('music', function ([input, type = 'song', title = '文章音乐']) {
  if (hexo.config.music?.enable === false) return '';
  const id = String(input || '').match(/^\d+$/)?.[0]
    || String(input || '').match(/[?&]id=(\d+)/)?.[1];
  if (!id || !['song', 'playlist', 'album'].includes(type)) {
    throw new Error('music 标签格式：{% music "网易云ID或链接" "song/playlist/album" "标题" %}');
  }
  return `<section class="music-card music-card--article" aria-label="${escapeHTML(title)}">`
    + `<div class="music-card__heading"><span class="music-card__label">网易云音乐</span>`
    + `<strong>${escapeHTML(title)}</strong></div>`
    + `<div class="music-player" data-music-id="${id}" data-music-type="${type}"></div>`
    + '</section>';
});

// Load once in <head>, before any inline {% aplayer %} scripts in articles.
hexo.extend.filter.register('after_render:html', function (html) {
  if (hexo.config.music?.enable === false || !html.includes('</head>')) return html;
  const url = file => hexo.extend.helper.get('url_for').call(hexo, file);
  const config = JSON.stringify(hexo.config.music || {}).replace(/</g, '\\u003c');
  const assets = `<link rel="stylesheet" href="${url('/assets/music/APlayer.min.css')}">`
    + `<link rel="stylesheet" href="${url('/css/music.css')}">`
    + `<script id="music-config" type="application/json">${config}</script>`
    + `<script src="${url('/assets/music/APlayer.min.js')}"></script>`
    + `<script src="${url('/js/music.js')}"></script>`;
  return html.replace('</head>', `${assets}</head>`);
});

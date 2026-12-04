/* global APlayer */
(() => {
  'use strict';
  if (window.blogMusic) return;
  const config = JSON.parse(document.getElementById('music-config')?.textContent || '{}');
  const players = new Map();
  const requests = new Map();
  let globalPlayer;
  let dock;
  let resumeGlobal = false;
  let restoreTimer;
  let navigating = false;
  const playing = player => player.audio && !player.audio.paused && !player.audio.ended;
  const activeArticle = () => [...players].some(([player, record]) => !record.global && playing(player));
  const status = text => {
    const node = dock?.querySelector('.music-card__status');
    if (node) node.textContent = text;
  };
  const playSafely = player => {
    try { player?.play()?.catch?.(() => status('点击播放，开始听歌')); }
    catch (_) { status('点击播放，开始听歌'); }
  };
  const restore = () => {
    clearTimeout(restoreTimer);
    // APlayer may pause briefly while switching tracks; let that settle first.
    restoreTimer = setTimeout(() => {
      if (!navigating && !activeArticle() && resumeGlobal && globalPlayer) {
        resumeGlobal = false;
        playSafely(globalPlayer);
      }
    }, 200);
  };

  function register(player, container) {
    const record = { container, global: !!container.closest('#global-music-card') };
    players.set(player, record);
    if (record.global) globalPlayer = player;
    const originalPlay = player.play.bind(player);
    player.play = () => {
      if (record.global && activeArticle()) {
        status('文章音乐优先播放');
        return;
      }
      return originalPlay();
    };
    player.on('play', () => {
      clearTimeout(restoreTimer);
      record.feedback?.remove();
      if (record.global && activeArticle()) {
        player.pause();
        status('文章音乐优先播放');
        return;
      }
      if (!record.global && globalPlayer && playing(globalPlayer)) resumeGlobal = true;
      for (const [other] of players) if (other !== player && playing(other)) other.pause();
      status(record.global ? '正在播放' : '文章音乐优先播放');
    });
    player.on('pause', () => {
      if (record.global && !activeArticle()) status('已暂停');
      if (!record.global) restore();
    });
    player.on('ended', restore);
    player.on('listswitch', () => {
      record.feedback?.remove();
      player.notice('', 1);
    });
    player.on('error', () => {
      // APlayer 1.10.1 queues a skip on every media error. Its listswitch
      // event cancels that timer without assigning the failing URL again.
      player.events.trigger('listswitch', { index: player.list.index });
      player.pause();
      const text = '音频加载失败，请重试、切换歌曲或前往网易云收听。';
      player.notice(text, 0);
      const feedback = document.createElement('div');
      record.feedback = feedback;
      feedback.className = 'music-card__feedback';
      container.after(feedback);
      message(feedback, text, () => {
        feedback.remove();
        player.audio.load();
        playSafely(player);
      });
      if (record.global) status('音频加载失败');
      else restore();
    });
    player.on('destroy', () => {
      record.feedback?.remove();
      players.delete(player);
      if (globalPlayer === player) globalPlayer = undefined;
      else restore();
    });
  }

  // Also covers existing {% aplayer %}, {% aplayerlist %} and {% meting %} cards.
  // Disable APlayer's symmetric mutex: a global play attempt must not stop an article.
  const OriginalAPlayer = window.APlayer;
  if (OriginalAPlayer) {
    window.APlayer = new Proxy(OriginalAPlayer, {
      construct(Target, [options = {}], newTarget) {
        const autoplay = options.autoplay;
        const container = options.container || options.element;
        const player = Reflect.construct(Target, [{ ...options, autoplay: false, mutex: false }], newTarget);
        if (container) register(player, container);
        if (autoplay) queueMicrotask(() => playSafely(player));
        return player;
      }
    });
  }

  function sourceId(input) {
    const value = String(input || '');
    return value.match(/^\d+$/)?.[0] || value.match(/[?&]id=(\d+)/)?.[1] || '';
  }

  function sourceLink(id, type) {
    return `https://music.163.com/#/${type === 'song' ? 'song' : type === 'album' ? 'album' : 'playlist'}?id=${encodeURIComponent(id)}`;
  }

  function escapeText(text) {
    return String(text || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }

  function mediaUrl(value) {
    if (!value) return '';
    try {
      const url = new URL(value, location.href);
      return /^https?:$/.test(url.protocol) ? url.href.replace(/["'<>\\]/g, c => encodeURIComponent(c)) : '';
    } catch (_) { return ''; }
  }

  function message(container, text, retry) {
    container.replaceChildren();
    const label = document.createElement('div');
    label.className = 'music-card__message';
    label.setAttribute('role', 'status');
    label.textContent = text;
    if (retry) {
      const button = document.createElement('button');
      button.className = 'music-card__retry';
      button.type = 'button';
      button.textContent = '重试';
      button.addEventListener('click', retry);
      label.append(button);
    }
    container.append(label);
  }

  async function load(container, settings = {}) {
    if (container.dataset.musicLoading || container.dataset.musicReady) return;
    const id = sourceId(settings.id || container.dataset.musicId || container.dataset.id);
    if (!id) { message(container, '暂未添加音乐'); return; }
    const type = settings.type || container.dataset.musicType || container.dataset.type || 'song';
    const server = container.dataset.server || 'netease';
    const template = config.api || 'https://api.injahow.cn/meting/?server=:server&type=:type&id=:id&r=:r';
    const api = template.replace(/:(server|type|id|r)\b/g, (_, key) => encodeURIComponent({ server, type, id, r: Math.random() }[key]));
    container.dataset.musicLoading = 'true';
    message(container, '正在加载音乐…');
    const controller = new AbortController();
    requests.set(container, controller);
    const timeout = setTimeout(() => controller.abort(), Number(config.timeout) || 12000);
    try {
      const response = await fetch(api, { signal: controller.signal, credentials: 'omit' });
      if (!response.ok) throw new Error(`Music API: HTTP ${response.status}`);
      const result = await response.json();
      const audio = (Array.isArray(result) ? result : []).filter(track => mediaUrl(track.url)).map(track => ({
        name: escapeText(track.name || track.title || '未命名歌曲'),
        artist: escapeText(track.artist || track.author || '未知歌手'),
        url: mediaUrl(track.url), cover: mediaUrl(track.pic || track.cover), lrc: mediaUrl(track.lrc)
      }));
      if (!audio.length) throw new Error('Music API returned no playable tracks');
      if (!container.isConnected) return;
      container.replaceChildren();
      if (!window.APlayer) throw new Error('APlayer is unavailable');
      const player = new window.APlayer({
        container, audio,
        autoplay: settings.autoplay === true || container.dataset.autoplay === 'true',
        fixed: false, mini: false,
        theme: container.dataset.theme || '#49b1f5',
        preload: 'none',
        volume: Number(settings.volume ?? container.dataset.volume ?? .5),
        loop: settings.loop || container.dataset.loop || 'all',
        order: settings.order || container.dataset.order || 'list',
        listFolded: settings.list_folded ?? container.dataset.listfolded !== 'false',
        listMaxHeight: settings.list_max_height || container.dataset.listmaxheight || '240px',
        lrcType: audio.some(track => track.lrc) ? 3 : 0,
        storageName: container.closest('#global-music-card') ? 'blog-global-music' : 'blog-article-music'
      });
      container.dataset.musicReady = 'true';
      if (player === globalPlayer) status('点击播放，开始听歌');
    } catch (error) {
      if (!container.isConnected) return;
      console.warn('[音乐卡片]', error.message);
      message(container, '音乐暂时无法加载，请稍后重试或前往网易云收听。', () => load(container, settings));
      if (container.closest('#global-music-card')) status('加载失败');
    } finally {
      clearTimeout(timeout);
      requests.delete(container);
      delete container.dataset.musicLoading;
    }
  }

  function createDock() {
    if (config.global?.enable === false) return;
    const settings = config.global || {};
    dock = document.createElement('div');
    dock.id = 'music-dock';
    dock.innerHTML = '<section class="music-card" id="global-music-card" aria-label="全局音乐播放器">'
      + '<div class="music-card__heading"><span class="music-card__label">网易云音乐</span><strong></strong>'
      + '<span class="music-card__status" role="status" aria-live="polite"></span></div><div class="music-player"></div></section>';
    dock.querySelector('strong').textContent = settings.title || '随身听';
    const id = sourceId(settings.id);
    if (id) {
      const link = document.createElement('a');
      link.className = 'music-card__link';
      link.href = sourceLink(id, settings.type);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = '网易云收听';
      dock.querySelector('.music-card__heading').append(link);
    }
    mountDock();
    load(dock.querySelector('.music-player'), settings);
  }

  function mountDock() {
    if (!dock) return;
    const header = document.getElementById('page-header');
    const body = document.getElementById('body-wrap');
    if (header) header.after(dock);
    else if (body) body.prepend(dock);
    dock.hidden = !body;
  }

  function loadArticlePlayers() {
    // Home page excerpts must not create duplicate article players.
    document.querySelectorAll('#article-container .music-player, #article-container .aplayer[data-id]').forEach(node => {
      load(node);
    });
  }

  function beforeNavigate() {
    navigating = true;
    clearTimeout(restoreTimer);
    // Butterfly replaces #body-wrap during PJAX. Move the same player out first.
    if (dock) { dock.hidden = true; document.body.append(dock); }
    for (const [container, controller] of requests) {
      if (!container.closest('#global-music-card')) controller.abort();
    }
    for (const [player, record] of [...players]) if (!record.global) player.destroy();
    if (window.aplayers) window.aplayers = [];
  }

  function afterNavigate() {
    navigating = false;
    mountDock();
    loadArticlePlayers();
    restore();
  }

  document.addEventListener('DOMContentLoaded', () => {
    createDock();
    loadArticlePlayers();
  });
  document.addEventListener('pjax:send', beforeNavigate);
  document.addEventListener('pjax:complete', afterNavigate);
  document.addEventListener('pjax:error', afterNavigate);
  window.blogMusic = { players };
})();

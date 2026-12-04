const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');

const controller = fs.readFileSync('source/js/music.js', 'utf8');
const vendor = fs.readFileSync(require.resolve('aplayer'), 'utf8');
const tracks = [{ name: '测试歌曲', artist: '测试歌手', url: 'https://example.test/song.mp3' }];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function setup(options = {}) {
  const config = {
    api: 'https://music-api.test/?server=:server&type=:type&id=:id&r=:r',
    global: { id: '60198', type: 'playlist', ...options.global }
  };
  const dom = new JSDOM(`<html><head><script id="music-config" type="application/json">${JSON.stringify(config)}</script></head>
    <body><div id="body-wrap"><header id="page-header"></header><main id="article-container">
    <div class="music-player" data-music-id="123" data-music-type="song"></div>
    <div class="aplayer" data-id="456" data-server="netease" data-type="song"></div>
    </main></div></body></html>`, {
    url: 'https://blog.test/', runScripts: 'outside-only', pretendToBeVisual: true,
    virtualConsole: new VirtualConsole()
  });
  const { window } = dom;
  await new Promise(resolve => window.addEventListener('load', resolve, { once: true }));
  const states = new WeakMap();
  Object.defineProperty(window.HTMLMediaElement.prototype, 'paused', {
    get() { return states.get(this) !== 'playing'; }
  });
  Object.defineProperty(window.HTMLMediaElement.prototype, 'ended', { get() { return false; } });
  window.HTMLMediaElement.prototype.play = function () {
    states.set(this, 'playing'); this.dispatchEvent(new window.Event('play')); return Promise.resolve();
  };
  window.HTMLMediaElement.prototype.pause = function () {
    if (states.get(this) !== 'playing') return;
    states.set(this, 'paused'); this.dispatchEvent(new window.Event('pause'));
  };
  window.HTMLMediaElement.prototype.load = function () {};
  let calls = 0;
  window.fetch = async (...args) => {
    calls++;
    if (options.fetch) return options.fetch(...args);
    return { ok: true, json: async () => options.tracks || tracks };
  };
  window.eval(vendor);
  window.eval(controller);
  window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
  await wait(30);
  const entries = () => [...window.blogMusic.players];
  return {
    window, dom, calls: () => calls,
    global: () => entries().find(([, record]) => record.global)?.[0],
    articles: () => entries().filter(([, record]) => !record.global).map(([player]) => player),
    close: () => dom.window.close()
  };
}

test('actual APlayer: article priority, mutual exclusion, and restoration', async () => {
  const app = await setup();
  try {
    const global = app.global();
    const [first, second] = app.articles();
    assert.equal(app.articles().length, 2, 'custom music and legacy meting both initialize');
    global.play();
    global.audio.currentTime = 42;
    first.play();
    assert.equal(global.audio.paused, true);
    assert.equal(first.audio.paused, false);
    global.play();
    assert.equal(first.audio.paused, false, 'global attempt cannot interrupt an article');
    assert.equal(global.audio.paused, true);
    second.play();
    assert.equal(first.audio.paused, true);
    assert.equal(second.audio.paused, false);
    second.pause();
    await wait(250);
    assert.equal(global.audio.paused, false);
    assert.equal(global.audio.currentTime, 42, 'resume from previous position');
    global.pause();
    first.play(); first.pause();
    await wait(250);
    assert.equal(global.audio.paused, true, 'do not start global music if it was already paused');
  } finally { app.close(); }
});

test('PJAX preserves global instance and removes outgoing article players', async () => {
  const app = await setup();
  try {
    const global = app.global();
    const dock = app.window.document.getElementById('music-dock');
    global.play(); app.articles()[0].play();
    app.window.document.dispatchEvent(new app.window.Event('pjax:send'));
    assert.equal(dock.parentElement, app.window.document.body);
    assert.equal(app.articles().length, 0);
    app.window.document.getElementById('body-wrap').outerHTML = '<div id="body-wrap"><header id="page-header"></header><main></main></div>';
    app.window.document.dispatchEvent(new app.window.Event('pjax:complete'));
    await wait(250);
    assert.equal(app.global(), global);
    assert.equal(app.window.document.getElementById('music-dock'), dock);
    assert.equal(dock.previousElementSibling.id, 'page-header');
    assert.equal(global.audio.paused, false);
  } finally { app.close(); }
});

test('existing direct APlayer tags are managed; ending or failing restores global playback', async () => {
  const app = await setup();
  try {
    const container = app.window.document.createElement('div');
    app.window.document.getElementById('article-container').append(container);
    const direct = new app.window.APlayer({ element: container, music: tracks, loop: 'none' });
    const global = app.global();
    global.play(); direct.play();
    assert.equal(global.audio.paused, true);
    direct.audio.pause();
    direct.audio.dispatchEvent(new app.window.Event('ended'));
    await wait(250);
    assert.equal(global.audio.paused, false);
    direct.play();
    direct.events.trigger('error');
    await wait(250);
    assert.equal(global.audio.paused, false);
    assert.equal(direct.audio.paused, true);
  } finally { app.close(); }
});

test('empty global ID does not fetch a sample playlist', async () => {
  const app = await setup({ global: { id: '' } });
  try {
    assert.equal(app.global(), undefined);
    assert.equal(app.calls(), 2, 'only two article requests');
    assert.match(app.window.document.getElementById('music-dock').textContent, /暂未添加音乐/);
  } finally { app.close(); }
});

test('API failure has a working retry and recovers with real APlayer', async () => {
  let fail = true;
  const app = await setup({ fetch: async () => {
    if (fail) throw new Error('offline');
    return { ok: true, json: async () => tracks };
  } });
  try {
    assert.equal(app.global(), undefined);
    const retry = app.window.document.querySelector('#music-dock .music-card__retry');
    assert.ok(retry);
    fail = false;
    retry.click();
    await wait(30);
    assert.ok(app.global());
  } finally { app.close(); }
});

test('audio failure cancels APlayer automatic skip and offers a retry', async () => {
  const app = await setup({ tracks: [tracks[0], { ...tracks[0], name: '第二首' }] });
  try {
    const player = app.global();
    player.play();
    const index = player.list.index;
    player.audio.dispatchEvent(new app.window.Event('error'));
    assert.equal(player.audio.paused, true);
    assert.match(player.template.notice.textContent, /音频加载失败/);
    const retry = app.window.document.querySelector('#music-dock .music-card__feedback button');
    assert.ok(retry);
    await wait(2200);
    assert.equal(player.list.index, index, 'do not keep skipping failed tracks');
    assert.equal(player.audio.paused, true);
    retry.click();
    assert.equal(player.audio.paused, false);
    assert.equal(app.window.document.querySelector('#music-dock .music-card__feedback'), null);
  } finally { app.close(); }
});

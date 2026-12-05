const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');

const rendererRequire = createRequire(require.resolve('hexo-renderer-markdown-it-plus'));
const pluginRequire = createRequire(rendererRequire.resolve('@iktakahiro/markdown-it-katex'));
const packagePath = pluginRequire.resolve('katex/package.json');
const { version } = require(packagePath);
const dist = path.join(path.dirname(packagePath), 'dist');

function setup(use = 'katex') {
  const filters = new Map();
  const generators = new Map();
  const hexo = {
    theme: { config: { math: { use }, CDN: { option: { main: '/custom-main.js' } } } },
    extend: {
      filter: { register: (name, callback, priority) => filters.set(name, { callback, priority }) },
      generator: { register: (name, callback) => generators.set(name, callback) }
    }
  };
  const filename = path.resolve('scripts/katex-assets.js');
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), { require: createRequire(filename), hexo });
  return { hexo, filter: filters.get('before_generate'), generate: generators.get('katex-assets') };
}

test('KaTeX styles and copy script follow the renderer version before CDN mapping', () => {
  const { hexo, filter } = setup();
  assert.ok(filter.priority > 1 && filter.priority < 10);
  filter.callback.call(hexo);
  assert.equal(hexo.theme.config.CDN.option.katex, `/assets/katex/${version}/katex.min.css`);
  assert.equal(hexo.theme.config.CDN.option.katex_copytex, `/assets/katex/${version}/contrib/copy-tex.min.js`);
  assert.equal(hexo.theme.config.CDN.option.main, '/custom-main.js');
});

test('generated CSS is byte-identical to renderer CSS and every font URL is shipped', async () => {
  const { hexo, generate } = setup();
  const assets = generate.call(hexo);
  const cssPath = `assets/katex/${version}/katex.min.css`;
  const cssAsset = assets.find(asset => asset.path === cssPath);
  const chunks = [];
  for await (const chunk of cssAsset.data()) chunks.push(chunk);
  const css = Buffer.concat(chunks);
  assert.deepEqual(css, fs.readFileSync(path.join(dist, 'katex.min.css')));
  const fonts = [...css.toString().matchAll(/url\((fonts\/[^)]+)\)/g)].map(match => match[1]);
  assert.ok(fonts.length > 0);
  for (const font of fonts) assert.ok(assets.some(asset => asset.path === `assets/katex/${version}/${font}`), font);
});

test('MathJax or disabled math retains its own assets', () => {
  const { hexo, filter, generate } = setup('mathjax');
  filter.callback.call(hexo);
  assert.equal(hexo.theme.config.CDN.option.katex, undefined);
  assert.equal(generate.call(hexo).length, 0);
});

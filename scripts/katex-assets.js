'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

// Resolve through the Markdown plugin so nested dependency installs work too.
// Butterfly's bundled KaTeX CSS version can differ from the HTML renderer.
const rendererRequire = createRequire(require.resolve('hexo-renderer-markdown-it-plus'));
const pluginRequire = createRequire(rendererRequire.resolve('@iktakahiro/markdown-it-katex'));
const packagePath = pluginRequire.resolve('katex/package.json');
const { version } = require(packagePath);
const dist = path.join(path.dirname(packagePath), 'dist');
const assetRoot = `assets/katex/${version}`;

// Run after Butterfly's defaults (priority 1), before its CDN mapping (10).
hexo.extend.filter.register('before_generate', function () {
  const theme = this.theme.config;
  if (theme.math?.use !== 'katex') return;
  theme.CDN.option ||= {};
  theme.CDN.option.katex = `/${assetRoot}/katex.min.css`;
  theme.CDN.option.katex_copytex = `/${assetRoot}/contrib/copy-tex.min.js`;
}, 5);

hexo.extend.generator.register('katex-assets', function () {
  if (this.theme.config.math?.use !== 'katex') return [];
  const files = [
    'katex.min.css',
    'contrib/copy-tex.min.js',
    ...fs.readdirSync(path.join(dist, 'fonts')).filter(name => /\.(woff2?|ttf)$/.test(name)).map(name => `fonts/${name}`)
  ];
  return files.map(file => ({
    path: `${assetRoot}/${file}`,
    data: () => fs.createReadStream(path.join(dist, file))
  }));
});

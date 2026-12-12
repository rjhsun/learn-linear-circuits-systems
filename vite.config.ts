import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import katex from 'katex';
import { defineConfig } from 'vite';
import { chapters, chapterIndex, siteHeader } from './site-pages.ts';

const base = '/learn-linear-circuits-systems/';

function rendererMarkup(kind: string, mode: string): string {
  const markup = readFileSync(new URL('./src/templates/' + kind + '.html', import.meta.url), 'utf8');
  if (mode === 'rotation') return markup.replace(' class="renderer-figure"', ' class="renderer-figure lesson-figure"')
    .replace(/\s*<option value="laplace">[^<]+<\/option>/, '');
  if (mode === 'laplace') return markup
    .replace(' class="renderer-figure"', ' class="renderer-figure lesson-figure"')
    .replace(/<select id="helix-example">[\s\S]*?<\/select>/,
      '<select id="helix-example"><option value="laplace" selected>Growth and decay</option></select>')
    .replace('Follow a rotating complex number as time advances.', 'Choose rotation speed and exponential growth independently.')
    .replace('<label class="example-control" for="helix-example">', '<label class="example-control" for="helix-example" hidden>');
  if (mode === 'lesson') return markup.replace(' class="renderer-figure"', ' class="renderer-figure lesson-figure"')
    .replace(/\s*<option value="(?:pulse|zero)">[^<]+<\/option>/g, '')
    .replace('<option value="complex">', '<option value="complex" selected>');
  return markup;
}

export default defineConfig({
  base,
  build: {
    modulePreload: { polyfill: false },
    rolldownOptions: {
      input: {
        home: fileURLToPath(new URL('./index.html', import.meta.url)),
        ...Object.fromEntries(chapters.map(([id]) =>
          [id, fileURLToPath(new URL('./lessons/' + id + '/index.html', import.meta.url))],
        )),
        renderers: fileURLToPath(new URL('./review/renderers/index.html', import.meta.url)),
      },
    },
  },
  plugins: [
    {
      name: 'typeset-authored-equations',
      // Authored spans also contain readable source fallback before compilation.
      transformIndexHtml(html) {
        return html.replace(/<!-- site-header:([a-z-]+) -->/, (_comment, id: string) => siteHeader(id, base))
          .replace('<!-- chapter-index -->', chapterIndex(base))
          .replace(/<!-- renderer:(complex-spectrum|complex-helix):([a-z]+) -->/g,
            (_comment, kind: string, mode: string) => rendererMarkup(kind, mode))
          .replace(
          /<span data-tex="([^"]+)"( data-display)?>[^<]*<\/span>/g,
          (_span, tex: string, display: string | undefined) =>
            katex.renderToString(tex, { displayMode: display !== undefined }),
        );
      },
    },
  ],
});

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import katex from 'katex';
import { defineConfig } from 'vite';
import { chapters, courseFrame, coursePreview } from './site-pages.ts';

const base = '/learn-linear-circuits-systems/';

const signedFrequencyButtons = '<div class="control-row frequency-choices" id="spectral-lines" role="group" aria-label="Signed frequency"></div>';
const spectrumSignalButtons = `<div class="control-row" id="spectrum-signals" role="group" aria-label="Signal">
          <button type="button" value="complex" aria-pressed="true">Complex exponential</button>
          <button type="button" value="cosine" aria-pressed="false">Cosine</button>
          <button type="button" value="sine" aria-pressed="false">Sine</button>
        </div>`;

function lessonHelixMarkup(markup: string): string {
  return markup.replace(' class="renderer-figure"', ' class="renderer-figure lesson-figure"');
}

function rendererMarkup(kind: string, mode: string): string {
  const markup = readFileSync(new URL('./src/templates/' + kind + '.html', import.meta.url), 'utf8');
  if (mode === 'rotation') return lessonHelixMarkup(markup)
    .replace('>Complex helix</h2>', String.raw`>The complex exponential: <span data-tex="e^{j\omega t}">e^(jωt)</span></h2>`)
    .replace(/\s*<option value="laplace">[^<]+<\/option>/, '');
  if (mode === 'laplace') return lessonHelixMarkup(markup)
    .replace('>Complex helix</h2>',
      String.raw`>Complex exponential with growth/decay: <span data-tex="e^{st}=e^{\sigma t}e^{j\omega t}">e^(st) = e^(σt)e^(jωt)</span></h2>`)
    .replace(/<select id="helix-example">[\s\S]*?<\/select>/,
      '<select id="helix-example"><option value="laplace" selected>Growth and decay</option></select>')
    .replace('<label class="example-control" for="helix-example">', '<label class="example-control" for="helix-example" hidden>');
  if (kind === 'complex-spectrum') {
    if (mode === 'lesson') {
      const controls = readFileSync(new URL('./src/templates/spectrum-tone-controls.html', import.meta.url), 'utf8');
      return markup.replace(' class="renderer-figure"', ' class="renderer-figure lesson-figure spectrum-lesson"')
        .replace(/<label class="example-control" for="spectrum-example">[\s\S]*?<\/label>/, spectrumSignalButtons)
        .replace('<!-- spectrum-tone-controls -->', controls)
        .replace('<!-- spectrum-inline-controls -->', '<p class="scene-note" id="spectrum-state"></p>')
        .replace('<!-- spectrum-gesture -->', '')
        .replace('<!-- spectrum-meaning -->', '')
        .replace('<!-- spectrum-inspector -->', '');
    }
    const inspector = readFileSync(new URL('./src/templates/spectrum-inspector.html', import.meta.url), 'utf8');
    return markup.replace('<!-- spectrum-tone-controls -->', '').replace('<!-- spectrum-inline-controls -->', '')
      .replace('aria-describedby="spectrum-state"', 'aria-describedby="spectrum-gesture spectrum-meaning spectrum-state"')
      .replace('<!-- spectrum-gesture -->', '<p class="screen-reader" id="spectrum-gesture">Use arrow keys to rotate the complex view. Press Home to reset.</p>')
      .replace('<!-- spectrum-meaning -->', '<p class="figure-note" id="spectrum-meaning"></p>')
      .replace('<!-- spectrum-inspector -->', inspector.replace('<!-- spectrum-line-buttons -->', signedFrequencyButtons));
  }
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
        return courseFrame(html, base)
          .replace('<!-- course-preview -->', () => coursePreview())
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

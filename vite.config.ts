import { fileURLToPath } from 'node:url';
import katex from 'katex';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/learn-linear-circuits-systems/',
  build: {
    modulePreload: { polyfill: false },
    rolldownOptions: {
      input: {
        home: fileURLToPath(new URL('./index.html', import.meta.url)),
        lti: fileURLToPath(new URL('./lessons/lti-fundamentals/index.html', import.meta.url)),
        renderers: fileURLToPath(new URL('./review/renderers/index.html', import.meta.url)),
      },
    },
  },
  plugins: [
    {
      name: 'typeset-authored-equations',
      // Authored spans also contain readable source fallback before compilation.
      transformIndexHtml(html) {
        return html.replace(
          /<span data-tex="([^"]+)"( data-display)?>[^<]*<\/span>/g,
          (_span, tex: string, display: string | undefined) =>
            katex.renderToString(tex, { displayMode: display !== undefined }),
        );
      },
    },
  ],
});

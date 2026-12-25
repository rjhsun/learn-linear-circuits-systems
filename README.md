# Linear Circuits & Systems

An interactive engineering textbook with five independent chapters and two tools, from superposition and complex frequency to Fourier synthesis, Laplace transforms, and an LTI calculator. The first chapter is the root page.

Use the Node version in .node-version and the pnpm version in package.json.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm preview
```

Open the [local textbook](http://127.0.0.1:4173/learn-linear-circuits-systems/). The separate [renderer review](http://127.0.0.1:4173/learn-linear-circuits-systems/review/renderers/) exercises the spectrum and helix components. Run pnpm dev for a live local preview under the same project prefix.

Run pnpm test for mathematical fixtures. To exercise the built pages in desktop Chromium and emulated mobile WebKit, install the Playwright browsers with pnpm exec playwright install chromium webkit and run pnpm test:browser after the build.

The calculator labels numerical convolution and finite harmonic approximations where used. The explorer distinguishes ordinary transform densities and weighted impulses from generalized spectra whose singular terms are outside the current renderer. Build output is static and this implementation is kept local.

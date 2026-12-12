# Learn Linear Circuits & Systems

An interactive engineering textbook. The current review slice is the pulse-superposition illustration in LTI fundamentals.

Use the Node version in .node-version and the pnpm version in package.json.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm preview
```

The default local production preview is [Superposition](http://localhost:4173/learn-linear-circuits-systems/lessons/lti-fundamentals/). Run pnpm dev for a live local preview with the same repository prefix.

Run pnpm test for the mathematical fixtures. To exercise the built pages in desktop Chromium and emulated mobile WebKit, install the Playwright browsers with pnpm exec playwright install chromium webkit and run pnpm test:browser after the build.

The separate [3D renderer review](http://localhost:4173/learn-linear-circuits-systems/review/renderers/) exercises the complex spectrum and helix before they are used in the lessons.

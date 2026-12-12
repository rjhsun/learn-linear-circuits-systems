# Learn Linear Circuits and Systems

Four interactive lessons for connecting time-domain signals, signed complex line coefficients, and the response of an RC circuit. The course starts with an already-running 100 kHz sine and ends with a comparison of steady-state and initially relaxed circuits.

## Run locally

From the repository root, run:

```sh
python3 -m http.server 8000
```

Open [the local lesson index](http://localhost:8000/). To preview the GitHub Pages URL structure, serve the checkout's parent directory and open [the repository-prefixed lesson index](http://localhost:8000/learn-linear-circuits-systems/).

## Build and GitHub Pages

The HTML, CSS, and browser modules in the checkout are the deployable build. There is no compilation or dependency installation. A static host serves the root `index.html`, `assets/`, and `lessons/` as-is. For GitHub Pages, use the repository root as the source. The `.nojekyll` file selects raw static serving. Directory indexes and relative links support direct navigation and reload at the repository-prefixed URLs.

## Verify the math

Run the closed-form fixtures with Node.js 20 or newer:

```sh
node --test tests/signals.test.mjs
```

Signals use hertz and seconds internally. The viewer displays signed complex line coefficients, with equal scale on the real and imaginary axes. It uses projected SVG geometry and a numeric table. Use the view buttons or focus the plot and press `0`–`3`, arrow keys, or brackets. On touch, a sideways swipe turns the plot and a vertical swipe scrolls.

Theme preference and lesson resume are stored in the browser. Plot interactivity requires a modern browser with JavaScript modules, ResizeObserver, and Pointer Events.

The time plots use at most 520 base samples per trace, with extra points only at known switch times. The spectrum renders up to six discrete lines and redraws on input changes or while the camera is moving. IBM Plex fonts are served locally, with licenses in `assets/fonts/`.

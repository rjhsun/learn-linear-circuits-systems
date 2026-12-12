export const chapters = [
  ['lti-fundamentals', 'LTI fundamentals', 'Mix pulses and shift them in time.'],
  ['frequency-response', 'Frequency response', 'Change a tone or mix three.'],
  ['complex-exponentials', 'Complex rotation', 'Rotate a helix. Reveal signed frequencies.'],
  ['fourier-synthesis', 'Fourier synthesis', 'Build a wave from harmonics.'],
  ['laplace', 'Laplace', 'Move the slice. Find where it converges.'],
  ['transform-explorer', 'Transform explorer', 'Explore a signal and its transform.'],
  ['calculator', 'LTI calculator', 'Put a signal through a circuit.'],
] as const;

function themeControl(): string {
  return '<label class="theme-control"><span class="screen-reader">Color theme</span><select data-appearance>'
    + '<option value="system">System</option><option value="light">Light</option>'
    + '<option value="dark">Dark</option></select></label>';
}

export function siteHeader(active: string, base: string): string {
  const links = chapters.map(([id, title]) =>
    '<a href="' + base + 'lessons/' + id + '/"' + (active === id ? ' aria-current="page"' : '') + '>' + title + '</a>',
  ).join('');
  return '<a class="skip-link" href="#main">Skip to content</a><header class="site-header course-header"><div class="header-inner">'
    + '<a class="brand" href="' + base + '" aria-label="Learn Linear Circuits and Systems overview">'
    + '<svg viewBox="0 0 28 28" aria-hidden="true"><rect x=".5" y=".5" width="27" height="27" rx="6" fill="none" stroke="currentColor"/>'
    + '<path d="M4.5 16h4l2-6 3.4 10 3.2-12 2.4 8h4" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round" stroke-linecap="round"/></svg>'
    + '<span>Learn Linear Circuits <span class="brand-tail">&amp; Systems</span></span></a>'
    + '<nav class="desktop-nav" aria-label="Chapters">' + links + '</nav>'
    + themeControl()
    + '<details class="mobile-nav"><summary>Chapters</summary><nav aria-label="Chapters">' + links + '</nav></details>'
    + '</div></header>';
}

export function chapterIndex(base: string): string {
  return '<ol class="chapter-index">' + chapters.map(([id, title, description]) =>
    '<li><a href="' + base + 'lessons/' + id + '/"><strong>' + title + '</strong><span>' + description
    + '</span><span class="index-arrow" aria-hidden="true">→</span></a></li>',
  ).join('') + '</ol>';
}

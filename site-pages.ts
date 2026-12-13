import { rcLowPass } from './src/math/rc-low-pass.ts';
import { durationSeconds, firstPulse, secondPulse, tauSeconds } from './src/superposition-model.ts';
import { plotSize, tracePath } from './src/visualization/time-plot.ts';

const lessons = [
  ['lti-fundamentals', 'LTI fundamentals'],
  ['frequency-response', 'Frequency response'],
  ['complex-exponentials', 'Complex frequency'],
  ['fourier-synthesis', 'Fourier synthesis'],
  ['laplace', 'Laplace'],
] as const;

const tools = [
  ['transform-explorer', 'Transform explorer'],
  ['calculator', 'LTI calculator'],
] as const;

export const chapters = [...lessons, ...tools];

function chapterHref(base: string, id: string): string {
  return base + 'lessons/' + id + '/';
}

function courseNavigation(active: string, base: string, className: string): string {
  const group = (label: string, destinations: typeof lessons | typeof tools) =>
    '<div class="course-nav-group"><p>' + label + '</p><ul>'
    + destinations.map(([id, title]) => {
      const state = active === id ? ' aria-current="page"'
        : active === 'home' && id === lessons[0][0] ? ' class="start-chapter"' : '';
      return '<li><a href="' + chapterHref(base, id) + '"' + state + '>' + title + '</a></li>';
    }).join('') + '</ul></div>';

  return '<nav class="' + className + '" aria-label="Course">' + group('Chapters', lessons)
    + group('Tools', tools) + '</nav>';
}

function chapterNavigation(active: string, base: string): string {
  const index = chapters.findIndex(([id]) => id === active);
  if (index < 0) return '';
  const previous = chapters[index - 1];
  const next = chapters[index + 1];
  return '<footer class="reading-width footer"><nav class="chapter-next" aria-label="Chapter navigation">'
    + (previous
      ? '<a href="' + chapterHref(base, previous[0]) + '" rel="prev"><span aria-hidden="true">←</span> ' + previous[1] + '</a>'
      : '<a href="' + base + '" rel="prev">Overview</a>')
    + (next ? '<a href="' + chapterHref(base, next[0]) + '" rel="next">' + next[1] + ' <span aria-hidden="true">→</span></a>' : '')
    + '</nav></footer>';
}

function themeControl(): string {
  return '<label class="theme-control"><span class="screen-reader">Color theme</span><select data-appearance>'
    + '<option value="system">System</option><option value="light">Light</option>'
    + '<option value="dark">Dark</option></select></label>';
}

export function courseFrame(html: string, base: string): string {
  const marker = /<!-- course-frame:([a-z-]+) -->/;
  const match = html.match(marker);
  if (!match) return html;
  const active = match[1];
  return html.replace(marker,
    '<a class="skip-link" href="#main">Skip to content</a><header class="site-header course-header"><div class="header-inner">'
    + '<a class="brand" href="' + base + '" aria-label="Linear Circuits and Systems overview">'
    + 'Linear Circuits &amp; Systems</a>'
    + themeControl()
    + '<details class="mobile-nav"><summary>Chapters</summary>' + courseNavigation(active, base, 'course-menu') + '</details>'
    + '</div></header><div class="course-layout"><aside class="course-rail">'
    + courseNavigation(active, base, 'course-nav') + '</aside><div class="course-content">',
  ).replace('<!-- chapter-navigation -->', () => chapterNavigation(active, base))
    .replace('</body>', '</div></div>\n</body>');
}

export function coursePreview(): string {
  const grid = 'M80 0V100M160 0V100M240 0V100M320 0V100M0 25H400M0 50H400M0 75H400';
  return [firstPulse, secondPulse].map((pulse, index) => {
    const response = rcLowPass(pulse, tauSeconds);
    const points = Array.from({ length: 161 }, (_, sample) => {
      const seconds = durationSeconds * sample / 160;
      return { seconds, value: response(seconds) };
    });
    return '<svg class="course-preview-plot" viewBox="0 0 ' + plotSize.width + ' ' + plotSize.height
      + '" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path class="grid" d="' + grid
      + '" /><path class="trace ' + (index === 0 ? 'first' : 'second') + '" d="' + tracePath(points, durationSeconds)
      + '" transform="translate(0 -15) scale(1 1.5)" /></svg>';
  }).join('');
}

const lessons = [
  ['lti-fundamentals', 'LTI fundamentals'],
  ['frequency-response', 'Frequency response'],
  ['complex-frequency', 'Complex frequency'],
  ['fourier-synthesis', 'Fourier synthesis'],
  ['fourier-to-laplace', 'Fourier to Laplace'],
] as const;

const tools = [
  ['transform-explorer', 'Transform explorer'],
  ['calculator', 'LTI calculator'],
] as const;

export const chapters = [...lessons, ...tools];

// The first chapter is the site's root page.
export function chapterPath(id: string): string {
  return id === chapters[0][0] ? '' : 'lessons/' + id + '/';
}

function courseNavigation(active: string, base: string, className: string): string {
  const group = (label: string, destinations: typeof lessons | typeof tools) =>
    '<div class="course-nav-group"><p>' + label + '</p><ul>'
    + destinations.map(([id, title]) => {
      const state = active === id ? ' aria-current="page"' : '';
      return '<li><a href="' + base + chapterPath(id) + '"' + state + '>' + title + '</a></li>';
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
      ? '<a href="' + base + chapterPath(previous[0]) + '" rel="prev"><span aria-hidden="true">←</span> ' + previous[1] + '</a>'
      : '')
    + (next ? '<a href="' + base + chapterPath(next[0]) + '" rel="next">' + next[1] + ' <span aria-hidden="true">→</span></a>' : '')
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
    + '<a class="brand" href="' + base + '">Linear Circuits &amp; Systems</a>'
    + themeControl()
    + '<details class="mobile-nav"><summary>Contents</summary>' + courseNavigation(active, base, 'course-menu') + '</details>'
    + '</div></header><div class="course-layout"><aside class="course-rail">'
    + courseNavigation(active, base, 'course-nav') + '</aside><div class="course-content">',
  ).replace('<!-- chapter-navigation -->', () => chapterNavigation(active, base))
    .replace('</body>', '</div></div>\n</body>');
}

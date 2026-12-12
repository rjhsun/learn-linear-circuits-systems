import { fmt } from './charts.mjs';

export const $ = (selector, parent = document) => parent.querySelector(selector);
export const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
export const setText = (selector, text) => { $(selector).textContent = text; };
export const value = id => +document.getElementById(id).value;
export const setValue = (id, next) => { document.getElementById(id).value = next; };
export function showRange(id, text) {
  setText('output[for="' + id + '"]', text);
  document.getElementById(id).setAttribute('aria-valuetext', text);
}

const dark = matchMedia('(prefers-color-scheme: dark)');
const themeOrder = ['light', 'dark', 'system'];
const pretty = { light: 'Light', dark: 'Dark', system: 'System' };
let theme = 'system';
try {
  const saved = localStorage.getItem('lti-theme');
  if (saved === 'light' || saved === 'dark') theme = saved;
} catch {
  // The current page still follows the system when storage is unavailable.
}
function applyTheme() {
  const resolved = theme === 'system' ? (dark.matches ? 'dark' : 'light') : theme;
  document.documentElement.dataset.theme = resolved;
  $$('[data-theme-choice]').forEach(button => button.setAttribute('aria-pressed', button.dataset.themeChoice === theme));
  setText('[data-resolved]', theme === 'system' ? '→ ' + pretty[resolved] : '');
  const mobile = $('[data-theme-cycle]');
  mobile.textContent = theme === 'system' ? 'System · ' + pretty[resolved] : pretty[theme];
  mobile.setAttribute('aria-label', 'Theme ' + mobile.textContent + '. Change color theme');
}
function setTheme(next) {
  theme = next;
  try {
    if (next === 'system') localStorage.removeItem('lti-theme');
    else localStorage.setItem('lti-theme', next);
  } catch {
    // Theme selection is still applied in memory.
  }
  applyTheme();
}
$$('[data-theme-choice]').forEach(button => button.addEventListener('click', () => setTheme(button.dataset.themeChoice)));
$('[data-theme-cycle]').addEventListener('click', () => setTheme(themeOrder[(themeOrder.indexOf(theme) + 1) % 3]));
dark.addEventListener('change', applyTheme);
applyTheme();

const lesson = $('#main').dataset.lesson;
if (lesson) {
  try { localStorage.setItem('lti-lesson', lesson); } catch { /* Resume is optional. */ }
}

export function metrics(items) {
  $('#metrics').innerHTML = items.map(([name, reading]) =>
    '<div class="metric"><small>' + name + '</small><strong>' + reading + '</strong></div>').join('');
}

export function changed(name, targets) {
  const box = $('#change');
  const pill = document.createElement('span');
  const label = document.createElement('small');
  pill.className = 'pill';
  pill.textContent = name;
  label.textContent = targets ? '→ ' + targets : '';
  box.replaceChildren(pill, label);
}

export function feedback(text) {
  const box = $('#feedback');
  box.hidden = false;
  box.textContent = text;
}

export function task(id, done = true) {
  const item = $('#task-' + id);
  item.classList.toggle('done', done);
  item.setAttribute('aria-label', (done ? 'Completed. ' : 'To try. ') + item.textContent);
}

export function scaleNote(text = '') {
  const box = $('#scale-note');
  box.textContent = text;
  box.hidden = !text;
}

export function watchPlot(host, draw) {
  let lastWidth;
  new ResizeObserver(() => {
    if (host.clientWidth !== lastWidth) {
      lastWidth = host.clientWidth;
      draw();
    }
  }).observe(host);
}

export const ms = seconds => fmt(seconds * 1000, 3) + ' ms';

type Theme = 'system' | 'light' | 'dark';

const key = 'linear-circuits-theme';
const picker = document.querySelector<HTMLSelectElement>('select[data-appearance]');

function isTheme(value: string | null): value is Theme {
  return value === 'system' || value === 'light' || value === 'dark';
}

let appearance: Theme = 'system';
try {
  const saved = localStorage.getItem(key);
  if (isTheme(saved)) appearance = saved;
} catch {
  // System preference remains available when storage is disabled.
}

document.documentElement.dataset.theme = appearance;
if (picker) {
  picker.value = appearance;
  picker.addEventListener('change', () => {
    const selected = picker.value;
    if (!isTheme(selected)) return;
    document.documentElement.dataset.theme = selected;
    try {
      localStorage.setItem(key, selected);
    } catch {
      // Keep the selection for this page even without storage.
    }
  });
}

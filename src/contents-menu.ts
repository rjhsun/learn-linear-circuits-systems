const menu = document.querySelector<HTMLDetailsElement>('.mobile-nav');

if (menu) {
  const outside = (target: EventTarget | null) => target instanceof Node && !menu.contains(target);
  document.addEventListener('pointerdown', (event) => {
    if (outside(event.target)) menu.open = false;
  });
  menu.addEventListener('focusout', (event) => {
    if (outside(event.relatedTarget)) menu.open = false;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !menu.open) return;
    menu.open = false;
    menu.querySelector('summary')!.focus();
  });
}

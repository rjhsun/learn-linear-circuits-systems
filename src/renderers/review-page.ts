import { mountHelix, mountSpectrum } from './lab-controls';

mountSpectrum(document.querySelector<HTMLElement>('#complex-spectrum')!);
mountHelix(document.querySelector<HTMLElement>('#complex-helix')!);

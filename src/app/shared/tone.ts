export type ToneName = 'brand' | 'accent' | 'ok' | 'warn' | 'bad' | 'info' | 'muted';

/** CSS color for a tone, driven by the theme variables. */
export const toneColor = (t: ToneName = 'brand') => (t === 'muted' ? 'rgb(var(--muted))' : `rgb(var(--${t}))`);
export const toneInk = (t: ToneName = 'brand') => (t === 'brand' ? 'rgb(var(--on-brand))' : t === 'accent' ? 'rgb(var(--on-accent))' : 'rgb(var(--canvas))');

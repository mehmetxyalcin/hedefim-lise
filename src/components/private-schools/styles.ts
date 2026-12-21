// Özel okul tanıtım dünyasının (.ilan) ortak sınıfları.

export const ILAN_FOCUS =
  "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--ilan-ring)]";
export const ILAN_MICRO =
  "font-mono text-[10.5px] font-medium uppercase tracking-[0.16em] text-[var(--ilan-muted)]";
export const ILAN_PANEL =
  "rounded-2xl border border-[var(--ilan-line)] bg-[var(--ilan-panel)] shadow-[0_1px_2px_rgba(29,26,22,0.05)]";
export const ILAN_BUTTON = `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--ilan-ink)] px-4 text-sm font-semibold text-[var(--ilan-panel)] transition-colors hover:bg-black ${ILAN_FOCUS}`;
export const ILAN_BUTTON_SECONDARY = `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--ilan-line)] bg-[var(--ilan-panel)] px-4 text-sm font-semibold text-[var(--ilan-ink)] transition-colors hover:border-[var(--ilan-ink)] ${ILAN_FOCUS}`;
export const ILAN_LINK = `rounded-sm font-medium text-[var(--ilan-ink)] underline decoration-[color-mix(in_srgb,var(--ilan-ink)_35%,transparent)] decoration-1 underline-offset-4 transition-colors hover:decoration-[var(--ilan-ink)] ${ILAN_FOCUS}`;

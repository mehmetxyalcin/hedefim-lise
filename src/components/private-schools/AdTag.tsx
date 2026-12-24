import { cn } from "@/lib/cn";

// Ücretli içeriğin imzası: her kartta, şeritte ve okul sayfasında görünür.
// Ekran okuyucuya da "Tanıtım" olarak okunur.
export function AdTag({ className, tone = "ink" }: { className?: string; tone?: "ink" | "paper" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-[4px] px-1.5 py-[3px] font-display text-[13px] leading-none font-bold tracking-[0.06em] uppercase",
        tone === "ink"
          ? "bg-[var(--ilan-ink)] text-[var(--ilan-panel)]"
          : "border border-[var(--ilan-ink)]/20 bg-[var(--ilan-panel)]/95 text-[var(--ilan-ink)] backdrop-blur-sm",
        className,
      )}
    >
      Tanıtım
    </span>
  );
}

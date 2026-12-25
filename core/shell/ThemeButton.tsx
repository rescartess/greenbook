"use client";

import { isNightOnly, useDesign, useTheme } from "@/core/design/theme";
import { Icon, cn } from "@/core/design/ui";

/** Light/dark switch for the pages around the exam: a quiet 32px square, or with its name next to the icon (`labeled`). */
export function ThemeButton({ className, labeled = false }: { className?: string; labeled?: boolean }) {
  const { theme, toggle } = useTheme();
  const { design } = useDesign();
  // Midnight and Winter are night only: no light mode to switch to.
  if (isNightOnly(design)) return null;
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      className={cn(
        "flex items-center justify-center text-graphite transition-colors hover:bg-mist hover:text-ink",
        labeled ? "h-10 gap-2 rounded-[var(--fp-r-btn)] px-3 text-[15px] font-semibold" : "h-8 w-8 rounded-lg",
        className,
      )}
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} size={18} />
      {labeled ? (next === "dark" ? "Dark mode" : "Light mode") : null}
    </button>
  );
}

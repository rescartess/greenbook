"use client";

import { useTheme } from "@/core/design/theme";
import { Icon, cn } from "@/core/design/ui";

/** Light/dark button. The choice is remembered on this device. */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const next = theme === "dark" ? "light" : "dark";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={next === "dark" ? "Switch to dark mode" : "Switch to light mode"}
      className={cn(
        "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-wash text-ink transition-colors hover:bg-hairline",
        className,
      )}
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} size={18} />
    </button>
  );
}

/**
 * Runs before the first paint so a saved theme never flashes. Someone who never chose gets
 * Midnight (owner request 15 Dec 2026; night only, so always dark; Nerd in dark mode from 9 Dec, Premium in
 * light from 4 Dec, Nerd in light from 2 Dec, Winter before that). Anyone who already picked a design or a theme keeps it (a design picked without a theme stays light, as before); "system" follows the device.
 */
export const THEME_SCRIPT = `(function(){try{var d=document.documentElement,t=localStorage.getItem("theme"),g=localStorage.getItem("design");if(t==="dark"||t==="light")d.setAttribute("data-theme",t);else if(t!=="system")d.setAttribute("data-theme",g===null?"dark":"light");if(g===null)g="midnight";if(g==="rainbow")g="strawberry";if(g==="midnight"||g==="strawberry"||g==="premium"||g==="study"||g==="winter")d.setAttribute("data-design",g);if(g==="midnight"||g==="winter")d.setAttribute("data-theme","dark")}catch(e){}})()`;

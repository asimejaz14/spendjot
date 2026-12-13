"use client";

import type { ThemePref } from "./types";

/** Resolve a preference to the theme that's actually painted. */
function resolveVisual(pref: ThemePref): "light" | "dark" {
  if (pref === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return pref;
}

/**
 * Switch the theme with a smooth circular reveal of the new theme, expanding
 * from the point the user clicked (the toggle, or a theme card in Settings),
 * via the View Transitions API.
 *
 * Why apply the class here instead of leaving it to next-themes: next-themes
 * writes the <html> class in a useEffect that runs *after* this call returns,
 * so the view-transition snapshot would capture the OLD theme and nothing would
 * animate. We set the resolved class synchronously inside the transition
 * callback (so the snapshot is correct) and still call setTheme to keep
 * next-themes' state + localStorage authoritative.
 *
 * Falls back to an instant switch when View Transitions aren't supported or the
 * user prefers reduced motion.
 */
export function setThemeAnimated(
  pref: ThemePref,
  setTheme: (theme: string) => void,
  origin?: { x: number; y: number },
): void {
  const visual = resolveVisual(pref);

  // Synchronous DOM update → correct view-transition snapshot.
  const apply = () => {
    const el = document.documentElement;
    el.classList.remove("light", "dark");
    el.classList.add(visual);
    el.style.colorScheme = visual;
    setTheme(pref);
  };

  const supported = typeof document.startViewTransition === "function";
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!supported || prefersReduced) {
    apply();
    return;
  }

  // Grow a circle from the click point to the farthest corner.
  const x = origin?.x ?? window.innerWidth - 44;
  const y = origin?.y ?? 44;
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  const transition = document.startViewTransition(() => {
    apply();
  });

  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 480,
          easing: "cubic-bezier(0.4, 0, 0.2, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    .catch(() => {
      /* transition interrupted (e.g. rapid toggles) — the theme is still applied */
    });
}

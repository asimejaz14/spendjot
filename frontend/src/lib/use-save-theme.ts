"use client";

import { useTheme } from "next-themes";
import { toast } from "sonner";
import { useAuth } from "./auth-context";
import { useUpdateProfile } from "./queries";
import { setThemeAnimated } from "./theme-transition";
import type { ThemePref } from "./types";

/**
 * Switch the theme and save it to the account. The saved choice is what loads
 * next time, so every theme control has to go through here.
 */
export function useSaveTheme() {
  const { setTheme } = useTheme();
  const { setUser } = useAuth();
  const updateProfile = useUpdateProfile();

  return async (theme: ThemePref, from: HTMLElement) => {
    const r = from.getBoundingClientRect();
    setThemeAnimated(theme, setTheme, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    try {
      setUser(await updateProfile.mutateAsync({ theme }));
    } catch {
      toast.error("Theme changed here, but we couldn’t save it to your account.");
    }
  };
}

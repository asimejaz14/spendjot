"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { ThemeProvider, useTheme } from "next-themes";
import { useState } from "react";
import { Toaster } from "sonner";
import { AuthProvider } from "./auth-context";
import { useMediaQuery } from "./use-controllable-open";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            refetchOnWindowFocus: false,
            staleTime: 30_000,
          },
        },
      }),
  );

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <QueryClientProvider client={queryClient}>
        {/* reducedMotion="user" makes every framer-motion animation honour the
            OS "reduce motion" setting — it drops transform/layout movement and
            keeps opacity. (The CSS guard in globals.css only covers CSS
            animations, not framer-motion's JS-driven ones.) */}
        <MotionConfig reducedMotion="user">
          <AuthProvider>{children}</AuthProvider>
        </MotionConfig>
        <AppToaster />
      </QueryClientProvider>
    </ThemeProvider>
  );
}

/** Bottom corner on desktop; on phones the top, clear of the nav and form buttons. */
function AppToaster() {
  const { resolvedTheme } = useTheme();
  const isDesktop = useMediaQuery("(min-width: 768px)");
  return (
    <Toaster
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      position={isDesktop ? "bottom-right" : "top-center"}
      closeButton
      toastOptions={{
        className:
          "pointer-events-auto font-sans rounded-xl border border-border bg-popover text-popover-foreground shadow-pop",
        classNames: {
          success: "[&_[data-icon]]:text-primary",
          error: "[&_[data-icon]]:text-destructive",
          actionButton: "!bg-brand !text-white !font-semibold !h-8 !px-3",
        },
      }}
    />
  );
}

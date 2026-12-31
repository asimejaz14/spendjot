"use client";

import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { AddProvider } from "@/components/add/add-provider";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { BottomNav } from "@/components/layout/bottom-nav";
import { MobileHeader } from "@/components/layout/mobile-header";
import { ErrorState } from "@/components/feedback/error-state";
import { FullPageLoader } from "@/components/feedback/loaders";
import { useAuth } from "@/lib/auth-context";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, unreachable, retry } = useAuth();
  const router = useRouter();
  const { setTheme } = useTheme();
  const appliedTheme = useRef(false);

  useEffect(() => {
    if (!loading && !user && !unreachable) router.replace("/login");
  }, [loading, user, unreachable, router]);

  // Apply the user's saved theme preference once after they load.
  useEffect(() => {
    if (user && !appliedTheme.current) {
      appliedTheme.current = true;
      setTheme(user.theme);
    }
  }, [user, setTheme]);

  if (!loading && unreachable) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6">
        <ErrorState
          message="We couldn’t reach Spend Jot. Check your connection and try again."
          onRetry={retry}
        />
      </div>
    );
  }

  if (loading || !user) {
    return <FullPageLoader label="Getting things ready…" />;
  }

  return (
    <AddProvider>
      <AppSidebar />
      <div className="md:pl-64">
        <MobileHeader />
        <main className="mx-auto w-full max-w-[1600px] px-4 pb-28 pt-6 md:px-8 md:pb-12 lg:px-10 xl:px-12">
          {children}
        </main>
      </div>
      <BottomNav />
    </AddProvider>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { FullPageLoader } from "@/components/feedback/loaders";
import { useAuth } from "@/lib/auth-context";

export default function HomePage() {
  const { user, loading, unreachable } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    // The app shell explains an unreachable server; the login page can't.
    router.replace(user || unreachable ? "/dashboard" : "/login");
  }, [user, loading, unreachable, router]);

  return <FullPageLoader />;
}

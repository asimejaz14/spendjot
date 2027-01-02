"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Logo } from "@/components/brand/logo";
import { FullPageLoader } from "@/components/feedback/loaders";
import { useAuth } from "@/lib/auth-context";

const FEATURES = [
  { title: "Add it in a few taps", body: "The date and category usually fill themselves in." },
  { title: "See where it went", body: "Your month by category, day and budget." },
  { title: "Remember who owes whom", body: "Money you lent or borrowed, until it’s settled." },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) router.replace("/dashboard");
  }, [user, loading, router]);

  if (loading || user) return <FullPageLoader />;

  return (
    <div className="flex min-h-screen">
      <div className="hidden w-1/2 flex-col justify-between bg-brand p-12 text-white lg:flex">
        <p className="font-display text-2xl font-bold">Spend Jot</p>
        <div className="max-w-md space-y-10">
          <h1 className="font-display text-5xl font-bold leading-[1.05] tracking-tight">
            Jot expenses in seconds.
          </h1>
          <ul className="space-y-5">
            {FEATURES.map((f) => (
              <li key={f.title}>
                <p className="font-semibold">{f.title}</p>
                <p className="text-sm text-white/80">{f.body}</p>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-white/80">Your data stays yours.</p>
      </div>

      {/* Form area */}
      <div className="flex w-full flex-col justify-center px-6 py-10 lg:w-1/2">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex justify-center lg:hidden">
            <Logo iconClassName="h-10 w-10" className="text-2xl" />
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

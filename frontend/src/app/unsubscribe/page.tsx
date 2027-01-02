"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { Spinner } from "@/components/feedback/loaders";
import { FadeIn } from "@/components/feedback/motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { api, getErrorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

export default function UnsubscribePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 px-6 py-10">
      <Logo />
      {/* useSearchParams needs a Suspense boundary to prerender. */}
      <Suspense>
        <Unsubscribe />
      </Suspense>
    </main>
  );
}

/** Works signed out: the link in the email says whose emails these are. */
function Unsubscribe() {
  const token = useSearchParams().get("token");
  const { user, refreshUser } = useAuth();
  const [state, setState] = useState<"ask" | "off" | "on">("ask");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(token ? "" : "This link is incomplete.");

  // Waits for a click, because mail scanners open links on their own.
  const save = async (on: boolean) => {
    setSaving(true);
    setError("");
    try {
      await api.post(`/emails/${on ? "resubscribe" : "unsubscribe"}`, null, { params: { token } });
      setState(on ? "on" : "off");
      // Keeps the switch in Settings right for someone who is signed in here.
      if (user) void refreshUser().catch(() => {});
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const copy = {
    ask: {
      title: "Stop these emails?",
      body: "You won’t get the weekly summary or news about Spend Jot. PIN reset codes will still arrive.",
    },
    off: {
      title: "You’re unsubscribed",
      body: "You won’t get these emails any more. You can turn them back on here or in Settings.",
    },
    on: { title: "Emails are back on", body: "You’ll get your next weekly summary as usual." },
  }[state];

  return (
    <FadeIn className="w-full max-w-md">
      <Card>
        <CardContent className="space-y-5 pt-6">
          <div className="space-y-2" aria-live="polite">
            <h1 className="font-display text-2xl font-bold tracking-tight">{copy.title}</h1>
            <p className="text-muted-foreground">{copy.body}</p>
          </div>
          {error && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            {token && state !== "on" && (
              <Button
                variant={state === "ask" ? "default" : "outline"}
                disabled={saving}
                onClick={() => save(state === "off")}
              >
                {saving && <Spinner className="h-4 w-4" />}
                {state === "ask" ? "Unsubscribe" : "Turn emails back on"}
              </Button>
            )}
            <Button asChild variant="ghost">
              <Link href="/settings#emails">Go to Settings</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </FadeIn>
  );
}

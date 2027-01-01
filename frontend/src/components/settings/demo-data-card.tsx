"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { api, getErrorMessage, setDemoOn } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

/** Swaps the whole app to a made-up account, for recording videos and demos. */
export function DemoDataCard() {
  const { user } = useAuth();
  const isDemo = Boolean(user?.is_demo);
  const [next, setNext] = useState<boolean | null>(null);

  const toggle = async (on: boolean) => {
    setNext(on);
    try {
      // Every time it's turned on, the demo starts again from fresh data.
      if (on) await api.post("/demo");
      setDemoOn(on);
      // A full page load, so nothing from the other account stays on screen or in memory.
      window.location.assign("/dashboard");
    } catch (err) {
      setNext(null);
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-4 space-y-0">
        <div className="space-y-1.5">
          <CardTitle id="demo-data">Demo data</CardTitle>
          <CardDescription id="demo-data-help" aria-live="polite">
            {next !== null
              ? next
                ? "Setting up the sample account…"
                : "Going back to your own data…"
              : isDemo
                ? "You’re seeing a sample account. Turn this off to get back to your own data."
                : "Show a sample account instead of your own. Your data stays safe, and anything you add in the demo is cleared the next time you turn it on."}
          </CardDescription>
        </div>
        <Switch
          checked={next ?? isDemo}
          onChange={toggle}
          disabled={next !== null}
          labelledBy="demo-data"
          describedBy="demo-data-help"
        />
      </CardHeader>
    </Card>
  );
}

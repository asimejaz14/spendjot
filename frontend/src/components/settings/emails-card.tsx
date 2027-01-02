"use client";

import { toast } from "sonner";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { getErrorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useUpdateProfile } from "@/lib/queries";

/** Turns the optional emails on or off. Emails link here as /settings#emails. */
export function EmailsCard() {
  const { user, setUser } = useAuth();
  const update = useUpdateProfile();
  const saved = user?.email_updates ?? true;
  // Shows the new position straight away, and goes back if saving fails.
  const on = update.isPending ? (update.variables.email_updates ?? saved) : saved;

  const toggle = async (next: boolean) => {
    try {
      setUser(await update.mutateAsync({ email_updates: next }));
      toast.success(next ? "Emails are on." : "Emails are off.");
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <Card id="emails" className="scroll-mt-24">
      <CardHeader className="flex-row items-center justify-between gap-4 space-y-0">
        <div className="space-y-1.5">
          <CardTitle id="emails-title">Emails</CardTitle>
          <CardDescription id="emails-help">
            A weekly summary of your spending, and news about Spend Jot. You&apos;ll still get PIN
            reset codes when this is off.
          </CardDescription>
        </div>
        <Switch
          checked={on}
          onChange={toggle}
          disabled={update.isPending}
          labelledBy="emails-title"
          describedBy="emails-help"
        />
      </CardHeader>
    </Card>
  );
}

"use client";

import { cn } from "@/lib/utils";

/** An on/off setting. Needs a label: pass the id of the text that names it. */
export function Switch({
  checked,
  onChange,
  disabled,
  labelledBy,
  describedBy,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  labelledBy: string;
  describedBy?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        // The ::after makes the touch target 44px tall without a bigger switch.
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors after:absolute after:-inset-2 disabled:opacity-60",
        checked ? "bg-brand" : "bg-muted-foreground/40",
      )}
    >
      <span
        className={cn(
          "h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out",
          checked && "translate-x-5",
        )}
      />
    </button>
  );
}

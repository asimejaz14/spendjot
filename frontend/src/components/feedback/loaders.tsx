import { Loader2 } from "lucide-react";
import { LogoIcon } from "@/components/brand/logo";
import { cn } from "@/lib/utils";

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("h-5 w-5 animate-spin", className)} aria-hidden />;
}

export function FullPageLoader({ label = "Loading…" }: { label?: string }) {
  return (
    <div
      role="status"
      className="flex min-h-[70vh] flex-col items-center justify-center gap-4 text-muted-foreground"
    >
      <LogoIcon className="h-14 w-14" />
      <p className="flex items-center gap-2 text-sm font-medium">
        <Spinner className="h-4 w-4" /> {label}
      </p>
    </div>
  );
}

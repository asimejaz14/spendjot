import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** What went wrong plus the way out of it. */
export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-4 py-10 text-center">
      <p className="text-sm text-muted-foreground">{message}</p>
      <Button variant="outline" onClick={onRetry}>
        <RotateCw className="h-4 w-4" /> Try again
      </Button>
    </div>
  );
}

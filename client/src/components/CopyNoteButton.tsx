import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function CopyNoteButton({ text, disabled }: { text: string; disabled?: boolean }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Could not copy");
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="h-10 w-10 shrink-0"
      disabled={disabled}
      title="Copy note"
      aria-label="Copy note"
      onClick={() => void copy()}
    >
      <Copy className="size-4" />
    </Button>
  );
}

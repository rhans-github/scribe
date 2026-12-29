import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DeleteNoteButton({ disabled, onClick }: { disabled?: boolean; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="h-10 w-10 shrink-0"
      disabled={disabled}
      title="Delete note"
      aria-label="Delete note"
      onClick={onClick}
    >
      <Trash2 className="size-4" />
    </Button>
  );
}

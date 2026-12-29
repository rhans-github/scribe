import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { bumpFontSize, canDecreaseFontSize, canIncreaseFontSize } from "@/fontSize";

export function FontSizeControls({
  size,
  onChange,
}: {
  size: number;
  onChange: (size: number) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="h-9 w-9"
        disabled={!canDecreaseFontSize(size)}
        title="Decrease font size"
        aria-label="Decrease font size"
        onClick={() => onChange(bumpFontSize(size, -1))}
      >
        <Minus className="size-4" />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="h-9 w-9"
        disabled={!canIncreaseFontSize(size)}
        title="Increase font size"
        aria-label="Increase font size"
        onClick={() => onChange(bumpFontSize(size, 1))}
      >
        <Plus className="size-4" />
      </Button>
    </div>
  );
}

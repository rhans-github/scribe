import { Mic, MicOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { VoiceMode } from "@/voice/useVoiceControl";

export function VoiceMicButton({
  supported,
  mode,
  onToggle,
}: {
  supported: boolean;
  mode: VoiceMode;
  onToggle: () => void;
}) {
  if (!supported) {
    return (
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="h-9 w-9"
        disabled
        title="Voice control needs a browser with speech recognition, such as Chrome, Edge, or Safari"
        aria-label="Voice control is not available in this browser"
      >
        <MicOff className="size-4" />
      </Button>
    );
  }

  const listening = mode === "active";
  const armed = mode !== "off";
  const label = listening ? "Listening…" : armed ? "Say Baruch" : "Turn on voice listening";

  return (
    <div className="flex items-center gap-1.5">
      {armed && (
        <span className="hidden text-xs text-muted-foreground sm:inline" aria-live="polite">
          {listening ? "Listening…" : "Say Baruch"}
        </span>
      )}
      <Button
        type="button"
        variant={armed ? "secondary" : "outline"}
        size="icon"
        className={cn("h-9 w-9", listening && "voice-listening")}
        aria-pressed={armed}
        aria-label={armed ? "Turn off voice listening" : "Turn on voice listening"}
        title={label}
        onClick={onToggle}
      >
        <Mic className={cn("size-4", listening && "animate-pulse")} />
      </Button>
    </div>
  );
}

import { useRef } from "react";
import { clearBookNameNearEnd, parseReferenceField, type Reference } from "@scribe/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Props = {
  text: string;
  onTextChange: (text: string) => void;
  onReference: (ref: Reference) => void;
  showSteppers?: boolean;
  canStep?: boolean;
  onPreviousBook?: () => void;
  onPreviousChapter?: () => void;
  onPreviousVerse?: () => void;
  onNextVerse?: () => void;
  onNextChapter?: () => void;
  onNextBook?: () => void;
  showHistory?: boolean;
  canBack?: boolean;
  canForward?: boolean;
  onBack?: () => void;
  onForward?: () => void;
};

export function ReferenceControls({
  text,
  onTextChange,
  onReference,
  showSteppers = true,
  canStep = false,
  onPreviousBook,
  onPreviousChapter,
  onPreviousVerse,
  onNextVerse,
  onNextChapter,
  onNextBook,
  showHistory = false,
  canBack = false,
  canForward = false,
  onBack,
  onForward,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  function apply(next: string, key?: string) {
    const parsed = parseReferenceField(next, key);
    onTextChange(parsed.text);
    if (parsed.text !== next) {
      requestAnimationFrame(() => {
        const field = inputRef.current;
        if (!field) return;
        const end = parsed.text.length;
        field.setSelectionRange(end, end);
      });
    }
    if (parsed.reference) onReference(parsed.reference);
  }

  function clearBookNameIfNearEnd(event: { preventDefault: () => void }) {
    if (!window.matchMedia("(max-width: 1023px)").matches) return;
    const field = inputRef.current;
    if (!field) return;
    const cursor = field.selectionEnd ?? text.length;
    const next = clearBookNameNearEnd(text, cursor);
    if (next === null) return;
    event.preventDefault();
    apply(next);
  }

  return (
    <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center lg:gap-3">
      <Input
        ref={inputRef}
        value={text}
        className="min-w-0 lg:w-auto lg:max-w-sm lg:flex-1"
        aria-label="Scripture reference"
        placeholder="John 3:16"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        onChange={(event) => apply(event.target.value)}
        onBeforeInput={(event) => {
          const inputType = (event.nativeEvent as InputEvent).inputType;
          if (inputType === "deleteContentBackward") clearBookNameIfNearEnd(event);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" || event.key === "Home") {
            event.preventDefault();
            apply(text, event.key);
          }
          if (event.key === "Backspace") clearBookNameIfNearEnd(event);
          if (event.key === "Enter") {
            event.preventDefault();
            apply(text);
          }
        }}
      />
      {showSteppers && (
        <div className="grid grid-cols-6 gap-1 lg:flex lg:shrink-0">
          <Step label="←B" title="Previous book" disabled={!canStep} onClick={onPreviousBook} />
          <Step label="←C" title="Previous chapter" disabled={!canStep} onClick={onPreviousChapter} />
          <Step label="←V" title="Previous verse" disabled={!canStep} onClick={onPreviousVerse} />
          <Step label="V→" title="Next verse" disabled={!canStep} onClick={onNextVerse} />
          <Step label="C→" title="Next chapter" disabled={!canStep} onClick={onNextChapter} />
          <Step label="B→" title="Next book" disabled={!canStep} onClick={onNextBook} />
        </div>
      )}
      {showHistory && (
        <div className="hidden gap-1 lg:ml-auto lg:flex lg:shrink-0">
          <Button type="button" variant="outline" size="sm" disabled={!canBack} onClick={onBack}>
            Back
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={!canForward} onClick={onForward}>
            Forward
          </Button>
        </div>
      )}
    </div>
  );
}

function Step({
  label,
  title,
  disabled,
  onClick,
}: {
  label: string;
  title: string;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      title={title}
      aria-label={title}
      className="lg:px-2.5"
      disabled={disabled}
      onClick={onClick}
    >
      {label}
    </Button>
  );
}

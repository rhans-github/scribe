import { useRef, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { clearBookNameNearEnd, parseReferenceField, type Reference } from "@scribe/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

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
        <div
          className="flex w-full items-stretch overflow-hidden rounded-full border border-input bg-card lg:w-auto lg:shrink-0"
          role="group"
          aria-label="Move through Scripture"
        >
          <StepperGroup
            label="B"
            disabled={!canStep}
            previousLabel="Previous Book"
            nextLabel="Next Book"
            previousIcon={<ChevronLeft className="size-4" />}
            nextIcon={<ChevronRight className="size-4" />}
            onPrevious={onPreviousBook}
            onNext={onNextBook}
          />
          <StepperGroup
            label="C"
            disabled={!canStep}
            previousLabel="Previous Chapter"
            nextLabel="Next Chapter"
            previousIcon={<ChevronLeft className="size-4" />}
            nextIcon={<ChevronRight className="size-4" />}
            onPrevious={onPreviousChapter}
            onNext={onNextChapter}
          />
          <StepperGroup
            label="V"
            disabled={!canStep}
            previousLabel="Previous Verse"
            nextLabel="Next Verse"
            previousIcon={<ChevronLeft className="size-4" />}
            nextIcon={<ChevronRight className="size-4" />}
            onPrevious={onPreviousVerse}
            onNext={onNextVerse}
            last
          />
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

function StepperGroup({
  label,
  disabled,
  previousLabel,
  nextLabel,
  previousIcon,
  nextIcon,
  onPrevious,
  onNext,
  last = false,
}: {
  label: string;
  disabled: boolean;
  previousLabel: string;
  nextLabel: string;
  previousIcon: ReactNode;
  nextIcon: ReactNode;
  onPrevious?: () => void;
  onNext?: () => void;
  last?: boolean;
}) {
  return (
    <div className={cn("flex min-w-0 flex-1 items-center lg:flex-none", !last && "border-r border-input")}>
      <StepButton label={previousLabel} disabled={disabled} onClick={onPrevious}>
        {previousIcon}
      </StepButton>
      <span className="min-w-5 px-0.5 text-center text-[11px] font-semibold tracking-wide text-muted-foreground">
        {label}
      </span>
      <StepButton label={nextLabel} disabled={disabled} onClick={onNext}>
        {nextIcon}
      </StepButton>
    </div>
  );
}

function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-8 flex-1 items-center justify-center text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 lg:w-8 lg:flex-none"
    >
      {children}
    </button>
  );
}

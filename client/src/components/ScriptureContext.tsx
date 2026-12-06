import { sameReference, type Reference } from "@scribe/shared";
import type { VerseText } from "@/api";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

export function ScriptureContext({
  current,
  verses,
  onPick,
  className,
}: {
  current: Reference | null;
  verses: VerseText[];
  onPick?: (ref: Reference) => void;
  className?: string;
}) {
  if (!current || verses.length === 0) return null;
  return (
    <ScrollArea className={cn("h-40 rounded-md border bg-card", className)}>
      <ul>
        {verses.map((verse) => {
          const active = sameReference(verse, current);
          const label =
            verse.bookName === current.bookName
              ? `${verse.chapter}:${verse.verse}`
              : `${verse.bookName} ${verse.chapter}:${verse.verse}`;
          return (
            <li key={`${verse.bookIndex}:${verse.chapter}:${verse.verse}`}>
              <button
                type="button"
                className={`flex w-full gap-3 px-3 py-2 text-left ${active ? "bg-primary/15" : "hover:bg-accent"}`}
                onClick={() => onPick?.(verse)}
              >
                <span className="w-28 shrink-0 text-xs font-semibold text-muted-foreground lg:w-36">{label}</span>
                <span className="min-w-0 font-serif text-sm leading-snug lg:text-base lg:leading-relaxed">
                  {verse.text}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </ScrollArea>
  );
}

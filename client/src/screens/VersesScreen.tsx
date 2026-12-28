import { useEffect, useRef, useState } from "react";
import {
  formatChapterVerse,
  formatReference,
  nextBookReference,
  nextChapter,
  nextVerse,
  previousBookReference,
  previousChapter,
  previousVerse,
  sameReference,
  type Reference,
} from "@scribe/shared";
import { toast } from "sonner";
import { api, type VerseText } from "@/api";
import { ReferenceControls } from "@/components/ReferenceControls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";

export function VersesScreen({ reference }: { reference: Reference | null }) {
  const [text, setText] = useState("");
  const [current, setCurrent] = useState<Reference | null>(null);
  const [countText, setCountText] = useState("2");
  const [verses, setVerses] = useState<VerseText[]>([]);
  const countRef = useRef(countText);
  countRef.current = countText;

  async function load(ref: Reference, countRaw: string) {
    const count = Number.parseInt(countRaw, 10);
    if (!Number.isFinite(count) || count < 1) return;
    try {
      const passage = await api.passage(ref, count);
      setCurrent(ref);
      setText(formatReference(ref));
      setVerses(passage.verses);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load that passage");
    }
  }

  useEffect(() => {
    if (!reference) return;
    void load(reference, countRef.current);
    // The Notes page is the source of this reference. Verse count stays local.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reference]);

  function step(next: (ref: Reference) => Reference) {
    if (!current) return;
    void load(next(current), countText);
  }

  async function copy() {
    const payload = verses.map((verse) => verse.text).join("\n") + (verses.length ? "\n" : "");
    try {
      await navigator.clipboard.writeText(payload);
      toast.success("Copied");
    } catch {
      toast.error("Could not copy");
    }
  }

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-3 overflow-hidden px-3 pt-3 lg:px-6 lg:pb-4">
      <ReferenceControls
        text={text}
        onTextChange={setText}
        onReference={(ref) => {
          if (current && sameReference(current, ref)) return;
          void load(ref, countText);
        }}
        canStep={current !== null}
        onPreviousBook={() => step(previousBookReference)}
        onPreviousChapter={() => step(previousChapter)}
        onPreviousVerse={() => step(previousVerse)}
        onNextVerse={() => step(nextVerse)}
        onNextChapter={() => step(nextChapter)}
        onNextBook={() => step(nextBookReference)}
      />
      <div className="flex items-end justify-between gap-3">
        <div className="flex w-24 flex-col gap-2 sm:w-28">
          <Label htmlFor="verse-count">Verses</Label>
          <Input
            id="verse-count"
            inputMode="numeric"
            value={countText}
            onChange={(event) => {
              const next = event.target.value;
              setCountText(next);
              if (current) void load(current, next);
            }}
          />
        </div>
        <Button type="button" variant="secondary" disabled={verses.length === 0} onClick={() => void copy()}>
          Copy
        </Button>
      </div>
      <ScrollArea className="min-h-0 flex-1 rounded-md border bg-card">
        <ul className="flex flex-col gap-3 p-3 lg:gap-5 lg:px-6 lg:py-5">
          {verses.map((verse) => (
            <li key={`${verse.bookIndex}:${verse.chapter}:${verse.verse}`}>
              <p className="text-xs font-semibold text-muted-foreground">
                {verse.bookName} {formatChapterVerse(verse)}
              </p>
              <p className="font-serif text-base leading-relaxed lg:text-lg">{verse.text}</p>
            </li>
          ))}
        </ul>
      </ScrollArea>
    </div>
  );
}

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { highlightMatches, sameReference, type Reference } from "@scribe/shared";
import { toast } from "sonner";
import { api, type SearchHit, type VerseText } from "@/api";
import { ConfirmDialog, useDiscardConfirm } from "@/components/ConfirmDialog";
import { CopyNoteButton } from "@/components/CopyNoteButton";
import { DeleteNoteButton } from "@/components/DeleteNoteButton";
import { ScriptureContext } from "@/components/ScriptureContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";

export function SearchScreen({ notesEpoch, onCount }: { notesEpoch: number; onCount: (count: number) => void }) {
  const confirm = useDiscardConfirm();
  const deleteConfirm = useDiscardConfirm();
  const requestId = useRef(0);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchHit[]>([]);
  const [selected, setSelected] = useState(-1);
  const [body, setBody] = useState("");
  const [saved, setSaved] = useState("");
  const [verses, setVerses] = useState<VerseText[]>([]);
  const [verseText, setVerseText] = useState("");
  const dirty = body !== saved;
  const current: Reference | null = selected >= 0 ? (results[selected] ?? null) : null;
  const queryRef = useRef(query);
  queryRef.current = query;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  useEffect(() => {
    if (notesEpoch === 0 || dirtyRef.current || queryRef.current.trim().length === 0) return;
    void runSearch(queryRef.current, selectedRef.current);
  }, [notesEpoch]);

  function clearEditor() {
    setSelected(-1);
    setBody("");
    setSaved("");
    setVerses([]);
    setVerseText("");
  }

  async function runSearch(q: string, selectIndex: number | null) {
    const id = ++requestId.current;
    if (q.trim().length === 0) {
      setResults([]);
      return [];
    }
    const response = await api.search(q);
    if (id !== requestId.current) return response.results;
    setResults(response.results);
    if (selectIndex !== null) {
      const index = selectIndex >= 0 && selectIndex < response.results.length ? selectIndex : -1;
      if (index === -1) clearEditor();
      else await openHit(response.results[index]!, index, false);
    }
    return response.results;
  }

  async function openHit(hit: SearchHit, index: number, checkDirty: boolean) {
    if (current && sameReference(current, hit)) return;
    if (checkDirty && dirty) {
      const ok = await confirm.ask();
      if (!ok) return;
    }
    const ref = { bookIndex: hit.bookIndex, bookName: hit.bookName, chapter: hit.chapter, verse: hit.verse };
    const window = await api.window(ref, 3, 21);
    setSelected(index);
    setBody(hit.body);
    setSaved(hit.body);
    setVerses(window.verses);
    setVerseText(window.current.text);
  }

  async function onQuery(next: string) {
    const previous = query;
    setQuery(next);
    if (next.trim().length === 0 && dirty) {
      const ok = await confirm.ask();
      if (!ok) {
        setQuery(previous);
        return;
      }
      clearEditor();
      setResults([]);
      return;
    }
    try {
      await runSearch(next, dirty ? null : null);
      if (!dirty && next.trim().length === 0) clearEditor();
      if (!dirty && next.trim().length > 0) clearEditor();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Search failed");
    }
  }

  function moveSelection(delta: number) {
    if (results.length === 0) return;
    const next =
      selected < 0 ? (delta > 0 ? 0 : results.length - 1) : Math.min(results.length - 1, Math.max(0, selected + delta));
    const hit = results[next];
    if (!hit || next === selected) return;
    void openHit(hit, next, true);
  }

  function onListKey(event: KeyboardEvent) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (results.length === 0) return;
    event.preventDefault();
    moveSelection(event.key === "ArrowDown" ? 1 : -1);
  }

  useEffect(() => {
    if (selected < 0) return;
    document.querySelector(`[data-search-hit="${selected}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  async function save() {
    if (!current || !dirty) return;
    const index = selected;
    try {
      const result = await api.saveNote(current, body);
      setBody(result.body);
      setSaved(result.body);
      onCount(result.count);
      await runSearch(query, index);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save");
    }
  }

  async function deleteCurrent() {
    if (!current) return;
    const ok = await deleteConfirm.ask();
    if (!ok) return;
    const index = selected;
    try {
      const result = await api.deleteNote(current);
      onCount(result.count);
      toast.success("Deleted");
      await runSearch(query, index);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete");
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-3 pt-3 lg:flex-row lg:gap-6 lg:px-6 lg:pb-4">
      <div className="flex shrink-0 flex-col gap-3 overflow-hidden lg:h-full lg:w-80 lg:min-h-0">
        <div className="flex items-center gap-2">
          <Input
            aria-label="Search notes"
            placeholder="Search notes"
            className="min-w-0 flex-1 focus-visible:ring-inset"
            value={query}
            onChange={(event) => void onQuery(event.target.value)}
            onKeyDown={onListKey}
          />
          <select
            aria-label="Found verses"
            className="h-10 max-w-[46%] shrink-0 rounded-md border border-input bg-card px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 lg:hidden"
            disabled={results.length === 0}
            value={selected >= 0 ? String(selected) : ""}
            onChange={(event) => {
              const index = Number(event.target.value);
              const hit = results[index];
              if (!hit) return;
              void openHit(hit, index, true);
            }}
          >
            <option value="">{results.length === 0 ? "No matches" : "Select a verse"}</option>
            {results.map((hit, index) => (
              <option key={`${hit.bookIndex}:${hit.chapter}:${hit.verse}`} value={String(index)}>
                {hit.label}
              </option>
            ))}
          </select>
        </div>
        <ScrollArea className="hidden h-36 rounded-md border bg-card lg:block lg:h-auto lg:min-h-0 lg:flex-1">
          <ul role="listbox" aria-label="Found verses">
            {results.map((hit, index) => (
              <li key={`${hit.bookIndex}:${hit.chapter}:${hit.verse}`} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={index === selected}
                  data-search-hit={index}
                  className={`w-full px-3 py-1.5 text-left text-sm ${index === selected ? "bg-primary/15 font-semibold" : "hover:bg-accent"}`}
                  onClick={() => void openHit(hit, index, true)}
                  onKeyDown={(event) => {
                    onListKey(event);
                    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
                    const next =
                      selected < 0
                        ? event.key === "ArrowDown"
                          ? 0
                          : results.length - 1
                        : Math.min(results.length - 1, Math.max(0, selected + (event.key === "ArrowDown" ? 1 : -1)));
                    requestAnimationFrame(() => {
                      document.querySelector<HTMLButtonElement>(`[data-search-hit="${next}"]`)?.focus();
                    });
                  }}
                >
                  {hit.label}
                </button>
              </li>
            ))}
          </ul>
        </ScrollArea>
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden lg:h-full">
        <ScriptureContext
          className="hidden lg:block lg:h-auto lg:max-h-[45%] lg:min-h-0 lg:flex-1"
          current={current}
          verses={verses}
        />
        {current && (
          <p className="shrink-0 rounded-md bg-primary/10 px-3 py-2 font-serif text-sm leading-snug lg:text-base lg:leading-relaxed">
            {verseText}
          </p>
        )}
        <HighlightedNote
          query={query}
          value={body}
          disabled={!current}
          onChange={setBody}
        />
        <div className="sticky bottom-0 flex shrink-0 items-center gap-2 bg-background pb-2 lg:static lg:justify-end lg:pb-0">
          <CopyNoteButton text={body} disabled={!current} />
          <DeleteNoteButton disabled={!current} onClick={() => void deleteCurrent()} />
          <Button type="button" className="min-w-0 flex-1 lg:w-auto lg:flex-none lg:min-w-28" disabled={!dirty || !current} onClick={() => void save()}>
            Save
          </Button>
        </div>
      </div>
      <ConfirmDialog open={confirm.open} onYes={() => confirm.settle(true)} onNo={() => confirm.settle(false)} />
      <ConfirmDialog
        open={deleteConfirm.open}
        title="Delete this note?"
        onYes={() => deleteConfirm.settle(true)}
        onNo={() => deleteConfirm.settle(false)}
      />
    </div>
  );
}

function HighlightedNote({
  query,
  value,
  disabled,
  onChange,
}: {
  query: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const backdrop = useRef<HTMLDivElement>(null);
  const parts = highlightMatches(value, query);
  const highlighted = parts.some((part) => part.match);

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={backdrop}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-md border border-input bg-card px-3 py-2 text-base leading-relaxed break-words whitespace-pre-wrap"
      >
        {highlighted
          ? parts.map((part, index) =>
              part.match ? (
                <mark key={index} className="rounded-sm bg-yellow-300 text-foreground">
                  {part.text}
                </mark>
              ) : (
                <span key={index}>{part.text}</span>
              ),
            )
          : null}
      </div>
      <Textarea
        aria-label="Search note"
        className={`absolute inset-0 h-full min-h-0 resize-none leading-relaxed ${highlighted ? "bg-transparent text-transparent caret-foreground" : ""}`}
        placeholder="Select a note"
        value={value}
        disabled={disabled}
        onScroll={(event) => {
          const layer = backdrop.current;
          if (!layer) return;
          layer.scrollTop = event.currentTarget.scrollTop;
          layer.scrollLeft = event.currentTarget.scrollLeft;
        }}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

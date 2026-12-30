import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import {
  formatReference,
  nextBookReference,
  nextChapter,
  nextVerse,
  previousBookReference,
  previousChapter,
  previousVerse,
  ReferenceHistory,
  sameReference,
  type Reference,
} from "@scribe/shared";
import { toast } from "sonner";
import { api, type VerseText } from "@/api";
import { ConfirmDialog, useDiscardConfirm } from "@/components/ConfirmDialog";
import { CopyNoteButton } from "@/components/CopyNoteButton";
import { DeleteNoteButton } from "@/components/DeleteNoteButton";
import { ReferenceControls } from "@/components/ReferenceControls";
import { ScriptureContext } from "@/components/ScriptureContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { appendDictation } from "@/voice/speechParser";

export type NotesVoiceHandle = {
  jumpTo: (ref: Reference) => Promise<boolean>;
  appendSpoken: (spoken: string) => void;
  saveNote: () => Promise<boolean>;
};

export const NotesScreen = forwardRef<
  NotesVoiceHandle,
  {
    notesEpoch: number;
    onCount: (count: number) => void;
    onReference: (ref: Reference) => void;
  }
>(function NotesScreen({ notesEpoch, onCount, onReference }, ref) {
  const history = useRef(new ReferenceHistory());
  const confirm = useDiscardConfirm();
  const deleteConfirm = useDiscardConfirm();
  const [text, setText] = useState("");
  const [current, setCurrent] = useState<Reference | null>(null);
  const [body, setBody] = useState("");
  const [saved, setSaved] = useState("");
  const [verses, setVerses] = useState<VerseText[]>([]);
  const [verseText, setVerseText] = useState("");
  const [atFront, setAtFront] = useState(true);
  const [atEnd, setAtEnd] = useState(true);
  const dirty = body !== saved;
  const currentRef = useRef(current);
  currentRef.current = current;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  useEffect(() => {
    const ref = currentRef.current;
    if (notesEpoch === 0 || !ref || dirtyRef.current) return;
    let cancelled = false;
    void api.getNote(ref).then((note) => {
      if (cancelled || dirtyRef.current || !currentRef.current || !sameReference(currentRef.current, ref)) return;
      setBody(note.body ?? "");
      setSaved(note.body ?? "");
    });
    return () => {
      cancelled = true;
    };
  }, [notesEpoch]);

  function syncHistory() {
    setAtFront(history.current.isAtFront());
    setAtEnd(history.current.isAtEnd());
  }

  async function load(ref: Reference) {
    const [note, window] = await Promise.all([api.getNote(ref), api.window(ref, 3, 21)]);
    setCurrent(ref);
    setText(formatReference(ref));
    setBody(note.body ?? "");
    setSaved(note.body ?? "");
    setVerses(window.verses);
    setVerseText(window.current.text);
    syncHistory();
    onReference(ref);
  }

  async function navigate(ref: Reference, push: boolean): Promise<boolean> {
    if (current && sameReference(current, ref)) {
      setText(formatReference(ref));
      return false;
    }
    if (dirty) {
      const ok = await confirm.ask();
      if (!ok) {
        if (current) setText(formatReference(current));
        return false;
      }
    }
    if (push) history.current.push(ref);
    try {
      await load(ref);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not open that verse");
      return false;
    }
  }

  function step(next: (ref: Reference) => Reference) {
    if (!current) return;
    void navigate(next(current), true);
  }

  async function travel(direction: "back" | "forward") {
    const index = history.current.currentIndex();
    const entries = history.current.entries();
    const target = entries[direction === "back" ? index - 1 : index + 1];
    if (!target) return;
    const moved = await navigate(target, false);
    if (!moved) return;
    if (direction === "back") history.current.back();
    else history.current.forward();
    syncHistory();
  }

  async function save() {
    if (!current || !dirty) return false;
    try {
      const result = await api.saveNote(current, body);
      setBody(result.body);
      setSaved(result.body);
      onCount(result.count);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save");
      return false;
    }
  }

  async function deleteCurrent() {
    if (!current) return;
    const ok = await deleteConfirm.ask();
    if (!ok) return;
    try {
      if (saved) {
        const result = await api.deleteNote(current);
        onCount(result.count);
      }
      setBody("");
      setSaved("");
      toast.success("Deleted");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete");
    }
  }

  useImperativeHandle(ref, () => ({
    jumpTo: (next) => navigate(next, true),
    appendSpoken: (spoken) => {
      if (!currentRef.current) {
        toast.error("Enter a reference to start a note");
        return;
      }
      setBody((note) => appendDictation(note, spoken));
    },
    saveNote: async () => {
      if (!current) return false;
      if (!dirty) return true;
      return save();
    },
  }));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-3 pt-3 lg:px-6 lg:pb-4">
      <div>
        <ReferenceControls
          text={text}
          onTextChange={setText}
          onReference={(ref) => void navigate(ref, true)}
          notesNav
          canStep={current !== null}
          onPreviousBook={() => step(previousBookReference)}
          onPreviousChapter={() => step(previousChapter)}
          onPreviousVerse={() => step(previousVerse)}
          onNextVerse={() => step(nextVerse)}
          onNextChapter={() => step(nextChapter)}
          onNextBook={() => step(nextBookReference)}
          showHistory
          canBack={!atFront}
          canForward={!atEnd}
          onBack={() => void travel("back")}
          onForward={() => void travel("forward")}
        />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden lg:flex-row lg:gap-6">
        <ScriptureContext
          className="hidden lg:block lg:h-full lg:min-h-0 lg:min-w-0 lg:flex-1"
          current={current}
          verses={verses}
          onPick={(ref) => void navigate(ref, true)}
        />
        <div
          className={cn(
            "flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden",
            verses.length === 0 && "lg:max-w-3xl",
          )}
        >
          {current && (
            <p className="order-2 shrink-0 rounded-md bg-primary/10 px-3 py-2 font-serif text-sm leading-snug lg:order-1 lg:text-base lg:leading-relaxed">
              {verseText}
            </p>
          )}
          <Textarea
            aria-label="Note"
            className="order-1 min-h-0 flex-1 resize-none leading-relaxed lg:order-2"
            placeholder={current ? "Write a note for this verse" : "Enter a reference to start a note"}
            value={body}
            disabled={!current}
            onChange={(event) => setBody(event.target.value)}
          />
          <div className="order-3 sticky bottom-0 flex shrink-0 items-center gap-2 bg-background pb-2 lg:static lg:justify-end lg:pb-0">
            <CopyNoteButton text={body} disabled={!current} />
            <DeleteNoteButton disabled={!current || (!saved && !body)} onClick={() => void deleteCurrent()} />
            <Button type="button" className="min-w-0 flex-1 lg:w-auto lg:flex-none lg:min-w-28" disabled={!dirty || !current} onClick={() => void save()}>
              Save
            </Button>
          </div>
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
});

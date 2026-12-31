import {
  CANON,
  firstChapter,
  getBookByIndex,
  inferBook,
  lastChapter,
  lastVerse,
  nextBook,
  previousBook,
  validChapter,
  validVerse,
  type CanonBook,
} from "./canon.js";

export type Reference = {
  bookIndex: number;
  bookName: string;
  chapter: number;
  verse: number;
};

export function referenceKey(ref: Reference): string {
  return `${ref.bookIndex}:${ref.chapter}:${ref.verse}`;
}

export function sameReference(a: Reference | null | undefined, b: Reference | null | undefined): boolean {
  if (!a || !b) return false;
  return a.bookIndex === b.bookIndex && a.chapter === b.chapter && a.verse === b.verse;
}

/** "John 3:16". A single-chapter book is "Jude 5", with the stored chapter 0 omitted. */
export function formatReference(ref: Reference): string {
  if (isSingleChapter(ref)) return `${ref.bookName} ${ref.verse}`;
  return `${ref.bookName} ${ref.chapter}:${ref.verse}`;
}

/** "3:16", or just the verse number for a single-chapter book. */
export function formatChapterVerse(ref: Pick<Reference, "bookIndex" | "chapter" | "verse">): string {
  if (isSingleChapter(ref)) return String(ref.verse);
  return `${ref.chapter}:${ref.verse}`;
}

function isSingleChapter(ref: Pick<Reference, "bookIndex" | "chapter">): boolean {
  return getBookByIndex(ref.bookIndex)?.singleChapter === true || ref.chapter === 0;
}

export function compareReferences(a: Reference, b: Reference): number {
  if (a.bookIndex !== b.bookIndex) return a.bookIndex - b.bookIndex;
  if (a.chapter !== b.chapter) return a.chapter - b.chapter;
  return a.verse - b.verse;
}

function atStart(book: CanonBook): Reference {
  return {
    bookIndex: book.index,
    bookName: book.name,
    chapter: firstChapter(book),
    verse: 1,
  };
}

function requireBook(ref: Reference): CanonBook {
  const book = getBookByIndex(ref.bookIndex);
  if (!book) throw new Error(`Unknown book index ${ref.bookIndex}`);
  return book;
}

export function nextVerse(ref: Reference): Reference {
  const book = requireBook(ref);
  if (validVerse(book, ref.chapter, ref.verse + 1)) {
    return { ...ref, verse: ref.verse + 1 };
  }
  if (validVerse(book, ref.chapter + 1, 1)) {
    return { ...ref, chapter: ref.chapter + 1, verse: 1 };
  }
  return atStart(nextBook(book));
}

export function previousVerse(ref: Reference): Reference {
  const book = requireBook(ref);
  if (validVerse(book, ref.chapter, ref.verse - 1)) {
    return { ...ref, verse: ref.verse - 1 };
  }
  if (validChapter(book, ref.chapter - 1)) {
    const chapter = ref.chapter - 1;
    return {
      bookIndex: book.index,
      bookName: book.name,
      chapter,
      verse: lastVerse(book, chapter),
    };
  }
  const prev = previousBook(book);
  const chapter = lastChapter(prev);
  return {
    bookIndex: prev.index,
    bookName: prev.name,
    chapter,
    verse: lastVerse(prev, chapter),
  };
}

export function nextChapter(ref: Reference): Reference {
  const book = requireBook(ref);
  if (ref.chapter === lastChapter(book)) return atStart(nextBook(book));
  return { bookIndex: book.index, bookName: book.name, chapter: ref.chapter + 1, verse: 1 };
}

export function previousChapter(ref: Reference): Reference {
  const book = requireBook(ref);
  if (ref.chapter === firstChapter(book)) {
    const prev = previousBook(book);
    return {
      bookIndex: prev.index,
      bookName: prev.name,
      chapter: lastChapter(prev),
      verse: 1,
    };
  }
  return { bookIndex: book.index, bookName: book.name, chapter: ref.chapter - 1, verse: 1 };
}

export function nextBookReference(ref: Reference): Reference {
  return atStart(nextBook(requireBook(ref)));
}

export function previousBookReference(ref: Reference): Reference {
  return atStart(previousBook(requireBook(ref)));
}

/** Context window: `before` verses, the verse itself, then `after` verses. Wraps the canon. */
export function verseWindow(ref: Reference, before: number, after: number): Reference[] {
  const prior: Reference[] = [];
  let cursor = ref;
  for (let i = 0; i < before; i++) {
    cursor = previousVerse(cursor);
    prior.push(cursor);
  }
  prior.reverse();
  const verses = [...prior, { ...ref }];
  cursor = ref;
  for (let i = 0; i < after; i++) {
    cursor = nextVerse(cursor);
    verses.push(cursor);
  }
  return verses;
}

export type ParsedField = {
  text: string;
  reference: Reference | null;
};

function constrainDigits(raw: string, valid: (n: number) => boolean): { value: string; ok: boolean } {
  let rest = raw;
  while (rest.length > 0) {
    if (/^\d+$/.test(rest) && valid(Number.parseInt(rest, 10))) {
      return { value: rest, ok: true };
    }
    rest = rest.slice(0, -1);
  }
  return { value: "", ok: false };
}

/**
 * Port of ScriptureKeyAdapter for one field update.
 * Book aliases complete as you type. A reference is returned only when the
 * book, chapter, and verse are valid. An impossible chapter is shortened and
 * does not navigate on that pass. An impossible verse is shortened until it
 * is valid, which does navigate. Escape and Home clear the field.
 * Single-chapter books (Obadiah, Philemon, 2 John, 3 John, Jude) store chapter 0.
 */
export function parseReferenceField(input: string, key?: string): ParsedField {
  if (key === "Escape" || key === "Home") return { text: "", reference: null };

  const tokens = input.split(" ");
  if (tokens.length === 0 || tokens[0] === "") return { text: input, reference: null };

  let consumed = 1;
  let book = inferBook(tokens[0] ?? "");
  if (!book && tokens.length > 1) {
    book = inferBook((tokens[0] ?? "") + (tokens[1] ?? ""));
    consumed = 2;
  }
  if (!book && tokens.length > 2) {
    book = inferBook((tokens[0] ?? "") + (tokens[1] ?? "") + (tokens[2] ?? ""));
    consumed = 3;
  }
  if (!book) return { text: input, reference: null };

  let rest = "";
  for (let i = consumed; i < tokens.length; i++) rest += tokens[i] ?? "";
  const prefix = `${book.name} `;
  if (!rest) return { text: prefix, reference: null };

  if (book.singleChapter) {
    let verseSource = rest;
    let shownPrefix = prefix;
    if (rest.includes(":")) {
      const colon = rest.indexOf(":");
      const left = rest.slice(0, colon);
      const right = rest.slice(colon + 1);
      if (left === "0") {
        verseSource = right;
        shownPrefix = prefix;
      } else {
        const trimmed = constrainDigits(rest.replace(/:/g, ""), (n) => validVerse(book, 0, n));
        return { text: prefix + trimmed.value, reference: null };
      }
    }
    const verse = constrainDigits(verseSource, (n) => validVerse(book, 0, n));
    const text = shownPrefix + verse.value;
    if (!verse.ok) return { text, reference: null };
    return {
      text,
      reference: {
        bookIndex: book.index,
        bookName: book.name,
        chapter: 0,
        verse: Number.parseInt(verse.value, 10),
      },
    };
  }

  const colon = rest.indexOf(":");
  const chapterRaw = colon === -1 ? rest : rest.slice(0, colon);
  const verseRaw = colon === -1 ? null : rest.slice(colon + 1);
  const chapter = constrainDigits(chapterRaw, (n) => validChapter(book, n));
  const chapterChanged = chapter.value !== chapterRaw;
  if (!chapter.ok) return { text: prefix + chapter.value, reference: null };
  if (verseRaw === null) return { text: prefix + chapter.value, reference: null };

  const chapterNum = Number.parseInt(chapter.value, 10);
  const verse = constrainDigits(verseRaw, (n) => validVerse(book, chapterNum, n));
  const text = `${prefix}${chapter.value}:${verse.value}`;
  if (!verse.ok || chapterChanged) return { text, reference: null };
  return {
    text,
    reference: {
      bookIndex: book.index,
      bookName: book.name,
      chapter: chapterNum,
      verse: Number.parseInt(verse.value, 10),
    },
  };
}

/**
 * Backspace clears a completed book name when the cursor is within
 * 2 characters of the end of that name, or on the space completion adds after it.
 * Returns the text that should remain, or null when Backspace should edit normally.
 */
function completedBookName(canonical: string): string | null {
  let match: string | null = null;
  for (const book of CANON) {
    const name = book.name;
    if (canonical !== name && !canonical.startsWith(`${name} `)) continue;
    if (match === null || name.length > match.length) match = name;
  }
  return match;
}

export function clearBookNameNearEnd(text: string, cursor: number): string | null {
  const name = completedBookName(parseReferenceField(text).text);
  if (!name || !text.startsWith(name)) return null;
  const end = name.length;
  if (cursor < end - 2 || cursor > end + 1) return null;
  return text.slice(end).replace(/^ /, "");
}

/** Case-insensitive literal matches of a search query, keeping the original text. */
export function highlightMatches(text: string, query: string): { text: string; match: boolean }[] {
  const needle = query.trim();
  if (!needle) return [{ text, match: false }];
  const lower = text.toLowerCase();
  const find = needle.toLowerCase();
  const parts: { text: string; match: boolean }[] = [];
  let index = 0;
  while (index < text.length) {
    const at = lower.indexOf(find, index);
    if (at === -1) {
      parts.push({ text: text.slice(index), match: false });
      break;
    }
    if (at > index) parts.push({ text: text.slice(index, at), match: false });
    parts.push({ text: text.slice(at, at + needle.length), match: true });
    index = at + needle.length;
  }
  return parts.length > 0 ? parts : [{ text, match: false }];
}

/** Note.setNote strips trailing LF characters and leaves a trailing CR in place. */
export function stripTrailingNewlines(note: string): string {
  let text = note;
  while (text.endsWith("\n")) text = text.slice(0, -1);
  return text;
}

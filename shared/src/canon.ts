import { ALIASES, CANON, type CanonBook } from "./canon-data.js";

const byName = new Map(CANON.map((book) => [book.name, book]));
const byIndex = new Map(CANON.map((book) => [book.index, book]));

export type { CanonBook };
export { ALIASES, CANON };

export function getBook(name: string): CanonBook | undefined {
  return byName.get(name);
}

export function getBookByIndex(index: number): CanonBook | undefined {
  return byIndex.get(index);
}

/**
 * Resolve a book the way Bible.inferBook does, plus a space/underscore fold
 * so KJV lines such as "1 Kings" and "Song of Solomon" match the alias table.
 */
export function inferBook(raw: string): CanonBook | undefined {
  const key = raw.toLowerCase();
  const name = ALIASES[key] ?? ALIASES[key.replace(/[\s_]/g, "")];
  if (!name) return undefined;
  return byName.get(name);
}

export function validChapter(book: CanonBook, chapter: number): boolean {
  return Object.prototype.hasOwnProperty.call(book.verses, chapter);
}

export function validVerse(book: CanonBook, chapter: number, verse: number): boolean {
  if (book.singleChapter && chapter !== 0) return false;
  const max = book.verses[chapter];
  if (max === undefined) return false;
  return verse > 0 && verse <= max;
}

export function firstChapter(book: CanonBook): number {
  return book.singleChapter ? 0 : 1;
}

export function lastChapter(book: CanonBook): number {
  if (book.singleChapter) return 0;
  let last = 0;
  for (const key of Object.keys(book.verses)) {
    const chapter = Number(key);
    if (chapter > last) last = chapter;
  }
  return last;
}

export function lastVerse(book: CanonBook, chapter: number): number {
  const key = book.singleChapter ? 0 : chapter;
  const max = book.verses[key];
  if (max === undefined) {
    throw new Error(`No chapter ${chapter} in ${book.name}`);
  }
  return max;
}

export function previousBook(book: CanonBook): CanonBook {
  if (book.index === 1) return CANON[CANON.length - 1]!;
  return CANON[book.index - 2]!;
}

export function nextBook(book: CanonBook): CanonBook {
  if (book.index === CANON.length) return CANON[0]!;
  return CANON[book.index]!;
}

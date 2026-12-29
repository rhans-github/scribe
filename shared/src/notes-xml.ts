import { inferBook, type CanonBook } from "./canon.js";

export type ImportedNote = {
  bookIndex: number;
  bookName: string;
  chapter: number;
  verse: number;
  body: string;
};

/** BookNotesWriter: spaces become underscores, then the name is lowercased. */
export function notesFileName(bookName: string): string {
  return `${bookName.replace(/ /g, "_").toLowerCase()}.xml`;
}

export function encodeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\n/g, "&#xD;\n");
}

/** Writer format used by the Java Scribe app. */
export function formatNotesXml(notes: { chapter: number; verse: number; body: string }[]): string {
  const blocks = notes.map(
    (note) =>
      `  <Note>\n    <Ref>${note.chapter}:${note.verse}</Ref>\n    <Text>${encodeXml(note.body)}</Text>\n  </Note>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<Notes>\n${blocks.join("\n")}\n</Notes>\n`;
}

export type CombinedBookNotes = {
  book: CanonBook;
  notes: { chapter: number; verse: number; body: string }[];
};

/** Combined export: <Notes><Book name="Genesis"><Note>...</Note></Book></Notes>. */
export function parseCombinedNotesXml(xml: string): CombinedBookNotes[] {
  const books: CombinedBookNotes[] = [];
  const blocks = xml.match(/<Book\b[^>]*>[\s\S]*?<\/Book>/gi) ?? [];
  for (const block of blocks) {
    const nameMatch = /\bname\s*=\s*"([^"]*)"/i.exec(block) ?? /\bname\s*=\s*'([^']*)'/i.exec(block);
    if (!nameMatch) continue;
    const book = inferBook(decodeXml(nameMatch[1] ?? "").trim());
    if (!book) {
      throw new Error(`Unknown book in combined XML: ${decodeXml(nameMatch[1] ?? "")}`);
    }
    books.push({
      book,
      notes: parseNotesXml(block, book).map((note) => ({
        chapter: note.chapter,
        verse: note.verse,
        body: note.body,
      })),
    });
  }
  return books;
}

/** BookNotesReader: filename stem, extension removed, underscores removed, then inferBook. */
export function bookFromNotesFile(fileName: string): CanonBook | null {
  const base = fileName.replace(/\\/g, "/").split("/").pop() ?? fileName;
  const stem = base.split(".")[0] ?? base;
  return inferBook(stem.replace(/_/g, "")) ?? null;
}

function character(code: number, raw: string): string {
  if (!Number.isInteger(code) || code < 0 || code > 0x10ffff) return raw;
  return String.fromCodePoint(code);
}

function decodeXml(text: string): string {
  const decoded = text
    .replace(/&#x([0-9a-fA-F]+);/g, (raw, hex: string) => character(Number.parseInt(hex, 16), raw))
    .replace(/&#([0-9]+);/g, (raw, dec: string) => character(Number.parseInt(dec, 10), raw))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
  return decoded.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

/**
 * Writer format: <Notes><Note><Ref>chapter:verse</Ref><Text>...</Text></Note></Notes>.
 * A reference with no colon is skipped, matching BookNotesReader (verse stays unset).
 */
export function parseNotesXml(xml: string, book: CanonBook): ImportedNote[] {
  const notes: ImportedNote[] = [];
  const blocks = xml.match(/<Note\b[^>]*>[\s\S]*?<\/Note>/gi) ?? [];
  for (const block of blocks) {
    const refMatch = /<Ref\b[^>]*>([\s\S]*?)<\/Ref>/i.exec(block);
    const textMatch = /<Text\b[^>]*>([\s\S]*?)<\/Text>/i.exec(block);
    if (!refMatch || !textMatch) continue;
    const ref = decodeXml(refMatch[1] ?? "").trim();
    const body = decodeXml(textMatch[1] ?? "");
    const colon = ref.indexOf(":");
    if (colon === -1) continue;
    const chapter = Number.parseInt(ref.slice(0, colon), 10);
    const verse = Number.parseInt(ref.slice(colon + 1), 10);
    if (!Number.isFinite(chapter) || !Number.isFinite(verse) || chapter < 0 || verse < 0) {
      continue;
    }
    notes.push({
      bookIndex: book.index,
      bookName: book.name,
      chapter,
      verse,
      body,
    });
  }
  return notes;
}

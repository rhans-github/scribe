import { inferBook, type CanonBook } from "./canon.js";

export type ImportedNote = {
  bookIndex: number;
  bookName: string;
  chapter: number;
  verse: number;
  body: string;
};

/** BookNotesReader: filename stem, extension removed, underscores removed, then inferBook. */
export function bookFromNotesFile(fileName: string): CanonBook | null {
  const base = fileName.replace(/\\/g, "/").split("/").pop() ?? fileName;
  const stem = base.split(".")[0] ?? base;
  return inferBook(stem.replace(/_/g, "")) ?? null;
}

function decodeXml(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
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

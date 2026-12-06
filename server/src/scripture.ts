import { verseWindow, type Reference } from "@scribe/shared";
import { prisma } from "./prisma.js";

export type VerseText = Reference & { text: string };

const texts = new Map<string, string>();

function key(bookIndex: number, chapter: number, verse: number): string {
  return `${bookIndex}:${chapter}:${verse}`;
}

export async function loadScripture(): Promise<number> {
  const rows = await prisma.verse.findMany({
    select: { bookIndex: true, chapter: true, verse: true, text: true },
  });
  texts.clear();
  for (const row of rows) {
    texts.set(key(row.bookIndex, row.chapter, row.verse), row.text);
  }
  return rows.length;
}

export function lookup(ref: Reference): VerseText {
  return { ...ref, text: texts.get(key(ref.bookIndex, ref.chapter, ref.verse)) ?? "" };
}

export function windowVerses(ref: Reference, before: number, after: number): VerseText[] {
  return verseWindow(ref, before, after).map(lookup);
}
